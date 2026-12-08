import AsyncStorage from '@react-native-async-storage/async-storage';
import { Device } from '../types';

const KEYS = {
  HAS_SEEN_ONBOARDING: 'hasSeenOnboarding',
  LAST_PAIRED_DEVICE: 'lastPairedDevice',
  LAMP_IP_ADDRESS: 'lampIpAddress',
  LAMP_DISCOVERY_TIMESTAMP: 'lampDiscoveryTimestamp',
  LAMP_IP_HISTORY: 'lampIpHistory',
  DEVICE_IP_MAP: 'deviceIpMap', // NEW: For multi-device IP tracking
};

export const storage = {
  // ==============================
  // 🏠 Onboarding
  // ==============================
  async getHasSeenOnboarding(): Promise<boolean> {
    try {
      const value = await AsyncStorage.getItem(KEYS.HAS_SEEN_ONBOARDING);
      return value === 'true';
    } catch {
      return false;
    }
  },

  async setHasSeenOnboarding(value: boolean): Promise<void> {
    try {
      await AsyncStorage.setItem(KEYS.HAS_SEEN_ONBOARDING, String(value));
    } catch (error) {
      console.error('Failed to save onboarding status:', error);
    }
  },

  // ==============================
  // 📱 Device Pairing
  // ==============================
  async getLastPairedDevice(): Promise<Device | null> {
    try {
      const value = await AsyncStorage.getItem(KEYS.LAST_PAIRED_DEVICE);
      return value ? JSON.parse(value) : null;
    } catch {
      return null;
    }
  },

  async setLastPairedDevice(device: Device): Promise<void> {
    try {
      await AsyncStorage.setItem(KEYS.LAST_PAIRED_DEVICE, JSON.stringify(device));
    } catch (error) {
      console.error('Failed to save last paired device:', error);
    }
  },

  // ==============================
  // 🌐 Lamp IP Management (Single Lamp - Legacy)
  // ==============================
  async getLampIp(): Promise<string | null> {
    try {
      return await AsyncStorage.getItem(KEYS.LAMP_IP_ADDRESS);
    } catch {
      return null;
    }
  },

  async setLampIp(ip: string): Promise<void> {
    try {
      await AsyncStorage.setItem(KEYS.LAMP_IP_ADDRESS, ip);
      await AsyncStorage.setItem(KEYS.LAMP_DISCOVERY_TIMESTAMP, Date.now().toString());
      await this.addToIpHistory(ip);
      console.log(`💾 Saved lamp IP: ${ip}`);
    } catch (error) {
      console.error('Failed to save lamp IP:', error);
    }
  },

  async clearLampIp(): Promise<void> {
    try {
      await AsyncStorage.multiRemove([KEYS.LAMP_IP_ADDRESS, KEYS.LAMP_DISCOVERY_TIMESTAMP]);
      console.log('🗑️ Cleared cached lamp IP');
    } catch (error) {
      console.error('Failed to clear lamp IP:', error);
    }
  },

  async getLampIpTimestamp(): Promise<number | null> {
    try {
      const timestamp = await AsyncStorage.getItem(KEYS.LAMP_DISCOVERY_TIMESTAMP);
      return timestamp ? parseInt(timestamp, 10) : null;
    } catch {
      return null;
    }
  },

  async isLampIpValid(): Promise<boolean> {
    try {
      const ip = await this.getLampIp();
      const timestamp = await this.getLampIpTimestamp();
      if (!ip || !timestamp) return false;
      const ageInHours = (Date.now() - timestamp) / (1000 * 60 * 60);
      return ageInHours < 24; // Valid for 24 hours
    } catch {
      return false;
    }
  },

  // ==============================
  // 📜 IP History
  // ==============================
  async getIpHistory(): Promise<string[]> {
    try {
      const historyJson = await AsyncStorage.getItem(KEYS.LAMP_IP_HISTORY);
      if (!historyJson) return [];
      const history = JSON.parse(historyJson);
      return Array.isArray(history) ? history : [];
    } catch {
      return [];
    }
  },

  async addToIpHistory(ip: string): Promise<void> {
    try {
      const history = await this.getIpHistory();
      const filtered = history.filter(existingIp => existingIp !== ip);
      const updated = [ip, ...filtered].slice(0, 10);
      await AsyncStorage.setItem(KEYS.LAMP_IP_HISTORY, JSON.stringify(updated));
    } catch (error) {
      console.error('Failed to update IP history:', error);
    }
  },

  async removeFromIpHistory(ip: string): Promise<void> {
    try {
      const history = await this.getIpHistory();
      const filtered = history.filter(existingIp => existingIp !== ip);
      await AsyncStorage.setItem(KEYS.LAMP_IP_HISTORY, JSON.stringify(filtered));
    } catch (error) {
      console.error('Failed to remove from IP history:', error);
    }
  },

  async clearIpHistory(): Promise<void> {
    try {
      await AsyncStorage.removeItem(KEYS.LAMP_IP_HISTORY);
    } catch (error) {
      console.error('Failed to clear IP history:', error);
    }
  },

  // ==============================
  // 🔗 Multi-Device IP Management (NEW)
  // ==============================
  async getDeviceIpMap(): Promise<Record<string, string>> {
    try {
      const mapJson = await AsyncStorage.getItem(KEYS.DEVICE_IP_MAP);
      return mapJson ? JSON.parse(mapJson) : {};
    } catch {
      return {};
    }
  },

  async getDeviceIp(deviceId: string): Promise<string | null> {
    try {
      const map = await this.getDeviceIpMap();
      return map[deviceId] || null;
    } catch {
      return null;
    }
  },

  async setDeviceIp(deviceId: string, ip: string): Promise<void> {
    try {
      // 1. Update device-specific map
      const map = await this.getDeviceIpMap();
      map[deviceId] = ip;
      await AsyncStorage.setItem(KEYS.DEVICE_IP_MAP, JSON.stringify(map));
      
      // 2. Also update legacy single IP (for backward compatibility)
      await AsyncStorage.setItem(KEYS.LAMP_IP_ADDRESS, ip);
      await AsyncStorage.setItem(KEYS.LAMP_DISCOVERY_TIMESTAMP, Date.now().toString());
      
      // 3. Add to history (but not through setLampIp to avoid duplicate calls)
      await this.addToIpHistory(ip);
      
      console.log(`💾 Updated IP for ${deviceId}: ${ip}`);
    } catch (error) {
      console.error('Failed to save device IP:', error);
    }
  },

  async removeDeviceIp(deviceId: string): Promise<void> {
    try {
      const map = await this.getDeviceIpMap();
      delete map[deviceId];
      await AsyncStorage.setItem(KEYS.DEVICE_IP_MAP, JSON.stringify(map));
    } catch (error) {
      console.error('Failed to remove device IP:', error);
    }
  },

  // ==============================
  // 🧹 Clear All
  // ==============================
  async clear(): Promise<void> {
    try {
      await AsyncStorage.multiRemove([
        KEYS.HAS_SEEN_ONBOARDING,
        KEYS.LAST_PAIRED_DEVICE,
        KEYS.LAMP_IP_ADDRESS,
        KEYS.LAMP_DISCOVERY_TIMESTAMP,
        KEYS.LAMP_IP_HISTORY,
        KEYS.DEVICE_IP_MAP,
      ]);
      console.log('🧹 Cleared all storage');
    } catch (error) {
      console.error('Failed to clear storage:', error);
    }
  },

  // ==============================
  // 🔍 Debug/Info
  // ==============================
  async getAllStorage(): Promise<Record<string, any>> {
    try {
      const keys = await AsyncStorage.getAllKeys();
      const stores = await AsyncStorage.multiGet(keys);
      const result: Record<string, any> = {};
      stores.forEach(([key, value]) => {
        try {
          result[key] = value ? JSON.parse(value) : null;
        } catch {
          result[key] = value;
        }
      });
      return result;
    } catch {
      return {};
    }
  },
};
