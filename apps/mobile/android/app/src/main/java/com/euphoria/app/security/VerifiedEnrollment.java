package com.euphoria.app.security;

/** Capability produced only by a successfully verified factory-identity handshake. */
public final class VerifiedEnrollment implements AutoCloseable {
  private final EnrollmentChannel channel;
  private final String hostname;
  VerifiedEnrollment(EnrollmentChannel channel,String hostname) {
    if(channel==null || hostname==null || !hostname.matches("euphoria-[0-9a-f]{12}\\.local"))
      throw new IllegalArgumentException("Invalid verified identity");
    this.channel=channel;this.hostname=hostname;
  }
  public byte[] seal(byte[] message) throws Exception { return channel.seal(message); }
  public byte[] open(byte[] frame) throws Exception { return channel.open(frame); }
  String hostname() { return hostname; }
  @Override public void close() { channel.close(); }
}
