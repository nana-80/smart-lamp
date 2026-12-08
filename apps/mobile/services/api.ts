
import { type AxiosInstance } from "axios"
import { storage } from "../services/storage"
import { 
  Device, Lamp, Room, Schedule, SchedulePayload, 
  Scene, PresetScene,  EffectActivationRequest, 
  EffectsResponse, 
} from "../types"
import { PRESET_SCENES } from "../types"

// ==============================
// 🧩 Interfaces
// ==============================

export interface ApiResponse<T> {
  status?: string
  message?: string
  error?: string
  data?: T
}


// ==============================
// 🎯 Constants
// ==============================
const CACHE_TTL = 24 * 60 * 60 * 1000 // 24 hours


// ==============================
// ⚙️ API Base Config
// ==============================
class ApiService {
  private client: AxiosInstance | null = null
  private currentBaseUrl: string | null = null

  constructor() {
    // Initialize with null client - will be created when we have an IP
  }

  // ==============================
  // 🌐 Network Discovery
  // ==============================

  /**
   * Get the current base URL, discovering if necessary
   */
  private async getBaseUrl(): Promise<string> {
      if (this.currentBaseUrl && this.client) {
        return this.currentBaseUrl;
      }

      // Fallback to legacy single IP
      const cachedIp = await storage.getLampIp();
      if (cachedIp) {
        await this.initializeClient(cachedIp);
        return cachedIp;
      }

      throw new Error("No lamp IP found.");
    }

    private async getActiveDeviceId(): Promise<string | null> {
      
      const devices = await this.getDevices();
      return devices.length > 0 ? devices[0].id : null;
    }

  /**
   * Initialize axios client with a specific base URL
   */
  public async initializeClient(_baseUrl: string): Promise<void> {
    // Legacy endpoints cannot authenticate a lamp or protect control traffic.
    throw new Error("Secure lamp connection is not available yet")
  }

  async discoverDevices(): Promise<Device[]> {
    throw new Error("Secure device discovery is not available yet")
  }

  private async ensureClient(): Promise<AxiosInstance> {
    if (!this.client) await this.getBaseUrl()
    if (!this.client) throw new Error("No lamp connection available")
    return this.client
  }

  // ==============================
  // 💡 Device Management
  // ==============================
  async getDeviceInfo(): Promise<Device | null> {
    try {
      const client = await this.ensureClient()
      const response = await client.get("/api/info")
      const data = response.data
      
      return {
        id: data.id,
        name: data.name,
        type: "AkroLamp",
        ip: this.currentBaseUrl?.replace("http://", "") || "",
        signal: -50
      }
    } catch (error) {
      console.error("Error fetching device info:", error)
      return null
    }
  }

  async getLamps(): Promise<Lamp[]> {
    const client = await this.ensureClient()
    const response = await client.get("/api/lamps")
    return response.data.lamps || []
  }

  async getLamp(id: string): Promise<Lamp> {
    const client = await this.ensureClient()
    const response = await client.get("/api/lamp", { params: { id } })
    return response.data
  }

  async getRoom(name: string) {
    const client = await this.ensureClient()
    return (await client.get("/api/room", { params: { name } })).data
  }

  async controlRoom(room: string, action: string): Promise<void> {
    const client = await this.ensureClient()
    await client.post("/api/room/control", { room, action })
  }

  async applyScene(_scene: string, _room: string, _isRoom: boolean): Promise<void> {
    throw new Error("Room scenes are not supported")
  }

  async getDevices(): Promise<Device[]> {
    try {
      const client = await this.ensureClient()
      const response = await client.get("/api/lamps")
      return response.data.lamps || []
    } catch (error) {
      console.error("Error getting devices:", error)
      return []
    }
  }

  async getDevice(id: string): Promise<Device | null> {
    try {
      const client = await this.ensureClient()
      const response = await client.get(`/api/lamp?id=${id}`)
      return response.data
    } catch (error) {
      console.error("Error getting device:", error)
      return null
    }
  }

