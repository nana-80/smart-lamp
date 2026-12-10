package com.euphoria.app.security;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
public final class EnrollmentChannelTest {
  interface Attempt { void run() throws Exception; }
  private static void reject(Attempt attempt) throws Exception {
    try { attempt.run(); } catch (SecurityException | javax.crypto.AEADBadTagException expected) { return; }
    throw new AssertionError("Invalid message accepted");
  }
  public static void main(String[] ignored) throws Exception {
    byte[] secret=new byte[32], transcript=new byte[162];
    Arrays.fill(secret,(byte)42); Arrays.fill(transcript,(byte)21);
    try(EnrollmentChannel phone=EnrollmentChannel.create(secret,transcript,true);
        EnrollmentChannel lamp=EnrollmentChannel.create(secret,transcript,false)) {
      byte[] input="test network settings".getBytes(StandardCharsets.UTF_8);
      byte[] frame=phone.seal(input); byte[] tampered=frame.clone(); tampered[tampered.length-1]^=1;
      reject(() -> lamp.open(tampered));
      if(!Arrays.equals(input,lamp.open(frame))) throw new AssertionError("Roundtrip failed");
      reject(() -> lamp.open(frame));
      byte[] reply=lamp.seal("ok".getBytes(StandardCharsets.UTF_8));
      if(!Arrays.equals("ok".getBytes(StandardCharsets.UTF_8),phone.open(reply))) throw new AssertionError("Reply failed");
      byte[] reflected=phone.seal(input); reject(() -> phone.open(reflected)); lamp.open(reflected);
      byte[] first=phone.seal(input); byte[] second=phone.seal(input);
      reject(() -> lamp.open(second)); lamp.open(first); lamp.open(second);
    }
    System.out.println("PASS: bidirectional AEAD, tamper, replay, reflection and ordering");
  }
}
