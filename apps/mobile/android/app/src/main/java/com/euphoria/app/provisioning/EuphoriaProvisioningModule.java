package com.euphoria.app.provisioning;

import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanFilter;
import android.bluetooth.le.ScanResult;
import android.bluetooth.le.ScanSettings;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelUuid;
import com.espressif.provisioning.DeviceConnectionEvent;
import com.espressif.provisioning.ESPConstants;
import com.espressif.provisioning.ESPDevice;
import com.espressif.provisioning.WiFiAccessPoint;
import com.espressif.provisioning.listeners.ProvisionListener;
import com.espressif.provisioning.listeners.ResponseListener;
import com.espressif.provisioning.listeners.WiFiScanListener;
import com.euphoria.app.security.DeviceVault;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;
import org.greenrobot.eventbus.EventBus;
import org.greenrobot.eventbus.Subscribe;
import org.greenrobot.eventbus.ThreadMode;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/** BLE provisioning only. Scan results are not trusted device identities. */
public final class EuphoriaProvisioningModule extends ReactContextBaseJavaModule {
  private static final String SERVICE = "e7f10001-7d8b-4f45-9b42-236837c40100";
  private final ReactApplicationContext context;
  private final Handler main = new Handler(Looper.getMainLooper());
  private final Map<String,BluetoothDevice> found = new LinkedHashMap<>();
  private BluetoothLeScanner scanner;
  private ScanCallback scanCallback;
  private ESPDevice device;
  private Promise scanPromise, connectPromise, wifiPromise, provisionPromise;
  private boolean authenticated;
  private String enrolledHost;
  private String setupProof;
  private int generation;

  EuphoriaProvisioningModule(ReactApplicationContext context) {
    super(context); this.context = context;
    EventBus.getDefault().register(this);
  }
  @Override public String getName() { return "EuphoriaProvisioning"; }
  private void post(Runnable action) { main.post(action); }
  private void reject(Promise promise, String code, String message) { if (promise != null) promise.reject(code,message); }

  private void stopScan() {
    if (scanner != null && scanCallback != null) {
      try { scanner.stopScan(scanCallback); } catch (SecurityException ignored) {}
    }
    scanner = null; scanCallback = null;
  }
  @ReactMethod public void scan(final Promise promise) { post(() -> {
    if (scanPromise != null || connectPromise != null || provisionPromise != null) { reject(promise,"busy","Setup is already in progress"); return; }
    BluetoothManager manager = (BluetoothManager) context.getSystemService(Context.BLUETOOTH_SERVICE);
    BluetoothAdapter adapter = manager == null ? null : manager.getAdapter();
    try {
      if (adapter == null || !adapter.isEnabled() || adapter.getBluetoothLeScanner() == null) { reject(promise,"bluetooth_unavailable","Turn on Bluetooth and try again"); return; }
      scanner = adapter.getBluetoothLeScanner(); found.clear(); scanPromise = promise;
      scanCallback = new ScanCallback() {
        @Override public void onScanResult(int type, ScanResult result) {
          post(() -> { if (scanPromise != null && result != null && result.getDevice() != null) {
            try { BluetoothDevice item=result.getDevice(); found.put(item.getAddress(),item); } catch (SecurityException ignored) {}
          }});
        }
        @Override public void onScanFailed(int code) { post(() -> { Promise p=scanPromise; scanPromise=null; stopScan(); reject(p,"scan_failed","Unable to scan for lights"); }); }
      };
      ScanFilter filter = new ScanFilter.Builder().setServiceUuid(ParcelUuid.fromString(SERVICE)).build();
      scanner.startScan(Collections.singletonList(filter),new ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build(),scanCallback);
      final int current = ++generation;
      main.postDelayed(() -> {
        if (scanPromise != promise || current != generation) return;
        stopScan(); scanPromise=null; WritableArray list=Arguments.createArray();
        for (Map.Entry<String,BluetoothDevice> entry:found.entrySet()) {
          WritableMap item=Arguments.createMap(); item.putString("address",entry.getKey());
          try { String name=entry.getValue().getName(); item.putString("name",name == null ? "Euphoria light" : name); }
          catch (SecurityException ignored) { item.putString("name","Euphoria light"); }
          list.pushMap(item);
        }
        promise.resolve(list);
      },8000);
    } catch (SecurityException failure) { scanPromise=null; stopScan(); reject(promise,"permission_denied","Bluetooth permission is required"); }
      catch (RuntimeException failure) { scanPromise=null; stopScan(); reject(promise,"scan_failed","Unable to scan for lights"); }
  }); }

