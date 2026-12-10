import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Box, HStack, Pressable, ScrollView, Text, VStack } from 'native-base';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import Slider from '@react-native-community/slider';
import { ChevronRight, Lightbulb, Plus, Power, Sun } from 'lucide-react-native';
import { colors } from '../theme';
import { useRegistry } from '../context/RegistryContext';
import { ProductIllustration } from '../components/ProductIllustration';
import { PrimaryButton, primaryGradient } from '../components/EuphoriaUI';
import { secureDevice } from '../services/secureDevice';
import { watchDevice } from '../services/reconnectDevice';
import { createCoalescedControl } from '../utils/coalescedControl';
import type { RegisteredDevice, ConnectionStatus } from '../services/deviceRegistry';
import type { StatePatch } from '../../../packages/api-client';

type RegistryItem = RegisteredDevice & { status: ConnectionStatus; stateIsStale: boolean };
type Filter = 'all' | 'online' | 'offline';

function LightCard({ device, error, reportError }: { device: RegistryItem; error?: string; reportError: (id: string, message: string | null) => void }) {
  const router = useRouter();
  const { observe, setStatus } = useRegistry();
  const [draft, setDraft] = useState<Partial<StatePatch>>({});
  const [busy, setBusy] = useState(false);
  const state = device.lastKnownState;
  const enabled = device.status === 'online' && !!state;
  const brightness = draft.brightness ?? state?.brightness ?? 0;
  const power = draft.power ?? state?.power ?? false;
  const sender = useMemo(() => createCoalescedControl(async patch => {
    setBusy(true);
    try {
      const next = await secureDevice(device.id).update(patch);
      if (!await observe(device.id, next)) throw new Error('The light returned an out-of-date state.');
      setDraft(current => {
        const remaining = { ...current };
        if (patch.power !== undefined && current.power === patch.power) delete remaining.power;
        if (patch.brightness !== undefined && current.brightness === patch.brightness) delete remaining.brightness;
        return remaining;
      });
    } finally { setBusy(false); }
  }, () => {
    setDraft({});
    reportError(device.id, 'The light did not confirm the change.');
    try { setStatus(device.id, 'unavailable'); } catch { /* removed during request */ }
  }), [device.id, observe, reportError, setStatus]);
  useEffect(() => () => sender.stop(), [sender]);
  const update = (patch: StatePatch, immediate = false) => {
    if (!enabled) return;
    reportError(device.id, null); setDraft(current => ({ ...current, ...patch })); sender.update(patch, immediate);
  };
  const colour = state?.color;
  const lampState = !power ? 'off' : colour && colour.b > colour.g * 1.1 && colour.r > colour.g * 1.1 ? 'purple' : colour && colour.b > colour.r + 30 ? 'blue' : 'warm';
  const status = device.status === 'online' ? 'Online' : device.status === 'connecting' ? 'Connecting' : device.status === 'reconnecting' ? 'Reconnecting' : 'Offline';
  return <Box bg={colors.card} rounded="2xl" p={4} borderWidth={1} borderColor="#393A39">
    <HStack space={3} alignItems="center">
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${device.name}`} onPress={() => router.push({ pathname: '/device/[id]', params: { id: device.id } })} flex={1}>
        <HStack space={3} alignItems="center">
          <Box width={92} height={100} alignItems="center" justifyContent="center">
            {['lamp', 'strip'].includes(device.productType.toLowerCase()) ? <ProductIllustration strip={device.productType.toLowerCase() === 'strip'} size={96} state={lampState} /> : <Lightbulb size={32} color={colors.neon.primary} />}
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
      <Pressable accessibilityRole="switch" accessibilityLabel={`Power for ${device.name}`} accessibilityState={{ checked: power, disabled: !enabled }} isDisabled={!enabled} onPress={() => update({ power: !power }, true)} minW={12} minH={12} rounded="full" bg={enabled ? colors.neon.primary : '#333437'} alignItems="center" justifyContent="center">
        <Power size={22} color={enabled ? '#171512' : colors.muted} />
      </Pressable>
    </HStack>
    {enabled ? <Box mt={4} height={48} rounded="full" overflow="hidden" bg="#38393B" justifyContent="center">
      <LinearGradient colors={primaryGradient} style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${brightness}%`, borderRadius: 999 }} />
      <HStack position="absolute" left={4} right={4} alignItems="center" justifyContent="space-between"><Sun size={20} color={brightness > 10 ? '#21190F' : colors.text}/><Text color={brightness > 90 ? '#21190F' : colors.text} fontWeight="bold">{Math.round(brightness)}%</Text></HStack>
      <Slider accessibilityLabel={`Brightness for ${device.name}`} accessibilityValue={{ min: 0, max: 100, now: brightness, text: `${Math.round(brightness)} percent` }} minimumValue={0} maximumValue={100} step={1} value={brightness} minimumTrackTintColor="transparent" maximumTrackTintColor="transparent" thumbTintColor="transparent" style={{ width: '100%', height: 48 }} onValueChange={value => update({ brightness: value })} onSlidingComplete={value => update({ brightness: value }, true)} />
    </Box> : null}
    {busy ? <Text mt={2} fontSize="xs" color={colors.muted}>Updating…</Text> : null}
    {error ? <Text mt={2} color="red.300" accessibilityRole="alert">{error}</Text> : null}
  </Box>;
}

export default function DashboardScreen() {
  const router = useRouter();
  const { devices, loading, error, observe, setStatus } = useRegistry();
  const [filter, setFilter] = useState<Filter>('all');
  const [commandErrors, setCommandErrors] = useState<Record<string, string>>({});
  const reportError = useCallback((id: string, message: string | null) => {
    setCommandErrors(previous => {
      if (!message && !(id in previous)) return previous;
      const next = { ...previous };
      if (message) next[id] = message; else delete next[id];
      return next;
    });
  }, []);
  const online = devices.filter(device => device.status === 'online').length;
  const visible = devices.filter(device => filter === 'all' || (filter === 'online' ? device.status === 'online' : device.status !== 'online'));
  // A stable key avoids restarting streams when their state or status changes.
  const watchedIds = devices.map(device => device.id).sort().join(',');
  useFocusEffect(useCallback(() => {
    const stops: (() => void)[] = [];
    for (const id of watchedIds ? watchedIds.split(',') : []) {
      try {
        stops.push(watchDevice(secureDevice(id), {
          status: value => { try { setStatus(id, value); } catch { /* removed while disconnecting */ } },
          snapshot: (next, accept) => observe(id, next, accept),
        }));
      } catch { try { setStatus(id, 'unavailable'); } catch { /* removed */ } }
    }
    return () => { for (const stop of stops) stop(); };
  }, [watchedIds, observe, setStatus]));
  return <Box flex={1} bg={colors.background.start} safeAreaTop>
    <ScrollView flex={1} px={6} contentContainerStyle={{ paddingBottom: 32 }}>
      <VStack space={6} pt={6}>
        <HStack justifyContent="space-between" alignItems="center">
          <Text color={colors.text} letterSpacing={4} fontSize="sm">EUPHORIA</Text>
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
        {visible.map(device => <LightCard key={`${device.id}:${device.status === 'online'}`} device={device} error={commandErrors[device.id]} reportError={reportError}/>)}
        {devices.length > 0 && visible.length === 0 ? <Text color={colors.muted}>No {filter} lights right now.</Text> : null}
      </VStack>
    </ScrollView>
  </Box>;
}
