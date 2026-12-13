export const deviceIconLabels = {
  sofa: 'Living room', bedroom: 'Bedroom', kitchen: 'Kitchen', bathroom: 'Bathroom',
  dining: 'Dining room', office: 'Office', entrance: 'Entrance', garage: 'Garage',
  garden: 'Garden', balcony: 'Balcony', tv: 'TV area', gaming: 'Gaming area',
  ceiling: 'Ceiling', desk: 'Desk', bedside: 'Bedside', reading: 'Reading area',
} as const;

export type DeviceIconKey = keyof typeof deviceIconLabels;

export function isDeviceIconKey(value: unknown): value is DeviceIconKey {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(deviceIconLabels, value);
}

export function deviceIconKey(value: unknown): DeviceIconKey {
  return isDeviceIconKey(value) ? value : 'sofa';
}
