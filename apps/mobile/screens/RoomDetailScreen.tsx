import React, { useEffect, useState } from 'react';
import {
  Box,
  Text,
  VStack,
  HStack,
  ScrollView,
  Pressable,
  Switch,
  Button,
  useToast,
} from 'native-base';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { ArrowLeft, Power, Lightbulb } from 'lucide-react-native';
import { colors } from '../theme';
import { useDevices } from '../context/DevicesContext';
import { useRooms } from '../context/RoomsContext';
import api from '../services/api';

const presetScenes = [
  { id: 'sunset', name: 'Sunset' },
  { id: 'reading', name: 'Reading' },
  { id: 'party', name: 'Party' },
  { id: 'relax', name: 'Relax' },
];

export default function RoomDetailScreen() {
  const { name } = useLocalSearchParams();
  const [roomData, setRoomData] = useState<any>(null);
  const router = useRouter();
  const toast = useToast();
  const { lamps, updateLampOptimistic, revertLamp, refreshLamps } = useDevices();
  const { rooms, refreshRooms } = useRooms();

  async function loadRoom() {
    if (typeof name === 'string') {
      const data = await api.getRoom(name);
      setRoomData(data);
    }
  }

  useFocusEffect(
    React.useCallback(() => {
      loadRoom();
      refreshLamps();
    }, [name])
  );

  const handleToggleRoom = async (action: string) => {
    if (!name || typeof name !== 'string') return;
    try {
      await api.controlRoom(name, action);
      await refreshLamps();
      toast.show({ description: `Room lights turned ${action}`, duration: 2000 });
    } catch (error) {
      toast.show({ description: 'Failed to control room', duration: 2000 });
    }
  };

  const handleApplyScene = async (sceneId: string) => {
    if (!name || typeof name !== 'string') return;
    try {
      await api.applyScene(sceneId, name, true);
      await refreshLamps();
      toast.show({ description: `Applied ${sceneId} scene`, duration: 2000 });
    } catch (error) {
      toast.show({ description: 'Failed to apply scene', duration: 2000 });
    }
  };

  const handleToggleLamp = async (id: string, state: boolean) => {
    const lamp = lamps.find((l) => l.id === id);
    if (!lamp) return;

    const original = { ...lamp };
    updateLampOptimistic(id, { isOn: state });

    try {
      await api.toggleLamp(id, state);
    } catch (error) {
      revertLamp(id, original);
      toast.show({ description: 'Failed to toggle lamp', duration: 2000 });
    }
  };

  if (!roomData || typeof name !== 'string') {
    return (
      <LinearGradient
        colors={[colors.background.start, colors.background.end]}
        style={{ flex: 1 }}
      >
        <Box flex={1} justifyContent="center" alignItems="center">
          <Text color="white">Loading...</Text>
        </Box>
      </LinearGradient>
    );
  }

  const roomLamps = lamps.filter((l) => roomData.lampIds.includes(l.id));
  const roomLampsOn = roomLamps.filter((l) => l.isOn).length;

  return (
    <LinearGradient
      colors={[colors.background.start, colors.background.end]}
      style={{ flex: 1 }}
    >
      <ScrollView flex={1} px={6} py={12}>
        <VStack space={6}>
          <HStack justifyContent="space-between" alignItems="center">
            <HStack space={3} alignItems="center">
              <Pressable onPress={() => router.back()}>
                <ArrowLeft size={24} color="white" />
              </Pressable>
              <VStack>
                <Text fontSize="3xl" fontWeight="bold" color="white">
                  {name}
                </Text>
                <Text color="gray.400" fontSize="sm">
                  {roomLampsOn} of {roomLamps.length} on
                </Text>
              </VStack>
            </HStack>
          </HStack>

          <Box bg={colors.card} rounded="2xl" p={6}>
            <Text color="white" mb={4} fontWeight="bold" fontSize="lg">
              Room Controls
            </Text>
            <HStack space={3}>
              <Button
                flex={1}
                onPress={() => handleToggleRoom('on')}
                bg={colors.neon.primary}
                _pressed={{ opacity: 0.8 }}
                rounded="xl"
                leftIcon={<Power size={18} color="black" />}
              >
                <Text color="black" fontWeight="bold">
                  All On
                </Text>
              </Button>
              <Button
                flex={1}
                onPress={() => handleToggleRoom('off')}
                bg={colors.card}
                borderWidth={1}
                borderColor={colors.neon.pink}
                _pressed={{ opacity: 0.8 }}
                rounded="xl"
                leftIcon={<Power size={18} color={colors.neon.pink} />}
              >
                <Text color={colors.neon.pink} fontWeight="bold">
                  All Off
                </Text>
              </Button>
            </HStack>
          </Box>

          <Box bg={colors.card} rounded="2xl" p={4}>
            <Text color="white" mb={3} fontWeight="medium">
              Quick Scenes
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <HStack space={3}>
                {presetScenes.map((scene) => (
                  <Pressable
                    key={scene.id}
                    onPress={() => handleApplyScene(scene.id)}
                    bg={colors.cardActive}
                    px={5}
                    py={3}
                    rounded="xl"
                    borderWidth={1}
                    borderColor={colors.neon.blue}
                  >
                    <Text color="white" fontWeight="medium">
                      {scene.name}
                    </Text>
                  </Pressable>
                ))}
              </HStack>
            </ScrollView>
          </Box>

          <VStack space={3}>
            <Text color="white" fontSize="lg" fontWeight="bold">
              Devices in this room
            </Text>
            {roomLamps.map((lamp) => (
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
                        <Lightbulb size={20} color={lamp.isOn ? 'white' : 'gray'} />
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
            ))}
          </VStack>
        </VStack>
      </ScrollView>
    </LinearGradient>
  );
}
