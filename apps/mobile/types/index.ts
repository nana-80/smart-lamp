export interface Lamp {
  id: string;
  name: string;
  color: string;
  brightness: number;
  isOn: boolean;
  room?: string;
}

export interface Device {
  id: string;
  name: string;
  type: string;
  ip: string;
  signal: number;
  lastKnownIp?: string; 
  lastSeen?: Date; 
}

export interface Room {
  id: string;
  name: string;
  icon: string;
  lampCount: number;
  lampIds: string[];
}

export interface Schedule {
  id: string
  name: string
  targetType: "lamp" | "room"
  targetId: string
  timeIn: string
  timeOut?: string
  disableTimeOut?: boolean
  repeatDays: boolean[]
  brightness: number
  color: string
  active: boolean
}

export interface SchedulePayload {
  id?: string
  name: string
  targetType: "lamp" | "room"
  targetId: string
  timeIn: string
  timeOut?: string
  disableTimeOut?: boolean
  repeatDays: boolean[]
  brightness: number
  color: string
  active: boolean
}

export interface Scene {
  id: string;
  name: string;
  color: string;        
  brightness: number;
  lampIds: string[];    
}


export interface PresetScene {
  id: string;
  name: string;
  gradient: string[];  // Array of colors for gradient
  colors: string[];    // Primary colors from the scene
  brightness: number;
}

export interface Effect {
  name: string;
  active: boolean;
}

export interface EffectActivationRequest {
  effect: string;
  speed?: number;
  brightness?: number;
  hue?: number;
}

export interface EffectsResponse {
  effects: Effect[];
  activeEffect: string;
  totalEffects: number;
}

//
export const PRESET_SCENES: PresetScene[] = [
  {
    id: 'sunset',
    name: 'Sunset',
    gradient: ['#FF6B6B', '#FFE66D'],
    colors: ['#FF6B6B', '#FFE66D'],
    brightness: 80
  },
  {
    id: 'ocean',
    name: 'Ocean', 
    gradient: ['#4ECDC4', '#556270'],
    colors: ['#4ECDC4', '#556270'],
    brightness: 70
  },
  {
    id: 'romantic',
    name: 'Romantic',
    gradient: ['#FF9A8B', '#FF6B88', '#FF99AC'],
    colors: ['#FF9A8B', '#FF6B88'],
    brightness: 60
  },
  {
    id: 'purple-dream',
    name: 'Purple Dream',
    gradient: ['#667eea', '#764ba2'],
    colors: ['#667eea', '#764ba2'],
    brightness: 75
  },
  {
    id: 'pink-party',
    name: 'Pink Party', 
    gradient: ['#f093fb', '#f5576c'],
    colors: ['#f093fb', '#f5576c'],
    brightness: 90
  },
  {
    id: 'blue-focus',
    name: 'Blue Focus',
    gradient: ['#4facfe', '#00f2fe'],
    colors: ['#4facfe', '#00f2fe'],
    brightness: 85
  },
  {
    id: 'green-relax',
    name: 'Green Relax',
    gradient: ['#43e97b', '#38f9d7'],
    colors: ['#43e97b', '#38f9d7'],
    brightness: 65
  },
  {
    id: 'golden-hour',
    name: 'Golden Hour',
    gradient: ['#fa709a', '#fee140'],
    colors: ['#fa709a', '#fee140'],
    brightness: 75
  },
  {
    id: 'soft-morning',
    name: 'Soft Morning',
    gradient: ['#a8edea', '#fed6e3'],
    colors: ['#a8edea', '#fed6e3'],
    brightness: 50
  },
];

