import React from 'react';
import { HStack, Pressable, Text, VStack } from 'native-base';
import { useRouter } from 'expo-router';
import { ChevronRight, Info, Plus } from 'lucide-react-native';
import { Card, Screen } from '../components/EuphoriaUI';
import { colors } from '../theme';
import { useRegistry } from '../context/RegistryContext';
import { AppUpdatesCard } from '../components/AppUpdatesCard';

export default function SettingsScreen() {
  const router = useRouter(); const { devices, loading, error } = useRegistry();
  return <Screen title="Settings">
    <VStack space={3}><Text color={colors.muted} fontSize="sm">YOUR LIGHTS</Text>
      {loading ? <Text color={colors.muted}>Loading saved lights…</Text> : error ? <Text color="red.300">{error}</Text> :
        devices.length ? devices.map(device => <Pressable key={device.id} accessibilityRole="button" onPress={() => router.push({pathname:'/device/[id]',params:{id:device.id}})}><Card><HStack justifyContent="space-between" alignItems="center"><VStack><Text color={colors.text} fontSize="md">{device.name}</Text><Text color={colors.muted} fontSize="sm">{device.status === 'online' ? 'Online' : 'Unavailable'}</Text></VStack><ChevronRight size={20} color={colors.muted} /></HStack></Card></Pressable>) :
        <Card><Text color={colors.muted}>No lights added yet.</Text></Card>}
      <Pressable accessibilityRole="button" onPress={() => router.push('/discovery')}><Card><HStack space={3} alignItems="center"><Plus size={20} color={colors.neon.primary} /><Text color={colors.text}>Add a light</Text></HStack></Card></Pressable>
    </VStack>
    <VStack space={3}><Text color={colors.muted} fontSize="sm">ABOUT</Text><Card><HStack space={3} alignItems="center"><Info size={20} color={colors.neon.primary} /><VStack><Text color={colors.text}>Euphoria</Text><Text color={colors.muted}>Light the way you feel.</Text></VStack></HStack></Card><AppUpdatesCard /></VStack>
  </Screen>;
}

