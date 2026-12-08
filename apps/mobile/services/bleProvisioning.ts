import { NativeModules, PermissionsAndroid, Platform } from 'react-native';

export interface DiscoveredLight { address: string; name: string }
export interface WifiNetwork { ssid: string; rssi: number; security: number }
interface ProvisioningNative {
  scan(): Promise<DiscoveredLight[]>;
  connect(address: string, proof: string): Promise<boolean>;
  scanNetworks(): Promise<WifiNetwork[]>;
  provision(ssid: string, password: string): Promise<string>;
  cancel(): Promise<void>;
}
function native(): ProvisioningNative {
  const module = NativeModules.EuphoriaProvisioning as ProvisioningNative | undefined;
  if (Platform.OS !== 'android' || !module) throw new Error('Secure setup requires an Android app build with Bluetooth support.');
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
export const bleProvisioning = {
  async scan(): Promise<DiscoveredLight[]> { await requestBluetoothPermissions(); return native().scan(); },
  connect(address: string, proof: string): Promise<boolean> { return native().connect(address,proof); },
  scanNetworks(): Promise<WifiNetwork[]> { return native().scanNetworks(); },
  provision(ssid: string, password: string): Promise<string> { return native().provision(ssid,password); },
  async cancel(): Promise<void> { if (Platform.OS === 'android' && NativeModules.EuphoriaProvisioning) await native().cancel(); },
};
