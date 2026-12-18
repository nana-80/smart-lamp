import type { components } from '../protocol-types/openapi';

export type DeviceState = components['schemas']['State'];
export type StatePatch = components['schemas']['StatePatch'];
export type StateGuard = Pick<DeviceState,'bootId'|'revision'>;
export type Scene = components['schemas']['Scene'];
export type DeviceSchedule = components['schemas']['DeviceSchedule'];
export type ScheduleInventory = components['schemas']['ScheduleInventory'];

/** Implementations must verify the device's TLS identity and authenticate each request.
 * No production transport is supplied until the Part 04 trust and key lifecycle exists. */
export interface TrustedTransport {
  request(method: 'GET' | 'PATCH' | 'POST' | 'PUT' | 'DELETE', path: string, options?: { commandId: string; body?: {productType:'lamp'|'strip'} | {ledCount:number} | (StatePatch & {expected?:StateGuard}) | Scene | DeviceSettings | WifiChange | WifiConfirmation | DeviceSchedule }): Promise<unknown>;
}
export class DeviceRequestError extends Error {
  constructor(readonly status: number, readonly code?: string) { super(`Light rejected request (${status}).`); }
}
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const integer = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const rgb = (v: unknown): boolean => isObject(v) && Object.keys(v).length === 3 && ['r','g','b'].every(k => integer(v[k],0,255));
export type Effect = components['schemas']['Effect'];
export const effectNames = ["static", "pulse", "candle", "ocean", "rainbow", "wipe", "breathing", "colour-flow", "rgb-cycle", "seven-colour", "fireplace", "heartbeat", "sunset", "aurora", "lavender", "moonlight", "sunrise", "starlight", "rainbow-flow", "running-lights", "meteor", "colour-wave", "comet", "scanner", "centre-burst", "sparkle", "twinkle", "fire", "ocean-waves"] as const satisfies readonly Effect['name'][];
const knownEffect = (value: unknown): value is Effect['name'] => effectNames.some(name => name === value);
const effect = (v: unknown): boolean => isObject(v) && Object.keys(v).length === 2 && knownEffect(v.name) && integer(v.periodMs,1000,10000);
const validEffects = (value: unknown): value is Effect['name'][] =>
  Array.isArray(value) && value.length <= effectNames.length && value.every(knownEffect) &&
  value.includes('static') && new Set(value).size === value.length;
export function validPatch(v: unknown): v is StatePatch {
  if (!isObject(v)) return false;
  const keys = Object.keys(v);
  return keys.length > 0 && keys.every(k => {
    switch(k) {
      case 'power': return typeof v.power === 'boolean';
      case 'brightness': return integer(v.brightness,0,100);
      case 'color': return rgb(v.color);
      case 'effect': return effect(v.effect);
      default: return false;
    }
  });
}
export function validState(v: unknown): v is DeviceState {
  return isObject(v) && Object.keys(v).length === 6 && typeof v.power === 'boolean' && integer(v.brightness,0,100) && rgb(v.color) && effect(v.effect) && integer(v.revision,0,4294967295) && typeof v.bootId === 'string' && v.bootId.length > 0 && v.bootId.length <= 64;
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const sceneId = /^[A-Za-z0-9_-]{1,64}$/;
const utf8Bytes = (s: string): number => {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n++;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff) {
      if (++i >= s.length || s.charCodeAt(i) < 0xdc00 || s.charCodeAt(i) > 0xdfff) return Infinity;
      n += 4;
    } else if (c >= 0xdc00 && c <= 0xdfff) return Infinity;
    else n += 3;
  }
  return n;
};
export function validScene(v: unknown): v is Scene {
  if (!isObject(v) || Object.keys(v).length !== 6 || typeof v.id !== 'string' || !sceneId.test(v.id) ||
      typeof v.name !== 'string' || v.name.length === 0 || v.name.includes('\0') || utf8Bytes(v.name) > 64) return false;
  return validPatch({power:v.power, brightness:v.brightness, color:v.color, effect:v.effect});
}
export type DeviceInfo = components['schemas']['DeviceInfo'];
export type DeviceSettings = components['schemas']['DeviceSettings'];
export type WifiChange = components['schemas']['WifiChangeRequest'];
type WifiConfirmation = components['schemas']['WifiConfirmation'];
type DeviceAction = components['schemas']['DeviceAction'];

export function validDeviceSettings(value: unknown): value is DeviceSettings {
  return isObject(value) && (value.powerOn === 'off' || value.powerOn === 'on' || value.powerOn === 'restore') &&
    integer(value.transitionMs,0,3000);
}

function validStrip(value: unknown): boolean {
  return isObject(value) && integer(value.min,1,Number.MAX_SAFE_INTEGER) &&
    integer(value.max,value.min,Number.MAX_SAFE_INTEGER) && value.restartRequired === false &&
    (value.count === 0 || integer(value.count,value.min,value.max));
}

