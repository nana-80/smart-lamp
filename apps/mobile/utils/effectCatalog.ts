import type { Effect } from '../../../packages/api-client';
export type EffectName = Effect['name'];
export const effectLabels: Record<EffectName,string> = {
  "static": "Static",
  "pulse": "Pulse",
  "candle": "Candlelight",
  "ocean": "Ocean",
  "rainbow": "Rainbow",
  "wipe": "Colour wipe",
  "breathing": "Breathing",
  "colour-flow": "Colour flow",
  "rgb-cycle": "RGB cycle",
  "seven-colour": "Seven-colour cycle",
  "fireplace": "Fireplace",
  "heartbeat": "Heartbeat",
  "sunset": "Sunset",
  "aurora": "Aurora",
  "lavender": "Lavender",
  "moonlight": "Moonlight",
  "sunrise": "Sunrise",
  "starlight": "Starlight",
  "rainbow-flow": "Rainbow flow",
  "running-lights": "Running lights",
  "meteor": "Meteor",
  "colour-wave": "Colour wave",
  "comet": "Comet",
  "scanner": "Scanner",
  "centre-burst": "Centre burst",
  "sparkle": "Sparkle",
  "twinkle": "Twinkle",
  "fire": "Fire",
  "ocean-waves": "Ocean waves"
};
export const lampEffects: readonly EffectName[] = [
  'breathing','colour-flow','rgb-cycle','seven-colour','candle','fireplace','heartbeat','pulse',
  'sunset','ocean','aurora','lavender','moonlight','sunrise','starlight',
];
export const stripEffects: readonly EffectName[] = [
  'rainbow','rainbow-flow','running-lights','meteor','colour-wave','wipe','comet','scanner',
  'centre-burst','sparkle','twinkle','fire','ocean-waves','aurora','breathing',
];
export const effectHasSpeed = (name: EffectName) => name !== 'static' && name !== 'rainbow';
