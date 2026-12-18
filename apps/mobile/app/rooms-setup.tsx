import { useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Box, HStack, Input, Text, VStack } from 'native-base';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronRight, Search } from 'lucide-react-native';
import { DeviceLocationIcon } from '../components/DeviceIconGallery';
import { Card, Header, PrimaryButton, Screen, SecondaryAction } from '../components/EuphoriaUI';
import { RoomEditor, roomComposition, type RoomLight } from '../components/RoomEditor';
import { RoomSelector, type RoomSelection } from '../components/RoomSelector';
import { LocalRoomsProvider, useLocalRooms } from '../context/LocalRoomsContext';
import { PreviewRegistry, useRegistry } from '../context/RegistryContext';
import { useFeedback } from '../context/FeedbackContext';
import { SettingsSheet } from '../components/SettingsSheet';
import { RoomSettingsHero } from '../components/RoomSettingsHero';
import { RoomSettingsScreen } from '../screens/RoomSettingsScreen';
import { ManageRoomLightsScreen } from '../screens/ManageRoomLightsScreen';
import { isRoomLight, roomCapacity, type LocalRoom } from '../services/roomStore';
import { colors } from '../theme';
import { previewLights } from '../utils/roomsPreview';

export default function RoomsSetup() {
  const {preview}=useLocalSearchParams<{preview?:string}>();
  if(__DEV__ && Platform.OS==='web' && preview==='1') return <PreviewRegistry devices={sampleLights}>
    <LocalRoomsProvider previewStorage={previewStorage}><RoomsSetupContent preview/></LocalRoomsProvider>
  </PreviewRegistry>;
  return <RoomsSetupContent/>;
}

const sampleLights=previewLights.map((light,index)=>({...light,id:`euphoria-${(index+1).toString(16).padStart(12,'0')}`}));
let sampleRooms=JSON.stringify({version:1,nextId:3,rooms:[
  {id:'room-1',name:'Living room',icon:'sofa',revision:1,members:sampleLights.slice(0,4).map(light=>light.id)},
  {id:'room-2',name:'Bedroom',icon:'bedroom',revision:1,members:[sampleLights[5].id]},
]});
const previewStorage={getItem:async()=>sampleRooms,setItem:async(_key:string,value:string)=>{sampleRooms=value;}};

