package com.euphoria.app.provisioning;

import android.annotation.SuppressLint;
import android.bluetooth.*;
import android.bluetooth.le.*;
import android.os.ParcelUuid;
import com.euphoria.app.security.CodeFreeHandshake;
import com.euphoria.app.security.DeviceVault;
import com.euphoria.app.security.VerifiedEnrollment;
import com.euphoria.app.security.VerifiedDeviceHttp;
import java.net.URL;
import com.facebook.react.bridge.*;
import com.facebook.react.modules.core.DeviceEventManagerModule;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.cert.CertificateFactory;
import java.util.*;
import java.util.concurrent.*;
import org.json.JSONArray;
import org.json.JSONObject;

@SuppressLint("MissingPermission")
public final class EuphoriaProvisioningV2 extends ReactContextBaseJavaModule {
  private static final UUID SERVICE=UUID.fromString("e7f10001-7d8b-4f45-9b42-236837c40100");
  private static final UUID CHANNEL=UUID.fromString("e7f10002-7d8b-4f45-9b42-236837c40100");
  private final ExecutorService worker=Executors.newSingleThreadExecutor();
  private final DeviceVault vault;
  private final Map<String,String> discoveries=new HashMap<>();
  private volatile Link link;
  private volatile CountDownLatch scanWait;
  private final java.util.concurrent.atomic.AtomicInteger generation=new java.util.concurrent.atomic.AtomicInteger();
  private VerifiedEnrollment verified;
  EuphoriaProvisioningV2(ReactApplicationContext context) { super(context); vault=new DeviceVault(context); }
  @Override public String getName() { return "EuphoriaProvisioningV2"; }

  private BluetoothAdapter adapter() {
    BluetoothManager manager=getReactApplicationContext().getSystemService(BluetoothManager.class);
    BluetoothAdapter adapter=manager==null?null:manager.getAdapter();
    if(adapter==null || !adapter.isEnabled()) throw new IllegalStateException("Turn on Bluetooth before pairing.");
    return adapter;
  }

  private interface Work { Object execute() throws Exception; }
  private void submit(Promise promise, Work work, boolean resetOnFailure) {
    final int ticket=generation.get();
    worker.execute(()->{
      if(ticket!=generation.get()){promise.reject("setup_cancelled","Setup was cancelled.");return;}
      try {
        Object result=work.execute();
        if(ticket!=generation.get()) promise.reject("setup_cancelled","Setup was cancelled.");
        else promise.resolve(result);
      } catch(Exception error) {
        if(resetOnFailure) closeSession();
        String message=error instanceof SetupError?error.getMessage():"Could not complete secure setup. Hold BOOT and try again.";
        promise.reject("setup_failed",message);
      }
    });
  }
  private static final class SetupError extends Exception { SetupError(String message){super(message);} }

  @ReactMethod public void scan(Promise promise) {
    submit(promise,()->{
      closeSession(); discoveries.clear();
      Map<String,String> found=new ConcurrentHashMap<>();
      BluetoothLeScanner scanner=adapter().getBluetoothLeScanner();
      CountDownLatch wait=new CountDownLatch(1); scanWait=wait;
      java.util.concurrent.atomic.AtomicBoolean failed=new java.util.concurrent.atomic.AtomicBoolean();
      ScanCallback callback=new ScanCallback() {
        @Override public void onScanFailed(int error){failed.set(true);wait.countDown();}
        @Override public void onScanResult(int type,ScanResult result){
          ScanRecord record=result.getScanRecord(); String name=record==null?null:record.getDeviceName();
          if(name!=null && name.matches("Euphoria-[0-9a-f]{12}") && found.size()<32) found.put(result.getDevice().getAddress(),name);
        }
      };
      try {
        scanner.startScan(Collections.singletonList(new ScanFilter.Builder().setServiceUuid(new ParcelUuid(SERVICE)).build()),
          new ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build(),callback);
        wait.await(5,TimeUnit.SECONDS);
      } finally {scanWait=null; scanner.stopScan(callback);}
      if(failed.get()) throw new SetupError("Bluetooth scanning failed. Try again.");
      discoveries.putAll(found);
      WritableArray result=Arguments.createArray();
      for(Map.Entry<String,String> entry:discoveries.entrySet()){
        WritableMap row=Arguments.createMap();row.putString("address",entry.getKey());row.putString("name",entry.getValue());result.pushMap(row);
      }
      return result;
    },true);
  }

