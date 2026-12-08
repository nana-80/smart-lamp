import type { components } from '../protocol-types/openapi';

export type DeviceState = components['schemas']['State'];
export type StatePatch = components['schemas']['StatePatch'];
export type Scene = components['schemas']['Scene'];

/** Implementations must verify the device's TLS identity and authenticate each request.
 * No production transport is supplied until the Part 04 trust and key lifecycle exists. */
export interface TrustedTransport {
  request(method: 'GET' | 'PATCH' | 'POST' | 'PUT' | 'DELETE', path: string, options?: { commandId: string; body?: StatePatch | Scene }): Promise<unknown>;
}
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const integer = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const rgb = (v: unknown): boolean => isObject(v) && Object.keys(v).length === 3 && ['r','g','b'].every(k => integer(v[k],0,255));
const effect = (v: unknown): boolean => isObject(v) && Object.keys(v).length === 2 && (v.name === 'static' || v.name === 'pulse') && integer(v.periodMs,1000,10000);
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
export class DeviceClient {
  constructor(private readonly transport: TrustedTransport) {}
  async getState(): Promise<DeviceState> {
    const result = await this.transport.request('GET','/v1/state');
    if (!validState(result)) throw new Error('Invalid device state response');
    return result;
  }
  async updateState(commandId: string, patch: StatePatch): Promise<DeviceState> {
    if (!uuid.test(commandId) || !validPatch(patch)) throw new Error('Invalid state command');
    const result = await this.transport.request('PATCH','/v1/state',{ commandId, body: patch });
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
