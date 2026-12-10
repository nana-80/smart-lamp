package com.euphoria.app.security;

import com.espressif.provisioning.security.EnrollmentX25519;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.security.KeyFactory;
import java.security.MessageDigest;
import java.security.PrivateKey;
import java.security.Signature;
import java.security.spec.PKCS8EncodedKeySpec;
import java.util.Arrays;

public final class CodeFreeHandshakeTest {
  public static void main(String[] args) throws Exception {
    byte[] root=Files.readAllBytes(Paths.get(args[0],"root.der"));
    byte[] cert=Files.readAllBytes(Paths.get(args[0],"device.der"));
    byte[] keyBytes=Files.readAllBytes(Paths.get(args[0],"device-test-key.der"));
    PrivateKey signingKey=KeyFactory.getInstance("EC").generatePrivate(new PKCS8EncodedKeySpec(keyBytes));
    byte[] id="0123456789ab".getBytes("US-ASCII");
    byte[] pin=MessageDigest.getInstance("SHA-256").digest(root);
    byte[] lampPrivate=EnrollmentX25519.generatePrivateKey();
    byte[] lampPublic=EnrollmentX25519.publicFromPrivate(lampPrivate);
    byte[] lampNonce=new byte[32];Arrays.fill(lampNonce,(byte)88);
    try(CodeFreeHandshake phone=new CodeFreeHandshake(root,pin,id)) {
      byte[] phonePublic=phone.phonePublicKey(),phoneNonce=phone.phoneNonce();
      byte[] transcript=ManufacturerIdentityVerifier.transcript(id,phoneNonce,lampNonce,phonePublic,lampPublic);
      Signature signer=Signature.getInstance("SHA256withECDSA");signer.initSign(signingKey);signer.update(transcript);
      byte[] signature=signer.sign(),secret=EnrollmentX25519.sharedSecret(lampPrivate,phonePublic);
      try(EnrollmentChannel lamp=EnrollmentChannel.create(secret,transcript,false);
          VerifiedEnrollment app=phone.accept(cert,lampNonce,lampPublic,signature)) {
        byte[] message="authenticated wifi settings".getBytes("UTF-8");
        if(!Arrays.equals(message,lamp.open(app.seal(message)))) throw new AssertionError("handshake channel mismatch");
        try {phone.accept(cert,lampNonce,lampPublic,signature);throw new AssertionError("replay accepted");}
        catch(SecurityException expected) {}
      }
    }
    Arrays.fill(lampPrivate,(byte)0);Arrays.fill(keyBytes,(byte)0);
    System.out.println("PASS: signed identity, X25519 exchange, authenticated frame and handshake replay");
  }
}
