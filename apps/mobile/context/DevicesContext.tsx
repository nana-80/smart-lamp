import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { Lamp } from '../types';
import api from '../services/api';

// ==============================
// 🧩 INTERFACES
// ==============================
interface GlobalLampState {
  power: boolean;
  color: string;
  brightness: number;
  mode: 'color' | 'scene' | 'effect' | 'off';
  
  // NEW: Mode memory
  lastActiveMode?: 'color' | 'scene' | 'effect';
  lastActiveEffect?: string;
  lastActiveScene?: string;
  
  // Staging for when power is OFF
  stagedColor?: string;
  stagedBrightness?: number;
  stagedScene?: string;
  stagedEffect?: string;
  
  lastUpdated: number;
}

interface DevicesContextType {
  // Existing
  lamps: Lamp[];
  loading: boolean;
  error: string | null;
  refreshLamps: () => Promise<void>;
  updateLampOptimistic: (id: string, updates: Partial<Lamp>) => void;
  revertLamp: (id: string, original: Lamp) => void;
  
  // NEW: Global state management
  globalLampState: { [lampId: string]: GlobalLampState };
  updateLampState: (lampId: string, updates: Partial<GlobalLampState>) => void;
  stageLampUpdate: (lampId: string, updates: Partial<Lamp>) => void;
  toggleLampPower: (lampId: string) => Promise<void>;
  applyStagedChanges: (lampId: string) => Promise<void>;
  
  // NEW: Effects management
  activateEffect: (lampId: string, effectName: string, config?: { speed?: number; brightness?: number; hue?: number }) => Promise<void>;
  stopEffect: (lampId: string) => Promise<void>;
}

// ==============================
// 🎯 CONTEXT CREATION
// ==============================
const DevicesContext = createContext<DevicesContextType | undefined>(undefined);

// ==============================
// 🔧 PROVIDER COMPONENT
// ==============================
export const DevicesProvider = ({ children }: { children: ReactNode }) => {
  const [lamps, setLamps] = useState<Lamp[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [globalLampState, setGlobalLampState] = useState<{ [lampId: string]: GlobalLampState }>({});

  // ==============================
  // 🚀 CORE METHODS
  // ==============================
  
  // Initialize global state from lamps
  const initializeGlobalState = (lamps: Lamp[]): { [lampId: string]: GlobalLampState } => {
    return lamps.reduce((state, lamp) => {
      state[lamp.id] = {
        power: lamp.isOn,
        color: lamp.color || '#FFFFFF',
        brightness: lamp.brightness ?? 50,
        mode: lamp.isOn ? 'color' : 'off',
        lastUpdated: Date.now()
      };
      return state;
    }, {} as { [lampId: string]: GlobalLampState });
  };

  // Refresh lamps from API
 const refreshLamps = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await api.getLamps();
      setLamps(data);
      // Initialize/update global state
      setGlobalLampState(initializeGlobalState(data));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch lamps');
    } finally {
      setLoading(false);
    }
  };

  // Update lamp state
  const updateLampState = (lampId: string, updates: Partial<GlobalLampState>) => {
    setGlobalLampState(prev => ({
      ...prev,
      [lampId]: {
        ...prev[lampId],
        ...updates,
        lastUpdated: Date.now()
      }
    }));
  };

  // Stage updates (respects power state)
  const stageLampUpdate = (lampId: string, updates: Partial<Lamp>) => {
    const currentState = globalLampState[lampId];
    
    if (currentState?.power) {
      // Power ON → send to hardware immediately
      api.updateLamp(lampId, updates);
      updateLampState(lampId, { 
        ...updates,
        mode: 'color', // Default to color mode when manual changes
        lastUpdated: Date.now()
      });
    } else {
      // Power OFF → stage locally only
      updateLampState(lampId, {
        stagedColor: updates.color,
        stagedBrightness: updates.brightness,
        lastUpdated: Date.now()
      });
    }
  };

  // FIXED: Activate effect with proper power state checking
  const activateEffect = async (lampId: string, effectName: string, config?: { speed?: number; brightness?: number; hue?: number }) => {
    const currentState = globalLampState[lampId];
    
    if (!currentState?.power) {
      // Lamp is OFF → stage the effect only, don't activate hardware
      console.log(`💡 Lamp is OFF - staging effect: ${effectName}`);
      updateLampState(lampId, {
        stagedEffect: effectName,
        lastActiveMode: 'effect',
        lastActiveEffect: effectName,
        mode: 'off', // Keep mode as off since lamp is off
        lastUpdated: Date.now()
      });
      return;
    }

    try {
      // Lamp is ON → activate effect on hardware
      console.log(`💡 Lamp is ON - activating effect: ${effectName}`);
      await api.activateEffect(lampId, {
        effect: effectName,
        speed: config?.speed || 50,
        brightness: config?.brightness || currentState?.brightness || 80,
        hue: config?.hue || 0,
      });

      // Update local state with mode memory
      updateLampState(lampId, {
        mode: 'effect',
        lastActiveMode: 'effect',
        lastActiveEffect: effectName,
        stagedEffect: effectName,
        lastUpdated: Date.now()
      });

    } catch (error) {
      console.error('Failed to activate effect:', error);
      throw error;
    }
  };

  // FIXED: Stop effect with proper power state checking
  const stopEffect = async (lampId: string) => {
    const currentState = globalLampState[lampId];
    
    if (!currentState?.power) {
      // Lamp is OFF → just clear staged effect
      console.log('💡 Lamp is OFF - clearing staged effect');
      updateLampState(lampId, {
        stagedEffect: undefined,
        lastUpdated: Date.now()
      });
      return;
    }

    try {
      // Lamp is ON → stop effect on hardware
      console.log('💡 Lamp is ON - stopping effect on hardware');
      await api.stopEffect(lampId);
      
      // Update local state - revert to last active mode or default to color
      const fallbackMode = currentState?.lastActiveMode === 'effect' ? 'color' : currentState?.lastActiveMode || 'color';
      
      updateLampState(lampId, {
        mode: fallbackMode,
        stagedEffect: undefined,
        lastUpdated: Date.now()
      });
      
    } catch (error) {
      console.error('Failed to stop effect:', error);
      throw error;
    }
  };

