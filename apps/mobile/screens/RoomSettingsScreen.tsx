import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Input, Text, VStack, HStack } from 'native-base';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { CalendarDays, ChevronRight, Layers, Lightbulb, Pencil, Plus, Power, RefreshCw, Sofa, Sun, Trash2 } from 'lucide-react-native';
import { DeviceIconGallery, DeviceLocationIcon } from '../components/DeviceIconGallery';
import { PrimaryButton, Screen, SecondaryAction } from '../components/EuphoriaUI';
import { roomComposition, type RoomLight } from '../components/RoomEditor';
import { RoomSettingsHero } from '../components/RoomSettingsHero';
import { SettingsSheet } from '../components/SettingsSheet';
import { useFeedback } from '../context/FeedbackContext';
import { useLocalRooms } from '../context/LocalRoomsContext';
import { useRegistry } from '../context/RegistryContext';
import { readDeviceInfo, restartAndConfirm } from '../services/deviceManagement';
import { deviceIconLabels, type DeviceIconKey } from '../services/deviceIcons';
import { roomCapacity, roomNameLimit, type LocalRoom } from '../services/roomStore';
import { colors } from '../theme';

type Sheet = 'name'|'icon'|'add'|'restart'|'remove';
const errorText=(error:unknown,fallback:string)=>error instanceof Error?error.message:fallback;

export function RoomSettingsScreen({room,lights,onRemoved,preview=false}: {room:LocalRoom;lights:RoomLight[];onRemoved:()=>void;preview?:boolean}) {
  const router=useRouter();
  const {contains,edit,removeRoom}=useLocalRooms();
  const {registeredLights}=useRegistry();
  const notify=useFeedback();
  const [sheet,setSheet]=useState<Sheet|null>(null);
  const [name,setName]=useState(room.name);
  const [icon,setIcon]=useState<DeviceIconKey>(room.icon);
  const [revision,setRevision]=useState(room.revision);
  const [restartIds,setRestartIds]=useState<string[]>([]);
  const [issue,setIssue]=useState('');
  const [result,setResult]=useState('');
  const [busy,setBusy]=useState(false);
  const locked=useRef(false);
  const active=useRef(true);
  useEffect(()=>{active.current=true;return ()=>{active.current=false;};},[]);
  const members=room.members.flatMap(id=>{const light=lights.find(item=>item.id===id);return light?[light]:[];});
  const online=members.filter(light=>light.status==='online').length;
  const full=room.members.length>=roomCapacity;
  const close=()=>{if(!locked.current)setSheet(null);};
  const open=(next:Sheet)=>{
    setName(room.name);setIcon(room.icon);setRevision(room.revision);setIssue('');
    if(next==='restart')setRestartIds([...room.members]);
    setSheet(next);
  };
  const route=(mode:string)=>router.push({pathname:'/rooms-setup',params:{mode,id:room.id,...(preview?{preview:'1'}:{})}});
  const perform=async(task:()=>Promise<void>)=>{
    if(locked.current)return;
    locked.current=true;setBusy(true);setIssue('');
    try {await task();}
    catch(error) {if(active.current){const message=errorText(error,'The room change could not be saved.');setIssue(message);notify(message,'error');}}
    finally {locked.current=false;if(active.current)setBusy(false);}
  };
  const save=()=>void perform(async()=>{
    await edit(room.id,revision,sheet==='name'?{name}:{icon});
    setSheet(null);notify(sheet==='name'?'Room name saved.':'Room icon saved.','success');
  });
  const restart=()=>void perform(async()=>{
    if(preview) {setSheet(null);notify('Preview only. No restart was sent.');return;}
    if(revision!==room.revision) throw new Error('The room changed. Reopen this action to review the lights.');
    const outcomes:{name:string;result:'confirmed'|'unavailable'|'failed'}[]=[];
    let index=0;
    await Promise.all(Array.from({length:Math.min(3,restartIds.length)},async()=>{
      while(active.current && index<restartIds.length) {
        const id=restartIds[index++];
        const light=registeredLights().find(member=>member.id===id);
        const name=light?.name ?? 'Removed light';
        const eligible=()=>active.current && contains(room.id,id);
        if(light?.status!=='online' || !eligible()) {outcomes.push({name,result:'unavailable'});continue;}
        try {
          const profile=await readDeviceInfo(id);
          if(!eligible()) {outcomes.push({name,result:'unavailable'});continue;}
          if(!profile.capabilities.includes('restart')) throw new Error('Restart unavailable');
          const confirmed=await restartAndConfirm(id,profile.bootId,()=>{},eligible);
          outcomes.push({name,result:confirmed?'confirmed':'failed'});
        } catch {outcomes.push({name,result:'failed'});}
      }
    }));
    if(!active.current)return;
    const confirmed=outcomes.filter(item=>item.result==='confirmed').length;
    const unavailable=outcomes.filter(item=>item.result==='unavailable');
    const failed=outcomes.filter(item=>item.result==='failed');
    const summary=`${confirmed} of ${restartIds.length} lights confirmed restart.`;
    setResult([summary,unavailable.length?`Unavailable: ${unavailable.map(item=>item.name).join(', ')}.`:'',
      failed.length?`Unconfirmed: ${failed.map(item=>item.name).join(', ')}.`:''].filter(Boolean).join(' '));
    notify(summary,confirmed===restartIds.length?'success':confirmed?'warning':'error');
    setSheet(null);
  });
  const soon=()=>notify('Coming soon');
  return <Screen title={null} back fixed>
    <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
      <RoomSettingsHero>
        <HStack alignItems="center" space={3}>
          <DeviceLocationIcon icon={room.icon} size={30}/>
          <VStack flex={1}><Text accessibilityRole="header" fontFamily="serif" fontSize="3xl" color={colors.text} numberOfLines={2}>{room.name}</Text>
            <Text color={colors.muted}>{roomComposition(members)}</Text></VStack>
        </HStack>
      </RoomSettingsHero>
      {preview?<Text color={colors.muted} fontSize="xs">Preview · Sample lights</Text>:null}
      <Section title="Room management">
        <Row title="Rename room" detail="Change the room name" icon={Pencil} action={()=>open('name')}/>
        <Row title="Room icon" detail={deviceIconLabels[room.icon]} icon={Sofa} action={()=>open('icon')}/>
        <Row title="Add lights" detail={full?'Room full':`${roomCapacity-room.members.length} spaces available`} icon={Plus} action={()=>full?notify('This room already has 10 lights.','info'):open('add')}/>
        <Row title="Manage lights" detail="Ungroup lights from this room" icon={Lightbulb} action={()=>route('manage')}/>
      </Section>
      <Section title="Light behaviour">
        <Row title="Default power state" detail="Individual light settings apply" icon={Power} action={soon} soon/>
        <Row title="Transition duration" detail="Individual light settings apply" icon={Sun} action={soon} soon/>
      </Section>
      <Section title="Automation & presets">
        <Row title="Scenes" detail="Save and recall light presets" icon={Layers} action={soon} soon/>
        <Row title="Schedules" detail="View schedules for this room" icon={CalendarDays}
          action={()=>preview?notify('Room schedule sync requires paired lights.'):router.push({pathname:'/schedules',params:{roomId:room.id}})}/>
      </Section>
      <Section title="Advanced">
        <Row title="Restart lights" detail={online?`${online} of ${members.length} lights online`:'No lights online'} icon={RefreshCw}
          action={()=>online?open('restart'):notify('No lights are online to restart.','info')}/>
        <Row title="Remove room" detail="Ungroup its lights" icon={Trash2} danger action={()=>open('remove')}/>
      </Section>
      {result?<Text accessibilityRole="alert" color={colors.muted}>{result}</Text>:null}
    </ScrollView>
    <SettingsSheet visible={!!sheet} onClose={close}>
      <VStack space={3}>
        {sheet==='icon' ? <DeviceIconGallery title="Choose a room icon" icon={icon} onSelect={setIcon} onSave={save} onCancel={close} busy={busy}/> : <>
          <Text accessibilityRole="header" fontSize="xl" color={colors.text}>
            {sheet==='name'?'Rename room':sheet==='add'?'Add lights':sheet==='restart'?'Restart lights':'Remove room'}
          </Text>
          {sheet==='name' ? <>
            <Input accessibilityLabel="Room name" value={name} onChangeText={setName} maxLength={roomNameLimit} color={colors.text} isDisabled={busy}/>
            <PrimaryButton label="Save name" busy={busy} disabled={!name.trim() || name.trim()===room.name} onPress={save}/>
          </> : sheet==='add' ? <>
            <PrimaryButton label="Add existing lights" disabled={full} onPress={()=>{close();route('add');}}/>
            <SecondaryAction label="Add a new light" disabled={full} onPress={()=>{close();if(preview)notify('Pairing requires a real light.');else router.push({pathname:'/discovery',params:{roomId:room.id,roomRevision:String(room.revision)}});}}/>
          </> : sheet==='restart' ? <>
            <Text color={colors.muted}>{online} of {restartIds.length} lights can be reached now. Restarting keeps pairing, settings and schedules.</Text>
            <PrimaryButton label="Restart lights" busy={busy} disabled={!online} onPress={restart}/>
          </> : sheet==='remove' ? <>
            <Text color={colors.muted}>Lights in {room.name} will become ungrouped. Pairing and individual schedules stay with each light. Schedules that only target this room will be disabled. A light may still run a room schedule until removal is confirmed in Schedules.</Text>
            <PrimaryButton label="Remove room" busy={busy} onPress={()=>void perform(async()=>{
              await removeRoom(room.id,revision);notify('Room removed from the app. Check Schedules for pending light updates.','success');onRemoved();
            })}/>
          </> : null}
          <SecondaryAction label="Cancel" disabled={busy} onPress={close}/>
        </>}
        {issue?<Text accessibilityRole="alert" color="red.300">{issue}</Text>:null}
      </VStack>
    </SettingsSheet>
  </Screen>;
}

