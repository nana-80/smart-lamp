package com.euphoria.app.security;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.security.MessageDigest;
import java.util.Arrays;

public class ManufacturerVerifierTest {
  public static void main(String[] args) throws Exception {
    byte[] root=Files.readAllBytes(Paths.get(args[0],"root.der"));
    byte[] device=Files.readAllBytes(Paths.get(args[0],"device.der"));
    byte[] signature=Files.readAllBytes(Paths.get(args[0],"signature.der"));
    byte[] pin=MessageDigest.getInstance("SHA-256").digest(root);
    byte[] id="0123456789ab".getBytes("US-ASCII"), n1=new byte[32], n2=new byte[32], k1=new byte[32], k2=new byte[32];
    Arrays.fill(n1,(byte)1); Arrays.fill(n2,(byte)2); Arrays.fill(k1,(byte)3); Arrays.fill(k2,(byte)4);
    ManufacturerIdentityVerifier.verify(root,pin,device,id,n1,n2,k1,k2,signature);
    n1[0]^=1; boolean rejected=false;
    try { ManufacturerIdentityVerifier.verify(root,pin,device,id,n1,n2,k1,k2,signature); } catch (SecurityException expected) { rejected=true; }
    if(!rejected) throw new AssertionError("modified challenge accepted"); n1[0]^=1;
    pin[0]^=1; rejected=false;
    try { ManufacturerIdentityVerifier.verify(root,pin,device,id,n1,n2,k1,k2,signature); } catch (SecurityException expected) { rejected=true; }
    if(!rejected) throw new AssertionError("untrusted root accepted"); pin[0]^=1;
    rejected=false;
    try { ManufacturerIdentityVerifier.verify(root,pin,device,id,n1,n1,k1,k2,signature); } catch (SecurityException expected) { rejected=true; }
    if(!rejected) throw new AssertionError("reflected nonce accepted");
    System.out.println("PASS: valid identity, tampered challenge, wrong root and reflected nonce");
  }
}
