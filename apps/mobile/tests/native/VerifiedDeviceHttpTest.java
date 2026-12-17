import com.euphoria.app.security.PinnedDeviceTls;
import com.euphoria.app.security.VerifiedDeviceHttp;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.security.*;
import javax.net.ssl.*;

public final class VerifiedDeviceHttpTest {
  private static final String TOKEN = "0123456789abcdef".repeat(4); // gitleaks:allow -- deterministic test fixture, never used on a device
  private static void require(boolean value, String message) { if (!value) throw new AssertionError(message); System.out.println("PASS " + message); }
  private static void reject(Checked action, String message) throws Exception { boolean failed=false; try { action.run(); } catch (Exception expected) { failed=true; } require(failed,message); }
  private interface Checked { void run() throws Exception; }
  private static final class Server implements AutoCloseable {
    final SSLServerSocket socket; final Thread thread; volatile String request = "";
    Server(KeyStore identity, String response) throws Exception {
      KeyManagerFactory keys=KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm()); keys.init(identity,"test-only".toCharArray());
      SSLContext context=SSLContext.getInstance("TLS"); context.init(keys.getKeyManagers(),null,null);
      socket=(SSLServerSocket)context.getServerSocketFactory().createServerSocket(0);
      thread=new Thread(() -> { try (SSLSocket peer=(SSLSocket)socket.accept()) {
        peer.setSoTimeout(5000); BufferedReader in=new BufferedReader(new InputStreamReader(peer.getInputStream(),StandardCharsets.US_ASCII));
        StringBuilder b=new StringBuilder(); String line; while((line=in.readLine())!=null && !line.isEmpty()) b.append(line).append('\n'); request=b.toString();
        peer.getOutputStream().write(response.getBytes(StandardCharsets.US_ASCII)); peer.getOutputStream().flush();
      } catch(Exception ignored) {} }); thread.start();
    }
    URL origin(String host) throws Exception { return new URL("https://"+host+":"+socket.getLocalPort()+"/"); }
    public void close() throws Exception { socket.close(); thread.join(6000); }
  }
  public static void main(String[] args) throws Exception {
    KeyStore store=KeyStore.getInstance("PKCS12"); try(InputStream in=Files.newInputStream(Path.of(args[0]))) { store.load(in,"test-only".toCharArray()); }
    byte[] der=store.getCertificate("lamp").getEncoded(); PinnedDeviceTls tls=PinnedDeviceTls.fromEnrolledCertificate(der,MessageDigest.getInstance("SHA-256").digest(der));
    KeyManagerFactory keepAliveKeys=KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm());
    keepAliveKeys.init(store,"test-only".toCharArray());
    SSLContext keepAliveContext=SSLContext.getInstance("TLS");
    keepAliveContext.init(keepAliveKeys.getKeyManagers(),null,null);
    try(SSLServerSocket listener=(SSLServerSocket)keepAliveContext.getServerSocketFactory().createServerSocket(0)) {
      listener.setSoTimeout(8000);
      java.util.concurrent.atomic.AtomicInteger requests=new java.util.concurrent.atomic.AtomicInteger();
      Thread server=new Thread(() -> {
        try(SSLSocket peer=(SSLSocket)listener.accept()) {
          peer.setSoTimeout(7000);
          BufferedReader input=new BufferedReader(new InputStreamReader(peer.getInputStream(),StandardCharsets.US_ASCII));
          for(int i=0;i<2;i++) {
            String line=input.readLine(); if(line==null) return;
            while((line=input.readLine())!=null && !line.isEmpty()) {}
            requests.incrementAndGet();
            peer.getOutputStream().write("HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nOK".getBytes(StandardCharsets.US_ASCII));
            peer.getOutputStream().flush();
          }
        } catch(Exception ignored) {}
      });
      server.start();
      try {
        VerifiedDeviceHttp client=new VerifiedDeviceHttp(tls,new URL("https://localhost:"+listener.getLocalPort()+"/"),TOKEN);
        require(client.request("GET","/v1/state",null,null).status==200,"first pooled request succeeds");
        require(client.request("GET","/v1/state",null,null).status==200,"second pooled request succeeds");
        server.join(8000);
        require(requests.get()==2,"two verified requests reuse the same TLS connection");
      } finally { listener.close(); server.join(8000); }
    }
    try(Server server=new Server(store,"HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nOK")) {
      VerifiedDeviceHttp client=new VerifiedDeviceHttp(tls,server.origin("localhost"),TOKEN);
      VerifiedDeviceHttp.Response result=client.request("GET","/v1/state",null,null);
      require(result.status==200 && result.body.equals("OK"),"verified device response");
      require(server.request.toLowerCase().contains("authorization: bearer "+TOKEN),"bearer sent over verified TLS");
      reject(() -> client.request("GET","//attacker/v1/state",null,null),"reject foreign route");
      reject(() -> client.request("POST","/v1/scenes","bad", "{}"),"reject malformed command ID");
    }
    try(Server server=new Server(store,"HTTP/1.1 202 Accepted\r\nContent-Length: 2\r\nConnection: close\r\n\r\nOK")) {
      VerifiedDeviceHttp client=new VerifiedDeviceHttp(tls,server.origin("localhost"),TOKEN);
      String commandId="550e8400-e29b-41d4-a716-446655440000";
      VerifiedDeviceHttp.Response result=client.request("POST","/v1/device/restart",commandId,null);
      require(result.status==202 && server.request.startsWith("POST /v1/device/restart "), "management route uses the pinned HTTPS transport");
      require(server.request.toLowerCase().contains("x-command-id: "+commandId), "management sends command ID");
    }
    try(Server server=new Server(store,"HTTP/1.1 302 Found\r\nLocation: https://attacker.invalid/\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")) {
      VerifiedDeviceHttp client=new VerifiedDeviceHttp(tls,server.origin("localhost"),TOKEN);
      reject(() -> client.request("GET","/v1/state",null,null),"reject redirect");
    }
    try(Server server=new Server(store,"HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n")) {
      VerifiedDeviceHttp client=new VerifiedDeviceHttp(tls,server.origin("127.0.0.1"),TOKEN);
      reject(() -> client.request("GET","/v1/state",null,null),"reject hostname mismatch");
    }
    try(Server server=new Server(store,"HTTP/1.1 204 No Content\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")) {
      VerifiedDeviceHttp client=new VerifiedDeviceHttp(tls,server.origin("localhost"),TOKEN);
      String commandId="550e8400-e29b-41d4-a716-446655440000";
      reject(() -> client.request("DELETE","/v1/schedules/morning",null,null),"reject schedule mutation without command ID");
      reject(() -> client.request("GET","/v1/schedules/../morning",null,null),"reject schedule path traversal");
      require(client.request("DELETE","/v1/schedules/morning",commandId,null).status==204,
        "schedule mutation uses pinned HTTPS");
      require(server.request.toLowerCase().contains("authorization: bearer "+TOKEN),"schedule route sends the device bearer");
    }
    reject(() -> new VerifiedDeviceHttp(tls,new URL("http://localhost/"),TOKEN),"reject plaintext origin");
  }
}
