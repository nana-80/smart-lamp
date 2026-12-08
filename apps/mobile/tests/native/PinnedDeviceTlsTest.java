import com.euphoria.app.security.PinnedDeviceTls;
import java.io.*;
import java.net.URL;
import java.nio.file.*;
import java.security.*;
import java.security.cert.X509Certificate;
import javax.net.ssl.*;

/** Run with throwaway keytool identities. No real device secrets are used. */
public final class PinnedDeviceTlsTest {
  private static final char[] PASSWORD = "test-only".toCharArray();
  private static KeyStore load(String path) throws Exception {
    KeyStore store=KeyStore.getInstance("PKCS12");
    try(InputStream input=Files.newInputStream(Path.of(path))) { store.load(input,PASSWORD); }
    return store;
  }
  private static byte[] cert(KeyStore store) throws Exception { return store.getCertificate("lamp").getEncoded(); }
  private static SSLContext serverContext(KeyStore store) throws Exception {
    KeyManagerFactory keys=KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm());
    keys.init(store,PASSWORD);
    SSLContext context=SSLContext.getInstance("TLS"); context.init(keys.getKeyManagers(),null,null); return context;
  }
  private static void require(boolean value,String name) { if(!value) throw new AssertionError(name); System.out.println("PASS "+name); }
  private static void reject(Throwing runnable,String name) throws Exception {
    boolean rejected=false; try { runnable.run(); } catch(Exception expected) { rejected=true; }
    require(rejected,name);
  }
  private interface Throwing { void run() throws Exception; }
  private static final class LocalServer implements AutoCloseable {
    private final SSLServerSocket socket; private final Thread thread;
    LocalServer(KeyStore identity) throws Exception {
      socket=(SSLServerSocket) serverContext(identity).getServerSocketFactory().createServerSocket(0);
      thread=new Thread(() -> { try(SSLSocket peer=(SSLSocket)socket.accept()) {
        peer.setSoTimeout(5000);
        BufferedReader input=new BufferedReader(new InputStreamReader(peer.getInputStream()));
        while(true) { String line=input.readLine(); if(line==null || line.isEmpty()) break; }
        peer.getOutputStream().write("HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nOK".getBytes(java.nio.charset.StandardCharsets.US_ASCII));
        peer.getOutputStream().flush();
      } catch(Exception ignored) {} });
      thread.start();
    }
    int port() { return socket.getLocalPort(); }
    public void close() throws Exception { socket.close(); thread.join(6000); }
  }
  private static void connect(PinnedDeviceTls tls,String host,KeyStore server) throws Exception {
    try(LocalServer local=new LocalServer(server)) {
      HttpsURLConnection connection=tls.open(new URL("https://"+host+":"+local.port()+"/"));
      try { require(connection.getResponseCode()==200,"valid HTTPS response"); } finally { connection.disconnect(); }
    }
  }
  public static void main(String[] args) throws Exception {
    KeyStore first=load(args[0]), second=load(args[1]);
    byte[] firstCert=cert(first), pin=MessageDigest.getInstance("SHA-256").digest(firstCert);
    PinnedDeviceTls tls=PinnedDeviceTls.fromEnrolledCertificate(firstCert,pin);
    connect(tls,"localhost",first);
    reject(() -> connect(tls,"localhost",second),"reject different certificate");
    reject(() -> connect(tls,"127.0.0.1",first),"reject hostname mismatch");
    reject(() -> tls.open(new URL("http://localhost/")),"reject plaintext");
    reject(() -> tls.open(new URL("https://user:password@localhost/")),"reject URL credentials");
    byte[] wrong=pin.clone(); wrong[0]^=1;
    reject(() -> PinnedDeviceTls.fromEnrolledCertificate(firstCert,wrong),"reject wrong enrolled fingerprint");
    byte[] trailing=java.util.Arrays.copyOf(firstCert,firstCert.length+1);
    reject(() -> PinnedDeviceTls.fromEnrolledCertificate(trailing,pin),"reject trailing certificate bytes");
  }
}
