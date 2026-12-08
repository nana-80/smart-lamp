// scenes-screen.tsx
import React, { useState, useEffect } from 'react';
import {
  Box,
  Text,
  VStack,
  HStack,
  ScrollView,
  Pressable,
  useToast,
  Spinner,
} from 'native-base';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Play, ArrowLeft } from 'lucide-react-native';
import { colors } from '../theme';
import api from '../services/api';
import { Scene } from '../types';
import { useDevices } from '../context/DevicesContext'; // ✅ ADD CONTEXT

export default function ScenesScreen() {
  const { deviceId, deviceName } = useLocalSearchParams();
  const router = useRouter();
  const toast = useToast();
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [loading, setLoading] = useState(true);
  
  // ✅ ADD: Use DevicesContext for staging
  const { globalLampState, stageLampUpdate } = useDevices();

  const lampId = deviceId as string;
  const lampState = globalLampState[lampId];

  useEffect(() => {
    let active = true;
    api.getPresetScenes()
      .then(data => { if (active) setScenes(data); })
      .catch(error => { if (active) { console.error('Error loading scenes:', error); toast.show({ description: 'Failed to load scenes', duration: 2000 }); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  // ✅ UPDATED: Use staging instead of direct API
  const handleActivateScene = async (scene: Scene) => {
    try {
      // ✅ Use staging method (respects power state)
      stageLampUpdate(lampId, {
        color: scene.color,
        brightness: scene.brightness
      });

      toast.show({ 
        description: lampState?.power 
          ? `Applied ${scene.name}` 
          : `${scene.name} ready - will apply when turned on`, 
        duration: 2000 
      });
      
     
      
    } catch (error) {
      console.error('Error activating scene:', error);
      toast.show({ description: 'Failed to apply scene', duration: 2000 });
    }
  };

  // ✅ Create gradient from scene color
  const getSceneGradient = (scene: Scene) => {
    const baseColor = scene.color || '#6BFFEA';
    return [baseColor, adjustColorBrightness(baseColor, 0.7)] as const;
  };

  const adjustColorBrightness = (color: string, factor: number) => {
    if (color.startsWith('#')) {
      return color;
    }
    return color;
  };

  const getTargetName = () => {
    if (deviceName) return deviceName as string;
    return 'Unknown';
  };

  if (loading) {
    return (
      <LinearGradient colors={[colors.background.start, colors.background.end]} style={{ flex: 1 }}>
        <Box flex={1} justifyContent="center" alignItems="center">
          <Spinner color={colors.neon.primary} size="lg" />
          <Text color="white" mt={3}>Loading scenes...</Text>
        </Box>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient colors={[colors.background.start, colors.background.end]} style={{ flex: 1 }}>
      <ScrollView flex={1} px={6} py={12}>
        <VStack space={6}>
          {/* Header */}
          <HStack space={3} alignItems="center">
            <Pressable onPress={() => router.back()}>
              <ArrowLeft size={24} color="white" />
            </Pressable>
            <VStack>
              <Text fontSize="2xl" fontWeight="bold" color="white">
                Scenes
              </Text>
              <Text color="gray.400" fontSize="sm">
                Applying to: {getTargetName()}
                {lampState && !lampState.power && (
                    <Text color="gray.400" fontSize="sm">
                    {' '}(Off - will apply when turned on)
                    </Text>
                )}
            </Text>
            </VStack>
          </HStack>

          {/* ✅ DIRECT 3x3 Grid - No "Open Scenes" button */}
          <Box 
            flexDirection="row" 
            flexWrap="wrap" 
            justifyContent="space-between"
            style={{ marginHorizontal: -6 }}
          >
            {scenes.map((scene, index) => (
              <Box key={scene.id} width="31%" mb={4} mx={1}>
                <Pressable onPress={() => handleActivateScene(scene)}>
                  <Box
                    height={120}
                    rounded="2xl"
                    overflow="hidden"
                    borderWidth={2}
                    borderColor={colors.neon.primary}
                  >
                    <LinearGradient
                      colors={getSceneGradient(scene)}
                      style={{ flex: 1, padding: 12 }}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                    >
                      <VStack flex={1} justifyContent="space-between">
                        <Text 
                          color="white" 
                          fontWeight="bold" 
                          fontSize="sm"
                          numberOfLines={2}
                          style={{
                            textShadowColor: 'rgba(0,0,0,0.5)',
                            textShadowOffset: { width: 1, height: 1 },
                            textShadowRadius: 3,
                          }}
                        >
                          {scene.name}
                        </Text>
                        
                        <HStack justifyContent="space-between" alignItems="flex-end">
                          <Text 
                            color="white" 
                            fontSize="xs" 
                            style={{
                              textShadowColor: 'rgba(0,0,0,0.5)',
                              textShadowOffset: { width: 1, height: 1 },
                              textShadowRadius: 3,
                            }}
                          >
                            {scene.brightness}%
                          </Text>
                          <Box 
                            bg="rgba(255,255,255,0.9)" 
                            p={1} 
                            rounded="full"
                          >
                            <Play size={14} color="black" />
                          </Box>
                        </HStack>
                      </VStack>
                    </LinearGradient>
                  </Box>
                </Pressable>
                
                {/* Activate Button */}
                <Pressable 
                  onPress={() => handleActivateScene(scene)}
                  mt={2}
                  bg={colors.neon.primary}
                  py={2}
                  rounded="lg"
                  alignItems="center"
                >
                  <Text color="black" fontSize="xs" fontWeight="bold">
                    {lampState?.power ? 'Activate' : 'Stage'}
                  </Text>
                </Pressable>
              </Box>
            ))}
          </Box>

          {/* Info Text */}
          <Box bg={colors.card} rounded="2xl" p={4} mt={4}>
            <Text color="gray.400" fontSize="sm" textAlign="center">
              {lampState?.power 
                ? `💡 Scenes will be applied immediately to ${getTargetName()}`
                : `💡 Scenes are staged - will apply when ${getTargetName()} is turned on`
              }
            </Text>
          </Box>
        </VStack>
      </ScrollView>
    </LinearGradient>
  );
}
