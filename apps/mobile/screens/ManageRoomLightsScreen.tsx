import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { usePreventRemove } from 'expo-router';
import { HStack, Text, VStack } from 'native-base';
import { Check } from 'lucide-react-native';
import { DeviceLocationIcon } from '../components/DeviceIconGallery';
import { PrimaryButton, Screen, SecondaryAction } from '../components/EuphoriaUI';
import { roomComposition, type RoomLight } from '../components/RoomEditor';
import { ProductIllustration } from '../components/ProductIllustration';
import { SettingsSheet } from '../components/SettingsSheet';
import { useFeedback } from '../context/FeedbackContext';
import { useLocalRooms } from '../context/LocalRoomsContext';
import type { LocalRoom } from '../services/roomStore';
import { colors } from '../theme';

export function ManageRoomLightsScreen({room,lights,close}:{room:LocalRoom;lights:RoomLight[];close:()=>void}) {
  const {removeMembers}=useLocalRooms();
  const notify=useFeedback();
  const [revision]=useState(room.revision);
  const [marked,setMarked]=useState<string[]>([]);
  const [staged,setStaged]=useState<string[]>([]);
  const [dialog,setDialog]=useState<'stage'|'discard'|null>(null);
  const [issue,setIssue]=useState('');
  const [busy,setBusy]=useState(false);
  const [leaving,setLeaving]=useState(false);
  const running=useRef(false);
  const resume=useRef<(()=>void)|undefined>(undefined);
  const stop=usePreventRemove(!leaving && (marked.length>0 || staged.length>0 || busy),({repeat})=>{
    if(!running.current){resume.current=repeat;setDialog('discard');}
  });
  const members=room.members.flatMap(id=>{const light=lights.find(item=>item.id===id);return light?[light]:[];});
  const options=members.filter(light=>!staged.includes(light.id));
  const all=options.length>0 && marked.length===options.length;
  const stale=room.revision!==revision;
  const exit=(action:()=>void)=>{setLeaving(true);stop();action();};
  const cancel=()=>{
    if(running.current)return;
    if(marked.length || staged.length) {resume.current=undefined;setDialog('discard');}
    else exit(close);
  };
  const save=async()=>{
    if(running.current || stale || !staged.length)return;
    running.current=true;setBusy(true);setIssue('');
    try {
      await removeMembers(room.id,revision,staged);
      notify(`${staged.length} ${staged.length===1?'light':'lights'} ungrouped.`,'success');
      exit(close);
    } catch(error) {
      const message=error instanceof Error?error.message:'Could not save the room membership.';
      setIssue(message);notify(message,'error',130);
    } finally {running.current=false;setBusy(false);}
  };
  return <Screen title="Manage lights" fixed back>
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
      <Text color={colors.muted}>Mark the lights you want to ungroup, then save changes.</Text>
      <HStack space={3} alignItems="center" style={styles.room}>
        <DeviceLocationIcon icon={room.icon} size={26}/>
        <VStack><Text fontSize="lg" color={colors.text}>{room.name}</Text>
          <Text color={colors.muted}>{roomComposition(members)}</Text></VStack>
      </HStack>
      <HStack justifyContent="space-between" alignItems="center" space={2}>
        <SecondaryAction label={`${all?'Deselect all':'Select all'} (${options.length})`} disabled={busy || stale || !options.length}
          onPress={()=>setMarked(all?[]:options.map(light=>light.id))}/>
        <SecondaryAction label={`${all?'Remove all':'Remove selected'} (${marked.length})`} disabled={!marked.length || busy || stale}
          onPress={()=>setDialog('stage')}/>
      </HStack>
      {stale ? <Text accessibilityRole="alert" color="red.300">This room changed. Reopen Manage lights to review the latest membership.</Text> : null}
      {!members.length?<Text color={colors.muted}>This room has no lights.</Text>:null}
      <View style={styles.grid}>
        {members.map(light=>{
          const pending=staged.includes(light.id);
          const checked=marked.includes(light.id) || pending;
          const online=light.status==='online';
          return <Pressable key={light.id} accessibilityRole="checkbox" accessibilityLabel={light.name}
            accessibilityState={{checked,disabled:busy || stale || pending}} disabled={busy || stale || pending}
            onPress={()=>setMarked(ids=>ids.includes(light.id)?ids.filter(id=>id!==light.id):[...ids,light.id])}
            style={[styles.tile,checked && styles.checked,pending && styles.pending]}>
            <View style={[styles.checkbox,checked && styles.filled]}>{checked?<Check size={14} color="#1B0D05" strokeWidth={3}/>:null}</View>
            <ProductIllustration strip={light.productType==='strip'} size={66}/>
            <Text color={colors.text} numberOfLines={2}>{light.name}</Text>
            <Text color={colors.muted} fontSize="xs">{light.productType==='strip'?'LED strip':'Pendant'} · {pending?'Marked for removal':online?'Online':'Offline'}</Text>
          </Pressable>;
        })}
      </View>
    </ScrollView>
    <VStack pt={2} space={2}>
      {staged.length ? <Text color={colors.muted}>{staged.length} {staged.length===1?'light':'lights'} will be ungrouped.</Text> : null}
      {issue?<Text accessibilityRole="alert" color="red.300">{issue}</Text>:null}
      <PrimaryButton label="Save changes" busy={busy} disabled={stale || !staged.length || !!marked.length} onPress={()=>void save()}/>
      <SecondaryAction label="Cancel" disabled={busy} onPress={cancel}/>
    </VStack>
    <SettingsSheet visible={dialog!==null} onClose={()=>setDialog(null)}>
      <VStack space={3}>
        <Text color={colors.text} fontSize="lg">{dialog==='stage'?'Ungroup the selected lights?':'Discard membership changes?'}</Text>
        <Text color={colors.muted}>{dialog==='stage'?'The selected lights will stay paired. Room schedules may still run on a light until it confirms removal in Schedules.':'The room will keep its saved membership.'}</Text>
        <PrimaryButton label={dialog==='stage'?'Mark for removal':'Discard changes'} onPress={()=>{
          if(dialog==='stage') {setStaged(ids=>[...ids,...marked]);setMarked([]);setIssue('');}
          else exit(resume.current ?? close);
          setDialog(null);
        }}/>
        <SecondaryAction label="Keep editing" onPress={()=>{resume.current=undefined;setDialog(null);}}/>
      </VStack>
    </SettingsSheet>
  </Screen>;
}

const styles=StyleSheet.create({
  content:{gap:13,paddingVertical:12},
  room:{padding:12,borderWidth:1,borderColor:'#393A39',borderRadius:14,backgroundColor:colors.card},
  grid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:9},
  tile:{width:'48.5%',minHeight:132,padding:10,borderWidth:1,borderColor:'#393A39',borderRadius:14,backgroundColor:colors.card},
  checked:{borderColor:colors.neon.primary},pending:{opacity:0.62},
  checkbox:{position:'absolute',top:12,right:12,width:20,height:20,borderWidth:1,borderColor:colors.neon.primary,
    borderRadius:4,alignItems:'center',justifyContent:'center'},
  filled:{backgroundColor:colors.neon.primary},
});
