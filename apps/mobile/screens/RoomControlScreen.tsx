import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useFeedback } from '../context/FeedbackContext';
import { Heart, Settings, Sparkles, Sun } from 'lucide-react-native';
import { BrightnessTrack } from '../components/BrightnessTrack';
import { ColourWheel } from '../components/ColourWheel';
import { DeviceLocationIcon } from '../components/DeviceIconGallery';
import { Screen, SecondaryAction, SegmentedTabs, primaryGradient } from '../components/EuphoriaUI';
import { EuphoriaSwitch } from '../components/EuphoriaSwitch';
import { LightPalette } from '../components/LightPalette';
import { LivePendant } from '../components/LivePendant';
import { PowerControl } from '../components/PowerControl';
import { ProductIllustration } from '../components/ProductIllustration';
import { StripPreview } from '../components/StripPreview';
import { WhitePicker } from '../components/WhitePicker';
import { useLocalRooms } from '../context/LocalRoomsContext';
import { useRegistry } from '../context/RegistryContext';
import { useRoomCommands } from '../hooks/useRoomCommands';
import { readDeviceInfo } from '../services/deviceManagement';
import type { LocalRoom } from '../services/roomStore';
import { colors } from '../theme';
import { previewLights, previewRoom } from '../utils/roomsPreview';
import type { StatePatch } from '../../../packages/api-client';
import { currentLightState, dashboardRooms, readyLight, roomHex, roomRgb, roomValues, type ControlLight } from '../utils/roomControl';

const modes=['Colour','White','Palettes'] as const;

export default function RoomControlScreen() {
  const {id,preview:previewParam}=useLocalSearchParams<{id:string;preview?:string}>();
  const {rooms,loading,error}=useLocalRooms();
  const registry=useRegistry();
  if (__DEV__ && Platform.OS==='web' && previewParam==='1') {
    return <RoomControls room={previewRoom} members={previewLights.slice(0,4)} preview/>;
  }
  const found=dashboardRooms(rooms,registry.devices).cards.find(({room})=>room.id===id);
  if(!found || registry.loading) return <Screen title="Room" back><Text style={styles.muted}>
    {loading || registry.loading?'Loading room…':error ?? registry.error ?? 'This room is unavailable.'}
  </Text></Screen>;
  return <RoomControls key={found.room.id} room={found.room} members={found.members}/>;
}