  async addDevice(id: string, name: string): Promise<"success" | "exists" | "error"> {
    try {
      const client = await this.ensureClient()
      const response = await client.post("/api/device/add", { id, name })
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
      const client = await this.ensureClient()
      const response = await client.post("/api/device/rename", { id, name })
      return response.data?.status === "success"
    } catch (error: any) {
      console.error("Rename error:", error.response?.data || error.message)
      return false
    }
  }

  // In removeDevice method:
  async removeDevice(id: string): Promise<void> {
    try {
      const client = await this.ensureClient()
      await client.post("/api/device/remove", { id })
      
      // NEW: Clear IP cache for this device
      const currentIp = this.getCurrentLampIp()
      if (currentIp) {
        await storage.removeFromIpHistory(currentIp)
        // Don't clear main IP yet - there might be other devices
      }
    } catch (error) {
      console.error("Error removing device:", error)
      throw error
    }
  }

  async refreshDeviceIps(): Promise<void> {
    throw new Error("Secure device discovery is not available yet")
  }

// NEW: Clear all cached network data
async clearNetworkCache(): Promise<void> {
    await storage.clearLampIp()
    await storage.clearIpHistory()
    this.client = null
    this.currentBaseUrl = null
    console.log("🗑️ Cleared all network cache")
  }

  async toggleLamp(id: string, isOn: boolean): Promise<{ isOn: boolean }> {
    try {
      const client = await this.ensureClient()
      const response = await client.post("/api/lamp/toggle", { id, isOn })
      return response.data
    } catch (error: any) {
      console.error('Toggle lamp error:', error)
      throw error
    }
  }

  async updateLamp(id: string, updates: { color?: string; brightness?: number; scene?: string }): Promise<void> {
    try {
      const client = await this.ensureClient()
      await client.post("/api/lamp/update", { id, ...updates })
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
      const client = await this.ensureClient()
      const response = await client.get<ApiResponse<Room[]>>("/api/rooms")
      return response.data.data || []
    } catch {
      return [
        { id: "1", name: "Living Room", icon: "🛋️", lampCount: 0, lampIds: [] },
        { id: "2", name: "Bedroom", icon: "🛏️", lampCount: 0, lampIds: [] },
      ]
    }
  }

  async addRoom(name: string, icon: string): Promise<void> {
    const client = await this.ensureClient()
    await client.post("/api/room/add", { name, icon })
  }

  // ==============================
  // ⏰ Schedules
  // ==============================
  async getSchedules(): Promise<Schedule[]> {
    try {
      const client = await this.ensureClient()
      const response = await client.get("/api/schedules")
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
      const client = await this.ensureClient()
      const response = await client.post("/api/schedule/add", schedule)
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
      const client = await this.ensureClient()
      const response = await client.post("/api/schedule/update", schedule)
      console.log("✅ Update schedule response:", response.data)
    } catch (error: any) {
      console.error("❌ Error updating schedule:", error.response?.data || error.message)
      throw error
    }
  }

  async deleteSchedule(id: string): Promise<void> {
    try {
      console.log("🗑️ Deleting schedule:", id)
      const client = await this.ensureClient()
      await client.post("/api/schedule/delete", { id })
      console.log("✅ Delete schedule success")
    } catch (error: any) {
      console.error("❌ Error deleting schedule:", error.response?.data || error.message)
      throw error
    }
  }

  async toggleSchedule(id: string, active: boolean): Promise<void> {
    try {
      console.log("🔘 Toggling schedule:", { id, active })
      const client = await this.ensureClient()
      await client.post("/api/schedule/toggle", { id, active })
      console.log("✅ Toggle schedule success")
    } catch (error: any) {
      console.error("❌ Error toggling schedule:", error.response?.data || error.message)
      throw error
    }
  }

  // ==============================
  // 🎨 Scene Management 
  // ==============================

  async getScenes(): Promise<Scene[]> {
    try {
      const client = await this.ensureClient()
      const response = await client.get<{ scenes: Scene[] }>("/api/scenes");
      return response.data.scenes || [];
    } catch (error) {
      console.error('Error getting scenes:', error);
      return [];
    }
  }

