import axios, { type AxiosInstance } from "axios"

// ==============================
// 🧩 Interfaces
// ==============================
export interface Device {
  id: string
  name: string
  ip: string
  roomId?: string
}

export interface Room {
  name: string
  icon: string
  lamps?: string[]
}


// Updated Schedule interface to match backend structure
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


// Update your Scene interface to match backend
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

export interface ApiResponse<T> {
  status?: string
  message?: string
  error?: string
  data?: T
}

const PRESET_SCENES: PresetScene[] = [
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

// ==============================
// ⚙️ API Base Config
// ==============================
const API_BASE_URL = "http://192.168.100.15"

class ApiService {
  private client: AxiosInstance

  constructor() {
    this.client = axios.create({
      baseURL: API_BASE_URL,
      timeout: 10000,
      headers: { "Content-Type": "application/json" },
    })
    
    this.client.interceptors.response.use(
      (response) => response,
      (error) => {
        console.log("⚠️ Network or ESP unreachable:", error.message)
        return Promise.resolve({ data: { error: true, message: error.message } })
      }
    )
  }

  // ==============================
  // 💡 Device Management
  // ==============================
  async discoverDevices(): Promise<Device[]> {
    try {
      const response = await this.client.get("/api/discover")
      const data = response.data
      return [
        {
          id: data.id || "unknown",
          name: data.name || "Smart Lamp",
          ip: data.ip || API_BASE_URL,
          roomId: "",
        },
      ]
    } catch (error) {
      console.error("Error discovering devices:", error)
      return []
    }
  }

  async getDeviceInfo(): Promise<Device | null> {
    try {
      const response = await this.client.get("/api/info")
      const data = response.data
      return {
        id: data.id,
        name: data.name,
        ip: API_BASE_URL,
        roomId: "",
      }
    } catch (error) {
      console.error("Error fetching device info:", error)
      return null
    }
  }

  async getDevices(): Promise<Device[]> {
    try {
      const response = await this.client.get("/api/lamps")
      return response.data.lamps || []
    } catch (error) {
      console.error("Error getting devices:", error)
      return []
    }
  }

  async getDevice(id: string): Promise<Device | null> {
    try {
      const response = await this.client.get(`/api/lamp?id=${id}`)
      return response.data
    } catch (error) {
      console.error("Error getting device:", error)
      return null
    }
  }

  async addDevice(id: string, name: string): Promise<"success" | "exists" | "error"> {
    try {
      const response = await this.client.post("/api/device/add", { id, name })
      if (response.data?.status === "success") return "success"
      if (response.data?.status === "exists") return "exists"
      return "error"
    } catch (error: any) {
      console.error("Error adding device:", error.response?.data || error.message)
      return "error"
    }
  }

  async renameDevice(id: string, name: string): Promise<boolean> {
    try {
      const response = await this.client.post("/api/device/rename", { id, name })
      return response.data?.status === "success"
    } catch (error: any) {
      console.error("Rename error:", error.response?.data || error.message)
      return false
    }
  }

  async removeDevice(id: string): Promise<void> {
    try {
      await this.client.post("/api/device/remove", { id })
    } catch (error) {
      console.error("Error removing device:", error)
      throw error
    }
  }

  async toggleLamp(id: string, isOn: boolean): Promise<{ isOn: boolean }> {
    try {
      const response = await this.client.post("/api/lamp/toggle", { id, isOn })
      return response.data
    } catch (error: any) {
      console.error('Toggle lamp error:', error)
      throw error
    }
  }

  async updateLamp(id: string, updates: { color?: string; brightness?: number; scene?: string }): Promise<void> {
    try {
      await this.client.post("/api/lamp/update", { id, ...updates })
    } catch (error: any) {
      console.error('Update lamp error:', error)
      throw error
    }
  }

  // ==============================
  // 🏠 Room Management
  // ==============================
  async getRooms(): Promise<Room[]> {
    try {
      const response = await this.client.get<ApiResponse<Room[]>>("/api/rooms")
      return response.data.data || []
    } catch {
      return [
        { name: "Living Room", icon: "🛋️", lamps: [] },
        { name: "Bedroom", icon: "🛏️", lamps: [] },
      ]
    }
  }

  async addRoom(name: string, icon: string): Promise<void> {
    await this.client.post("/api/room/add", { name, icon })
  }

  // ==============================
  // ⏰ Schedules
  // ==============================
  async getSchedules(): Promise<Schedule[]> {
    try {
      const response = await this.client.get("/api/schedules")
      console.log("📋 Raw schedules response:", response.data)
      
      // Handle different response structures
      if (response.data && Array.isArray(response.data.data)) {
        return response.data.data
      } else if (Array.isArray(response.data)) {
        return response.data
      } else if (response.data && Array.isArray(response.data.schedules)) {
        return response.data.schedules
      }
      
      console.warn("Unexpected schedules response structure:", response.data)
      return []
    } catch (error) {
      console.error("❌ Error getting schedules:", error)
      return []
    }
  }

  async addSchedule(schedule: SchedulePayload): Promise<{ id?: string }> {
    try {
      console.log("📤 Adding schedule:", schedule)
      const response = await this.client.post("/api/schedule/add", schedule)
      console.log("✅ Add schedule response:", response.data)
      return response.data || {}
    } catch (error: any) {
      console.error("❌ Error adding schedule:", error.response?.data || error.message)
      throw error
    }
  }

  async updateSchedule(schedule: SchedulePayload): Promise<void> {
    try {
      console.log("📤 Updating schedule:", schedule)
      const response = await this.client.post("/api/schedule/update", schedule)
      console.log("✅ Update schedule response:", response.data)
    } catch (error: any) {
      console.error("❌ Error updating schedule:", error.response?.data || error.message)
      throw error
    }
  }

  async deleteSchedule(id: string): Promise<void> {
    try {
      console.log("🗑️ Deleting schedule:", id)
      await this.client.post("/api/schedule/delete", { id })
      console.log("✅ Delete schedule success")
    } catch (error: any) {
      console.error("❌ Error deleting schedule:", error.response?.data || error.message)
      throw error
    }
  }

  async toggleSchedule(id: string, active: boolean): Promise<void> {
    try {
      console.log("🔘 Toggling schedule:", { id, active })
      await this.client.post("/api/schedule/toggle", { id, active })
      console.log("✅ Toggle schedule success")
    } catch (error: any) {
      console.error("❌ Error toggling schedule:", error.response?.data || error.message)
      throw error
    }
  }

  // =======================
// 🎨 Scene Management 
// =========================

/**
 * Get all scenes from backend
 */
async getScenes(): Promise<Scene[]> {
  try {
    const response = await this.client.get<{ scenes: Scene[] }>("/api/scenes");
    return response.data.scenes || [];
  } catch (error) {
    console.error('Error getting scenes:', error);
    return [];
  }
}


/**
 * Activate a scene on specific device
 */
async activateScene(sceneId: string, lampId: string): Promise<boolean> {
  try {
    console.log(`🎭 Activating scene: ${sceneId} on lamp: ${lampId}`);
    
    const payload = { 
      sceneId: sceneId,
      lampId: lampId
    };
    
    console.log('📤 Sending payload:', payload);
    
    const response = await this.client.post("/api/scene/activate", payload);
    
    console.log('📥 Response:', response.data);
    
    return response.data?.status === "success";
  } catch (error: any) {
    console.error('❌ Error activating scene:', error);
    console.error('Error details:', error.response?.data || error.message);
    throw error;
  }
}

/**
 * Create new scene
 */
async createScene(scene: Omit<Scene, 'id'> & { id?: string }): Promise<string> {
  try {
    const response = await this.client.post("/api/scene/add", scene);
    return response.data?.id || scene.id || '';
  } catch (error) {
    console.error('Error creating scene:', error);
    throw error;
  }
}

/**
 * Update existing scene
 */
async updateScene(scene: Scene): Promise<boolean> {
  try {
    const response = await this.client.post("/api/scene/update", scene);
    return response.data?.status === "success";
  } catch (error) {
    console.error('Error updating scene:', error);
    throw error;
  }
}

/**
 * Delete scene
 */
async deleteScene(sceneId: string): Promise<boolean> {
  try {
    const response = await this.client.post("/api/scene/delete", { id: sceneId });
    return response.data?.status === "success";
  } catch (error) {
    console.error('Error deleting scene:', error);
    throw error;
  }
}

/**
 * Get preset scenes (fallback if backend is empty)
 */
async getPresetScenes(): Promise<Scene[]> {
  try {
    console.log('🔄 Checking backend for scenes...');
    
    // First try to get scenes from backend
    const backendScenes = await this.getScenes();
    
    console.log(`📋 Backend returned ${backendScenes.length} scenes`);
    
    if (backendScenes.length > 0) {
      return backendScenes;
    }
    
    // Fallback to local presets if backend is empty
    console.log('⚡ No scenes in backend, using local presets');
    const localScenes = PRESET_SCENES.map(preset => ({
      id: preset.id,
      name: preset.name,
      color: preset.colors[0],
      brightness: preset.brightness,
      lampIds: []
    }));
    
    console.log(`🎨 Generated ${localScenes.length} local scenes`);
    return localScenes;
    
  } catch (error) {
    console.error('❌ Error getting scenes, using local presets:', error);
    // Fallback to local presets
    const localScenes = PRESET_SCENES.map(preset => ({
      id: preset.id,
      name: preset.name,
      color: preset.colors[0],
      brightness: preset.brightness,
      lampIds: []
    }));
    console.log(`🎨 Fallback: Using ${localScenes.length} local scenes`);
    return localScenes;
  }
}

/**
 * Get local preset scenes (sync version) - ADD THIS METHOD
 */
getPresetScenesSync(): PresetScene[] {
  return PRESET_SCENES;
}


  // ==============================
  // 🎭 Effects Management
  // ==============================

  /**
   * Get all available effects
   */
  async getEffects(): Promise<EffectsResponse> {
    try {
      const response = await this.client.get<EffectsResponse>("/api/effects");
      return response.data;
    } catch (error) {
      console.error('Error getting effects:', error);
      // Return fallback effects if backend is unavailable
      return {
        effects: [
          { name: 'rainbow', active: false },
          { name: 'fire', active: false },
          { name: 'pulse', active: false },
          { name: 'twinkle', active: false }
        ],
        activeEffect: '',
        totalEffects: 4
      };
    }
  }

  /**
   * Activate an effect on a specific lamp
   */
  async activateEffect(lampId: string, config: EffectActivationRequest): Promise<boolean> {
    try {
      console.log(`🎭 Activating effect: ${config.effect} on lamp: ${lampId}`);
      
      const payload = {
        lampId: lampId,
        effect: config.effect,
        speed: config.speed || 50,
        brightness: config.brightness || 80,
        hue: config.hue || 0
      };
      
      console.log('📤 Sending effect payload:', payload);
      
      const response = await this.client.post("/api/effect/activate", payload);
      
      console.log('📥 Effect activation response:', response.data);
      
      return response.data?.status === "success";
    } catch (error: any) {
      console.error('❌ Error activating effect:', error);
      console.error('Error details:', error.response?.data || error.message);
      throw error;
    }
  }

  /**
   * Stop active effect on a lamp
   */
async stopEffect(lampId: string): Promise<boolean> {
  try {
    console.log(`⏹️ Stopping effect on lamp: ${lampId}`);
    
    // ✅ Send as raw JSON in request body
    const response = await this.client.post("/api/effect/stop", 
      { lampId: lampId },
      { headers: { 'Content-Type': 'application/json' } }
    );
    
    console.log('📥 Stop effect response:', response.data);
    
    return response.data?.status === "success" || response.data?.message?.includes("stopped");
  } catch (error: any) {
    console.error('❌ Error stopping effect:', error);
    console.error('Error details:', error.response?.data || error.message);
    throw error;
  }
}

async pauseEffect(lampId: string): Promise<boolean> {
  try {
    console.log(`⏸️ Pausing effect on lamp: ${lampId}`);
    
    // ✅ Send as raw JSON in request body  
    const response = await this.client.post("/api/effect/pause", 
      { lampId: lampId },
      { headers: { 'Content-Type': 'application/json' } }
    );
    
    console.log('📥 Pause effect response:', response.data);
    
    return response.data?.status === "success" || response.data?.message?.includes("paused");
  } catch (error: any) {
    console.error('❌ Error pausing effect:', error);
    console.error('Error details:', error.response?.data || error.message);
    throw error;
  }
}

  /**
 * Get current effect status
 */
  async getEffectStatus(): Promise<{ active: boolean; currentEffect: string }> {
    try {
      const response = await this.client.get<{ active: boolean; currentEffect: string }>("/api/effect/status");
      return response.data;
    } catch (error: any) {
      console.error('❌ Error getting effect status:', error);
      // Return default status if backend is unavailable
      return { active: false, currentEffect: '' };
    }
  }


}

  export default new ApiService()