function RoomControls({room,members,preview=false}: {room:LocalRoom;members:ControlLight[];preview?:boolean}) {
  const router=useRouter();
  const notify=useFeedback();
  const {width}=useWindowDimensions();
  const registry=useRegistry();
  const [sampleState,setSampleState]=useState<Record<string,StatePatch>>({});
  const pendingControls=preview?sampleState:registry.pendingControls;
  const controlErrors=preview?{}:registry.controlErrors;
  const sampleUpdate=(lights:ControlLight[],patch:StatePatch)=>setSampleState(current=>{
    const next={...current};
    for(const light of lights) next[light.id]={...next[light.id],...patch};
    return next;
  });
  const commands=useRoomCommands(room.id);
  const [selectedIds,setSelectedIds]=useState<string[] | null>(null);
  const [mode,setMode]=useState<typeof modes[number]>('Colour');
  const [stripCounts,setStripCounts]=useState<Record<string,number>>(preview?{'preview-tv':42,'preview-desk':36}:{});
  const stripIds=preview?'':members.filter(light=>light.productType==='strip' && readyLight(light)).map(light=>light.id).join(',');
  useEffect(()=>{
    if(!stripIds) return;
    let active=true;
    void (async()=>{
      for(const id of stripIds.split(',')) {
        if(!active) return;
        const info=await readDeviceInfo(id).catch(()=>null);
        if(active && info?.strip?.count) setStripCounts(previous=>({...previous,[id]:info.strip!.count}));
      }
    })();
    return ()=>{active=false;};
  },[stripIds]);
  const selected=selectedIds===null?members:members.filter(light=>selectedIds.includes(light.id));
  const selection=new Set(selected.map(light=>light.id));
  const values=roomValues(selected,pendingControls);
  const all=roomValues(members,pendingControls);
  const onCount=members.filter(light=>readyLight(light) && light.lastKnownState?.power).length;
  const enabled=values.lit.length>0;
  const colour=roomHex(values.color);
  const pickerSize=Math.min(210,Math.max(120,width-110));
  const cardWidth=Math.max(76,Math.min(110,(width-62)/4));
  const allSelected=selected.length===members.length;
  const hasMemberError=members.some(light=>!!controlErrors[light.id]);
  const changeColour=(value:string,final=false)=>{
    if(!/^#[0-9a-f]{6}$/i.test(value)) return;
    if(preview) {sampleUpdate(values.lit,{color:roomRgb(value)});return;}
    commands.change('colour',selected,values.lit,light=>({
      color:roomRgb(value),
      effect:{name:'static',periodMs:currentLightState(light,pendingControls[light.id])?.effect.periodMs ?? 2000},
    }),final);
  };
  const soon=()=>notify('Coming soon');
  return <Screen title={null} back>
    {preview ? <Text style={styles.muted}>Preview · Sample lights</Text> : null}
    <View style={styles.row}>
      <DeviceLocationIcon icon={room.icon} size={26}/>
      <View style={styles.grow}><Text accessibilityRole="header" style={styles.title}>{room.name}</Text>
        <Text style={styles.muted}>{members.length ? `${members.length} ${members.length===1?'light':'lights'} · ${onCount} on · ${all.power}` : 'No lights'}</Text>
      </View>
      <PowerControl label={`Room power for ${room.name}, ${all.power}`} power={all.lit.length>0}
        disabled={!all.reachable.length} busy={commands.busy}
        onPress={()=>preview?sampleUpdate(all.reachable,{power:!all.lit.length}):commands.change('power',members,all.reachable,{power:!all.lit.length})}/>
    </View>
    <SegmentedTabs label="Room colour mode" options={modes} value={mode} onChange={setMode}/>
    <View style={[styles.picker,!enabled && styles.dim]}>
      {mode==='Palettes' ? <LightPalette colour={values.mixedColour?'':colour} disabled={!enabled} onChange={changeColour}/> :
        mode==='White' ? <WhitePicker size={pickerSize} colour={colour} disabled={!enabled} onChange={changeColour}/> :
        <ColourWheel size={pickerSize} colour={colour} disabled={!enabled} onChange={changeColour}/>}
      <Text style={styles.muted}>
        {!selected.length?'Select lights to use shared controls.':!enabled?'Turn on a selected light to adjust it.':
          values.mixedColour?'Mixed colours':mode==='White'?'Warm · Approximate RGB white · Cool':`Colour · ${colour}`}
      </Text>
    </View>
    <View style={[styles.slider,!enabled && styles.dim]}>
      <BrightnessTrack label="Room brightness" value={values.brightness ?? 0} disabled={!enabled} colors={primaryGradient}
        syncFailed={!!commands.message} onChange={(brightness,final)=>preview?sampleUpdate(values.lit,{brightness}):commands.change('brightness',selected,values.lit,{brightness},final)}/>
      <View pointerEvents="none" style={styles.sliderIcon}><Sun size={19} color={(values.brightness ?? 0)>12?'#21190F':colors.text}/></View>
      <Text pointerEvents="none" style={[styles.sliderValue,{color:(values.brightness ?? 0)>85?'#21190F':colors.text}]}>
        {values.brightness===null?'Unknown':values.mixedBrightness?`Mixed · ${values.brightness}%`:`${values.brightness}%`}
      </Text>
    </View>
    <View style={styles.row}>
      <Text style={[styles.text,styles.grow]}>{selected.length} of {members.length} selected</Text>
      <SecondaryAction label={allSelected?'Deselect all':'Select all'} disabled={!members.length}
        onPress={()=>setSelectedIds(allSelected?[]:members.map(light=>light.id))}/>
    </View>
    {members.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.members}>
      {members.map(light=>{
        const state=currentLightState(light,pendingControls[light.id]);
        const isSelected=selection.has(light.id);
        const reachable=readyLight(light);
        const power=state?.power ?? false;
        const isStrip=light.productType==='strip';
        return <View key={light.id} style={[styles.member,{width:cardWidth},isSelected && styles.selected]}>
          <Pressable accessibilityRole="checkbox" accessibilityLabel={light.name} accessibilityState={{checked:isSelected}}
            onPress={()=>setSelectedIds(previous=>{
              const ids=(previous ?? members.map(member=>member.id)).filter(id=>members.some(member=>member.id===id));
              return ids.includes(light.id)?ids.filter(id=>id!==light.id):[...ids,light.id];
            })}
            style={styles.memberBody}>
            {isStrip ? stripCounts[light.id] && state ? <StripPreview size={cardWidth-8} count={stripCounts[light.id]}
                colour={roomHex(state.color)} brightness={state.brightness} power={power} effect={state.effect.name}/> :
              <ProductIllustration strip size={cardWidth-12}/> :
              <LivePendant size={cardWidth-9} colour={roomHex(state?.color)} brightness={state?.brightness ?? 0} power={power} brighterGlow/>}
            <Text numberOfLines={2} style={[styles.memberName,!power && styles.dim]}>{light.name}</Text>
            <Text numberOfLines={1} style={styles.muted}>{!reachable ? 'Offline' : power ? 'On' : 'Off'}</Text>
          </Pressable>
          <EuphoriaSwitch label={`Power for ${light.name}`} value={power} disabled={!reachable}
            onValueChange={next=>preview?sampleUpdate([light],{power:next}):registry.updateLight(light.id,{power:next},true)}/>
          {hasMemberError ? <View style={styles.memberFeedback}>
            {controlErrors[light.id] ? <Text accessibilityRole="alert" numberOfLines={1} style={styles.memberError}>Unconfirmed</Text> : null}
          </View> : null}
        </View>;
      })}
    </ScrollView> : null}
    <View style={styles.actions}>
      <Pressable accessibilityRole="button" accessibilityLabel="Save scene, coming soon" style={[styles.action,styles.dim]} onPress={soon}>
        <Heart size={20} color={colors.neon.primary}/><Text style={styles.text}>Save scene</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Effects, coming soon" style={[styles.action,styles.dim]} onPress={soon}>
        <Sparkles size={20} color={colors.neon.primary}/><Text style={styles.text}>Effects</Text>
      </Pressable>
      <Pressable accessibilityRole="button" style={styles.action}
        onPress={()=>router.push({pathname:'/rooms-setup',params:{mode:'room',id:preview?'room-1':room.id,from:'control',...(preview?{preview:'1'}:{})}})}>
        <Settings size={20} color={colors.neon.primary}/><Text style={styles.text}>Settings</Text>
      </Pressable>
    </View>
    {commands.message ? <Text accessibilityRole="alert" style={styles.text}>{commands.message}</Text> : null}
    {commands.canRetry ? <SecondaryAction label="Retry unconfirmed lights" onPress={commands.retry} disabled={commands.busy}/> : null}
  </Screen>;
}

