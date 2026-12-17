import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { canForgetDevice, secureDevice } from '../services/secureDevice';
import { completeLocalRemoval } from '../services/deviceManagement';
import { syncSchedules } from '../services/scheduleDrafts';
import { watchDevice } from '../services/reconnectDevice';
import { createCoalescedControl } from '../utils/coalescedControl';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DeviceRegistry, type RegisteredDevice, type DevicePersonalisation, type ConnectionStatus } from '../services/deviceRegistry';
import type { DeviceState, StatePatch } from '../../../packages/api-client';

type RegistryItem = RegisteredDevice & { status: ConnectionStatus; stateIsStale: boolean };
interface RegistryContextValue {
  devices: RegistryItem[];
  loading: boolean;
  error: string | null;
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
}
const Context = createContext<RegistryContextValue | undefined>(undefined);
export function RegistryProvider({ children }: { children: ReactNode }) {
  const registry = useMemo(() => new DeviceRegistry(), []);
  const [devices,setDevices] = useState<RegistryItem[]>([]);
  const [pendingControls, setPendingControls] = useState<Partial<Record<string, StatePatch>>>({});
  const [controlErrors, setControlErrors] = useState<Partial<Record<string, string>>>({});
  const removals = useRef(new Map<string, Promise<void>>());
  const watches = useRef(new Map<string, () => void>());
  const controls = useRef(new Map<string, ReturnType<typeof createCoalescedControl>>());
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
            if (profile.id !== id || !['lamp','strip'].includes(profile.productType)) continue;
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
  const setStatus = useCallback((id: string,status: ConnectionStatus) => { registry.setStatus(id,status); refresh(); },[registry,refresh]);
  const reconnect = useCallback((id: string) => {
    watches.current.get(id)?.();
    watches.current.delete(id);
    const stop = watchDevice(secureDevice(id), {
      status: value => { if (registry.list().some(device => device.id === id)) setStatus(id, value); },
      snapshot: (state, accept) => observe(id, state, accept),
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
      controls.current.get(id)?.stop();
      controls.current.delete(id);
    }
    for (const id of ids) {
      if (watches.current.has(id)) continue;
      try {
          reconnect(id);
      } catch {
        // A registered light starts unavailable when secure control cannot open.
      }
    }
  }, [watchedIds, reconnect]);
  useEffect(() => {
    const activeWatches = watches.current;
    const activeControls = controls.current;
    return () => {
      for (const stop of activeWatches.values()) stop();
      for (const control of activeControls.values()) control.stop();
      activeWatches.clear();
      activeControls.clear();
    };
  }, []);

  const updateLight = useCallback((id: string, patch: StatePatch, immediate = false) => {
    let control = controls.current.get(id);
    if (!control) {
      control = createCoalescedControl(async sent => {
        const state = await secureDevice(id).update(sent);
        if (controls.current.get(id) !== control) return;
        await observe(id, state);
        if (controls.current.get(id) !== control) return;
        setPendingControls(current => {
          const pending = {...current[id]};
          if (sent.power !== undefined && pending.power === sent.power) delete pending.power;
          if (sent.brightness !== undefined && pending.brightness === sent.brightness) delete pending.brightness;
          if (sent.color && JSON.stringify(pending.color) === JSON.stringify(sent.color)) delete pending.color;
          if (sent.effect && JSON.stringify(pending.effect) === JSON.stringify(sent.effect)) delete pending.effect;
          return {...current, [id]: pending};
        });
      }, () => {
        setPendingControls(current => ({...current, [id]: {}}));
        setControlErrors(current => ({...current, [id]: 'The light did not confirm the change.'}));
      });
      controls.current.set(id, control);
    }
    setPendingControls(current => ({...current, [id]: {...current[id], ...patch}}));
    setControlErrors(current => current[id] ? {...current, [id]: undefined} : current);
    control.update(patch, immediate);
  }, [observe]);
  return <Context.Provider value={{devices,loading,error,registerPaired,rename,personalise,remove,updateEndpoint,observe,setStatus,reconnect,pendingControls,controlErrors,updateLight}}>{children}</Context.Provider>;
}
export function useRegistry() { const value=useContext(Context); if(!value) throw new Error('RegistryProvider is missing'); return value; }
