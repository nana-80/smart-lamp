import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import { canForgetDevice, secureDevice } from '../services/secureDevice';
import { completeLocalRemoval } from '../services/deviceManagement';
import { syncSchedules } from '../services/scheduleDrafts';
import { watchDevice } from '../services/reconnectDevice';
import { LightCommands, type CommandOptions, type CommandResult } from '../services/lightCommands';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DeviceRegistry, type RegisteredDevice, type DevicePersonalisation, type ConnectionStatus } from '../services/deviceRegistry';
import type { DeviceState, StatePatch } from '../../../packages/api-client';

type RegistryItem = RegisteredDevice & { status: ConnectionStatus; stateIsStale: boolean };
interface RegistryContextValue {
  devices: RegistryItem[];
  loading: boolean;
  error: string | null;
  registeredLights(): RegistryItem[];
  rename(id: string, name: string): Promise<void>;
  personalise(id: string, patch: DevicePersonalisation): Promise<void>;
  registerPaired(device: RegisteredDevice): Promise<void>;
  remove(id: string): Promise<void>;
  updateEndpoint(id: string, endpoint: string): Promise<void>;
  observe(id: string, state: DeviceState, acceptNewBoot?: boolean): Promise<boolean>;
  setStatus(id: string, status: ConnectionStatus): void;
  reconnect(id: string): void;
  pendingControls: Partial<Record<string, StatePatch>>;
  controlErrors: Partial<Record<string, string>>;
  updateLight(id: string, patch: StatePatch, immediate?: boolean): void;
  commandLight(id: string, patch: StatePatch, immediate: boolean, options: CommandOptions):
    {done:Promise<CommandResult>;retain:(patch:StatePatch)=>StatePatch};
}
const Context = createContext<RegistryContextValue | undefined>(undefined);
const appVisibility = {
  isActive: () => AppState.currentState == null || AppState.currentState === 'active',
  subscribe: (listener: () => void) => {
    const subscription = AppState.addEventListener('change', listener);
    return () => subscription.remove();
  },
};
export function RegistryProvider({ children }: { children: ReactNode }) {
  const registry = useMemo(() => new DeviceRegistry(), []);
  const [devices,setDevices] = useState<RegistryItem[]>([]);
  const [pendingControls, setPendingControls] = useState<Partial<Record<string, StatePatch>>>({});
  const [controlErrors, setControlErrors] = useState<Partial<Record<string, string>>>({});
  const removals = useRef(new Map<string, Promise<void>>());
  const watches = useRef(new Map<string, () => void>());
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState<string | null>(null);
  const onlineScheduleTargets=devices.filter(device=>device.status==='online').map(device=>device.id).sort().join(',');
  useEffect(()=>{
    if (Platform.OS!=='android' || !onlineScheduleTargets) return;
    const targets=new Set(onlineScheduleTargets.split(','));
    const retry=()=>{void syncSchedules(targets).catch(()=>{});};
    retry();
    const timer=setInterval(retry,20000);
    return ()=>clearInterval(timer);
  },[onlineScheduleTargets]);
  useEffect(() => {
    let active = true;
    registry.load().then(() => { if(active) { setDevices(registry.list()); setError(null); } })
      .catch(() => { if(active) setError('Unable to read saved devices.'); })
      .finally(() => { if(active) setLoading(false); });
    return () => { active = false; };
  },[registry]);
  const refresh = useCallback(() => setDevices(registry.list()),[registry]);
  const registeredLights = useCallback(() => registry.list(), [registry]);
  const completeRemoval = useCallback((id: string): Promise<void> => {
    const active = removals.current.get(id);
    if (active) return active;
    const task = completeLocalRemoval(id, registry).finally(() => {
      removals.current.delete(id);
      refresh();
    });
    removals.current.set(id, task);
    return task;
  }, [registry, refresh]);

  const remove = useCallback(async (id: string) => {
    if (!canForgetDevice() || !/^euphoria-[0-9a-f]{12}$/.test(id)) throw new Error('Secure local removal is unavailable');
    await AsyncStorage.setItem(`pending-removal:${id}`, '1');
    await completeRemoval(id);
  }, [completeRemoval]);

  useEffect(() => {
    if (loading || error || Platform.OS !== 'android') return;
    let active = true;
    let running = false;
    async function recover() {
      if (!active || running) return;
      running = true;
      try {
        const entries = await AsyncStorage.getAllKeys();
        const removals = entries.filter(key => /^pending-removal:euphoria-[0-9a-f]{12}$/.test(key));
        if (canForgetDevice()) {
          for (const key of removals) {
            if (!active) return;
            await completeRemoval(key.slice('pending-removal:'.length)).catch(() => {});
          }
        }
        const keys = entries.filter(key => /^pending-light:euphoria-[0-9a-f]{12}$/.test(key) &&
          !removals.includes(key.replace('pending-light:', 'pending-removal:')));
        for (const key of keys) {
          if (!active) break;
          const id = key.slice('pending-light:'.length);
          const productType = await AsyncStorage.getItem(key);
          if (productType !== 'lamp' && productType !== 'strip') continue;
          try {
            const profile = await secureDevice(id).client.getDevice();
            if (profile.id !== id || profile.productType !== productType) continue;
            if (productType === 'strip' && !profile.strip?.count) continue;
            if (!active || await AsyncStorage.getItem(key) !== productType) continue;
            await registry.registerVerified({id, name: profile.productType === 'lamp' ? 'Euphoria Lamp' : 'Euphoria Strip',
              productType:profile.productType, endpoint: `https://${id}.local:8443/`});
            refresh();
          } catch { continue; }
          await AsyncStorage.removeItem(key);
        }
      } catch { /* Retry when storage becomes available. */ }
      finally { running = false; }
    }
    void recover();
    const timer = setInterval(()=>void recover(), 15000);
    return () => { active = false; clearInterval(timer); };
  }, [loading,error,registry,refresh,completeRemoval]);
  const rename = useCallback(async (id: string, name: string) => { await registry.rename(id,name); refresh(); },[registry,refresh]);
  const personalise = useCallback(async (id: string, patch: DevicePersonalisation) => { await registry.personalise(id,patch); refresh(); },[registry,refresh]);
  const registerPaired = useCallback(async (device: RegisteredDevice) => {
    await registry.registerVerified(device);
    refresh();
  },[registry,refresh]);
  const updateEndpoint = useCallback(async (id: string, endpoint: string) => { await registry.updateEndpoint(id,endpoint); refresh(); },[registry,refresh]);
  const observe = useCallback(async (id: string, state: DeviceState, acceptNewBoot = false) => { const accepted=await registry.observe(id,state,acceptNewBoot); refresh(); return accepted; },[registry,refresh]);
  const commands=useMemo(()=>new LightCommands({
    transport: id=>{
      const device=secureDevice(id);
      return {
        supportsGuard:async()=>{
          const info=await device.client.getDevice();
          return info.id===id && info.capabilities.includes('guarded-state-v1');
        },
        read:()=>device.client.getState(),
        send:async(patch,expected)=>device.client.updateState(await device.newCommandId(),patch,expected),
      };
    },
    snapshot:id=>registry.list().find(light=>light.id===id)?.lastKnownState,
    online:id=>registry.list().some(light=>light.id===id && light.status==='online' && !light.stateIsStale),
    observe,
    pending:(id,patch)=>setPendingControls(current=>({...current,[id]:patch})),
  }),[observe,registry]);
  const setStatus = useCallback((id: string,status: ConnectionStatus) => {
    registry.setStatus(id,status);
    if(status!=='online') commands.remove(id);
    refresh();
  },[registry,refresh,commands]);
  const reconnect = useCallback((id: string) => {
    watches.current.get(id)?.();
    watches.current.delete(id);
    const stop = watchDevice(secureDevice(id), {
      status: value => { if (registry.list().some(device => device.id === id)) setStatus(id, value); },
      snapshot: (state, accept) => observe(id, state, accept),
      visibility: appVisibility,
    });
    watches.current.set(id, stop);
  }, [registry, observe, setStatus]);
  const watchedIds = devices.map(device => device.id).sort().join(',');
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const ids = new Set(watchedIds ? watchedIds.split(',') : []);
    for (const [id, stop] of watches.current) {
      if (ids.has(id)) continue;
      watches.current.delete(id);
      stop();
      commands.remove(id);
    }
    for (const id of ids) {
      if (watches.current.has(id)) continue;
      try {
          reconnect(id);
      } catch {
        // A registered light starts unavailable when secure control cannot open.
      }
    }
  }, [watchedIds, reconnect, commands]);
  useEffect(() => {
    const activeWatches = watches.current;
    return () => {
      for (const stop of activeWatches.values()) stop();
      activeWatches.clear();
      commands.clear();
    };
  }, [commands]);

  const updateLight = useCallback((id: string, patch: StatePatch, immediate = false) => {
    setControlErrors(current => current[id] ? {...current, [id]: undefined} : current);
    void commands.update(id,patch,immediate).then(result=>{
      if (result==='failed' || result==='unavailable') {
        setControlErrors(current=>({...current,[id]:'The light did not confirm the change.'}));
      }
    });
  }, [commands]);
  const commandLight=useCallback((id:string,patch:StatePatch,immediate:boolean,options:CommandOptions)=>{
    const done=commands.update(id,patch,immediate,options);
    return {done,retain:commands.capture(id,patch)};
  },[commands]);
  return <Context.Provider value={{devices,loading,error,registeredLights,registerPaired,rename,personalise,remove,updateEndpoint,observe,setStatus,reconnect,pendingControls,controlErrors,updateLight,commandLight}}>{children}</Context.Provider>;
}
export function useRegistry() { const value=useContext(Context); if(!value) throw new Error('RegistryProvider is missing'); return value; }

export function PreviewRegistry({children,devices}: {children:ReactNode;devices:RegistryItem[]}) {
  const registeredLights=useCallback(()=>devices,[devices]);
  const reject=async()=>{throw new Error('Device operations are unavailable in the preview.');};
  return <Context.Provider value={{
    devices,loading:false,error:null,registeredLights,
    rename:reject,personalise:reject,registerPaired:reject,remove:reject,updateEndpoint:reject,observe:reject,
    reconnect:()=>{},setStatus:()=>{},pendingControls:{},controlErrors:{},updateLight:()=>{},
    commandLight:()=>({done:Promise.resolve('unavailable'),retain:()=>({})}),
  }}>{children}</Context.Provider>;
}
