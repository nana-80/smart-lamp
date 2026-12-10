import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { secureDevice } from '../services/secureDevice';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { DeviceRegistry, type RegisteredDevice, type ConnectionStatus } from '../services/deviceRegistry';
import type { DeviceState } from '../../../packages/api-client';

type RegistryItem = RegisteredDevice & { status: ConnectionStatus; stateIsStale: boolean };
interface RegistryContextValue {
  devices: RegistryItem[];
  loading: boolean;
  error: string | null;
  rename(id: string, name: string): Promise<void>;
  registerPaired(device: RegisteredDevice): Promise<void>;
  remove(id: string): Promise<void>;
  updateEndpoint(id: string, endpoint: string): Promise<void>;
  observe(id: string, state: DeviceState, acceptNewBoot?: boolean): Promise<boolean>;
  setStatus(id: string, status: ConnectionStatus): void;
}
const Context = createContext<RegistryContextValue | undefined>(undefined);
export function RegistryProvider({ children }: { children: ReactNode }) {
  const registry = useMemo(() => new DeviceRegistry(), []);
  const [devices,setDevices] = useState<RegistryItem[]>([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    registry.load().then(() => { if(active) { setDevices(registry.list()); setError(null); } })
      .catch(() => { if(active) setError('Unable to read saved devices.'); })
      .finally(() => { if(active) setLoading(false); });
    return () => { active = false; };
  },[registry]);
  const refresh = useCallback(() => setDevices(registry.list()),[registry]);
  useEffect(() => {
    if (loading || error || Platform.OS !== 'android') return;
    let active = true;
    let running = false;
    async function recover() {
      if (!active || running) return;
      running = true;
      try {
        const keys = (await AsyncStorage.getAllKeys()).filter(key => /^pending-light:euphoria-[0-9a-f]{12}$/.test(key));
        for (const key of keys) {
          if (!active) break;
          const id = key.slice('pending-light:'.length);
          const productType = await AsyncStorage.getItem(key);
          if (productType !== 'lamp' && productType !== 'strip') continue;
          if (!registry.list().some(device => device.id === id)) {
            try {
              await secureDevice(id).client.getState();
              if (!active || await AsyncStorage.getItem(key) !== productType) continue;
              if (!registry.list().some(device => device.id === id)) {
                await registry.register({id, name: productType === 'lamp' ? 'Euphoria Lamp' : 'Euphoria Strip', productType, endpoint: `https://${id}.local:8443/`});
                refresh();
              }
            } catch { continue; }
          }
          await AsyncStorage.removeItem(key);
        }
      } catch { /* Retry when storage becomes available. */ }
      finally { running = false; }
    }
    void recover();
    const timer = setInterval(()=>void recover(), 15000);
    return () => { active = false; clearInterval(timer); };
  }, [loading,error,registry,refresh]);
  const rename = useCallback(async (id: string, name: string) => { await registry.rename(id,name); refresh(); },[registry,refresh]);
  const registerPaired = useCallback(async (device: RegisteredDevice) => { try { await registry.register(device); } catch (cause) { if (!registry.list().some(saved=>saved.id===device.id && saved.endpoint===device.endpoint)) throw cause; } refresh(); },[registry,refresh]);
  const remove = useCallback(async (id: string) => { await AsyncStorage.removeItem(`pending-light:${id}`); await registry.remove(id); refresh(); },[registry,refresh]);
  const updateEndpoint = useCallback(async (id: string, endpoint: string) => { await registry.updateEndpoint(id,endpoint); refresh(); },[registry,refresh]);
  const observe = useCallback(async (id: string, state: DeviceState, acceptNewBoot = false) => { const accepted=await registry.observe(id,state,acceptNewBoot); refresh(); return accepted; },[registry,refresh]);
  const setStatus = useCallback((id: string,status: ConnectionStatus) => { registry.setStatus(id,status); refresh(); },[registry,refresh]);
  return <Context.Provider value={{devices,loading,error,registerPaired,rename,remove,updateEndpoint,observe,setStatus}}>{children}</Context.Provider>;
}
export function useRegistry() { const value=useContext(Context); if(!value) throw new Error('RegistryProvider is missing'); return value; }
