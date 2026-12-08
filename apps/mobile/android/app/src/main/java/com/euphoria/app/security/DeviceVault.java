package com.euphoria.app.security;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;
import android.util.Base64;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.util.Collection;
import java.util.List;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.json.JSONObject;

/** Authenticated encryption with an Android Keystore key; files are excluded from backup. */
public final class DeviceVault {
  private static final String ALIAS="euphoria-device-vault-v1";
  private final Context context;
  public DeviceVault(Context context) { this.context=context.getApplicationContext(); }
  private static void validateId(String id) { if(id==null || !id.matches("euphoria-[0-9a-f]{12}\\.local")) throw new IllegalArgumentException("Invalid device hostname"); }
  private AtomicFile file(String id) { validateId(id); return new AtomicFile(new File(context.getNoBackupFilesDir(),"lamp-"+id)); }
  private SecretKey key(boolean create) throws Exception {
    KeyStore store=KeyStore.getInstance("AndroidKeyStore"); store.load(null);
    if(!store.containsAlias(ALIAS)) {
      if(!create) throw new SecurityException("Device vault key missing");
      KeyGenerator generator=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
      generator.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
          .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
      generator.generateKey();
    }
    return (SecretKey)store.getKey(ALIAS,null);
  }
  public static final class Identity {
    public final String hostname, token; public final byte[] certificate, pin;
    private Identity(String hostname,String token,byte[] certificate,byte[] pin) { this.hostname=hostname;this.token=token;this.certificate=certificate;this.pin=pin; }
    public PinnedDeviceTls tls() throws Exception { return PinnedDeviceTls.fromEnrolledCertificate(certificate,pin); }
  }
  private Identity parse(String json) throws Exception {
    if(json==null || json.length()>4096) throw new IllegalArgumentException("Invalid enrollment");
    JSONObject record=new JSONObject(json);
    if(record.length()!=5 || record.getInt("version")!=1) throw new SecurityException("Unsupported enrollment");
    String host=record.getString("hostname"), token=record.getString("token"), pem=record.getString("certificate"); validateId(host);
    if(!token.matches("[0-9a-f]{64}") || pem.length()>2048) throw new SecurityException("Invalid enrollment credentials");
    X509Certificate certificate=(X509Certificate)CertificateFactory.getInstance("X.509").generateCertificate(new ByteArrayInputStream(pem.getBytes(StandardCharsets.US_ASCII)));
    certificate.checkValidity(); certificate.verify(certificate.getPublicKey());
    Collection<List<?>> names=certificate.getSubjectAlternativeNames(); boolean matched=false;
    if(names!=null) for(List<?> name:names) if(name.size()>=2 && Integer.valueOf(2).equals(name.get(0)) && host.equalsIgnoreCase(String.valueOf(name.get(1)))) matched=true;
    if(!matched) throw new SecurityException("Certificate hostname mismatch");
    byte[] der=certificate.getEncoded(), pin=MessageDigest.getInstance("SHA-256").digest(der);
    PinnedDeviceTls.fromEnrolledCertificate(der,pin); return new Identity(host,token,der,pin);
  }
  public synchronized Identity enroll(String json,String proof) throws Exception {
    if(proof==null || !proof.matches("[0-9a-f]{64}")) throw new SecurityException("Invalid setup proof");
    JSONObject source=new JSONObject(json); String tag=source.getString("mac");
    if(!tag.matches("[0-9a-f]{64}")) throw new SecurityException("Invalid enrollment authentication");
    String message=source.getString("hostname")+"\n"+source.getString("certificate")+"\n"+source.getString("token");
    Mac mac=Mac.getInstance("HmacSHA256"); mac.init(new SecretKeySpec(proof.getBytes(StandardCharsets.US_ASCII),"HmacSHA256"));
    byte[] expected=mac.doFinal(message.getBytes(StandardCharsets.UTF_8)), supplied=new byte[32];
    for(int i=0;i<32;i++) supplied[i]=(byte)Integer.parseInt(tag.substring(i*2,i*2+2),16);
    if(!MessageDigest.isEqual(expected,supplied)) throw new SecurityException("Enrollment authentication failed");
    Identity next=parse(json); AtomicFile destination=file(next.hostname);
    if(destination.getBaseFile().exists()) {
      Identity old=load(next.hostname);
      if(!MessageDigest.isEqual(old.pin,next.pin) || !MessageDigest.isEqual(old.token.getBytes(StandardCharsets.US_ASCII),next.token.getBytes(StandardCharsets.US_ASCII)))
        throw new SecurityException("Device identity changed; explicit reset required");
      return old;
    }
    Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding"); cipher.init(Cipher.ENCRYPT_MODE,key(true)); cipher.updateAAD(next.hostname.getBytes(StandardCharsets.UTF_8));
    byte[] encrypted=cipher.doFinal(json.getBytes(StandardCharsets.UTF_8)), iv=cipher.getIV();
    if(iv.length!=12) throw new SecurityException("Unexpected vault nonce");
    FileOutputStream out=destination.startWrite();
    try { out.write(iv);out.write(encrypted);destination.finishWrite(out); } catch(Exception e) {destination.failWrite(out);throw e;}
    return next;
  }
  public synchronized Identity load(String id) throws Exception {
    AtomicFile source=file(id); byte[] blob=source.readFully(); if(blob.length<29 || blob.length>8192) throw new SecurityException("Invalid vault record");
    byte[] iv=java.util.Arrays.copyOfRange(blob,0,12); Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
    cipher.init(Cipher.DECRYPT_MODE,key(false),new GCMParameterSpec(128,iv)); cipher.updateAAD(id.getBytes(StandardCharsets.UTF_8));
    Identity identity=parse(new String(cipher.doFinal(blob,12,blob.length-12),StandardCharsets.UTF_8));
    if(!id.equals(identity.hostname)) throw new SecurityException("Device identity mismatch"); return identity;
  }
}