function Section({title,children}:{title:string;children:ReactNode}) {
  return <View style={styles.section}>
    <Text accessibilityRole="header" color={colors.muted}>{title}</Text>
    <View style={styles.panel}>{children}</View>
  </View>;
}

function Row({title,detail,icon:Icon,action,soon,danger}:{
  title:string;detail:string;icon:typeof Pencil;action:()=>void;soon?:boolean;danger?:boolean;
}) {
  const ink=danger?'#E8958F':colors.neon.primary;
  return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityHint={soon?'Coming soon':detail} onPress={action} style={styles.row}>
    <Icon size={20} color={ink} strokeWidth={1.5}/>
    <VStack flex={1}><Text color={danger?ink:colors.text} fontWeight="medium">{title}</Text><Text color={colors.muted} fontSize="xs">{detail}</Text></VStack>
    {soon?<Text color={colors.muted} fontSize="xs">Soon</Text>:null}
    <ChevronRight size={16} color={colors.muted}/>
  </Pressable>;
}

const styles=StyleSheet.create({
  content:{gap:15,paddingBottom:18},
  section:{gap:5},
  panel:{borderWidth:1,borderColor:'#393A39',borderRadius:13,overflow:'hidden',backgroundColor:colors.card},
  row:{minHeight:53,flexDirection:'row',alignItems:'center',gap:12,paddingHorizontal:12,paddingVertical:7,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:'#393A39'},
});
