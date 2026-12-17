package com.euphoria.app.security;

import android.util.Log;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.modules.core.DeviceEventManagerModule;
import java.net.URL;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;
import okio.ByteString;

/** Verified per-device transport. Each subscription owns its own stream ID. */
public final class EuphoriaSecureControlModule extends ReactContextBaseJavaModule {
  private final ReactApplicationContext context;
  private final ExecutorService executor=Executors.newFixedThreadPool(8);
  private final Map<String,Stream> streams=new ConcurrentHashMap<>();
  private final Map<String,VerifiedDeviceHttp> clients=new ConcurrentHashMap<>();
  private volatile boolean invalidated=false;
  private static final class Stream {
    final String host, id;
    final Promise openPromise;
    final AtomicBoolean settled=new AtomicBoolean(false);
    volatile WebSocket socket;
    Stream(String host,String id,Promise promise) { this.host=host;this.id=id;this.openPromise=promise; }
    void resolve() { if(settled.compareAndSet(false,true)) openPromise.resolve(null); }
    void reject(String code,String message) { if(settled.compareAndSet(false,true)) openPromise.reject(code,message); }
    void closeSocket() { WebSocket ws=socket; if(ws!=null && !ws.close(1000,"Client closing")) ws.cancel(); }
  }
  public EuphoriaSecureControlModule(ReactApplicationContext context) { super(context); this.context=context; }
  @Override public String getName() { return "EuphoriaSecureControl"; }
  @ReactMethod public void newCommandId(Promise promise) { promise.resolve(java.util.UUID.randomUUID().toString()); }
  @ReactMethod public void getBuildVersion(Promise promise) {
    promise.resolve(Integer.toString(com.euphoria.app.BuildConfig.VERSION_CODE));
  }
  private URL origin(String host) throws Exception { return new URL("https",host,8443,"/"); }
  private void event(Stream stream,String kind,String payload) {
    if(!context.hasActiveReactInstance() || streams.get(stream.id)!=stream) return;
    WritableMap data=Arguments.createMap(); data.putString("host",stream.host); data.putString("streamId",stream.id); data.putString("kind",kind);
    if(payload!=null) data.putString("payload",payload);
    context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class).emit("EuphoriaDeviceStream",data);
  }
  @ReactMethod public void request(String host,String method,String path,String commandId,String body,Promise promise) {
    executor.execute(() -> { try {
      VerifiedDeviceHttp client=clients.get(host);
      if (client==null) {
        DeviceVault.Identity identity=new DeviceVault(context).load(host);
        VerifiedDeviceHttp candidate=new VerifiedDeviceHttp(identity.tls(),origin(identity.hostname),identity.token);
        VerifiedDeviceHttp existing=clients.putIfAbsent(host,candidate);
        client=existing==null ? candidate : existing;
      }
      VerifiedDeviceHttp.Response result=client.request(method,path,commandId,body);
      WritableMap response=Arguments.createMap(); response.putInt("status",result.status); response.putString("body",result.body); promise.resolve(response);
    } catch(Exception error) { promise.reject("secure_request_failed","Unable to verify or contact the light"); } });
  }
  @ReactMethod public void forgetDevice(String host,Promise promise) {
    executor.execute(()->{
      try {
        for (Stream stream:streams.values()) {
          if (stream.host.equals(host) && streams.remove(stream.id,stream)) {
            stream.reject("cancelled","Device was removed");
            stream.closeSocket();
          }
        }
        clients.remove(host);
        new DeviceVault(context).remove(host);
        promise.resolve(null);
      } catch(Exception error) { promise.reject("forget_failed","Could not remove the local device credentials"); }
    });
  }
  @ReactMethod public void openStream(String host,String id,Promise promise) {
    if(invalidated || id==null || !id.matches("[0-9a-fA-F-]{36}")) { promise.reject("invalid_stream","Invalid stream request"); return; }
    Stream stream=new Stream(host,id,promise);
    if(streams.putIfAbsent(id,stream)!=null) { promise.reject("duplicate_stream","Stream already exists"); return; }
    executor.execute(() -> { try {
      if(streams.get(id)!=stream || invalidated) { stream.reject("cancelled","Stream was cancelled"); return; }
      DeviceVault.Identity identity=new DeviceVault(context).load(host); PinnedDeviceTls tls=identity.tls();
      OkHttpClient client=new OkHttpClient.Builder().sslSocketFactory(tls.sslContext().getSocketFactory(),tls.trustManager())
          .followRedirects(false).followSslRedirects(false).connectTimeout(10,TimeUnit.SECONDS).readTimeout(0,TimeUnit.SECONDS).build();
      Request request=new Request.Builder().url(new URL(origin(identity.hostname),"/v1/stream")).header("Authorization","Bearer "+identity.token).build();
      WebSocket socket=client.newWebSocket(request,new WebSocketListener() {
        private boolean current() { return streams.get(id)==stream && !invalidated; }
        @Override public void onOpen(WebSocket ws,Response response) {
          if(!current()){ws.cancel();return;} Log.i("EuphoriaConnection","stream="+id+" event=open"); stream.resolve(); event(stream,"open",null);
        }
        @Override public void onMessage(WebSocket ws,String text) {
          if(!current())return;
          if(text.length()>16384){event(stream,"error",null);ws.cancel();}
          else event(stream,"message",text);
        }
        @Override public void onMessage(WebSocket ws,ByteString bytes) { if(current()){event(stream,"error",null);ws.cancel();} }
        @Override public void onClosing(WebSocket ws,int code,String reason) { ws.close(code,null); }
        @Override public void onClosed(WebSocket ws,int code,String reason) {
          if(current()){Log.i("EuphoriaConnection","stream="+id+" event=closed code="+code);event(stream,"closed",null);streams.remove(id,stream);stream.reject("stream_closed","Light stream closed");}
        }
        @Override public void onFailure(WebSocket ws,Throwable error,Response response) {
          if(current()){Log.w("EuphoriaConnection","stream="+id+" event=failure type="+error.getClass().getSimpleName());event(stream,"error",null);streams.remove(id,stream);stream.reject("secure_stream_failed","Unable to open the verified light stream");}
        }
      });
      stream.socket=socket;
      if(streams.get(id)!=stream || invalidated) socket.cancel();
    } catch(Exception error) {
      streams.remove(id,stream); stream.reject("secure_stream_failed","Unable to open the verified light stream");
    } });
  }
  @ReactMethod public void closeStream(String id,Promise promise) {
    Stream stream=id==null ? null : streams.remove(id);
    if(stream!=null) { Log.i("EuphoriaConnection","stream="+id+" event=local_close"); stream.reject("cancelled","Stream was cancelled"); stream.closeSocket(); }
    promise.resolve(null);
  }
  @ReactMethod public void addListener(String name) {}
  @ReactMethod public void removeListeners(double count) {}
  @Override public void invalidate() {
    invalidated=true;
    for(Stream stream:streams.values()) { stream.reject("cancelled","Stream was cancelled"); stream.closeSocket(); }
    streams.clear(); clients.clear(); executor.shutdownNow(); super.invalidate();
  }
}
