package com.euphoria.app.security;

import java.io.ByteArrayInputStream;
import java.net.URL;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.cert.CertificateException;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSocketFactory;
import javax.net.ssl.TrustManager;
import javax.net.ssl.TrustManagerFactory;
import javax.net.ssl.X509TrustManager;

/**
 * Isolated per-device TLS trust. Callers must obtain both the certificate and
 * fingerprint through authenticated enrollment; discovery alone is not trust.
 * The default HTTPS hostname verifier remains in force.
 */
public final class PinnedDeviceTls {
  private final SSLContext context;
  private final X509TrustManager trustManager;
  private final SSLSocketFactory socketFactory;

  private PinnedDeviceTls(SSLContext context, X509TrustManager trustManager) {
    this.context = context;
    this.trustManager = trustManager;
    this.socketFactory = context.getSocketFactory();
  }

  public static PinnedDeviceTls fromEnrolledCertificate(byte[] der, byte[] expectedSha256) throws Exception {
    if (der == null || der.length == 0 || der.length > 8192 || expectedSha256 == null || expectedSha256.length != 32)
      throw new IllegalArgumentException("Invalid device identity");
    X509Certificate certificate = (X509Certificate) CertificateFactory.getInstance("X.509")
        .generateCertificate(new ByteArrayInputStream(der));
    byte[] canonical = certificate.getEncoded();
    if (!MessageDigest.isEqual(der, canonical) ||
        !MessageDigest.isEqual(MessageDigest.getInstance("SHA-256").digest(canonical), expectedSha256))
      throw new CertificateException("Device certificate does not match enrolled identity");

    KeyStore store = KeyStore.getInstance(KeyStore.getDefaultType());
    store.load(null, null);
    store.setCertificateEntry("device", certificate);
    TrustManagerFactory factory = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
    factory.init(store);
    X509TrustManager delegate = null;
    for (TrustManager candidate : factory.getTrustManagers()) {
      if (candidate instanceof X509TrustManager) { delegate = (X509TrustManager) candidate; break; }
    }
    if (delegate == null) throw new CertificateException("No platform trust manager");
    final X509TrustManager platform = delegate;
    final byte[] pin = expectedSha256.clone();
    X509TrustManager pinned = new X509TrustManager() {
      @Override public void checkClientTrusted(X509Certificate[] chain, String authType) throws CertificateException {
        throw new CertificateException("Client certificate validation is unsupported");
      }
      @Override public void checkServerTrusted(X509Certificate[] chain, String authType) throws CertificateException {
        if (chain == null || chain.length == 0 || chain[0] == null) throw new CertificateException("Missing server certificate");
        try {
          if (!MessageDigest.isEqual(MessageDigest.getInstance("SHA-256").digest(chain[0].getEncoded()), pin))
            throw new CertificateException("Unexpected device certificate");
        } catch (java.security.NoSuchAlgorithmException error) {
          throw new CertificateException("SHA-256 unavailable", error);
        }
        chain[0].checkValidity();
        platform.checkServerTrusted(chain, authType);
      }
      @Override public X509Certificate[] getAcceptedIssuers() { return platform.getAcceptedIssuers(); }
    };
    SSLContext context = SSLContext.getInstance("TLS");
    context.init(null, new TrustManager[]{pinned}, null);
    return new PinnedDeviceTls(context, pinned);
  }

  public SSLContext sslContext() { return context; }
  public X509TrustManager trustManager() { return trustManager; }

  public HttpsURLConnection open(URL url) throws Exception {
    if (url == null || !"https".equalsIgnoreCase(url.getProtocol()) || url.getHost().isEmpty() ||
        url.getUserInfo() != null || url.getRef() != null) throw new IllegalArgumentException("Invalid HTTPS URL");
    HttpsURLConnection connection = (HttpsURLConnection) url.openConnection();
    connection.setSSLSocketFactory(socketFactory);
    connection.setInstanceFollowRedirects(false);
    connection.setConnectTimeout(10000);
    connection.setReadTimeout(10000);
    return connection;
  }
}
