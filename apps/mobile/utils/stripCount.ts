/** Resolve addressable pixel counts without rounding partial pixels or guessing device limits. */
export type StripBounds = { min: number; max: number };

function boundsValid(bounds: StripBounds): boolean {
  return Number.isSafeInteger(bounds.min) && Number.isSafeInteger(bounds.max) &&
    bounds.min >= 1 && bounds.max >= bounds.min;
}

export function validateStripCount(value: string, bounds: StripBounds): number | null {
  const text = value.trim();
  if (!boundsValid(bounds) || !/^[0-9]+$/.test(text)) return null;
  const count = Number(text);
  return Number.isSafeInteger(count) && count >= bounds.min && count <= bounds.max ? count : null;
}

export function calculateStripCount(density: string, length: string, bounds: StripBounds): number | null {
  const perMetre = density.trim(), metres = length.trim();
  if (!boundsValid(bounds) || !/^[0-9]+$/.test(perMetre) || !/^[0-9]+(?:\.[0-9]{1,6})?$/.test(metres)) return null;
  const [whole, fraction = ''] = metres.split('.');
  const scale = 10 ** fraction.length;
  const numerator = Number(whole) * scale + Number(fraction || '0');
  const product = Number(perMetre) * numerator;
  if (!Number.isSafeInteger(product) || product <= 0 || product % scale !== 0) return null;
  return validateStripCount(String(product / scale), bounds);
}
