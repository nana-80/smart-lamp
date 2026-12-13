package com.euphoria.app.security;

import java.io.ByteArrayInputStream;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.PublicKey;
import java.security.Signature;
import java.security.AlgorithmParameters;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.ECParameterSpec;
import java.util.Arrays;

/**
 * Verifies factory-issued device identities and a challenge bound to both peers.
 * The root must be supplied by a trusted application configuration, never BLE.
 * This verifier is not a BLE transport or an ownership protocol.
 */
public final class ManufacturerIdentityVerifier {
  private static final byte[] DOMAIN = "euphoria-enrollment-v2".getBytes(StandardCharsets.US_ASCII);
  private ManufacturerIdentityVerifier() {}

  /** Trust on first use proves possession, not manufacturer origin. */
  public static void verifyTrustOnFirstUse(byte[] deviceDer, byte[] deviceId, byte[] phoneNonce,
      byte[] lampNonce, byte[] phoneEphemeral, byte[] lampEphemeral, byte[] signature) throws Exception {
    if (deviceDer == null || deviceDer.length == 0 || deviceDer.length > 4096 ||
        deviceId == null || deviceId.length != 12 || phoneNonce == null || phoneNonce.length != 32 ||
        lampNonce == null || lampNonce.length != 32 || phoneEphemeral == null || phoneEphemeral.length != 32 ||
        lampEphemeral == null || lampEphemeral.length != 32 || signature == null || signature.length < 8 || signature.length > 80)
      throw new SecurityException("Invalid enrollment message");
    for (byte c : deviceId) if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'))) throw new SecurityException("Invalid device ID");
    if (allZero(phoneNonce) || allZero(lampNonce) || allZero(phoneEphemeral) || allZero(lampEphemeral) ||
        MessageDigest.isEqual(phoneNonce,lampNonce) || MessageDigest.isEqual(phoneEphemeral,lampEphemeral))
      throw new SecurityException("Invalid challenge or key");
    X509Certificate device=(X509Certificate)CertificateFactory.getInstance("X.509")
        .generateCertificate(new ByteArrayInputStream(deviceDer));
    if (!Arrays.equals(device.getEncoded(),deviceDer) || !(device.getPublicKey() instanceof ECPublicKey))
      throw new SecurityException("Invalid device certificate");
    device.checkValidity();
    if(device.getBasicConstraints()!=-1) throw new SecurityException("Invalid device certificate constraints");
    AlgorithmParameters curve=AlgorithmParameters.getInstance("EC");
    curve.init(new ECGenParameterSpec("secp256r1"));
    ECParameterSpec expectedCurve=curve.getParameterSpec(ECParameterSpec.class);
    ECParameterSpec actualCurve=((ECPublicKey)device.getPublicKey()).getParams();
    if(!actualCurve.getCurve().equals(expectedCurve.getCurve()) || !actualCurve.getGenerator().equals(expectedCurve.getGenerator()) ||
        !actualCurve.getOrder().equals(expectedCurve.getOrder()) || actualCurve.getCofactor()!=expectedCurve.getCofactor())
      throw new SecurityException("Unsupported device curve");
    if (!device.getIssuerX500Principal().equals(device.getSubjectX500Principal())) throw new SecurityException("Expected a self-signed device certificate");
    device.verify(device.getPublicKey());
    String expectedName="euphoria-"+new String(deviceId,StandardCharsets.US_ASCII)+".local";
    boolean matched=false;
    java.util.Collection<java.util.List<?>> names=device.getSubjectAlternativeNames();
    if(names!=null) for(java.util.List<?> name:names)
      if(name.size()>=2 && Integer.valueOf(2).equals(name.get(0)) && expectedName.equals(name.get(1))) matched=true;
    if(!matched) throw new SecurityException("Device identity mismatch");
    Signature verifier=Signature.getInstance("SHA256withECDSA");
    verifier.initVerify(device.getPublicKey());
    verifier.update(transcript(deviceId,phoneNonce,lampNonce,phoneEphemeral,lampEphemeral));
    if(!verifier.verify(signature)) throw new SecurityException("Device transcript signature rejected");
  }