// FIXED: Power toggle with guaranteed state sync
// FIXED: Power toggle with immediate state capture and reliable restoration
const toggleLampPower = async (lampId: string) => {
  const currentState = globalLampState[lampId];
  const newPower = !currentState?.power;

  console.log('💡 POWER TOGGLE - Starting:', {
    currentPower: currentState?.power,
    newPower,
    currentMode: currentState?.mode,
    lastActiveMode: currentState?.lastActiveMode,
    stagedEffect: currentState?.stagedEffect,
    lastActiveEffect: currentState?.lastActiveEffect
  });

  try {
    // 🚨 CAPTURE STATE BEFORE ANY CHANGES
    const capturedState = {
      // Current active effect (if any)
      activeEffect: currentState?.mode === 'effect' ? currentState?.lastActiveEffect : undefined,
      // Staged effect (waiting to be applied when power on)
      stagedEffect: currentState?.stagedEffect,
      // Last active mode for restoration
      lastActiveMode: currentState?.lastActiveMode || 'color',
      // Current color/brightness
      color: currentState?.color || '#FFFFFF',
      brightness: currentState?.brightness || 50,
      // Current mode
      currentMode: currentState?.mode
    };

    console.log('💾 CAPTURED STATE:', capturedState);

    // ⚡ UPDATE LOCAL STATE IMMEDIATELY
    updateLampState(lampId, {
      power: newPower,
      mode: newPower ? capturedState.lastActiveMode : 'off',
      // When turning OFF, preserve the current state
      ...(newPower === false && {
        lastActiveMode: capturedState.currentMode !== 'off' ? capturedState.currentMode : 'color',
        lastActiveEffect: capturedState.activeEffect || capturedState.stagedEffect,
      }),
      // When turning ON, clear staged effect if it becomes active
      ...(newPower === true && capturedState.stagedEffect && {
        stagedEffect: undefined,
        lastActiveEffect: capturedState.stagedEffect
      })
    });

    // 🔌 SEND HARDWARE COMMAND
    await api.toggleLamp(lampId, newPower);
    console.log('✅ Hardware toggled successfully');

    // 🎭 RESTORE PREVIOUS STATE IF TURNING ON
    if (newPower) {
      console.log('🔄 Attempting to restore previous state...');
      
      // Wait a bit for hardware to be ready
      setTimeout(async () => {
        try {
          await restorePowerOnState(lampId, capturedState);
        } catch (error) {
          console.error('❌ Restoration failed, falling back to color mode:', error);
          // Final fallback
          await api.updateLamp(lampId, {
            color: capturedState.color,
            brightness: capturedState.brightness
          });
          updateLampState(lampId, {
            mode: 'color',
            lastActiveMode: 'color'
          });
        }
      }, 500); // Increased delay for hardware readiness
    }

  } catch (error) {
    console.error('❌ Power toggle failed:', error);
    // Revert on error
    updateLampState(lampId, {
      power: !newPower,
      mode: currentState?.mode || 'color',
    });
    throw error;
  }
};

