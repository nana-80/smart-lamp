import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { deviceIconKey, isDeviceIconKey, type DeviceIconKey } from './deviceIcons';
import { validState, type DeviceState } from '../../../packages/api-client';

export type ConnectionStatus = 'online' | 'connecting' | 'reconnecting' | 'unavailable';
export interface RegisteredDevice {
  id: string;
  name: string;
  productType: string;
  icon?: DeviceIconKey;
  endpoint?: string;
  lastKnownState?: DeviceState;
}
export type DevicePersonalisation = Partial<Pick<RegisteredDevice, 'name' | 'icon'>>;
export interface RegistryStore { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void>; }
const KEY = '@euphoria/device-registry/v1';
const idPattern = /^[A-Za-z0-9_-]{1,64}$/;
function validEndpoint(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 512) return false;
  try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password && u.pathname === '/' && !u.search && !u.hash; } catch { return false; }
}
function validRecord(value: unknown): value is RegisteredDevice {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const r = value as Record<string, unknown>;
  return Object.keys(r).every(k => ['id','name','productType','icon','endpoint','lastKnownState'].includes(k)) &&
    typeof r.id === 'string' && idPattern.test(r.id) && typeof r.name === 'string' && r.name.trim().length > 0 && r.name.length <= 64 &&
    typeof r.productType === 'string' && r.productType.length > 0 && r.productType.length <= 64 &&
    (r.icon === undefined || (typeof r.icon === 'string' && r.icon.length <= 64)) &&
    (r.endpoint === undefined || validEndpoint(r.endpoint)) && (r.lastKnownState === undefined || validState(r.lastKnownState));
}
function clone<T>(value: T): T { return JSON.parse(JSON.stringify(value)) as T; }
/** Registration is durable and independent of network discovery. Pairing secrets belong in secure storage. */
export class DeviceRegistry {
  private records = new Map<string, RegisteredDevice>();
  private statuses = new Map<string, ConnectionStatus>();
  private fresh = new Set<string>();
  private loaded = false;
  private queue: Promise<void> = Promise.resolve();
  constructor(private readonly store: RegistryStore = AsyncStorage) {}
  private serial<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.queue.then(operation);
    this.queue = result.then(() => undefined, () => undefined);
    return result;
  }
  async load(): Promise<void> {
    return this.serial(async () => {
      this.loaded = false;
      const raw = await this.store.getItem(KEY);
      const parsed: unknown = raw === null ? [] : JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length > 128 || !parsed.every(validRecord)) throw new Error('Invalid device registry');
      const next = new Map<string, RegisteredDevice>();
      for (const device of parsed) { if (next.has(device.id)) throw new Error('Duplicate device ID'); next.set(device.id, {...clone(device), icon: deviceIconKey(device.icon)}); }
      this.records = next; this.statuses.clear(); this.fresh.clear(); this.loaded = true;
    });
  }
  private requireLoaded() { if (!this.loaded) throw new Error('Load registry first'); }
  private async commit(next: Map<string, RegisteredDevice>) {
    await this.store.setItem(KEY, JSON.stringify([...next.values()]));
    this.records = next;
  }
  list(): (RegisteredDevice & { status: ConnectionStatus; stateIsStale: boolean })[] {
    this.requireLoaded();
    return [...this.records.values()].map(record => {
      const status = this.statuses.get(record.id) ?? 'unavailable';
      return { ...clone(record), status, stateIsStale: record.lastKnownState !== undefined && !this.fresh.has(record.id) };
    });
  }
  // Only use after the paired endpoint has authenticated and returned its ID.
  registerVerified(device: RegisteredDevice): Promise<void> {
    return this.serial(async () => {
      this.requireLoaded();
      if (!validRecord(device) || !['lamp','strip'].includes(device.productType)) throw new Error('Invalid light profile');
      const current = this.records.get(device.id);
      if (current && current.productType === device.productType && current.endpoint === device.endpoint) return;
      if (!current && this.records.size >= 128) throw new Error('Device registry full');
      const next = new Map(this.records);
      next.set(device.id,{...clone(device),name:current?.name ?? device.name,icon:deviceIconKey(current?.icon ?? device.icon)});
      await this.commit(next);
      this.fresh.delete(device.id);
      this.statuses.delete(device.id);
    });
  }
  register(device: RegisteredDevice): Promise<void> {
    return this.serial(async () => {
      this.requireLoaded(); if (!validRecord(device)) throw new Error('Invalid device');
      if (this.records.has(device.id)) throw new Error('Device already registered');
      if (this.records.size >= 128) throw new Error('Device registry full');
      const next = new Map(this.records); next.set(device.id, {...clone(device), icon: deviceIconKey(device.icon)}); await this.commit(next);
    });
  }
  rename(id: string, name: string): Promise<void> {
    return this.personalise(id, {name});
  }
  personalise(id: string, patch: DevicePersonalisation): Promise<void> {
    return this.serial(async () => {
      this.requireLoaded();
      const current = this.records.get(id);
      if (!current) throw new Error('Unknown device');
      if (patch.icon !== undefined && !isDeviceIconKey(patch.icon)) throw new Error('Invalid device icon');
      const updated = {...current, name: patch.name?.trim() ?? current.name, icon: patch.icon ?? current.icon};
      if (!validRecord(updated)) throw new Error('Invalid light name');
      const next = new Map(this.records);
      next.set(id, updated);
      await this.commit(next);
    });
  }
  updateEndpoint(id: string, endpoint: string): Promise<void> {
    return this.serial(async () => {
      this.requireLoaded(); const current = this.records.get(id); if (!current || !validEndpoint(endpoint)) throw new Error('Unknown device or invalid endpoint');
      const next = new Map(this.records); next.set(id, {...current, endpoint}); await this.commit(next);
    });
  }
  // acceptNewBoot is reserved for a freshly authenticated resync snapshot.
  observe(id: string, state: DeviceState, acceptNewBoot = false): Promise<boolean> {
    return this.serial(async () => {
      this.requireLoaded(); const current = this.records.get(id); if (!current || !validState(state)) throw new Error('Unknown device or invalid state');
      const previous = current.lastKnownState;
      if (previous && previous.bootId !== state.bootId && !acceptNewBoot) { this.fresh.delete(id); return false; }
      if (previous && previous.bootId === state.bootId && state.revision < previous.revision) return false;
      if (previous && previous.bootId === state.bootId && state.revision === previous.revision) {
        if (JSON.stringify(previous) !== JSON.stringify(state)) return false;
        if (this.statuses.get(id) === 'online') this.fresh.add(id);
        return true;
      }
      const next = new Map(this.records); next.set(id,{...current,lastKnownState:clone(state)}); await this.commit(next);
      if (this.statuses.get(id) === 'online') this.fresh.add(id); return true;
    });
  }
  setStatus(id: string, status: ConnectionStatus): void {
    this.requireLoaded(); if (!this.records.has(id)) throw new Error('Unknown device');
    if (!['online','connecting','reconnecting','unavailable'].includes(status)) throw new Error('Invalid connection status');
    this.statuses.set(id,status); if (status !== 'online') this.fresh.delete(id);
  }
  remove(id: string): Promise<void> {
    return this.serial(async () => { this.requireLoaded(); if (!this.records.has(id)) throw new Error('Unknown device'); const next = new Map(this.records); next.delete(id); await this.commit(next); this.statuses.delete(id); this.fresh.delete(id); });
  }
}