  @ReactMethod public void connect(String address,Promise promise) {
    submit(promise,()->{
      String name=discoveries.get(address);
      if(name==null) throw new SetupError("Search for your light again before connecting.");
      closeSession();
      Link connection=new Link(); link=connection;
      connection.gatt=adapter().getRemoteDevice(address).connectGatt(getReactApplicationContext(),false,connection,BluetoothDevice.TRANSPORT_LE);
      connection.await(); connection.perform(()->connection.gatt.discoverServices());
      BluetoothGattService service=connection.gatt.getService(SERVICE);
      connection.channel=service==null?null:service.getCharacteristic(CHANNEL);
      if(connection.channel==null) throw new SetupError("This light does not support secure pairing.");
      byte[] deviceId=name.substring(9).getBytes(StandardCharsets.US_ASCII);
      try(CodeFreeHandshake handshake=CodeFreeHandshake.trustOnFirstUse(deviceId)){
        byte[] hello=new byte[64];
        System.arraycopy(handshake.phoneNonce(),0,hello,0,32);
        System.arraycopy(handshake.phonePublicKey(),0,hello,32,32);
        byte[] response=connection.exchange(hello,12000);
        if(response.length<70)throw new SecurityException("Truncated device hello");
        int size=response[64]&255;
        if(size==0||size>72||65+size>=response.length)throw new SecurityException("Invalid device signature length");
        verified=handshake.accept(certificateDer(Arrays.copyOfRange(response,65+size,response.length)),Arrays.copyOfRange(response,0,32),
          Arrays.copyOfRange(response,32,64),Arrays.copyOfRange(response,65,65+size));
      } catch(Exception error){throw new SetupError("Could not verify this light’s identity. Check the device certificate and try again.");}
      return true;
    },true);
  }

  @ReactMethod public void scanNetworks(Promise promise) {
    submit(promise,()->{
      byte[] response=command(new byte[]{'S'},18000);
      if(response.length==0 || response[0]!='S')throw new SetupError("The light could not scan for Wi-Fi.");
      JSONArray networks=new JSONArray(new String(response,1,response.length-1,StandardCharsets.UTF_8));
      WritableArray result=Arguments.createArray();
      for(int i=0;i<networks.length();i++){
        JSONObject entry=networks.getJSONObject(i);
        WritableMap row=Arguments.createMap();row.putString("ssid",entry.getString("ssid"));
        row.putInt("rssi",entry.getInt("rssi"));row.putInt("security",entry.getInt("security"));result.pushMap(row);
      }
      return result;
    },true);
  }

