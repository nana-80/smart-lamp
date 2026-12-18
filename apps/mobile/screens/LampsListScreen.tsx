import { useFeedback } from '../context/FeedbackContext';
import React, { useState, useEffect } from 'react';
import {
  Box,
  Text,
  VStack,
  HStack,
  ScrollView,
  Pressable,
  Switch,
} from 'native-base';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useFocusEffect } from 'expo-router';
import { Lightbulb, ArrowLeft } from 'lucide-react-native';
import { colors } from '../theme';
import { useDevices } from '../context/DevicesContext';
import { useRooms } from '../context/RoomsContext';
import api from '../services/api';
import { Lamp } from '../types'; 

async function fetchLampsWithHardwareState(lamps: Lamp[]): Promise<Lamp[]> {
    try {
      return await Promise.all(
        lamps.map(async (lamp) => {
          try {
            // Get the actual hardware state for this specific lamp
            const currentState = await api.getLamp(lamp.id);
            
            // ✅ FIX: Use isOn directly (ESP32 now returns isOn)
            return {
              ...lamp,
              isOn: currentState.isOn, // Direct mapping - no fallback needed
              color: currentState.color || lamp.color,
              brightness: currentState.brightness ?? lamp.brightness,
              name: currentState.name || lamp.name,
              room: currentState.room || lamp.room
            };
          } catch (error) {
            console.warn(`Could not get hardware state for ${lamp.name}, using stored state`);
            return lamp; // Fallback to stored state
          }
        })
      );
    } catch (error) {
      console.error('Error refreshing lamps with hardware state:', error);
      return lamps;
    }
}