function validDeviceInfo(value: unknown): value is DeviceInfo {
  return isObject(value) && typeof value.id === 'string' && /^euphoria-[0-9a-f]{12}$/.test(value.id) &&
    typeof value.name === 'string' && typeof value.productType === 'string' &&
    typeof value.model === 'string' && typeof value.firmwareVersion === 'string' &&
    value.protocolVersion === '1' && typeof value.bootId === 'string' && value.bootId.length > 0 &&
    Array.isArray(value.capabilities) && value.capabilities.every(item => typeof item === 'string') &&
    (value.strip === undefined ? !value.capabilities.includes('strip-count-v1') :
      value.productType === 'strip' && value.capabilities.includes('strip-count-v1') && validStrip(value.strip)) &&
    (value.effects === undefined || validEffects(value.effects)) &&
    validDeviceSettings(value.settings) && isObject(value.network) && typeof value.network.ssid === 'string' &&
    typeof value.network.ipAddress === 'string' && (value.network.trialId === null ||
      (typeof value.network.trialId === 'string' && uuid.test(value.network.trialId)));
}

export class DeviceClient {
  constructor(private readonly transport: TrustedTransport) {}
  async configureProduct(commandId:string,productType:'lamp'|'strip'):Promise<DeviceInfo> {
    if(!uuid.test(commandId) || !['lamp','strip'].includes(productType)) throw new Error('Invalid product selection');
    await this.transport.request('PUT','/v1/device/settings',{commandId,body:{productType}});
    const profile=await this.getDevice();
    if(profile.productType!==productType) throw new Error('The light did not confirm its product type.');
    return profile;
  }
  async getScheduleInventory(): Promise<ScheduleInventory> {
    const result = await this.transport.request('GET','/v1/schedules/__inventory');
    const action = (value: unknown) => isObject(value) && integer(value.minute,-1,1439) &&
      [0,30,60,300,600,900,1200,1800,3600].some(duration=>duration===value.fadeSeconds) &&
      (value.minute!==-1 || value.fadeSeconds===0);
    if (!isObject(result) || !integer(result.utc,0,4294967295) || !Array.isArray(result.entries) ||
        result.entries.length>8 || !result.entries.every(entry=>isObject(entry) &&
          typeof entry.id==='string' && sceneId.test(entry.id) && typeof entry.enabled==='boolean' &&
          integer(entry.days,1,127) && action(entry.on) && action(entry.off)) ||
        new Set(result.entries.map(entry=>entry.id)).size!==result.entries.length) throw new Error('Invalid light schedule inventory.');
    return result as ScheduleInventory;
  }
  async syncSchedule(id: string, commandId: string, definition: DeviceSchedule | null, verifyRemoval=false): Promise<void> {
    if (!sceneId.test(id) || id==='__inventory' || !uuid.test(commandId)) throw new Error('Invalid schedule identity');
    const path = '/v1/schedules/' + id;
    if (definition) {
      await this.transport.request('PUT',path,{commandId,body:definition});
      const result=await this.transport.request('GET',path);
      if (!isObject(result) || result.enabled!==definition.enabled || result.warm!==definition.warm ||
          result.days!==definition.days || result.validUntil!==definition.validUntil ||
          JSON.stringify(result.offsets)!==JSON.stringify(definition.offsets) ||
          !(['on','off'] as const).every(key=>{
            const action=result[key];
            return isObject(action) && action.minute===definition[key].minute && action.fadeSeconds===definition[key].fadeSeconds;
          })) throw new Error('The light did not confirm the schedule');
      return;
    }
    await this.transport.request('DELETE',path,{commandId});
    if (verifyRemoval) {
      try {
        await this.transport.request('GET',path);
      } catch (error) {
        if (error instanceof DeviceRequestError && error.status===404 && error.code==='missing_schedule') return;
        throw error;
      }
      throw new Error('The light still reports this room schedule after deletion.');
    }
  }
  async getDevice(): Promise<DeviceInfo> {
    const result = await this.transport.request('GET','/v1/device');
    if (!validDeviceInfo(result)) throw new Error('Invalid device information');
    return result;
  }
  async getEffects(): Promise<Effect['name'][]> {
    const result = await this.transport.request('GET','/v1/effects');
    if (!isObject(result) || !validEffects(result.effects)) throw new Error('Invalid effect catalogue');
    return result.effects;
  }
  async configureStrip(id: string, commandId: string, count: number): Promise<DeviceInfo> {
    const before = await this.getDevice();
    if (before.id !== id || !before.strip || !uuid.test(commandId) ||
        !integer(count,before.strip.min,before.strip.max)) throw new Error('Check the strip and its supported LED range.');
    if (before.strip.count === count) return before;
    const ack = await this.transport.request('PUT','/v1/device/settings',{commandId,body:{ledCount:count}});
    if (!isObject(ack) || ack.ledCount !== count || ack.restartRequired !== false)
      throw new Error('The strip did not acknowledge the LED count.');
    const after = await this.getDevice();
    if (after.id !== id || after.strip?.count !== count) throw new Error('LED count was not confirmed. Retry saving.');
    return after;
  }
  async updateDeviceSettings(commandId: string, settings: DeviceSettings): Promise<DeviceSettings> {
    if (!uuid.test(commandId) || !validDeviceSettings(settings)) throw new Error('Invalid device settings');
    const result = await this.transport.request('PUT','/v1/device/settings',{commandId, body:settings});
    if (!validDeviceSettings(result)) throw new Error('Device did not confirm the settings');
    return result;
  }
  async beginWifiChange(commandId: string, wifi: WifiChange): Promise<void> {
    if (typeof wifi.ssid !== 'string' || typeof wifi.password !== 'string' || !wifi.ssid.trim() ||
        wifi.ssid.includes('\0') || wifi.password.includes('\0') || utf8Bytes(wifi.ssid)>32 ||
        (wifi.password.length > 0 && utf8Bytes(wifi.password)<8) || utf8Bytes(wifi.password)>64) {
      throw new Error('Check the Wi-Fi network name and password length.');
    }
    await this.deviceAction(commandId,'/v1/device/wifi','accepted',wifi);
  }
  async confirmWifiChange(commandId: string, trialId: string): Promise<void> {
    if (!uuid.test(trialId)) throw new Error('Invalid Wi-Fi trial');
    await this.deviceAction(commandId,'/v1/device/wifi/confirm','wifi-committed',{trialId});
  }
  async restartDevice(commandId: string): Promise<void> {
    await this.deviceAction(commandId,'/v1/device/restart','accepted');
  }
  async factoryResetDevice(commandId: string): Promise<void> {
    await this.deviceAction(commandId,'/v1/device/factory-reset','reset-confirmed');
  }
  private async deviceAction(commandId: string, path: string, status: DeviceAction['status'], body?: WifiChange | WifiConfirmation): Promise<void> {
    if (!uuid.test(commandId)) throw new Error('Invalid command ID');
    const result = await this.transport.request('POST',path,{commandId,body});
    if (!isObject(result) || result.commandId !== commandId || result.status !== status) throw new Error('Device confirmation was unavailable');
  }
  async getState(): Promise<DeviceState> {
    const result = await this.transport.request('GET','/v1/state');
    if (!validState(result)) throw new Error('Invalid device state response');
    return result;
  }
  async updateState(commandId: string, patch: StatePatch, expected?: StateGuard): Promise<DeviceState> {
    if (!uuid.test(commandId) || !validPatch(patch)) throw new Error('Invalid state command');
    if (expected && (!expected.bootId || expected.bootId.length>64 || expected.bootId.includes('\0') ||
        !integer(expected.revision,0,4294967295))) throw new Error('Invalid state precondition');
    const result = await this.transport.request('PATCH','/v1/state',{ commandId,
      body:expected ? {...patch,expected:{bootId:expected.bootId,revision:expected.revision}} : patch });
    if (!validState(result)) throw new Error('Invalid device state response');
    return result;
  }
  async listScenes(): Promise<Scene[]> {
    const result = await this.transport.request('GET','/v1/scenes');
    if (!isObject(result) || Object.keys(result).length !== 1 || !Array.isArray(result.scenes) ||
        result.scenes.length > 16 || !result.scenes.every(validScene) ||
        new Set(result.scenes.map((scene: Scene) => scene.id)).size !== result.scenes.length) throw new Error('Invalid scene list response');
    return result.scenes;
  }
  async saveScene(commandId: string, scene: Scene, update = false): Promise<Scene> {
    if (!uuid.test(commandId) || !validScene(scene)) throw new Error('Invalid scene command');
    const result = await this.transport.request(update ? 'PUT' : 'POST', update ? `/v1/scenes/${scene.id}` : '/v1/scenes', {commandId, body:scene});
    if (!validScene(result) || result.id !== scene.id) throw new Error('Invalid scene response');
    return result;
  }
  async deleteScene(commandId: string, id: string): Promise<void> {
    if (!uuid.test(commandId) || typeof id !== 'string' || !sceneId.test(id)) throw new Error('Invalid scene command');
    await this.transport.request('DELETE', `/v1/scenes/${id}`, {commandId});
  }
  async applyScene(commandId: string, id: string): Promise<DeviceState> {
    if (!uuid.test(commandId) || typeof id !== 'string' || !sceneId.test(id)) throw new Error('Invalid scene command');
    const result = await this.transport.request('POST', `/v1/scenes/${id}/apply`, {commandId});
    if (!validState(result)) throw new Error('Invalid device state response');
    return result;
  }
}