  public static PublicKey verify(byte[] rootDer, byte[] expectedRootHash, byte[] deviceDer,
      byte[] deviceId, byte[] phoneNonce, byte[] lampNonce, byte[] phoneEphemeral,
      byte[] lampEphemeral, byte[] signature) throws Exception {
    if (rootDer == null || rootDer.length == 0 || rootDer.length > 4096 ||
        expectedRootHash == null || expectedRootHash.length != 32 ||
        deviceDer == null || deviceDer.length == 0 || deviceDer.length > 4096 ||
        deviceId == null || deviceId.length != 12 || phoneNonce == null || phoneNonce.length != 32 ||
        lampNonce == null || lampNonce.length != 32 ||
        phoneEphemeral == null || phoneEphemeral.length != 32 ||
        lampEphemeral == null || lampEphemeral.length != 32 ||
        signature == null || signature.length < 8 || signature.length > 80) {
      throw new SecurityException("Invalid enrollment message");
    }
    for (byte c : deviceId) {
      if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'))) throw new SecurityException("Invalid device ID");
    }
    if (allZero(phoneNonce) || allZero(lampNonce) || allZero(phoneEphemeral) || allZero(lampEphemeral))
      throw new SecurityException("Invalid challenge or key");
    if (MessageDigest.isEqual(phoneNonce, lampNonce) || MessageDigest.isEqual(phoneEphemeral, lampEphemeral))
      throw new SecurityException("Reflected challenge or key");
    if (!MessageDigest.isEqual(MessageDigest.getInstance("SHA-256").digest(rootDer), expectedRootHash))
      throw new SecurityException("Untrusted manufacturer root");
    CertificateFactory factory = CertificateFactory.getInstance("X.509");
    X509Certificate root = (X509Certificate) factory.generateCertificate(new ByteArrayInputStream(rootDer));
    X509Certificate device = (X509Certificate) factory.generateCertificate(new ByteArrayInputStream(deviceDer));
    if (!Arrays.equals(root.getEncoded(), rootDer) || !Arrays.equals(device.getEncoded(), deviceDer))
      throw new SecurityException("Noncanonical certificate");
    root.checkValidity(); device.checkValidity();
    if (root.getBasicConstraints() < 0 || device.getBasicConstraints() != -1 ||
        !device.getIssuerX500Principal().equals(root.getSubjectX500Principal()))
      throw new SecurityException("Invalid manufacturer chain");
    boolean[] usage = device.getKeyUsage();
    if (usage == null || !usage[0]) throw new SecurityException("Device cannot sign");
    boolean[] rootUsage = root.getKeyUsage();
    if (rootUsage == null || rootUsage.length <= 5 || !rootUsage[5]) throw new SecurityException("Root cannot issue certificates");
    root.verify(root.getPublicKey()); device.verify(root.getPublicKey());
    AlgorithmParameters curve = AlgorithmParameters.getInstance("EC");
    curve.init(new ECGenParameterSpec("secp256r1"));
    ECParameterSpec expectedCurve = curve.getParameterSpec(ECParameterSpec.class);
    if (!(device.getPublicKey() instanceof ECPublicKey))
      throw new SecurityException("Unsupported device key");
    ECParameterSpec actualCurve = ((ECPublicKey) device.getPublicKey()).getParams();
    if (!actualCurve.getCurve().equals(expectedCurve.getCurve()) ||
        !actualCurve.getGenerator().equals(expectedCurve.getGenerator()) ||
        !actualCurve.getOrder().equals(expectedCurve.getOrder()) ||
        actualCurve.getCofactor() != expectedCurve.getCofactor()) throw new SecurityException("Unsupported device curve");
    String expectedName = "euphoria-" + new String(deviceId, StandardCharsets.US_ASCII) + ".local";
    boolean named = false;
    java.util.Collection<java.util.List<?>> names = device.getSubjectAlternativeNames();
    if (names != null) for (java.util.List<?> name : names) {
      if (name.size() >= 2 && Integer.valueOf(2).equals(name.get(0)) && expectedName.equals(name.get(1))) named = true;
    }
    if (!named) throw new SecurityException("Device identity mismatch");
    Signature verifier = Signature.getInstance("SHA256withECDSA");
    verifier.initVerify(device.getPublicKey());
    verifier.update(transcript(deviceId, phoneNonce, lampNonce, phoneEphemeral, lampEphemeral));
    if (!verifier.verify(signature)) throw new SecurityException("Device transcript signature rejected");
    return device.getPublicKey();
  }

  private static boolean allZero(byte[] value) {
    int sum = 0; for (byte b : value) sum |= b; return sum == 0;
  }
  static byte[] transcript(byte[] id, byte[] phoneNonce, byte[] lampNonce, byte[] phoneKey, byte[] lampKey) {
    ByteBuffer data = ByteBuffer.allocate(DOMAIN.length + id.length + phoneNonce.length + lampNonce.length + phoneKey.length + lampKey.length);
    return data.put(DOMAIN).put(id).put(phoneNonce).put(lampNonce).put(phoneKey).put(lampKey).array();
  }
}
