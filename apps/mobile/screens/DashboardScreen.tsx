import React, { useEffect, useRef, useState } from 'react';
import { Animated } from 'react-native';
import { Box, HStack, Pressable, ScrollView, Text, VStack } from 'native-base';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { ChevronRight, Lightbulb, Plus, Sun } from 'lucide-react-native';
import { colors } from '../theme';
import { DISABLED_LIGHT_CONTROL_OPACITY, LIGHT_FADE_MS } from '../theme/lightMotion';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { useRegistry } from '../context/RegistryContext';
import { BrightnessTrack } from '../components/BrightnessTrack';
import { LivePendant } from '../components/LivePendant';
import { PendantStem } from '../components/PendantStem';
import { PowerControl } from '../components/PowerControl';
import { ProductIllustration } from '../components/ProductIllustration';
import { PrimaryButton, primaryGradient } from '../components/EuphoriaUI';
import type { RegisteredDevice, ConnectionStatus } from '../services/deviceRegistry';

type RegistryItem = RegisteredDevice & { status: ConnectionStatus; stateIsStale: boolean };
type Filter = 'all' | 'online' | 'offline';

function LightCard({ device }: { device: RegistryItem }) {
  const router = useRouter();
  const {pendingControls, controlErrors, updateLight} = useRegistry();
  const draft = pendingControls[device.id];
  const error = controlErrors[device.id];
  const state = device.lastKnownState;
  const enabled = device.status === 'online' && !!state;
  const brightness = draft?.brightness ?? state?.brightness ?? 0;
  const power = draft?.power ?? state?.power ?? false;
  const brightnessEnabled = enabled && power;
  const [brightnessOpacity] = useState(() => new Animated.Value(brightnessEnabled ? 1 : DISABLED_LIGHT_CONTROL_OPACITY));
  const reduced = useReducedMotion();

  useEffect(() => {
    const fade = Animated.timing(brightnessOpacity, {
      toValue: brightnessEnabled ? 1 : DISABLED_LIGHT_CONTROL_OPACITY,
      duration: reduced ? 0 : LIGHT_FADE_MS,
      useNativeDriver: true,
    });
    fade.start();
    return () => fade.stop();
  }, [brightnessEnabled, brightnessOpacity, reduced]);
  const rgb = draft?.color ?? state?.color;
  const colour = rgb ? '#' + [rgb.r, rgb.g, rgb.b].map(value => value.toString(16).padStart(2, '0')).join('') : '#FFC36A';
  const status = device.status === 'online' ? 'Online' : 'Offline';
  return <Box bg={colors.card} rounded="2xl" px={4} pb={3} overflow="hidden" borderWidth={1} borderColor="#393A39">
    <HStack space={3} alignItems="center">
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${device.name}`} onPress={() => router.push({ pathname: '/device/[id]', params: { id: device.id } })} flex={1}>
        <HStack space={3} alignItems="center">
          <Box width={92} height={108} alignItems="center" justifyContent="center">
            {device.productType === 'lamp' ? <Box position="absolute" top={15} alignItems="center">
              <PendantStem size={92} reach={16}/>
              <LivePendant size={92} colour={colour} brightness={brightness} power={power} focusedGlow/>
            </Box> : <ProductIllustration strip size={92}/>}
          </Box>
          <VStack flex={1} space={1}>
            <Text color={colors.text} fontSize="lg" fontWeight="medium" numberOfLines={2}>{device.name}</Text>
            <Text color={device.status === 'online' ? colors.success : colors.muted}>● {status}</Text>
            <Text color={colors.muted} fontSize="sm">{device.productType.toLowerCase() === 'strip' ? 'Euphoria Strip' : 'Euphoria Lamp'}</Text>
            {state ? <Text color={colors.muted} fontSize="sm">{device.stateIsStale ? 'Last known: ' : ''}{power ? 'On' : 'Off'}</Text> : null}
          </VStack>
          <ChevronRight size={20} color={colors.muted} />
        </HStack>
      </Pressable>
      <PowerControl label={`Power for ${device.name}`} power={power} disabled={!enabled} onPress={() => updateLight(device.id, { power: !power }, true)}/>
    </HStack>
    {state ? <Animated.View style={{opacity: brightnessOpacity}} pointerEvents={brightnessEnabled ? 'auto' : 'none'}
      accessibilityElementsHidden={!brightnessEnabled} importantForAccessibility={brightnessEnabled ? 'auto' : 'no-hide-descendants'}>
      <HStack mt={1} alignItems="center" space={3}>
        <Sun size={15} color={colors.neon.primary}/>
        <Box flex={1} height={44}>
          <BrightnessTrack label={`Brightness for ${device.name}`} value={brightness} disabled={!brightnessEnabled} syncFailed={!!error} colors={primaryGradient}
            trackHeight={10} onChange={(value, final) => { if (brightnessEnabled) updateLight(device.id, {brightness: value}, final); }}/>
        </Box>
        <Text minW={10} textAlign="right" color={colors.text} fontSize="xs" fontWeight="medium">{Math.round(brightness)}%</Text>
      </HStack>
    </Animated.View> : null}
    {error ? <Text mt={2} color="red.300" accessibilityRole="alert">{error}</Text> : null}
  </Box>;
}

export default function DashboardScreen() {
  const router = useRouter();
  const { devices, loading, error } = useRegistry();
  const [filter, setFilter] = useState<Filter>('all');
  const previousOnline = useRef(new Set<string>());
  useEffect(() => {
    const onlineIds = new Set(devices.filter(device => device.status === 'online').map(device => device.id));
    if (filter === 'online' && devices.some(device => previousOnline.current.has(device.id) && device.status !== 'online')) {
      setFilter('all');
    }
    previousOnline.current = onlineIds;
  }, [devices, filter]);
  const online = devices.filter(device => device.status === 'online').length;
  const visible = devices.filter(device => filter === 'all' || (filter === 'online' ? device.status === 'online' : device.status !== 'online'));
  return <Box flex={1} bg={colors.background.start} safeAreaTop>
    <ScrollView flex={1} px={6} contentContainerStyle={{ paddingBottom: 32 }}>
      <VStack space={6} pt={6}>
        <HStack justifyContent="space-between" alignItems="center">
          <Text color={colors.text} fontFamily="Michroma" letterSpacing={2} fontSize="sm">EUPHORIA</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Add a light" onPress={() => router.push('/discovery')} minW={12} minH={12} rounded="full" overflow="hidden">
            <LinearGradient colors={primaryGradient} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}><Plus size={24} color="#1B0D05" /></LinearGradient>
          </Pressable>
        </HStack>
        <VStack space={2}><Text color={colors.text} fontSize="4xl" fontWeight="medium">Your lights</Text><Text color={colors.muted} fontSize="md">Control, personalise and create the perfect atmosphere.</Text></VStack>
        {devices.length > 0 ? <HStack space={2} flexWrap="wrap">
          {([{key:'all',label:`All (${devices.length})`},{key:'online',label:`Online (${online})`},{key:'offline',label:`Offline (${devices.length-online})`}] as const).map(item =>
            <Pressable key={item.key} accessibilityRole="button" accessibilityState={{ selected: filter === item.key }} onPress={() => setFilter(item.key)} px={4} minH={12} justifyContent="center" rounded="full" borderWidth={1} borderColor={filter === item.key ? colors.neon.primary : '#3A3937'} bg={filter === item.key ? colors.neon.primary : 'transparent'}><Text color={filter === item.key ? '#171512' : colors.text}>{item.label}</Text></Pressable>)}
        </HStack> : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Open temporary lamp control preview" onPress={() => router.push({ pathname: '/device/[id]', params: { id: 'preview' } })} minH={12} justifyContent="center"><Text color={colors.neon.primary}>Preview lamp control →</Text><Text color={colors.muted} fontSize="xs">Temporary visual preview · no light required</Text></Pressable>
        {loading ? <Text color={colors.muted}>Loading saved lights…</Text> : null}
        {error ? <Text color="red.300" accessibilityRole="alert">{error}</Text> : null}
        {!loading && !error && devices.length === 0 ? <Box bg={colors.card} rounded="2xl" p={6} borderWidth={1} borderColor="#393A39">
          <Lightbulb size={32} color={colors.neon.primary}/><Text color={colors.text} fontSize="xl" mt={4}>Your first light awaits</Text>
          <Text color={colors.muted} mt={2} mb={5}>Add your first lamp or light strip to make this space your own.</Text>
          <PrimaryButton label="Add a light" onPress={() => router.push('/discovery')} />
        </Box> : null}
        {visible.map(device => <LightCard key={device.id} device={device}/>)}
        {devices.length > 0 && visible.length === 0 ? <Text color={colors.muted}>No {filter} lights right now.</Text> : null}
      </VStack>
    </ScrollView>
  </Box>;
}
