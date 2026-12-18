import type { DeviceInfo, WifiChange } from '../../../packages/api-client';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { DeviceRegistry } from './deviceRegistry';
import { sceneDrafts } from './sceneDrafts';
import { detachScheduleDevice } from './scheduleDrafts';
import { forgetDevice, secureDevice } from './secureDevice';

export async function readDeviceInfo(id: string): Promise<DeviceInfo> {
  const result = await secureDevice(id).client.getDevice();
  if (result.id !== id) throw new Error('The light returned a different device identity.');
  return result;
}

export async function waitForDevice(
  id: string, timeoutMs: number, match: (info: DeviceInfo) => boolean, active: () => boolean,
): Promise<DeviceInfo | null> {
  const deadline = Date.now() + timeoutMs;
  while (active() && Date.now() < deadline) {
    const info = await readDeviceInfo(id).catch(() => null);
    if (!active() || Date.now() >= deadline) return null;
    if (info && match(info)) return info;
    await new Promise(resolve => setTimeout(resolve, 1500));
  }
  return null;
}

export async function confirmStripControl(id: string, active: () => boolean): Promise<void> {
  const deadline = Date.now() + 30000;
  const {client} = secureDevice(id);
  while (active() && Date.now() < deadline) {
    const state = await client.getState().catch(() => null);
    if (!active()) return;
    if (state) return;
    await new Promise(resolve => setTimeout(resolve, 1500));
  }
  if (active()) throw new Error('Your strip joined Wi-Fi, but secure control did not respond. Retry to continue to LED setup.');
}

export async function restartAndConfirm(
  id: string, originalBootId: string, onProgress: (message: string) => void, active: () => boolean,
): Promise<DeviceInfo | null> {
  const {client, newCommandId} = secureDevice(id);
  await client.restartDevice(await newCommandId());
  if (!active()) return null;
  onProgress('Waiting for the light to come back online…');
  const confirmed = await waitForDevice(id, 32000, info => info.bootId !== originalBootId, active);
  if (!confirmed && active()) throw new Error('The restart was accepted. The light has not confirmed that it is back online.');
  return confirmed;
}

export async function changeDeviceWifi(
  id: string, wifi: WifiChange, onProgress: (message: string) => void, active: () => boolean,
): Promise<DeviceInfo | null> {
  const {client, newCommandId} = secureDevice(id);
  const trialId = await newCommandId();
  onProgress('Sending the new network details securely…');
  await client.beginWifiChange(trialId, wifi);
  if (!active()) return null;
  onProgress('Connect this phone to the new Wi-Fi network. Waiting for your light to join…');
  const trial = await waitForDevice(id, 78000,
    info => info.network.ssid === wifi.ssid && info.network.trialId === trialId, active);
  if (!active()) return null;
  if (!trial) throw new Error('The new connection was not confirmed. The light will return to its previous network.');
  onProgress('Saving the new Wi-Fi network on your light…');
  const confirmId = await newCommandId();
  try { await client.confirmWifiChange(confirmId, trialId); }
  catch {
    try { await client.confirmWifiChange(confirmId, trialId); }
    catch { throw new Error('Could not confirm whether the new network was saved. Check the light on the new network before retrying.'); }
  }
  return await readDeviceInfo(id).catch(() => ({...trial, network:{...trial.network,trialId:null}}));
}

export async function resetAndRemoveDevice(id: string, remove: (id: string) => Promise<void>): Promise<void> {
  const {client, newCommandId} = secureDevice(id);
  try { await client.factoryResetDevice(await newCommandId()); }
  catch { throw new Error('Could not confirm the factory reset. The saved registration is still here.'); }
  try { await remove(id); }
  catch { throw new Error('The light confirmed the reset. Local removal is pending.'); }
}

export async function completeLocalRemoval(id: string, registry: DeviceRegistry): Promise<void> {
  await AsyncStorage.removeItem(`pending-light:${id}`);
  await forgetDevice(id);
  await sceneDrafts.detachDevice(id);
  await detachScheduleDevice(id);
  if (registry.list().some(device => device.id === id)) await registry.remove(id);
  await AsyncStorage.removeItem(`pending-removal:${id}`);
}
export async function saveStripCount(id: string, count: number) {
  const {client,newCommandId} = secureDevice(id);
  return client.configureStrip(id,await newCommandId(),count);
}
