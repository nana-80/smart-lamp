import { useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, usePreventRemove, useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { PrimaryButton, Screen, SecondaryAction, SegmentedTabs } from '../components/EuphoriaUI';
import { ScheduleWheel } from '../components/ScheduleWheel';
import { EuphoriaSwitch } from '../components/EuphoriaSwitch';
import { DeviceLocationIcon } from '../components/DeviceIconGallery';
import { SelectableCard, SelectionIndicator } from '../components/SelectableCard';
import { useRegistry } from '../context/RegistryContext';
import { useLocalRooms } from '../context/LocalRoomsContext';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { changeScheduleDraft, createScheduleDraftId, loadScheduleDrafts, schedulePreviewLights } from '../services/scheduleDrafts';
import { fadeSeconds, formatFade, formatTime, fromMinute, newScheduleDraft, toMinute, validateSchedule, weekdays, type ScheduleAction, type ScheduleDraft } from '../utils/scheduleDraft';
import { colors } from '../theme';

const hours=Array.from({length:12},(_,i)=>String(i+1).padStart(2,'0'));
const minutes=Array.from({length:60},(_,i)=>String(i).padStart(2,'0'));
const durations=fadeSeconds.map(formatFade);

export default function ScheduleFormScreen() {
  const {id,preview:previewParam,targetType,roomId}=useLocalSearchParams<{id?:string;preview?:string;targetType?:string;roomId?:string}>();
  const preview=__DEV__ && Platform.OS==='web' && previewParam==='1';
  const router=useRouter();
  const {devices,loading,error:registryError}=useRegistry();
  const {rooms,loading:roomsLoading,error:roomsError}=useLocalRooms();
  const reduced=useReducedMotion();
  const initial=():ScheduleDraft=>({...newScheduleDraft(),targetType:targetType==='Rooms'?'Rooms':'Lights',
    targetIds:targetType==='Rooms' && roomId?[roomId]:[]});
  const [draft,setDraft]=useState(initial);
  const [original,setOriginal]=useState(initial);
  const [ready,setReady]=useState(!id);
  const [error,setError]=useState('');
  const [action,setAction]=useState<'on'|'off'>('on');
  const [targetTab,setTargetTab]=useState<ScheduleDraft['targetType']>(()=>initial().targetType);
  const [drawer,setDrawer]=useState<'on'|'off'|null>(null);
  const [fadeChoice,setFadeChoice]=useState(0);
  const [confirm,setConfirm]=useState<'discard'|'delete'|null>(null);
  const resume=useRef<(()=>void)|null>(null);
  const saving=useRef(false);
  const [busy,setBusy]=useState(false);
  const [leaving,setLeaving]=useState(false);
  const grouped=new Set(rooms.flatMap(room=>room.members));
  const history=original.targetType==='Lights'?original.targetIds:[];
  const lights=preview ? schedulePreviewLights : devices.filter(device=>(device.productType==='lamp' || device.productType==='strip') &&
    (!grouped.has(device.id) || history.includes(device.id)));
  const roomChoices=preview?[]:rooms;
  const eligible=draft.targetType==='Rooms'?roomChoices:lights;
  const choices=targetTab==='Rooms'?roomChoices:lights;
  const locked=draft.targetIds.length>0 && targetTab!==draft.targetType;

  useEffect(()=>{
    if(!id)return;
    let active=true;
    void loadScheduleDrafts(preview).then(items=>{
      if(!active)return;
      const found=items.find(item=>item.id===id);
      if(!found){setError('This schedule draft could not be found.');return;}
      setDraft(found);
      setOriginal(found);
      setTargetTab(found.targetType);
      setReady(true);
    }).catch(()=>{if(active)setError('Could not read this schedule draft.');});
    return ()=>{active=false;};
  },[id,preview]);

  const stopPrevention=usePreventRemove(!leaving && JSON.stringify(original)!==JSON.stringify(draft),({repeat})=>{
    if(saving.current)return;
    resume.current=repeat;
    setConfirm('discard');
  });

  const selected=draft[action];
  const {hour,minute,pm}=fromMinute(selected.minute);
  const patch=(changes:Partial<ScheduleDraft>)=>setDraft(current=>({...current,...changes}));
  const patchAction=(key:'on'|'off',changes:Partial<ScheduleAction>)=>
    setDraft(current=>({...current,[key]:{...current[key],...changes}}));
  const editTime=(nextHour:number,nextMinute:number,nextPm:boolean)=>
    patchAction(action,{minute:toMinute(nextHour,nextMinute,nextPm)});
  const changeTarget=(targetId:string)=>{
    if (locked) return;
    const selected=draft.targetIds.includes(targetId);
    patch({targetType:targetTab,targetIds:selected?draft.targetIds.filter(item=>item!==targetId):[...draft.targetIds,targetId]});
  };
  const close=()=>{
    setLeaving(true);
    stopPrevention();
    if (preview) router.replace({pathname:'/schedules',params:{preview:'populated'}});
    else if (router.canGoBack()) router.back();
    else router.replace('/schedules');
  };
  const save=async(remove=false)=>{
    if(saving.current || !ready)return;
    const problem=remove ? null : validateSchedule(draft,new Set(eligible.map(target=>target.id)));
    if(problem){setError(problem);return;}
    saving.current=true;
    setBusy(true);
    setError('');
    const draftId=draft.id || createScheduleDraftId();
    try {
      const normalized={...draft,id:draftId,name:draft.name.trim()};
      await changeScheduleDraft(draftId,remove?null:normalized,preview,devices);
      close();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save the schedule. Try again.');
    } finally {
      saving.current=false;
      setBusy(false);
    }
  };

  return <Screen title={id?'Edit schedule':'Create schedule'} back>
    {!ready ? <Text accessibilityRole={error?'alert':undefined} style={styles.muted}>{error || 'Loading schedule draft…'}</Text> : <View style={styles.form}>
      {preview ? <Text style={styles.muted}>Preview · local sample lights</Text> : null}
      <Text style={styles.heading}>Schedule name</Text>
      <TextInput accessibilityLabel="Schedule name" placeholder="e.g. Evening relax" placeholderTextColor={colors.muted}
        value={draft.name} onChangeText={name=>patch({name})} maxLength={80} style={styles.input}/>
      <Text style={styles.heading}>Schedule time</Text>
      <View style={styles.panel}>
        <SegmentedTabs options={['Turn on','Turn off'] as const} value={action==='on'?'Turn on':'Turn off'}
          onChange={value=>setAction(value==='Turn on'?'on':'off')} label="Schedule action"/>
        <View key={action} style={styles.row}>
          <ScheduleWheel label="Hour" values={hours} selected={hour-1} disabled={!selected.enabled} onSelect={value=>editTime(value+1,minute,pm)}/>
          <ScheduleWheel label="Minute" values={minutes} selected={minute} disabled={!selected.enabled} onSelect={value=>editTime(hour,value,pm)}/>
          <ScheduleWheel label="AM or PM" values={['AM','PM']} selected={pm?1:0} disabled={!selected.enabled} onSelect={value=>editTime(hour,minute,value===1)}/>
        </View>
        <SwitchRow label={action==='on'?'Enable turn on':'Enable turn off'} detail={formatTime(selected.minute)}
          value={selected.enabled} onChange={enabled=>patchAction(action,{enabled})}/>
      </View>
      {draft.on.enabled && draft.off.enabled && draft.off.minute<draft.on.minute
        ? <Text style={styles.muted}>Turn off occurs the following day.</Text> : null}
      <Text style={styles.heading}>Fade transitions</Text>
      <View style={styles.panel}>
        {(['on','off'] as const).map(key=>{
          const entry=draft[key];
          const label=key==='on'?'Fade in':'Fade out';
          return <View style={styles.row} key={key}>
            <Pressable accessibilityRole="button" accessibilityLabel={label+' duration'} disabled={!entry.enabled} style={styles.grow}
              onPress={()=>{setFadeChoice(fadeSeconds.findIndex(item=>item===entry.seconds));setDrawer(key);}}>
              <Text style={[styles.text,!entry.enabled && styles.dim]}>{label}</Text>
              <Text style={styles.muted}>{formatFade(entry.seconds)} <ChevronRight size={12} color={colors.muted}/></Text>
            </Pressable>
            <EuphoriaSwitch label={label} disabled={!entry.enabled} value={entry.enabled && entry.fade} onValueChange={fade=>patchAction(key,{fade})}/>
          </View>;
        })}
      </View>
      {draft.off.enabled && draft.off.fade ? <Text style={styles.muted}>Fade out ends at {formatTime(draft.off.minute)}.</Text> : null}
      {draft.on.enabled ? <>
        <Text style={styles.heading}>Light colour</Text>
        <View style={styles.row}>{(['warm','cool'] as const).map(white=>{
          const title=white==='warm'?'Warm white':'Cool white';
          return <SelectableCard key={white} label={title} selected={draft.white===white} onPress={()=>patch({white})} style={styles.white}>
            <View style={styles.row}><View style={[styles.swatch,{backgroundColor:white==='warm'?'#FFB66D':'#C7DEFF'}]}/><SelectionIndicator selected={draft.white===white}/></View>
            <Text style={styles.text}>{title}</Text><Text style={styles.muted}>{white==='warm'?'2700K':'6500K'}</Text>
          </SelectableCard>;
        })}</View>
      </> : null}
      <Text style={styles.heading}>Repeat</Text>
      <View style={styles.days}>{weekdays.map((day,index)=>{
        const checked=!!(draft.days & (1<<index));
        return <Pressable key={day} accessibilityRole="button" accessibilityState={{selected:checked}}
          onPress={()=>patch({days:draft.days^(1<<index)})} style={[styles.day,checked && styles.daySelected]}>
          <Text style={[styles.text,checked && styles.dayInk]}>{day}</Text>
        </Pressable>;
      })}</View>
      <Text style={styles.heading}>Target</Text>
      <SegmentedTabs options={['Lights','Rooms'] as const} value={targetTab} onChange={setTargetTab} label="Schedule targets"/>
      {locked ? <Text style={styles.muted}>Deselect all {draft.targetType.toLowerCase()} before choosing {targetTab.toLowerCase()}.</Text> : null}
      {!preview && (targetTab==='Rooms'?roomsLoading:loading || roomsLoading) ? <Text style={styles.muted}>Loading {targetTab.toLowerCase()}…</Text> :
        !preview && (roomsError || (targetTab==='Lights' && registryError)) ? <Text style={styles.muted}>Could not read saved {targetTab.toLowerCase()}.</Text> :
        !choices.length ? <Text style={styles.muted}>{targetTab==='Lights'?'No eligible lights.':'No rooms available.'}</Text> :
        choices.map(target=><SelectableCard key={target.id} label={target.name} multiple disabled={locked} selected={targetTab===draft.targetType && draft.targetIds.includes(target.id)}
          onPress={()=>changeTarget(target.id)} style={styles.target}>
          <DeviceLocationIcon icon={'icon' in target?target.icon:undefined}/><Text style={[styles.text,styles.grow]}>{target.name}</Text><SelectionIndicator selected={targetTab===draft.targetType && draft.targetIds.includes(target.id)}/>
        </SelectableCard>)}
      {targetTab===draft.targetType && draft.targetIds.filter(targetId=>!eligible.some(target=>target.id===targetId)).map(targetId=><SecondaryAction key={targetId}
        label={'Remove unavailable target '+targetId} onPress={()=>patch({targetIds:draft.targetIds.filter(item=>item!==targetId)})}/>)}
      {id ? <SwitchRow label="Schedule enabled" value={draft.enabled} onChange={enabled=>patch({enabled})}/> : null}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <PrimaryButton label={busy?'Saving…':'Save schedule'} onPress={()=>void save()} disabled={busy}/>
      {id ? <SecondaryAction label={preview?'Delete schedule draft':'Delete schedule'} disabled={busy} onPress={()=>setConfirm('delete')}/> : null}
    </View>}
    <Modal visible={drawer!==null} transparent animationType={reduced?'none':'slide'} onRequestClose={()=>setDrawer(null)}>
      <View style={styles.overlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="Dismiss fade duration" onPress={()=>setDrawer(null)} style={StyleSheet.absoluteFill}/>
        <SafeAreaView edges={['bottom','left','right']} accessibilityViewIsModal style={[styles.drawer,styles.fadeDrawer]}>
          <View style={styles.drawerHandle} importantForAccessibility="no"/>
          <Text accessibilityRole="header" style={styles.heading}>{drawer==='off'?'Fade out duration':'Fade in duration'}</Text>
          <View style={styles.fadeWheelRow}>
            {drawer ? <ScheduleWheel key={drawer} label="Fade duration" values={durations} selected={fadeChoice} onSelect={setFadeChoice}/> : null}
          </View>
          <PrimaryButton label="Done" onPress={()=>{if(drawer)patchAction(drawer,{seconds:fadeSeconds[fadeChoice]});setDrawer(null);}}/>
          <SecondaryAction label="Cancel" onPress={()=>setDrawer(null)}/>
        </SafeAreaView>
      </View>
    </Modal>
    <Modal visible={confirm!==null} transparent animationType={reduced?'none':'fade'} onRequestClose={()=>setConfirm(null)}>
      <View style={[styles.overlay,styles.center]}><View accessibilityViewIsModal style={styles.drawer}>
        <Text style={styles.heading}>{confirm==='delete'?'Delete this schedule?':'Discard unsaved changes?'}</Text>
        <PrimaryButton label={confirm==='delete'?(preview?'Delete draft':'Delete schedule'):'Discard changes'} onPress={()=>{
          setConfirm(null);
          if(confirm==='delete') void save(true);
          else {setLeaving(true);stopPrevention();resume.current?.();}
        }}/>
        <SecondaryAction label="Cancel" onPress={()=>{resume.current=null;setConfirm(null);}}/>
      </View></View>
    </Modal>
  </Screen>;
}

function SwitchRow({label,detail,value,onChange}:{label:string;detail?:string;value:boolean;onChange:(value:boolean)=>void}) {
  return <View style={styles.row}><View style={styles.grow}><Text style={styles.text}>{label}</Text>
    {detail ? <Text style={styles.muted}>{detail}</Text> : null}</View>
    <EuphoriaSwitch label={label} value={value} onValueChange={onChange}/></View>;
}

const styles=StyleSheet.create({
  form:{gap:12},
  heading:{fontSize:18,fontWeight:'600',color:colors.text},
  text:{fontSize:14,color:colors.text},
  muted:{fontSize:13,color:colors.muted},
  input:{height:48,borderRadius:22,paddingHorizontal:16,color:colors.text,borderWidth:1,borderColor:'#49443D',backgroundColor:colors.card},
  panel:{padding:10,borderRadius:18,backgroundColor:colors.card,gap:10},
  row:{flexDirection:'row',alignItems:'center',gap:8},
  grow:{flex:1},dim:{opacity:0.45},
  white:{flex:1,padding:12,gap:5},
  swatch:{width:19,height:19,borderRadius:10,marginRight:'auto'},
  days:{flexDirection:'row',gap:5,flexWrap:'wrap'},
  day:{minHeight:44,minWidth:37,alignItems:'center',justifyContent:'center',paddingHorizontal:5,borderRadius:11,borderWidth:1,borderColor:'#5E5449'},
  daySelected:{backgroundColor:colors.neon.primary,borderColor:colors.neon.primary},
  dayInk:{color:'#1B0D05'},
  target:{padding:10,alignItems:'center',flexDirection:'row',gap:8},
  overlay:{flex:1,justifyContent:'flex-end',backgroundColor:'#0009'},
  center:{justifyContent:'center',padding:20},
  drawer:{backgroundColor:colors.card,padding:20,borderTopLeftRadius:22,borderTopRightRadius:22,gap:12},
  fadeDrawer:{width:'100%',maxWidth:520,alignSelf:'center'},
  drawerHandle:{width:36,height:4,borderRadius:2,backgroundColor:'#66543e',alignSelf:'center'},
  fadeWheelRow:{flexDirection:'row'},
  error:{color:'#FF9C91'},
});
