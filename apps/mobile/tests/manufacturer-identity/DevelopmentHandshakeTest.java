package com.euphoria.app.security;
import com.espressif.provisioning.security.EnrollmentX25519;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.security.KeyFactory;
import java.security.PrivateKey;
import java.security.Signature;
import java.security.spec.PKCS8EncodedKeySpec;
import java.util.Arrays;
public final class DevelopmentHandshakeTest {
  public static void main(String[] args) throws Exception {
    byte[] cert=Files.readAllBytes(Paths.get(args[0],"selfsigned.der"));
    byte[] id="0123456789ab".getBytes("US-ASCII");
    PrivateKey key=KeyFactory.getInstance("EC").generatePrivate(new PKCS8EncodedKeySpec(Files.readAllBytes(Paths.get(args[0],"device-test-key.der"))));
    byte[] nonce=new byte[32]; Arrays.fill(nonce,(byte)9);
    byte[] lampPrivate=EnrollmentX25519.generatePrivateKey(), lampPublic=EnrollmentX25519.publicFromPrivate(lampPrivate);
    try(CodeFreeHandshake phone=CodeFreeHandshake.trustOnFirstUse(id)) {
      byte[] transcript=ManufacturerIdentityVerifier.transcript(id,phone.phoneNonce(),nonce,phone.phonePublicKey(),lampPublic);
      Signature signer=Signature.getInstance("SHA256withECDSA"); signer.initSign(key); signer.update(transcript);
      byte[] signature=signer.sign();
      ManufacturerIdentityVerifier.verifyTrustOnFirstUse(cert,id,phone.phoneNonce(),nonce,phone.phonePublicKey(),lampPublic,signature);
      byte[] wrong=signature.clone(); wrong[wrong.length-1]^=1;
      try { ManufacturerIdentityVerifier.verifyTrustOnFirstUse(cert,id,phone.phoneNonce(),nonce,phone.phonePublicKey(),lampPublic,wrong); throw new AssertionError("Bad signature accepted"); }
      catch (java.security.GeneralSecurityException | SecurityException expected) {}
      byte[] shared=EnrollmentX25519.sharedSecret(lampPrivate,phone.phonePublicKey());
      try(EnrollmentChannel lamp=EnrollmentChannel.create(shared,transcript,false); VerifiedEnrollment app=phone.accept(cert,nonce,lampPublic,signature)) {
        byte[] msg="wifi test".getBytes("UTF-8");
        if(!Arrays.equals(msg,lamp.open(app.seal(msg)))) throw new AssertionError("encrypted channel mismatch");
      }
    }
    System.out.println("PASS: self-signed development identity and encrypted handshake");
  }
}