  private void wifiProgress(String attempt, int ticket, String phase) {
    ReactApplicationContext context=getReactApplicationContext();
    if(attempt==null || ticket!=generation.get() || !context.hasActiveReactInstance()) return;
    WritableMap event=Arguments.createMap();
    event.putString("attempt",attempt);
    event.putString("phase",phase);
    context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class).emit("EuphoriaWifiProvisioningProgress",event);
  }

  @ReactMethod public void provision(String ssid,String password,Promise promise) {
    provisionInternal(ssid,password,null,promise);
  }

  @ReactMethod public void provisionWithProgress(String ssid,String password,String attempt,Promise promise) {
    provisionInternal(ssid,password,attempt,promise);
  }

  private void provisionInternal(String ssid,String password,String attempt,Promise promise) {
    final int ticket=generation.get();
    submit(promise,()->{
      byte[] name=ssid.getBytes(StandardCharsets.UTF_8), pass=password.getBytes(StandardCharsets.UTF_8);
      byte[] join=new byte[3+name.length+pass.length];
      try {
        if(name.length<1||name.length>32||pass.length>64)
          throw new SetupError("Check the Wi-Fi network name and password length.");
        join[0]='J';join[1]=(byte)name.length;join[2]=(byte)pass.length;
        System.arraycopy(name,0,join,3,name.length);System.arraycopy(pass,0,join,3+name.length,pass.length);
        Link connection=link; VerifiedEnrollment session=verified;
        if(connection==null||session==null)throw new SetupError("Connect securely to the light first.");
        byte[] frame=connection.exchange(session.seal(join),34000,()->wifiProgress(attempt,ticket,"joining"));
        // A one-byte encrypted reply represents a Wi-Fi failure.
        if(frame.length==25){
          byte[] result=session.open(frame);
          if(result[0]=='E')throw new SetupError("The light could not join Wi-Fi. Check your network and password.");
          throw new SecurityException("Unexpected join response");
        }
        DeviceVault.Identity identity=vault.enrollAuthenticated(session,frame);
        wifiProgress(attempt,ticket,"confirming");
        try {
          byte[] confirmation=command(new byte[]{'A'},12000);
          if(confirmation.length!=1||confirmation[0]!='A')throw new SecurityException("Ownership was not confirmed");
        } catch(SetupError transportError) {
          // The lamp may have persisted ownership before the Bluetooth response was lost.
          wifiProgress(attempt,ticket,"checking-local");
          if(!confirmOverLocalNetwork(identity)) throw transportError;
        }
        closeSession();
        return identity.hostname;
      } finally { Arrays.fill(pass,(byte)0);Arrays.fill(join,(byte)0); }
    },true);
  }

  private boolean confirmOverLocalNetwork(DeviceVault.Identity identity) {
    try {
      // Firmware only serves this endpoint after committing ownership.
      VerifiedDeviceHttp client=new VerifiedDeviceHttp(identity.tls(),
        new URL("https",identity.hostname,8443,"/"),identity.token);
      return client.request("GET","/v1/state",null,null).status==200;
    } catch(Exception error) { return false; }
  }

  private byte[] command(byte[] plain,int timeout) throws Exception {
    Link connection=link;VerifiedEnrollment session=verified;
    if(connection==null||session==null)throw new SetupError("Connect securely to the light first.");
    return session.open(connection.exchange(session.seal(plain),timeout));
  }

  private static byte[] certificateDer(byte[] pem) throws Exception {
    return CertificateFactory.getInstance("X.509").generateCertificate(new ByteArrayInputStream(pem)).getEncoded();
  }

  private void closeSession() {
    Link old=link;link=null;if(old!=null)old.close();
    if(verified!=null){verified.close();verified=null;}
  }
  @ReactMethod public void cancel(Promise promise) {
    generation.incrementAndGet();
    CountDownLatch wait=scanWait;if(wait!=null)wait.countDown();
    Link old=link;if(old!=null)old.close();
    worker.execute(()->{closeSession();promise.resolve(null);});
  }
  @Override public void invalidate() {
    generation.incrementAndGet();
    CountDownLatch wait=scanWait;if(wait!=null)wait.countDown();
    Link old=link;if(old!=null)old.close();
    worker.execute(this::closeSession);worker.shutdown();super.invalidate();
  }

  private static final class Link extends BluetoothGattCallback {
    volatile BluetoothGatt gatt;
    BluetoothGattCharacteristic channel;
    final BlockingQueue<byte[]> replies=new LinkedBlockingQueue<>();
    volatile boolean closed;
    private static final byte[] ERROR=new byte[]{};
    private static final byte[] OK=new byte[]{0};
    interface Call { boolean start(); }
    @Override public void onConnectionStateChange(BluetoothGatt g,int status,int state) {
      if(status!=BluetoothGatt.GATT_SUCCESS||state==BluetoothProfile.STATE_DISCONNECTED){closed=true;replies.offer(ERROR);}
      else if(state==BluetoothProfile.STATE_CONNECTED)replies.offer(OK);
    }
    @Override public void onServicesDiscovered(BluetoothGatt g,int status){replies.offer(status==0?OK:ERROR);}
    @Override public void onCharacteristicWrite(BluetoothGatt g,BluetoothGattCharacteristic c,int status){replies.offer(status==0?OK:ERROR);}
    @Override public void onCharacteristicRead(BluetoothGatt g,BluetoothGattCharacteristic c,int status){
      byte[] value=c.getValue();replies.offer(status==0&&value!=null?value.clone():ERROR);
    }
    byte[] await() throws Exception {
      byte[] value=replies.poll(5,TimeUnit.SECONDS);
      if(closed||value==null||value.length==0)throw new SetupError("The Bluetooth connection timed out or closed.");
      return value;
    }
    byte[] perform(Call call) throws Exception {
      if(closed||!call.start())throw new SetupError("Could not contact the light over Bluetooth.");
      return await();
    }
    void write(byte[] packet) throws Exception {
      channel.setWriteType(BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT);channel.setValue(packet);
      perform(()->gatt.writeCharacteristic(channel));
    }
    byte[] exchange(byte[] request,int timeout) throws Exception {
      return exchange(request,timeout,null);
    }
    byte[] exchange(byte[] request,int timeout,Runnable onWritten) throws Exception {
      if(request.length<1||request.length>4120)throw new SecurityException("Invalid message size");
      write(new byte[]{0,(byte)(request.length>>8),(byte)request.length});
      for(int cursor=0;cursor<request.length;){
        int count=Math.min(19,request.length-cursor);
        byte[] chunk=new byte[count+1];chunk[0]=1;System.arraycopy(request,cursor,chunk,1,count);
        write(chunk);cursor+=count;
      }
      if(onWritten!=null) onWritten.run();
      long deadline=android.os.SystemClock.elapsedRealtime()+timeout;
      ByteArrayOutputStream output=new ByteArrayOutputStream();
      do {
        byte[] packet=perform(()->gatt.readCharacteristic(channel));
        if(packet.length==1&&packet[0]==0){Thread.sleep(120);continue;}
        if(packet.length<2||packet.length>20||(packet[0]!=1&&packet[0]!=2)||output.size()+packet.length-1>4120)
          throw new SecurityException("Invalid Bluetooth response");
        output.write(packet,1,packet.length-1);
        if(packet[0]==2)return output.toByteArray();
      }while(android.os.SystemClock.elapsedRealtime()<deadline);
      throw new SetupError("The light did not respond before setup timed out.");
    }
    void close(){closed=true;replies.offer(ERROR);BluetoothGatt current=gatt;if(current!=null){current.disconnect();current.close();}}
  }
}
