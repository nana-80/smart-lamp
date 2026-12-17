package com.euphoria.app.security;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import javax.net.ssl.HttpsURLConnection;

/** HTTPS transport for an already enrolled device. Enrollment must authenticate
 * the certificate, hostname and token before constructing this object. */
public final class VerifiedDeviceHttp {
  private static final int MAX_BODY = 16384;
  private final PinnedDeviceTls tls;
  private final URL origin;
  private final String token;

  public static final class Response {
    public final int status;
    public final String body;
    private Response(int status, String body) { this.status = status; this.body = body; }
  }

  public VerifiedDeviceHttp(PinnedDeviceTls tls, URL origin, String token) {
    if (tls == null || origin == null || !"https".equalsIgnoreCase(origin.getProtocol()) ||
        origin.getHost().isEmpty() || origin.getUserInfo() != null || origin.getQuery() != null ||
        origin.getRef() != null || !(origin.getPath().isEmpty() || origin.getPath().equals("/")) ||
        token == null || !token.matches("[0-9a-f]{64}")) throw new IllegalArgumentException("Invalid enrolled device");
    this.tls = tls; this.origin = origin; this.token = token;
  }

  /** Fixed API routes prevent redirects or caller-provided URLs from receiving the token. */
  public Response request(String method, String path, String commandId, String json) throws Exception {
    if (method == null || path == null || !path.matches("/v1/(state|device(/(settings|wifi(/confirm)?|restart|factory-reset))?|scenes(/[A-Za-z0-9_-]{1,64}(/apply)?)?|schedules/[A-Za-z0-9_-]{1,64})") ||
        !(method.equals("GET") || method.equals("PATCH") || method.equals("POST") || method.equals("PUT") || method.equals("DELETE")))
      throw new IllegalArgumentException("Invalid device request");
    boolean read = method.equals("GET");
    if (read ? commandId != null || json != null : commandId == null ||
        !commandId.matches("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"))
      throw new IllegalArgumentException("Invalid command ID or body");
    byte[] body = json == null ? null : json.getBytes(StandardCharsets.UTF_8);
    if (body != null && body.length > 512) throw new IllegalArgumentException("Request body too large");
    URL target = new URL(origin.getProtocol(), origin.getHost(), origin.getPort(), path);
    HttpsURLConnection connection = tls.open(target);
    boolean complete = false;
    try {
      connection.setRequestMethod(method);
      connection.setRequestProperty("Authorization", "Bearer " + token);
      connection.setRequestProperty("Accept", "application/json");
      if (!read) connection.setRequestProperty("X-Command-Id", commandId);
      if (body != null) {
        connection.setRequestProperty("Content-Type", "application/json");
        connection.setDoOutput(true);
        connection.setFixedLengthStreamingMode(body.length);
        try (java.io.OutputStream out = connection.getOutputStream()) { out.write(body); }
      }
      int status = connection.getResponseCode();
      if (status >= 300 && status < 400) throw new SecurityException("Device redirects are forbidden");
      InputStream input = status >= 400 ? connection.getErrorStream() : connection.getInputStream();
      if (input == null) { complete = true; return new Response(status, ""); }
      try (InputStream in = input; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
        byte[] buffer = new byte[1024]; int count;
        while ((count = in.read(buffer)) != -1) {
          if (out.size() + count > MAX_BODY) throw new java.io.IOException("Device response too large");
          out.write(buffer, 0, count);
        }
        complete = true;
        return new Response(status, new String(out.toByteArray(), StandardCharsets.UTF_8));
      }
    } finally { if (!complete) connection.disconnect(); }
  }
}