// NEW: Dedicated power-on restoration
const restorePowerOnState = async (lampId: string, capturedState: any) => {
  console.log('🎭 RESTORING POWER-ON STATE:', capturedState);

  const { activeEffect, stagedEffect, lastActiveMode, color, brightness } = capturedState;

  // Priority: Staged Effect > Active Effect > Last Mode > Color
  if (stagedEffect) {
    console.log('🎭 Activating STAGED effect:', stagedEffect);
    await activateEffect(lampId, stagedEffect, {
      brightness: brightness,
      speed: 50
    });
  } else if (activeEffect && lastActiveMode === 'effect') {
    console.log('🎭 Restoring ACTIVE effect:', activeEffect);
    await activateEffect(lampId, activeEffect, {
      brightness: brightness,
      speed: 50
    });
  } else if (lastActiveMode === 'scene') {
    console.log('🎭 Would restore scene (not implemented)');
    // Fall back to color for now
    await api.updateLamp(lampId, { color, brightness });
    updateLampState(lampId, { mode: 'color', lastActiveMode: 'color' });
  } else {
    // Default to color mode
    console.log('🎨 Defaulting to COLOR mode');
    await api.updateLamp(lampId, { color, brightness });
    updateLampState(lampId, { 
      mode: 'color', 
      lastActiveMode: 'color',
      color,
      brightness
    });
  }
};

// FIXED: Restore last active mode when powering on
const restoreLastActiveMode = async (lampId: string) => {
  const currentState = globalLampState[lampId];
  if (!currentState?.power) {
    console.log('💡 Cannot restore - lamp is off');
    return;
  }

  const data = {
    effectToPreserve: currentState.stagedEffect || currentState.lastActiveEffect,
    modeToPreserve: currentState.mode !== 'off' ? currentState.mode : 'color',
    color: currentState.color,
    brightness: currentState.brightness,
    lastActiveMode: currentState.lastActiveMode,
    lastActiveEffect: currentState.lastActiveEffect,
    stagedEffect: currentState.stagedEffect
  };

  
};


  // Apply staged changes to hardware - UPDATED for effects
  const applyStagedChanges = async (lampId: string) => {
    const state = globalLampState[lampId];
    
    // Handle staged effects
    if (state.stagedEffect) {
      await activateEffect(lampId, state.stagedEffect);
      return;
    }
    
    // Handle staged scenes
    if (state.stagedScene) {
      await api.activateScene(state.stagedScene, lampId);
      updateLampState(lampId, {
        mode: 'scene',
        lastActiveMode: 'scene',
        lastActiveScene: state.stagedScene,
        stagedScene: undefined,
        lastUpdated: Date.now()
      });
      return;
    }
    
    // Handle staged color/brightness
    if (state.stagedColor || state.stagedBrightness) {
      await api.updateLamp(lampId, {
        color: state.stagedColor || state.color,
        brightness: state.stagedBrightness || state.brightness
      });
      
      // Clear staged after applying
      updateLampState(lampId, {
        stagedColor: undefined,
        stagedBrightness: undefined,
        color: state.stagedColor || state.color,
        brightness: state.stagedBrightness || state.brightness,
        mode: 'color',
        lastActiveMode: 'color',
        lastUpdated: Date.now()
      });
    }
  };

  // Existing optimistic update (keep for compatibility)
  const updateLampOptimistic = (id: string, updates: Partial<Lamp>) => {
    setLamps(prev =>
      prev.map(lamp => (lamp.id === id ? { ...lamp, ...updates } : lamp))
    );
  };

  // Existing revert (keep for compatibility)
  const revertLamp = (id: string, original: Lamp) => {
    setLamps(prev =>
      prev.map(lamp => (lamp.id === id ? original : lamp))
    );
  };

  // ==============================
  // ⚡ EFFECTS
  // ==============================
  useEffect(() => {
    let active = true;
    api.getLamps()
      .then(data => { if (active) { setLamps(data); setGlobalLampState(initializeGlobalState(data)); } })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : 'Failed to fetch lamps'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  // ==============================
  // 📤 PROVIDER VALUE
  // ==============================
  const value: DevicesContextType = {
    lamps,
    loading,
    error,
    refreshLamps,
    updateLampOptimistic,
    revertLamp,
    globalLampState,
    updateLampState,
    stageLampUpdate,
    toggleLampPower,
    applyStagedChanges,
    activateEffect,
    stopEffect,
  };

  return (
    <DevicesContext.Provider value={value}>
      {children}
    </DevicesContext.Provider>
  );
};

// ==============================
// 🎯 HOOK
// ==============================
export const useDevices = () => {
  const context = useContext(DevicesContext);
  if (!context) {
    throw new Error('useDevices must be used within DevicesProvider');
  }
  return context;
};
