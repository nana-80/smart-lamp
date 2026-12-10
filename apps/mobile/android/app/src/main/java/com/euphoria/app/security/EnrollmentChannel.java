package com.euphoria.app.security;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/** Direction-separated authenticated frames; the caller must verify the signed transcript first. */
public final class EnrollmentChannel implements AutoCloseable {
  private final byte[] sendKey, receiveKey, transcriptHash;
  private final byte sendDirection, receiveDirection;
  private long sendSequence, receiveSequence;
  private boolean closed;
  private EnrollmentChannel(byte[] sendKey, byte[] receiveKey, byte[] transcriptHash, boolean phone) {
    this.sendKey=sendKey; this.receiveKey=receiveKey; this.transcriptHash=transcriptHash;
    sendDirection=(byte)(phone ? 1 : 2); receiveDirection=(byte)(phone ? 2 : 1);
  }
  public static EnrollmentChannel create(byte[] sharedSecret, byte[] signedTranscript, boolean phone) throws Exception {
    if(sharedSecret==null || sharedSecret.length!=32 || signedTranscript==null || signedTranscript.length!=162)
      throw new SecurityException("Invalid session material");
    int nonzero=0; for(byte b:sharedSecret) nonzero|=b;
    if(nonzero==0) throw new SecurityException("Invalid shared secret");
    byte[] hash=MessageDigest.getInstance("SHA-256").digest(signedTranscript);
    byte[] prk=hmac(hash,sharedSecret);
    byte[] phoneKey=expand(prk,"euphoria-v2-phone-to-lamp");
    byte[] lampKey=expand(prk,"euphoria-v2-lamp-to-phone");
    Arrays.fill(prk,(byte)0);
    return new EnrollmentChannel(phone ? phoneKey : lampKey, phone ? lampKey : phoneKey,hash,phone);
  }
  private static byte[] hmac(byte[] key,byte[] input) throws Exception {
    Mac mac=Mac.getInstance("HmacSHA256"); mac.init(new SecretKeySpec(key,"HmacSHA256")); return mac.doFinal(input);
  }
  private static byte[] expand(byte[] prk,String label) throws Exception {
    byte[] info=label.getBytes(StandardCharsets.US_ASCII);
    byte[] input=Arrays.copyOf(info,info.length+1); input[info.length]=1;
    return hmac(prk,input);
  }
  private byte[] aad(byte direction,long sequence) {
    return ByteBuffer.allocate(41).put(transcriptHash).put(direction).putLong(sequence).array();
  }
  private static byte[] nonce(byte direction,long sequence) {
    return ByteBuffer.allocate(12).putInt(direction).putLong(sequence).array();
  }
  public synchronized byte[] seal(byte[] plaintext) throws Exception {
    ensureOpen();
    if(plaintext==null || plaintext.length>4096 || sendSequence==Long.MAX_VALUE) throw new SecurityException("Invalid message");
    long current=sendSequence++;
    Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
    cipher.init(Cipher.ENCRYPT_MODE,new SecretKeySpec(sendKey,"AES"),new GCMParameterSpec(128,nonce(sendDirection,current)));
    cipher.updateAAD(aad(sendDirection,current)); byte[] ciphertext=cipher.doFinal(plaintext);
    return ByteBuffer.allocate(8+ciphertext.length).putLong(current).put(ciphertext).array();
  }
  public synchronized byte[] open(byte[] frame) throws Exception {
    ensureOpen();
    if(frame==null || frame.length<24 || frame.length>4120 || receiveSequence==Long.MAX_VALUE)
      throw new SecurityException("Invalid frame");
    ByteBuffer data=ByteBuffer.wrap(frame); long sequence=data.getLong();
    if(sequence!=receiveSequence) throw new SecurityException("Repeated or out-of-order frame");
    Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
    cipher.init(Cipher.DECRYPT_MODE,new SecretKeySpec(receiveKey,"AES"),new GCMParameterSpec(128,nonce(receiveDirection,sequence)));
    cipher.updateAAD(aad(receiveDirection,sequence));
    byte[] plaintext=cipher.doFinal(frame,8,frame.length-8); receiveSequence++;
    return plaintext;
  }
  private void ensureOpen() { if(closed) throw new IllegalStateException("Session closed"); }
  @Override public synchronized void close() {
    closed=true; Arrays.fill(sendKey,(byte)0); Arrays.fill(receiveKey,(byte)0); Arrays.fill(transcriptHash,(byte)0);
  }
}
