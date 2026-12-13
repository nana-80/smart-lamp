package com.euphoria.app.security;

import com.espressif.provisioning.security.EnrollmentX25519;
import java.security.SecureRandom;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

/**
 * One-time handshake. The active pairing flow trusts the presented device key
 * on first use; manufacturer-root verification remains available for future use.
 */
public final class CodeFreeHandshake implements AutoCloseable {
  private final byte[] privateKey, publicKey, nonce, deviceId, root, rootPin;
  private boolean consumed;
  private final boolean trustOnFirstUse;
  public CodeFreeHandshake(byte[] trustedRoot,byte[] trustedRootPin,byte[] expectedDeviceId) throws Exception {
    if(trustedRoot==null || trustedRootPin==null || trustedRootPin.length!=32 ||
       expectedDeviceId==null || expectedDeviceId.length!=12) throw new SecurityException("Missing trusted device configuration");
    trustOnFirstUse=false; root=trustedRoot.clone(); rootPin=trustedRootPin.clone(); deviceId=expectedDeviceId.clone();
    privateKey=EnrollmentX25519.generatePrivateKey(); publicKey=EnrollmentX25519.publicFromPrivate(privateKey);
    nonce=new byte[32]; new SecureRandom().nextBytes(nonce);
  }
  private CodeFreeHandshake(byte[] expectedDeviceId) throws Exception {
    if(expectedDeviceId==null || expectedDeviceId.length!=12) throw new SecurityException("Invalid device identity");
    trustOnFirstUse=true; root=null; rootPin=null; deviceId=expectedDeviceId.clone();
    privateKey=EnrollmentX25519.generatePrivateKey(); publicKey=EnrollmentX25519.publicFromPrivate(privateKey);
    nonce=new byte[32]; new SecureRandom().nextBytes(nonce);
  }
  public static CodeFreeHandshake trustOnFirstUse(byte[] expectedDeviceId) throws Exception { return new CodeFreeHandshake(expectedDeviceId); }
  public byte[] phonePublicKey() { return publicKey.clone(); }
  public byte[] phoneNonce() { return nonce.clone(); }
  public synchronized VerifiedEnrollment accept(byte[] deviceCertificate,byte[] deviceNonce,byte[] devicePublicKey,byte[] signature) throws Exception {
    if(consumed) throw new SecurityException("Handshake already consumed");
    consumed=true;
    byte[] shared=null;
    try {
      if(trustOnFirstUse) ManufacturerIdentityVerifier.verifyTrustOnFirstUse(deviceCertificate,deviceId,nonce,deviceNonce,publicKey,devicePublicKey,signature);
      else ManufacturerIdentityVerifier.verify(root,rootPin,deviceCertificate,deviceId,nonce,deviceNonce,publicKey,devicePublicKey,signature);
      shared=EnrollmentX25519.sharedSecret(privateKey,devicePublicKey);
      byte[] transcript=ManufacturerIdentityVerifier.transcript(deviceId,nonce,deviceNonce,publicKey,devicePublicKey);
      EnrollmentChannel channel=EnrollmentChannel.create(shared,transcript,true);
      return new VerifiedEnrollment(channel,"euphoria-"+new String(deviceId,StandardCharsets.US_ASCII)+".local");
    } finally {
      if(shared!=null)Arrays.fill(shared,(byte)0);
      Arrays.fill(privateKey,(byte)0);
    }
  }
  @Override public synchronized void close() {
    consumed=true; Arrays.fill(privateKey,(byte)0); Arrays.fill(nonce,(byte)0);
  }
}
