import { validState, type DeviceState } from './index';
export type StreamResult = 'applied' | 'ignored' | 'resync';
export interface StateEvent { type: 'state'; state: DeviceState; commandId?: string; }
const clone = (state: DeviceState): DeviceState => JSON.parse(JSON.stringify(state)) as DeviceState;
/** Reconciles already-authenticated messages. It does not open or authenticate a WebSocket. */
export class StateReconciler {
  private current: DeviceState | null = null;
  private needsSnapshot = true;
  get state(): DeviceState | null { return this.current ? clone(this.current) : null; }
  get stale(): boolean { return this.needsSnapshot; }
  disconnected(): void { this.needsSnapshot = true; }
  acceptSnapshot(value: unknown): boolean {
    if (!validState(value)) return false;
    if (this.current && value.bootId === this.current.bootId && value.revision < this.current.revision) return false;
    this.current = clone(value); this.needsSnapshot = false; return true;
  }
  receive(value: unknown): StreamResult {
    if (!value || typeof value !== 'object' || Array.isArray(value)) { this.needsSnapshot = true; return 'resync'; }
    const event = value as Record<string,unknown>;
    if (event.type !== 'state' || !validState(event.state) || (event.commandId !== undefined && typeof event.commandId !== 'string')) { this.needsSnapshot = true; return 'resync'; }
    const incoming = event.state;
    if (this.needsSnapshot || !this.current) { this.needsSnapshot = true; return 'resync'; }
    if (incoming.bootId !== this.current.bootId) { this.needsSnapshot = true; return 'resync'; }
    if (incoming.revision < this.current.revision) return 'ignored';
    if (incoming.revision === this.current.revision) {
      const a=incoming, b=this.current;
      if (a.power!==b.power || a.brightness!==b.brightness || a.color.r!==b.color.r || a.color.g!==b.color.g || a.color.b!==b.color.b || a.effect.name!==b.effect.name || a.effect.periodMs!==b.effect.periodMs) { this.needsSnapshot=true; return 'resync'; }
      return 'ignored';
    }
    if (incoming.revision !== this.current.revision + 1) { this.needsSnapshot = true; return 'resync'; }
    this.current = clone(incoming); return 'applied';
  }
}
