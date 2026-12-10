package com.espressif.provisioning.security;

import com.google.crypto.tink.subtle.X25519;
import java.security.GeneralSecurityException;

/** Narrow wrapper around the existing provisioning library's X25519 dependency. */
public final class EnrollmentX25519 {
  private EnrollmentX25519() {}
  public static byte[] generatePrivateKey() throws GeneralSecurityException { return X25519.generatePrivateKey(); }
  public static byte[] publicFromPrivate(byte[] secret) throws GeneralSecurityException { return X25519.publicFromPrivate(secret); }
  public static byte[] sharedSecret(byte[] secret,byte[] peer) throws GeneralSecurityException { return X25519.computeSharedSecret(secret,peer); }
}