function RoomsSetupContent({preview=false}:{preview?:boolean}) {
  const params = useLocalSearchParams<{mode?:string; id?:string; device?:string; from?:string}>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {rooms,loading,error,create,add} = useLocalRooms();
  const {devices,loading:lightsLoading,error:lightsError} = useRegistry();
  const notify=useFeedback();
  const [query,setQuery]=useState('');
  const lights = devices.filter(isRoomLight);
  const memberIds = new Set(rooms.flatMap(room=>room.members));
  const eligible = lights.filter(light=>!memberIds.has(light.id)).reverse();
  const chosen = rooms.find(room=>room.id===params.id);
  const device = lights.find(light=>light.id===params.device);
  const roomForDevice = rooms.find(room=>device && room.members.includes(device.id));
  const unavailable = error ?? lightsError ?? (loading || lightsLoading ? 'Loading rooms and lights…' : undefined);
  const fetching=(loading || lightsLoading) && !error && !lightsError;
  const loadState=unavailable?<HStack alignItems="center" space={2}>
    {fetching?<ActivityIndicator size="small" color={colors.neon.primary}/>:null}
    <Text accessibilityRole={fetching?'text':'alert'} color={colors.muted}>{unavailable}</Text>
  </HStack>:null;
  const previewParams=preview?{preview:'1'}:{};
  const list = ()=>router.replace({pathname:'/rooms-setup',params:{mode:'list',...previewParams}});
  const back = ()=>router.canGoBack()?router.back():preview?list():router.replace('/(tabs)');

  if (params.mode==='create') {
    if (unavailable) return <Screen title="Create a room" back>{loadState}</Screen>;
    const required = device && !roomForDevice ? device : undefined;
    return <RoomEditor lights={required ? [required,...eligible.filter(light=>light.id!==required.id)] : eligible}
      requiredId={required?.id} unavailable={unavailable ?? (params.device && !required?'This light is unavailable for assignment.':undefined)}
      onClose={back} onSave={async draft=>{await create(draft);notify('Room created.','success',120);}} onSaved={params.device?back:list}/>;
  }
  if (params.mode==='add' && chosen && !unavailable) {
    return <AddToRoom key={chosen.id} room={chosen} eligible={eligible} onClose={back} onSave={async (...args)=>{
      await add(...args);notify(`${args[2].length} ${args[2].length===1?'light':'lights'} added.`,'success');
    }}/>;
  }
  if (params.mode==='add') return <Screen title="Add lights" back><Text color={colors.muted}>{unavailable ?? 'This room is unavailable.'}</Text></Screen>;
  if (params.mode==='assign') {
    return <AssignDevice key={params.device} device={device} unavailable={unavailable}
      onCreate={()=>router.push({pathname:'/rooms-setup',params:{mode:'create',device:params.device}})}/>;
  }
  if (params.mode==='room' || params.mode==='manage') {
    if (unavailable || !chosen) return <Screen title={params.mode==='room'?'Room settings':'Manage lights'} back>
      {loadState ?? <Text color={colors.muted}>This room is unavailable.</Text>}
    </Screen>;
    return params.mode==='manage' ? <ManageRoomLightsScreen key={chosen.id} room={chosen} lights={lights} close={back}/> :
      <RoomSettingsScreen key={chosen.id} room={chosen} lights={lights} preview={preview}
        onRemoved={()=>preview?list():params.from==='control'?router.dismissTo('/(tabs)'):back()}/>;
  }
  const matches=rooms.filter(room=>room.name.toLowerCase().includes(query.trim().toLowerCase()));
  return <SafeAreaView edges={['left','right','bottom']} style={{flex:1,backgroundColor:colors.background.start}}>
    <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingBottom:16,gap:10,paddingHorizontal:20}}>
      <RoomSettingsHero centered topInset={insets.top}>
        <Text accessibilityRole="header" fontFamily="serif" fontSize="3xl" color={colors.text}>Rooms</Text>
        <Text color={colors.muted}>Manage your rooms and the lights in them.</Text>
      </RoomSettingsHero>
      {preview?<Text color={colors.muted} fontSize="xs">Preview · Sample rooms and lights</Text>:null}
      <HStack alignItems="center" px={4} bg={colors.card} borderWidth={1} borderColor="#393A39" rounded="full">
        <Search size={19} color={colors.neon.primary}/>
        <Input flex={1} minH={11} variant="unstyled" accessibilityLabel="Search rooms" placeholder="Search rooms…"
          placeholderTextColor={colors.muted} color={colors.text} value={query} onChangeText={setQuery}/>
      </HStack>
      {loadState}
      {!unavailable && !rooms.length ? <Text color={colors.muted}>No rooms yet.</Text> : null}
      {!unavailable && rooms.length>0 && !matches.length?<Text color={colors.muted}>No rooms match your search.</Text>:null}
      {matches.map(room=><Pressable key={room.id} accessibilityRole="button" accessibilityLabel={room.name}
        onPress={()=>router.push({pathname:'/rooms-setup',params:{mode:'room',id:room.id,from:'list',...previewParams}})}>
        <Card><HStack alignItems="center" space={3}>
          <DeviceLocationIcon icon={room.icon}/>
          <VStack flex={1}><Text color={colors.text}>{room.name}</Text>
            <Text color={colors.muted}>{roomComposition(lights.filter(light=>room.members.includes(light.id)))}</Text></VStack>
          <ChevronRight color={colors.neon.primary}/>
        </HStack></Card>
      </Pressable>)}
    </ScrollView>
    <Box pt={2} px={5}><PrimaryButton label="Create a room" disabled={!!unavailable}
      onPress={()=>router.push({pathname:'/rooms-setup',params:{mode:'create',...previewParams}})}/></Box>
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill,{bottom:undefined,top:insets.top,paddingHorizontal:20}]}><Header back onBack={back}/></View>
  </SafeAreaView>;
}