const styles=StyleSheet.create({
  row:{flexDirection:'row',gap:10,alignItems:'center'},grow:{flex:1},
  title:{fontSize:25,fontWeight:'600',color:colors.text},text:{fontSize:13,color:colors.text},
  muted:{fontSize:12,color:colors.muted},dim:{opacity:0.5},
  picker:{gap:10,alignItems:'center'},
  slider:{height:48,borderRadius:24,backgroundColor:'#38393B',overflow:'hidden',justifyContent:'center'},
  sliderIcon:{position:'absolute',left:16},sliderValue:{position:'absolute',right:14,fontSize:13,fontWeight:'600'},
  members:{alignItems:'stretch',gap:7,paddingVertical:2},
  member:{alignItems:'center',borderRadius:13,borderWidth:1,borderColor:'#393A39',backgroundColor:colors.card,paddingBottom:6,overflow:'hidden'},
  selected:{borderColor:colors.neon.primary},
  memberBody:{flexGrow:1,minHeight:106,width:'100%',alignItems:'center',justifyContent:'flex-end',gap:3,paddingVertical:4},
  memberName:{fontSize:12,color:colors.text,textAlign:'center',paddingHorizontal:2},
  memberError:{fontSize:10,color:colors.muted},
  memberFeedback:{height:16,justifyContent:'center'},
  actions:{flexDirection:'row',gap:6},
  action:{flex:1,alignItems:'center',justifyContent:'center',gap:5,borderWidth:1,borderRadius:9,borderColor:'#665947',backgroundColor:colors.card,minHeight:60},
});
