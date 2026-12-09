import React, { useState } from 'react';
import { Box, HStack, Pressable, ScrollView, Text, VStack } from 'native-base';
import { useRouter } from 'expo-router';
import { ChevronRight, Lightbulb, Plus } from 'lucide-react-native';
import { colors } from '../theme';
import { useRegistry } from '../context/RegistryContext';
import { ProductIllustration } from '../components/ProductIllustration';

export default function DashboardScreen() {
  const router = useRouter();
  const { devices, loading, error } = useRegistry();
  const [filter, setFilter] = useState<'all' | 'online' | 'offline'>('all');
  const online = devices.filter(device => device.status === 'online').length;
  const visible = devices.filter(device => filter === 'all' || (filter === 'online' ? device.status === 'online' : device.status !== 'online'));
  return (
    <Box flex={1} bg={colors.background.start} safeAreaTop>
      <ScrollView flex={1} px={6} contentContainerStyle={{ paddingBottom: 32 }}>
        <VStack space={6} pt={6}>
          <HStack justifyContent="space-between" alignItems="center">
            <Text color={colors.text} letterSpacing={4} fontSize="sm">EUPHORIA</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Add a light" onPress={() => router.push('/discovery')}
              minW={12} minH={12} alignItems="center" justifyContent="center" rounded="full" bg={colors.cardActive}>
              <Plus size={23} color={colors.neon.primary} />
            </Pressable>
          </HStack>
          <VStack space={2}>
            <Text color={colors.text} fontSize="4xl" fontWeight="medium">Your lights</Text>
            <Text color={colors.muted} fontSize="md">Control, personalise and create the perfect atmosphere.</Text>
          </VStack>
          {devices.length > 0 ? <HStack space={2} flexWrap="wrap">
            {([{key:'all', label:`All (${devices.length})`}, {key:'online', label:`Online (${online})`}, {key:'offline', label:`Offline (${devices.length - online})`}] as const).map(item =>
              <Pressable key={item.key} accessibilityRole="button" accessibilityState={{selected:filter === item.key}} onPress={() => setFilter(item.key)} px={4} minH={10} justifyContent="center" rounded="full" borderWidth={1} borderColor={filter === item.key ? colors.neon.primary : '#3A3937'} bg={filter === item.key ? colors.neon.primary : 'transparent'}><Text color={filter === item.key ? '#171512' : colors.text}>{item.label}</Text></Pressable>)}
          </HStack> : null}
          {loading ? <Text color={colors.muted}>Loading saved lights…</Text> : null}
          {error ? <Text color="red.300" accessibilityRole="alert">{error}</Text> : null}
          {!loading && !error && devices.length === 0 ? (
            <Box bg={colors.card} rounded="2xl" p={6} borderWidth={1} borderColor="gray.700">
              <Lightbulb size={32} color={colors.neon.primary} />
              <Text color={colors.text} fontSize="xl" mt={4}>Your first light awaits</Text>
              <Text color={colors.muted} mt={2}>Add your first lamp or light strip to make this space your own.</Text>
              <Pressable accessibilityRole="button" onPress={() => router.push('/discovery')} mt={5} minH={12} px={5}
                alignSelf="flex-start" justifyContent="center" bg={colors.neon.primary} rounded="full">
                <Text color={colors.background.start} fontWeight="bold">Add a light</Text>
              </Pressable>
            </Box>
          ) : null}
          {visible.map(device => {
            const status = device.status === 'online' ? 'Online' : device.status === 'connecting' ? 'Connecting' : device.status === 'reconnecting' ? 'Reconnecting' : 'Unavailable';
            const state = device.lastKnownState;
            return (
              <Pressable key={device.id} accessibilityRole="button" accessibilityLabel={`View ${device.name}`} onPress={() => router.push({pathname:'/device/[id]',params:{id:device.id}})}>
              <Box bg={colors.card} rounded="2xl" p={5} borderWidth={1} borderColor="gray.700">
                <HStack space={4} alignItems="center">
                  <Box bg={colors.background.start} rounded="xl" alignItems="center" justifyContent="center" size={20}>
                    {['lamp','strip'].includes(device.productType.toLowerCase()) ? <ProductIllustration strip={device.productType.toLowerCase() === 'strip'} size={82} /> : <Lightbulb size={32} color={colors.neon.primary} />}
                  </Box>
                  <VStack flex={1} space={1}>
                    <Text color={colors.text} fontSize="lg" fontWeight="medium">{device.name}</Text>
                    <Text color={device.status === 'online' ? colors.success : colors.muted}>{status}</Text>
                    {state ? <Text color={colors.muted} fontSize="sm">{device.stateIsStale ? 'Last known: ' : ''}{state.power ? 'On' : 'Off'} · {state.brightness}%</Text> : null}
                  </VStack>
                  <ChevronRight size={22} color={colors.text}/>
                </HStack>
              </Box>
              </Pressable>
            );
          })}
          {devices.length > 0 && visible.length === 0 ? <Text color={colors.muted}>No {filter} lights right now.</Text> : null}
        </VStack>
      </ScrollView>
    </Box>
  );
}
