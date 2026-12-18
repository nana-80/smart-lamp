import React, { useEffect, useState } from 'react';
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
import { PrimaryButton, SecondaryAction, primaryGradient } from '../components/EuphoriaUI';
import { SettingsSheet } from '../components/SettingsSheet';
import { DeviceLocationIcon } from '../components/DeviceIconGallery';
import { roomComposition } from '../components/RoomEditor';
import { useLocalRooms } from '../context/LocalRoomsContext';
import { useRoomCommands } from '../hooks/useRoomCommands';
import { dashboardRooms, roomAppears, roomValues, type DashboardFilter, type RoomCardData } from '../utils/roomControl';
import { previewLights, previewRoom } from '../utils/roomsPreview';
import type { RegisteredDevice, ConnectionStatus } from '../services/deviceRegistry';

type RegistryItem = RegisteredDevice & { status: ConnectionStatus; stateIsStale: boolean };

function LightCard({ device, preview }: { device: RegistryItem; preview?:boolean }) {
  const router = useRouter();
  const {pendingControls, controlErrors, updateLight} = useRegistry();
  const draft = pendingControls[device.id];
  const error = controlErrors[device.id];
  const state = device.lastKnownState;
  const enabled = !preview && device.status === 'online' && !!state;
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
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${device.name}`} disabled={preview} onPress={() => router.push({ pathname: '/device/[id]', params: { id: device.id } })} flex={1}>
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

function RoomCard({room,members,status,preview}: RoomCardData & {preview?:boolean}) {
  const router=useRouter();
  const {pendingControls}=useRegistry();
  const {brightness,mixedBrightness,reachable,lit,power}=roomValues(members,pendingControls);
  const commands=useRoomCommands(room.id);
  const reduced=useReducedMotion();
  const enabled=lit.length>0;
  const [opacity]=useState(()=>new Animated.Value(enabled?1:DISABLED_LIGHT_CONTROL_OPACITY));
  useEffect(()=>{
    const animation=Animated.timing(opacity,{toValue:enabled?1:DISABLED_LIGHT_CONTROL_OPACITY,
      duration:reduced?0:LIGHT_FADE_MS,useNativeDriver:true});
    animation.start();return ()=>animation.stop();
  },[enabled,opacity,reduced]);
  return <Box bg={colors.card} rounded="2xl" px={4} py={3} borderWidth={1} borderColor="#393A39">
    <HStack space={3} alignItems="center">
      <Pressable flex={1} accessibilityRole="button" accessibilityLabel={`Open room ${room.name}`}
        onPress={()=>router.push({pathname:'/room-control',params:{id:room.id,...(preview?{preview:'1'}:{})}})}>
        <HStack space={3} alignItems="center">
          <Box width={16} height={16} rounded="xl" bg="#29251F" alignItems="center" justifyContent="center">
            <DeviceLocationIcon icon={room.icon} size={27}/>
          </Box>
          <VStack flex={1} space={1}>
            <Text color={colors.text} fontSize="lg" fontWeight="medium" numberOfLines={2}>{room.name}</Text>
            <Text color={status==='Online'?colors.success:status==='Partially online'?colors.neon.primary:colors.muted}>● {status}</Text>
            {members.length ? <Text color={colors.muted} fontSize="sm">{roomComposition(members)}</Text> : null}
          </VStack>
          <ChevronRight size={20} color={colors.muted}/>
        </HStack>
      </Pressable>
      <PowerControl label={`Room power for ${room.name}, ${power}`} power={enabled}
        disabled={preview || !reachable.length} busy={commands.busy}
        onPress={()=>commands.change('power',members,reachable,{power:!enabled})}/>
    </HStack>
    <Animated.View style={{opacity}}>
      <HStack mt={1} alignItems="center" space={3}>
        <Sun size={15} color={colors.neon.primary}/>
        <Box flex={1} height={44}>
          <BrightnessTrack label={`Brightness for room ${room.name}`} value={brightness ?? 0} colors={primaryGradient}
            disabled={!!preview || !enabled} syncFailed={!!commands.message} trackHeight={10}
            onChange={(value,final)=>commands.change('brightness',members,lit,{brightness:value},final)}/>
        </Box>
        <Text color={colors.text} fontSize="xs">{brightness===null?'Unknown':mixedBrightness?`Mixed · ${brightness}%`:`${brightness}%`}</Text>
      </HStack>
    </Animated.View>
    {commands.message ? <Text color={colors.muted} accessibilityRole="alert">{commands.message}</Text> : null}
    {commands.canRetry ? <SecondaryAction label="Retry unconfirmed lights" onPress={commands.retry} disabled={commands.busy}/> : null}
  </Box>;
}

export default function DashboardScreen({preview=false}: {preview?:boolean} = {}) {
  const router = useRouter();
  const registry=useRegistry();
  const savedRooms=useLocalRooms();
  const {devices,loading,error}=preview?{devices:previewLights,loading:false,error:null}:registry;
  const {rooms,loading:roomsLoading,error:roomsError}=preview?{rooms:[previewRoom],loading:false,error:null}:savedRooms;
  const [filter, setFilter] = useState<DashboardFilter>('All');
  const [addMenu,setAddMenu] = useState(false);
  const {cards,ungrouped}=dashboardRooms(rooms,devices);
  const online = devices.filter(device => device.status === 'online').length;
  const visibleRooms=cards.filter(card=>roomAppears(card.status,filter));
  const visible=ungrouped.filter(device=>filter==='All' || filter==='Ungrouped' ||
    (filter==='Online' && device.status==='online') || (filter==='Offline' && device.status!=='online'));
  const filters=[['All',devices.length],['Online',online],['Offline',devices.length-online],
    ['Rooms',rooms.length],['Ungrouped',ungrouped.length]] as const;
  return <Box flex={1} bg={colors.background.start} safeAreaTop>
    <ScrollView showsVerticalScrollIndicator={false} flex={1} px={6} contentContainerStyle={{ paddingBottom: 32 }}>
      <VStack space={6} pt={6}>
        <HStack justifyContent="space-between" alignItems="center">
          <Text color={colors.text} fontFamily="Michroma" letterSpacing={2} fontSize="sm">EUPHORIA</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Add a light or room" onPress={() => setAddMenu(true)} minW={12} minH={12} rounded="full" overflow="hidden">
            <LinearGradient colors={primaryGradient} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}><Plus size={24} color="#1B0D05" /></LinearGradient>
          </Pressable>
        </HStack>
        <VStack space={2}><Text color={colors.text} fontSize="4xl" fontWeight="medium">Your lights</Text><Text color={colors.muted} fontSize="md">Control, personalise and create the perfect atmosphere.</Text></VStack>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel="Dashboard filters">
          <HStack space={2}>{filters.map(([label,count])=>
            <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: filter===label }} onPress={()=>setFilter(label)}
              px={4} minH={12} justifyContent="center" rounded="full" borderWidth={1}
              borderColor={filter===label?colors.neon.primary:'#3A3937'} bg={filter===label?colors.neon.primary:'transparent'}>
              <Text color={filter===label?'#171512':colors.text}>{label} ({count})</Text>
            </Pressable>)}</HStack>
        </ScrollView>
        {preview ? <Text color={colors.muted} fontSize="xs">Preview · Sample lights</Text> :
          <Pressable accessibilityRole="button" accessibilityLabel="Open temporary lamp control preview" onPress={() => router.push({ pathname: '/device/[id]', params: { id: 'preview' } })} minH={12} justifyContent="center"><Text color={colors.neon.primary}>Preview lamp control →</Text><Text color={colors.muted} fontSize="xs">Temporary visual preview · no light required</Text></Pressable>}
        {loading ? <Text color={colors.muted}>Loading saved lights…</Text> : null}
        {error ? <Text color="red.300" accessibilityRole="alert">{error}</Text> : null}
        {roomsError ? <Text color="red.300" accessibilityRole="alert">{roomsError}</Text> : null}
        {!loading && !roomsLoading && !error && filter==='All' && !devices.length && !rooms.length ? <Box bg={colors.card} rounded="2xl" p={6} borderWidth={1} borderColor="#393A39">
          <Lightbulb size={32} color={colors.neon.primary}/><Text color={colors.text} fontSize="xl" mt={4}>Your first light awaits</Text>
          <Text color={colors.muted} mt={2} mb={5}>Add your first lamp or light strip to make this space your own.</Text>
          <PrimaryButton label="Add a light" onPress={() => router.push('/discovery')} />
        </Box> : null}
        {!roomsLoading ? visibleRooms.map(card=><RoomCard key={card.room.id} {...card} preview={preview}/>) : null}
        {!roomsLoading ? visible.map(device => <LightCard key={device.id} device={device} preview={preview}/>) : null}
        {!loading && !roomsLoading && !visible.length && !visibleRooms.length && (filter!=='All' || devices.length>0)
          ? <Text color={colors.muted}>{filter==='Rooms'?'No rooms yet.':filter==='Ungrouped'?'All saved lights are in rooms, or there are no saved lights.':`No ${filter.toLowerCase()} lights or matching rooms.`}</Text> : null}
      </VStack>
    </ScrollView>
    <SettingsSheet visible={addMenu} bottom onClose={()=>setAddMenu(false)}>
      <VStack space={3}>
        <PrimaryButton label="Add a light" onPress={()=>{setAddMenu(false);router.push('/discovery');}}/>
        <SecondaryAction label="Create a room" onPress={()=>{setAddMenu(false);router.push({pathname:'/rooms-setup',params:{mode:'create'}});}}/>
        <SecondaryAction label="Cancel" onPress={()=>setAddMenu(false)}/>
      </VStack>
    </SettingsSheet>
  </Box>;
}
