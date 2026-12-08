import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { DeviceRegistry, type RegisteredDevice, type ConnectionStatus } from '../services/deviceRegistry';
import type { DeviceState } from '../../../packages/api-client';

type RegistryItem = RegisteredDevice & { status: ConnectionStatus; stateIsStale: boolean };
interface RegistryContextValue {
  devices: RegistryItem[];
  loading: boolean;
  error: string | null;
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
  const registerPaired = useCallback(async (device: RegisteredDevice) => { await registry.register(device); refresh(); },[registry,refresh]);
  const remove = useCallback(async (id: string) => { await registry.remove(id); refresh(); },[registry,refresh]);
  const updateEndpoint = useCallback(async (id: string, endpoint: string) => { await registry.updateEndpoint(id,endpoint); refresh(); },[registry,refresh]);
  const observe = useCallback(async (id: string, state: DeviceState, acceptNewBoot = false) => { const accepted=await registry.observe(id,state,acceptNewBoot); refresh(); return accepted; },[registry,refresh]);
  const setStatus = useCallback((id: string,status: ConnectionStatus) => { registry.setStatus(id,status); refresh(); },[registry,refresh]);
  return <Context.Provider value={{devices,loading,error,registerPaired,remove,updateEndpoint,observe,setStatus}}>{children}</Context.Provider>;
}
export function useRegistry() { const value=useContext(Context); if(!value) throw new Error('RegistryProvider is missing'); return value; }