  @ReactMethod public void connect(final String address, final String proof, final Promise promise) { post(() -> {
    if (connectPromise != null || provisionPromise != null || scanPromise != null) { reject(promise,"busy","Setup is already in progress"); return; }
    if (address == null || proof == null || !proof.matches("[0-9a-f]{64}") || !found.containsKey(address)) {
      reject(promise,"invalid_setup","Select a discovered light and enter its setup code"); return;
    }
    disconnect(); authenticated=false; connectPromise=promise; final int current=++generation;
    device=new ESPDevice(context,ESPConstants.TransportType.TRANSPORT_BLE,ESPConstants.SecurityType.SECURITY_1);
    setupProof=proof; device.setProofOfPossession(proof);
    try { device.connectBLEDevice(found.get(address),SERVICE); }
    catch (SecurityException failure) { failConnect("permission_denied","Bluetooth permission is required"); return; }
    catch (RuntimeException failure) { failConnect("connection_failed","Could not connect to the light"); return; }
    main.postDelayed(() -> { if(connectPromise==promise && generation==current) failConnect("timeout","Connection timed out"); },30000);
  }); }
  private void failConnect(String code,String message) {
    Promise p=connectPromise; connectPromise=null; authenticated=false; disconnect(); reject(p,code,message);
  }
  @Subscribe(threadMode=ThreadMode.MAIN) public void onConnection(DeviceConnectionEvent event) {
    if (device == null) return;
    if (event.getEventType()==ESPConstants.EVENT_DEVICE_CONNECTED && connectPromise != null) {
      final ESPDevice selected=device;
      selected.initSession(new ResponseListener() {
        @Override public void onSuccess(byte[] ignored) { post(() -> {
          if(device != selected || connectPromise == null) return;
          readEnrollment(selected,new java.io.ByteArrayOutputStream());
        }); }
        @Override public void onFailure(Exception ignored) { post(() -> { if(device==selected) failConnect("authentication_failed","Setup code was not accepted"); }); }
      });
    } else if (event.getEventType()==ESPConstants.EVENT_DEVICE_CONNECTION_FAILED || event.getEventType()==ESPConstants.EVENT_DEVICE_DISCONNECTED) {
      if(connectPromise != null) failConnect("disconnected","Light disconnected during setup");
      else if(provisionPromise != null) { Promise p=provisionPromise; provisionPromise=null; disconnect(); reject(p,"disconnected","Light disconnected before Wi-Fi confirmation"); }
      else if(wifiPromise != null) { Promise p=wifiPromise; wifiPromise=null; disconnect(); reject(p,"disconnected","Light disconnected during Wi-Fi scan"); }
    }
  }
  private void readEnrollment(final ESPDevice selected, final java.io.ByteArrayOutputStream assembled) {
    selected.sendDataToCustomEndPoint("euphoria-id", ("v1:"+assembled.size()).getBytes(StandardCharsets.US_ASCII), new ResponseListener() {
            @Override public void onSuccess(byte[] payload) { post(() -> {
              if(device != selected || connectPromise == null) return;
              try {
                if(payload==null || payload.length<2 || payload.length>129 || (payload[0]!='0' && payload[0]!='1') || assembled.size()+payload.length-1>4096) throw new SecurityException("Invalid enrollment");
                assembled.write(payload,1,payload.length-1);
                if(payload[0]=='1') { readEnrollment(selected,assembled); return; }
                enrolledHost=new DeviceVault(context).enroll(new String(assembled.toByteArray(),StandardCharsets.UTF_8),setupProof).hostname;
                setupProof=null;
                authenticated=true; Promise p=connectPromise; connectPromise=null; p.resolve(true);
              } catch(Exception error) { failConnect("enrollment_failed","Could not verify or save the light identity"); }
            }); }
            @Override public void onFailure(Exception ignored) { post(() -> { if(device==selected) failConnect("enrollment_failed","Could not enroll the light identity"); }); }
          });
  }
  @ReactMethod public void scanNetworks(final Promise promise) { post(() -> {
    if(!authenticated || device==null) { reject(promise,"not_authenticated","Connect securely first"); return; }
    if(wifiPromise != null || provisionPromise != null) { reject(promise,"busy","Setup is already in progress"); return; }
    wifiPromise=promise; final ESPDevice selected=device;
    selected.scanNetworks(new WiFiScanListener() {
      @Override public void onWifiListReceived(ArrayList<WiFiAccessPoint> networks) { post(() -> {
        if(wifiPromise != promise || device != selected) return; wifiPromise=null; WritableArray list=Arguments.createArray();
        for(WiFiAccessPoint network:networks) { WritableMap item=Arguments.createMap(); item.putString("ssid",network.getWifiName()); item.putInt("rssi",network.getRssi()); item.putInt("security",network.getSecurity()); list.pushMap(item); }
        promise.resolve(list);
      }); }
      @Override public void onWiFiScanFailed(Exception ignored) { post(() -> { if(wifiPromise==promise) { wifiPromise=null; reject(promise,"scan_failed","Unable to scan Wi-Fi networks"); } }); }
    });
    main.postDelayed(() -> { if(wifiPromise==promise) { wifiPromise=null; reject(promise,"timeout","Wi-Fi scan timed out"); } },30000);
  }); }
  @ReactMethod public void provision(final String ssid, final String password, final Promise promise) { post(() -> {
    if(!authenticated || device==null) { reject(promise,"not_authenticated","Connect securely first"); return; }
    if(wifiPromise != null || provisionPromise != null) { reject(promise,"busy","Setup is already in progress"); return; }
    int ssidBytes=ssid == null ? 0 : ssid.getBytes(StandardCharsets.UTF_8).length;
    int passBytes=password == null ? -1 : password.getBytes(StandardCharsets.UTF_8).length;
    if(ssidBytes<1 || ssidBytes>32 || passBytes<0 || (passBytes>0 && (passBytes<8 || passBytes>63))) {
      reject(promise,"invalid_network","Check the Wi-Fi name and password"); return;
    }
    provisionPromise=promise; final ESPDevice selected=device;
    selected.provision(ssid,password,new ProvisionListener() {
      private void fail(String code,String message) { post(() -> { if(provisionPromise==promise) { provisionPromise=null; disconnect(); reject(promise,code,message); } }); }
      @Override public void createSessionFailed(Exception e) { fail("session_failed","Secure session failed"); }
      @Override public void wifiConfigSent() {}
      @Override public void wifiConfigFailed(Exception e) { fail("send_failed","Could not send Wi-Fi settings"); }
      @Override public void wifiConfigApplied() {}
      @Override public void wifiConfigApplyFailed(Exception e) { fail("apply_failed","Could not apply Wi-Fi settings"); }
      @Override public void provisioningFailedFromDevice(ESPConstants.ProvisionFailureReason reason) {
        fail("wifi_failed",reason==ESPConstants.ProvisionFailureReason.AUTH_FAILED ? "Wi-Fi password was not accepted" : reason==ESPConstants.ProvisionFailureReason.NETWORK_NOT_FOUND ? "Wi-Fi network was not found" : "The light could not join Wi-Fi");
      }
      @Override public void deviceProvisioningSuccess() { post(() -> { if(provisionPromise==promise && device==selected) { String host=enrolledHost; provisionPromise=null; disconnect(); if(host==null) reject(promise,"enrollment_failed","Light identity was not enrolled"); else promise.resolve(host); } }); }
      @Override public void onProvisioningFailed(Exception e) { fail("wifi_failed","Wi-Fi setup failed"); }
    });
    main.postDelayed(() -> { if(provisionPromise==promise) { provisionPromise=null; disconnect(); reject(promise,"timeout","Wi-Fi confirmation timed out"); } },90000);
  }); }
  private void disconnect() {
    authenticated=false; enrolledHost=null; setupProof=null;
    if(device!=null) { try { device.setProofOfPossession(""); device.disconnectDevice(); } catch (Exception ignored) {} device=null; }
  }
  @ReactMethod public void cancel(Promise promise) { post(() -> {
    ++generation; stopScan(); reject(scanPromise,"cancelled","Setup cancelled"); scanPromise=null;
    reject(connectPromise,"cancelled","Setup cancelled"); connectPromise=null;
    reject(wifiPromise,"cancelled","Setup cancelled"); wifiPromise=null;
    reject(provisionPromise,"cancelled","Setup cancelled"); provisionPromise=null;
    disconnect(); found.clear(); promise.resolve(null);
  }); }
  @Override public void invalidate() {
    EventBus.getDefault().unregister(this);
    post(() -> { stopScan(); disconnect(); found.clear(); });
    super.invalidate();
  }
}