export default function LampsListScreen() {
  const [view, setView] = useState<'lamps' | 'rooms'>('lamps');
  const [lampsWithHardwareState, setLampsWithHardwareState] = useState<Lamp[]>([]);
  const router = useRouter();
  const feedback = useFeedback();
  const { lamps, updateLampOptimistic, revertLamp, refreshLamps } = useDevices();
  const { rooms, refreshRooms } = useRooms();



  useFocusEffect(
    React.useCallback(() => {
      refreshLamps();
      refreshRooms();
    }, [])
  );

  // ✅ NEW: When lamps update in context, refresh their hardware states
  useEffect(() => {
    let active = true;
    fetchLampsWithHardwareState(lamps).then(updated => { if (active) setLampsWithHardwareState(updated); });
    return () => { active = false; };
  }, [lamps]);

    const handleToggleLamp = async (id: string, newIsOn: boolean) => {
      const lamp = lampsWithHardwareState.find((l) => l.id === id);
      if (!lamp) return;

      const originalIsOn = lamp.isOn;

      // ✅ ONLY update local state - no context involvement
      setLampsWithHardwareState(prev => 
        prev.map(l => l.id === id ? { ...l, isOn: newIsOn } : l)
      );

      try {
        await api.toggleLamp(id, newIsOn);
        
        // Optional: Refresh after successful toggle to sync with hardware
        setTimeout(() => {
          void fetchLampsWithHardwareState(lamps).then(setLampsWithHardwareState);
        }, 1000); // Longer delay to ensure hardware has processed
      } catch (error) {
        // Revert on error
        setLampsWithHardwareState(prev => 
          prev.map(l => l.id === id ? { ...l, isOn: originalIsOn } : l)
        );
        feedback('Failed to toggle lamp','error');
      }
    };

  const unassignedLamps = lampsWithHardwareState.filter((l) => !l.room);

  return (
    <LinearGradient
      colors={[colors.background.start, colors.background.end]}
      style={{ flex: 1 }}
    >
      <ScrollView showsVerticalScrollIndicator={false} flex={1} px={6} py={12}>
        <VStack space={6}>
          <HStack justifyContent="space-between" alignItems="center">
            <HStack space={3} alignItems="center">
              <Pressable onPress={() => router.back()}>
                <ArrowLeft size={24} color="white" />
              </Pressable>
              <Text fontSize="3xl" fontWeight="bold" color="white">
                Devices
              </Text>
            </HStack>
          </HStack>

          <HStack space={3}>
            <Pressable
              onPress={() => setView('lamps')}
              flex={1}
              bg={view === 'lamps' ? colors.neon.primary : colors.card}
              py={3}
              rounded="xl"
              alignItems="center"
            >
              <Text
                color={view === 'lamps' ? 'black' : 'white'}
                fontWeight="bold"
              >
                All Lamps
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setView('rooms')}
              flex={1}
              bg={view === 'rooms' ? colors.neon.primary : colors.card}
              py={3}
              rounded="xl"
              alignItems="center"
            >
              <Text
                color={view === 'rooms' ? 'black' : 'white'}
                fontWeight="bold"
              >
                Rooms
              </Text>
            </Pressable>
          </HStack>

          {view === 'lamps' ? (
            <VStack space={3}>
              {unassignedLamps.length === 0 ? (
                <Box
                  bg={colors.card}
                  rounded="2xl"
                  p={8}
                  alignItems="center"
                  borderWidth={1}
                  borderColor="gray.700"
                >
                  <Lightbulb size={48} color="gray.600" />
                  <Text color="gray.400" mt={4} textAlign="center">
                    All lamps are assigned to rooms
                  </Text>
                </Box>
              ) : (
                unassignedLamps.map((lamp) => (
                  <Pressable
                    key={lamp.id}
                    onPress={() => router.push(`/device/${lamp.id}`)}
                  >
                    <Box
                      bg={colors.card}
                      rounded="2xl"
                      p={4}
                      borderWidth={1}
                      borderColor={lamp.isOn ? colors.neon.primary : 'gray.700'}
                    >
                      <HStack justifyContent="space-between" alignItems="center">
                        <HStack space={3} alignItems="center">
                          <Box
                            width={12}
                            height={12}
                            rounded="full"
                            bg={lamp.isOn ? lamp.color : 'gray.700'}
                            borderWidth={2}
                            borderColor={lamp.isOn ? colors.neon.primary : 'gray.600'}
                            justifyContent="center"
                            alignItems="center"
                          >
                            <Lightbulb
                              size={20}
                              color={lamp.isOn ? 'white' : 'gray'}
                            />
                          </Box>
                          <VStack>
                            <Text color="white" fontSize="md" fontWeight="bold">
                              {lamp.name}
                            </Text>
                            <Text color="gray.400" fontSize="xs">
                              Brightness: {lamp.brightness}%
                            </Text>
                          </VStack>
                        </HStack>
                        <Switch
                          isChecked={lamp.isOn}
                          onToggle={(value) => handleToggleLamp(lamp.id, value)}
                          colorScheme="primary"
                        />
                      </HStack>
                    </Box>
                  </Pressable>
                ))
              )}
            </VStack>
          ) : (
            <VStack space={3}>
              {rooms.length === 0 ? (
                <Box
                  bg={colors.card}
                  rounded="2xl"
                  p={8}
                  alignItems="center"
                  borderWidth={1}
                  borderColor="gray.700"
                >
                  <Text color="gray.400" mt={4} textAlign="center">
                    No rooms created yet
                  </Text>
                </Box>
              ) : (
                rooms.map((room) => {
                  const roomLamps = lampsWithHardwareState.filter((l) => room.lampIds.includes(l.id));
                  const roomLampsOn = roomLamps.filter((l) => l.isOn).length;
                  return (
                    <Pressable
                      key={room.id}
                      onPress={() => router.push(`/room/${room.name}`)}
                    >
                      <Box
                        bg={colors.card}
                        rounded="2xl"
                        p={4}
                        borderWidth={1}
                        borderColor={roomLampsOn > 0 ? colors.neon.primary : 'gray.700'}
                      >
                        <HStack justifyContent="space-between" alignItems="center">
                          <VStack flex={1}>
                            <Text color="white" fontSize="lg" fontWeight="bold">
                              {room.name}
                            </Text>
                            <Text color="gray.400" fontSize="sm">
                              {room.lampCount} device{room.lampCount > 1 ? 's' : ''} • {roomLampsOn} on
                            </Text>
                          </VStack>
                          <HStack space={2}>
                            {roomLamps.slice(0, 3).map((lamp) => (
                              <Box
                                key={lamp.id}
                                width={4}
                                height={4}
                                rounded="full"
                                bg={lamp.isOn ? lamp.color : 'gray.600'}
                                borderWidth={1}
                                borderColor={lamp.isOn ? colors.neon.primary : 'gray.500'}
                              />
                            ))}
                          </HStack>
                        </HStack>
                      </Box>
                    </Pressable>
                  );
                })
              )}
            </VStack>
          )}
        </VStack>
      </ScrollView>
    </LinearGradient>
  );
}
