import { DeviceEventEmitter, NativeModules, PermissionsAndroid, Platform } from 'react-native';

export interface DiscoveredLight { address: string; name: string }
export interface WifiNetwork { ssid: string; rssi: number; security: number }
export type WifiProvisioningProgress = 'joining' | 'confirming' | 'checking-local' | 'waiting-for-confirmation';

interface ProvisioningNative {
  scan(): Promise<DiscoveredLight[]>;
  connect(address: string): Promise<boolean>;
  scanNetworks(): Promise<WifiNetwork[]>;
  provision(ssid: string, password: string): Promise<string>;
  provisionWithProgress?(ssid: string, password: string, attempt: string): Promise<string>;
  cancel(): Promise<void>;
}
function native(): ProvisioningNative {
  const module = NativeModules.EuphoriaProvisioningV2 as ProvisioningNative | undefined;
  if (Platform.OS !== 'android' || !module) throw new Error('The new secure light setup is not available in this app build.');
  return module;
}
export async function requestBluetoothPermissions(): Promise<void> {
  if (Platform.OS !== 'android') throw new Error('Secure setup is currently available on Android.');
  const permissions = Number(Platform.Version) >= 31
    ? [PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN, PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT]
    : [PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION];
  const results = await PermissionsAndroid.requestMultiple(permissions);
  if (permissions.some(permission => results[permission] !== PermissionsAndroid.RESULTS.GRANTED)) throw new Error('Bluetooth permission is required to find your light.');
}
let nextProvisioningAttempt = 0;

export const bleProvisioning = {
  async scan(): Promise<DiscoveredLight[]> { await requestBluetoothPermissions(); return native().scan(); },
  connect(address: string): Promise<boolean> { return native().connect(address); },
  scanNetworks(): Promise<WifiNetwork[]> { return native().scanNetworks(); },
  async provision(ssid: string, password: string, onProgress?: (phase: WifiProvisioningProgress) => void): Promise<string> {
    const module = native();
    if (!module.provisionWithProgress || !onProgress) {
      onProgress?.('waiting-for-confirmation');
      return module.provision(ssid, password);
    }
    const attempt = Date.now() + '-' + ++nextProvisioningAttempt;
    const listener = DeviceEventEmitter.addListener('EuphoriaWifiProvisioningProgress', (event: unknown) => {
      if (!event || typeof event !== 'object' || !('attempt' in event) || event.attempt !== attempt || !('phase' in event)) return;
      if (event.phase === 'joining' || event.phase === 'confirming' || event.phase === 'checking-local') onProgress(event.phase);
    });
    try { return await module.provisionWithProgress(ssid, password, attempt); }
    finally { listener.remove(); }
  },
  async cancel(): Promise<void> { if (Platform.OS === 'android' && NativeModules.EuphoriaProvisioningV2) await native().cancel(); },
};
