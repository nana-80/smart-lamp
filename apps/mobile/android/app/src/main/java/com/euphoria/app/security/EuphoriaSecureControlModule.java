package com.euphoria.app.security;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.modules.core.DeviceEventManagerModule;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;
import okio.ByteString;

/** Native transport. Secrets remain inside the native vault, never in JS. */
public final class EuphoriaSecureControlModule extends ReactContextBaseJavaModule {
  private final ReactApplicationContext context;
  private final ExecutorService executor=Executors.newSingleThreadExecutor();
  private WebSocket stream;
  private long streamGeneration;
  public EuphoriaSecureControlModule(ReactApplicationContext context) { super(context); this.context=context; }
  @Override public String getName() { return "EuphoriaSecureControl"; }
  @ReactMethod public void newCommandId(Promise promise) { promise.resolve(java.util.UUID.randomUUID().toString()); }
  private URL origin(String host) throws Exception { return new URL("https",host,8443,"/"); }
  private void event(String host,String kind,String payload) {
    if(!context.hasActiveReactInstance()) return;
    WritableMap data=Arguments.createMap(); data.putString("host",host); data.putString("kind",kind); if(payload!=null) data.putString("payload",payload);
    context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class).emit("EuphoriaDeviceStream",data);
  }
  @ReactMethod public void request(String host,String method,String path,String commandId,String body,Promise promise) {
    executor.execute(() -> { try {
      DeviceVault.Identity identity=new DeviceVault(context).load(host);
      VerifiedDeviceHttp.Response result=new VerifiedDeviceHttp(identity.tls(),origin(identity.hostname),identity.token).request(method,path,commandId,body);
      WritableMap response=Arguments.createMap(); response.putInt("status",result.status); response.putString("body",result.body); promise.resolve(response);
    } catch(Exception error) { promise.reject("secure_request_failed","Unable to verify or contact the light"); } });
  }
  @ReactMethod public void openStream(String host,Promise promise) {
    executor.execute(() -> { try {
      DeviceVault.Identity identity=new DeviceVault(context).load(host); PinnedDeviceTls tls=identity.tls();
      OkHttpClient client=new OkHttpClient.Builder().sslSocketFactory(tls.sslContext().getSocketFactory(),tls.trustManager())
          .followRedirects(false).followSslRedirects(false).connectTimeout(10,TimeUnit.SECONDS).readTimeout(0,TimeUnit.SECONDS).build();
      Request request=new Request.Builder().url(new URL(origin(host),"/v1/stream")).header("Authorization","Bearer "+identity.token).build();
      synchronized(this) { final long generation=++streamGeneration; if(stream!=null) stream.cancel(); stream=client.newWebSocket(request,new WebSocketListener() {
        private boolean current() { synchronized(EuphoriaSecureControlModule.this) {return generation==streamGeneration;} }
        @Override public void onOpen(WebSocket socket,Response response) { if(current()) event(host,"open",null); }
        @Override public void onMessage(WebSocket socket,String text) { if(!current()) return; if(text.length()>16384) { socket.cancel(); event(host,"error",null); } else event(host,"message",text); }
        @Override public void onMessage(WebSocket socket,ByteString bytes) { if(current()) { socket.cancel(); event(host,"error",null); } }
        @Override public void onClosed(WebSocket socket,int code,String reason) { if(current()) event(host,"closed",null); }
        @Override public void onFailure(WebSocket socket,Throwable error,Response response) { if(current()) event(host,"error",null); }
      }); }
      promise.resolve(null);
    } catch(Exception error) { promise.reject("secure_stream_failed","Unable to open the verified light stream"); } });
  }
  @ReactMethod public void closeStream(Promise promise) { synchronized(this) { ++streamGeneration; if(stream!=null) stream.cancel(); stream=null; } promise.resolve(null); }
  @ReactMethod public void addListener(String name) {}
  @ReactMethod public void removeListeners(double count) {}
  @Override public void invalidate() { synchronized(this) { if(stream!=null) stream.cancel(); stream=null; } executor.shutdownNow(); super.invalidate(); }
}