  async activateScene(sceneId: string, lampId: string): Promise<boolean> {
    try {
      console.log(`🎭 Activating scene: ${sceneId} on lamp: ${lampId}`);
      
      const payload = { 
        sceneId: sceneId,
        lampId: lampId
      };
      
      console.log('📤 Sending payload:', payload);
      
      const client = await this.ensureClient()
      const response = await client.post("/api/scene/activate", payload);
      
      console.log('📥 Response:', response.data);
      
      return response.data?.status === "success";
    } catch (error: any) {
      console.error('❌ Error activating scene:', error);
      console.error('Error details:', error.response?.data || error.message);
      throw error;
    }
  }

  async createScene(scene: Omit<Scene, 'id'> & { id?: string }): Promise<string> {
    try {
      const client = await this.ensureClient()
      const response = await client.post("/api/scene/add", scene);
      return response.data?.id || scene.id || '';
    } catch (error) {
      console.error('Error creating scene:', error);
      throw error;
    }
  }

  async updateScene(scene: Scene): Promise<boolean> {
    try {
      const client = await this.ensureClient()
      const response = await client.post("/api/scene/update", scene);
      return response.data?.status === "success";
    } catch (error) {
      console.error('Error updating scene:', error);
      throw error;
    }
  }

  async deleteScene(sceneId: string): Promise<boolean> {
    try {
      const client = await this.ensureClient()
      const response = await client.post("/api/scene/delete", { id: sceneId });
      return response.data?.status === "success";
    } catch (error) {
      console.error('Error deleting scene:', error);
      throw error;
    }
  }

  async getPresetScenes(): Promise<Scene[]> {
    try {
      console.log('🔄 Checking backend for scenes...');
      
      // First try to get scenes from backend
      const client = await this.ensureClient()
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

  getPresetScenesSync(): PresetScene[] {
    return PRESET_SCENES;
  }

  // ==============================
  // 🎭 Effects Management
  // ==============================

  async getEffects(): Promise<EffectsResponse> {
    try {
      const client = await this.ensureClient()
      const response = await client.get<EffectsResponse>("/api/effects");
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
      
      const client = await this.ensureClient()
      const response = await client.post("/api/effect/activate", payload);
      
      console.log('📥 Effect activation response:', response.data);
      
      return response.data?.status === "success";
    } catch (error: any) {
      console.error('❌ Error activating effect:', error);
      console.error('Error details:', error.response?.data || error.message);
      throw error;
    }
  }

  async stopEffect(lampId: string): Promise<boolean> {
    try {
      console.log(`⏹️ Stopping effect on lamp: ${lampId}`);
      
      const client = await this.ensureClient()
      const response = await client.post("/api/effect/stop", 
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
      
      const client = await this.ensureClient()
      const response = await client.post("/api/effect/pause", 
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

  async getEffectStatus(): Promise<{ active: boolean; currentEffect: string }> {
    try {
      const client = await this.ensureClient()
      const response = await client.get<{ active: boolean; currentEffect: string }>("/api/effect/status");
      return response.data;
    } catch (error: any) {
      console.error('❌ Error getting effect status:', error);
      // Return default status if backend is unavailable
      return { active: false, currentEffect: '' };
    }
  }

  // ==============================
  // 🔧 Utility Methods
  // ==============================
  
  /**
   * Clear cached lamp IP (force re-discovery)
   */
  async clearCachedIp(): Promise<void> {
    await storage.clearLampIp?.()
    this.client = null
    this.currentBaseUrl = null
    console.log("🗑️ Cleared cached lamp IP")
  }

  /**
   * Get current lamp IP (if discovered)
   */
  getCurrentLampIp(): string | null {
    return this.currentBaseUrl
  }

  /**
   * Test connection to current lamp
   */
  async testConnection(): Promise<boolean> {
    try {
      const client = await this.ensureClient()
      await client.get("/api/discover", { timeout: 3000 })
      return true
    } catch {
      return false
    }
  }
}

export default new ApiService()
