import AsyncStorage from '@react-native-async-storage/async-storage';

export interface SceneDraft { id: string; name: string; color: string; brightness: number; deviceId?: string }
export interface DraftStorage { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void> }
const KEY = '@euphoria/scene-drafts/v1';
const valid = (v: unknown): v is SceneDraft => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const d = v as Record<string, unknown>;
  return Object.keys(d).every(key => ['id','name','color','brightness','deviceId'].includes(key)) &&
    typeof d.id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(d.id) &&
    typeof d.name === 'string' && d.name.trim().length > 0 && d.name.length <= 64 &&
    typeof d.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(d.color) &&
    typeof d.brightness === 'number' && Number.isInteger(d.brightness) && d.brightness >= 0 && d.brightness <= 100 &&
    (d.deviceId === undefined || (typeof d.deviceId === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(d.deviceId)));
};
/** Local design drafts only; these are never sent to a device by this store. */
export class SceneDraftStore {
  private queue: Promise<void> = Promise.resolve();
  constructor(private readonly storage: DraftStorage = AsyncStorage) {}
  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const result = this.queue.then(fn); this.queue = result.then(() => undefined, () => undefined); return result;
  }
  private async read(): Promise<SceneDraft[]> {
    const raw = await this.storage.getItem(KEY); const items: unknown = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(items) || items.length > 128 || !items.every(valid) || new Set(items.map(x => x.id)).size !== items.length) throw new Error('Unable to read scene drafts');
    return items.map(item => ({...item}));
  }
  list(): Promise<SceneDraft[]> { return this.serial(() => this.read()); }
  save(draft: SceneDraft): Promise<void> {
    return this.serial(async () => {
      if (!valid(draft)) throw new Error('Invalid scene draft');
      const items = await this.read(); const index = items.findIndex(item => item.id === draft.id);
      if (index < 0) { if (items.length >= 128) throw new Error('Too many scene drafts'); items.push({...draft}); }
      else items[index] = {...draft};
      await this.storage.setItem(KEY, JSON.stringify(items));
    });
  }
  detachDevice(deviceId: string): Promise<void> {
    return this.serial(async () => {
      const items = await this.read();
      if (!items.some(item => item.deviceId === deviceId)) return;
      const next = items.map(item => {
        if (item.deviceId !== deviceId) return item;
        const copy = {...item};
        delete copy.deviceId;
        return copy;
      });
      await this.storage.setItem(KEY, JSON.stringify(next));
    });
  }

  remove(id: string): Promise<void> {
    return this.serial(async () => {
      const items = await this.read(); const next = items.filter(item => item.id !== id);
      if (next.length === items.length) throw new Error('Scene draft not found');
      await this.storage.setItem(KEY, JSON.stringify(next));
    });
  }
}
export const sceneDrafts = new SceneDraftStore();
