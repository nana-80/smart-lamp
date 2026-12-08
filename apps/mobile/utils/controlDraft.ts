import type { DeviceState } from '../../../packages/api-client';

export type ControlDraft = {
  deviceId: string | undefined;
  source: DeviceState | undefined;
  colour: string;
  hexInput: string;
  brightness: number;
  power: boolean;
};

export function controlDraftFor(source: DeviceState | undefined, existing: ControlDraft | null, deviceId?: string): ControlDraft {
  if (existing && existing.deviceId === deviceId && (existing.source === source ||
    (existing.source && source && existing.source.bootId === source.bootId && existing.source.revision === source.revision))) return existing;
  const colour = source
    ? '#' + [source.color.r, source.color.g, source.color.b].map(value => value.toString(16).padStart(2, '0')).join('').toUpperCase()
    : '#DCC39A';
  return { deviceId, source, colour, hexInput: colour, brightness: source?.brightness ?? 70, power: source?.power ?? true };
}

export function updateControlDraft(source: DeviceState | undefined, previous: ControlDraft | null, updates: Partial<Omit<ControlDraft, 'source' | 'deviceId'>>, deviceId?: string): ControlDraft {
  return { ...controlDraftFor(source, previous, deviceId), ...updates };
}