function AddToRoom({room,eligible,onClose,onSave}: {
  room: LocalRoom; eligible: RoomLight[]; onClose:()=>void; onSave: (id:string,revision:number,members:string[])=>Promise<void>;
}) {
  const [revision] = useState(room.revision);
  return <RoomEditor lights={eligible} addingTo={room.name} available={roomCapacity-room.members.length}
    unavailable={revision!==room.revision?'This room changed. Reopen Add lights to review the updated membership.':undefined}
    onClose={onClose} onSave={async draft=>{await onSave(room.id,revision,draft.members);}} onSaved={onClose}/>;
}

function AssignDevice({device,unavailable,onCreate}: {device?:RoomLight;unavailable?:string;onCreate:()=>void}) {
  const {rooms,add,move,removeMembers} = useLocalRooms();
  const notify=useFeedback();
  const router = useRouter();
  const [selection,setSelection] = useState<RoomSelection>(null);
  const [message,setMessage] = useState('');
  const [saving,setSaving] = useState(false);
  const [confirm,setConfirm]=useState<'leave'|'move'|null>(null);
  const source=rooms.find(room=>device && room.members.includes(device.id));
  const [sourceRevision,setSourceRevision]=useState<number|null>(null);
  const destination=selection && 'id' in selection?rooms.find(room=>room.id===selection.id):undefined;
  const savingRef = useRef(false);
  const save = async () => {
    if (!device || savingRef.current || (confirm!=='leave' && (!selection || !('id' in selection)))) return;
    savingRef.current=true;setSaving(true);setMessage('');
    try {
      if(confirm==='leave' && source && sourceRevision!==null) await removeMembers(source.id,sourceRevision,[device.id]);
      else if(confirm==='move' && source && sourceRevision!==null && selection && 'id' in selection) {
        await move(source.id,sourceRevision,selection.id,selection.revision,device.id);
      } else if(!confirm && !source && selection && 'id' in selection) await add(selection.id,selection.revision,[device.id]);
      else throw new Error('The light’s room changed. Review its assignment.');
      notify(confirm==='leave'?'Light ungrouped.':'Room assignment saved.','success');
      router.back();
    }
    catch(error) {const text=error instanceof Error?error.message:'Could not assign the light.';setMessage(text);notify(text,'error');}
    finally {savingRef.current=false;setSaving(false);}
  };
  return <Screen title={device?.name ?? 'Assign to a room'} back>
    {source?<Text color={colors.text}>Current room · {source.name}</Text>:null}
    <RoomSelector rooms={source?rooms.filter(room=>room.id!==source.id):rooms} lightId={source?undefined:device?.id} selection={selection} disabled={saving}
      unavailable={unavailable ?? (!device?'This light is unavailable.':undefined)}
      onChange={value=>{setSelection(value);setMessage('');}} onCreate={source?undefined:onCreate}/>
    {message ? <Text accessibilityRole="alert" color="red.300">{message}</Text> : null}
    {device && selection ? <PrimaryButton label={source?'Move light':'Save assignment'} busy={saving} onPress={()=>{
      if(source) {setSourceRevision(source.revision);setMessage('');setConfirm('move');}
      else void save();
    }}/> : null}
    {source?<SecondaryAction label="Leave room" disabled={saving} onPress={()=>{setSourceRevision(source.revision);setMessage('');setConfirm('leave');}}/>:null}
    <SettingsSheet visible={!!confirm} onClose={()=>{if(!savingRef.current)setConfirm(null);}}>
      <VStack space={3}>
        <Text color={colors.text} fontSize="lg">{confirm==='leave'?'Leave room?':'Move light?'}</Text>
        <Text color={colors.muted}>{confirm==='leave'?`${device?.name} will leave ${source?.name} and become ungrouped.`:
          `${device?.name} will move from ${source?.name} to ${destination?.name ?? 'the selected room'}.`} Pairing and individual schedules stay with the light. Room schedules may still run until the light confirms removal in Schedules.</Text>
        {message?<Text accessibilityRole="alert" color="red.300">{message}</Text>:null}
        <PrimaryButton label={confirm==='leave'?'Leave room':'Move light'} busy={saving} onPress={()=>void save()}/>
        <SecondaryAction label="Cancel" disabled={saving} onPress={()=>setConfirm(null)}/>
      </VStack>
    </SettingsSheet>
  </Screen>;
}
