import React, { useEffect, useMemo, useState } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import ColorPicker from 'react-native-wheel-color-picker';
import { CalendarClock, Heart, Lightbulb, Power, Sparkles, Sun } from 'lucide-react-native';
import Slider from '@react-native-community/slider';
import { LinearGradient } from 'expo-linear-gradient';
import { Header, SegmentedTabs, primaryGradient } from '../components/EuphoriaUI';
import { ProductIllustration } from '../components/ProductIllustration';
import { LivePendant } from '../components/LivePendant';
import { WhitePicker } from '../components/WhitePicker';
import { LIGHT_FADE_MS } from '../theme/lightMotion';
import { colors } from '../theme';
import { useRegistry } from '../context/RegistryContext';
import { sceneDrafts } from '../services/sceneDrafts';
import { secureDevice } from '../services/secureDevice';
import { watchDevice } from '../services/reconnectDevice';
import { createCoalescedControl } from '../utils/coalescedControl';
import type { Scene, StatePatch } from '../../../packages/api-client';

type Mode = 'Colour' | 'White' | 'Palettes';
const modes: readonly Mode[] = ['Colour', 'White', 'Palettes'];
const palette = [{name:'Sunset',color:'#FF9545'},{name:'Lavender',color:'#B65BFF'},{name:'Ocean',color:'#299DFA'},{name:'Rose',color:'#F14981'},{name:'Forest',color:'#43D687'},{name:'Amber',color:'#FFC36A'}];
const toHex = (rgb: {r:number;g:number;b:number}) => '#' + [rgb.r,rgb.g,rgb.b].map(v=>v.toString(16).padStart(2,'0')).join('').toUpperCase();
const newDraftId = () => `draft-${Date.now()}-${Math.random().toString(36).slice(2,10)}`;
const toRgb = (hex:string) => ({r:parseInt(hex.slice(1,3),16),g:parseInt(hex.slice(3,5),16),b:parseInt(hex.slice(5,7),16)});

export default function DeviceControlScreen() {
  const { id } = useLocalSearchParams<{id:string}>();
  const insets=useSafeAreaInsets(); const {height,width,fontScale}=useWindowDimensions();
  const {devices,loading,error,observe,setStatus}=useRegistry(); const preview=id==='preview';
  const device=preview ? {id:'preview',name:'Living room',productType:'lamp',status:'online' as const,lastKnownState:undefined} : devices.find(item=>item.id===id); const state=device?.lastKnownState;
  const [mode,setMode]=useState<Mode>('Colour');
  const [draft,setDraft]=useState<StatePatch>({}); const [message,setMessage]=useState<string|null>(null);
  const [sheet,setSheet]=useState<'scenes'|null>(null); const [scenes,setScenes]=useState<Scene[]>([]); const [busy,setBusy]=useState(false);
  const enabled=preview || (device?.status==='online' && !!state);
  const colour=toHex(draft.color ?? state?.color ?? {r:220,g:195,b:154});
  const brightness=draft.brightness ?? state?.brightness ?? 70; const power=draft.power ?? state?.power ?? preview;
  const controlsEnabled=!!enabled && power;
  const [controlOpacity]=useState(()=>new Animated.Value(controlsEnabled?1:0.45));
  useEffect(()=>{const animation=Animated.timing(controlOpacity,{toValue:controlsEnabled?1:0.45,duration:LIGHT_FADE_MS,useNativeDriver:true});animation.start();return()=>animation.stop();},[controlOpacity,controlsEnabled]);
  const sender=useMemo(()=>createCoalescedControl(async patch=>{
    if(!id) return;
    const next=await secureDevice(id).update(patch);
    if(!await observe(id,next)) throw new Error('Stale response');
    setDraft(current=>{const remaining={...current};
      if(patch.power!==undefined && current.power===patch.power) delete remaining.power;
      if(patch.brightness!==undefined && current.brightness===patch.brightness) delete remaining.brightness;
      if(patch.color && current.color && toHex(current.color)===toHex(patch.color)) delete remaining.color;
      return remaining;});
  },()=>{setDraft({});setMessage('The light did not confirm the change.');if(id) try{setStatus(id,'unavailable');}catch{/* removed */}}),[id,observe,setStatus]);
  useEffect(()=>()=>sender.stop(),[sender]);
  useEffect(()=>{let active=true; Promise.resolve().then(()=>{if(active){setDraft({});setMessage(null);}}); return()=>{active=false;};},[id]);
  const deviceExists=!!device;
  useEffect(()=>{if(!id || !deviceExists || preview) return; let stop:(()=>void)|undefined; let active=true;
    Promise.resolve().then(()=>{if(!active)return;try{stop=watchDevice(secureDevice(id),{status:v=>setStatus(id,v),snapshot:(next,accept)=>observe(id,next,accept)});}catch{setStatus(id,'unavailable');}});
    return()=>{active=false;stop?.();};
  },[id,deviceExists,preview,observe,setStatus]);
  const update=(patch:StatePatch, immediate=false)=>{if(!enabled || (!power && (patch.color!==undefined || patch.brightness!==undefined)))return;setMessage(null);setDraft(current=>({...current,...patch}));if(!preview)sender.update(patch,immediate);};
  const changeColour=(value:string,final=false)=>{if(/^#[0-9a-fA-F]{6}$/.test(value))update({color:toRgb(value)},final);};
  const saveScene=async()=>{if(!id || busy)return;setBusy(true);try{await sceneDrafts.save({id:newDraftId(),name:'My scene',color:colour,brightness,deviceId:id});setMessage('Scene draft saved. You can name and edit it in Scenes.');}catch{setMessage('Could not save the scene draft.');}finally{setBusy(false);}};
  const openScenes=async()=>{if(!id || !enabled)return;setSheet('scenes');setBusy(true);setMessage(null);try{setScenes(await secureDevice(id).client.listScenes());}catch{setScenes([]);setMessage('Could not load scenes from this light.');}finally{setBusy(false);}};
  const applyScene=async(scene:Scene)=>{if(!id || busy)return;setBusy(true);try{const next=await secureDevice(id).applyScene(scene.id);await observe(id,next);setDraft({});setSheet(null);}catch{setMessage('The light did not confirm the scene.');}finally{setBusy(false);}};
  if((loading && !preview) || !device) return <SafeAreaView style={styles.page}><Header back/><Text style={styles.text}>{loading?'Loading saved light…':error || 'This light could not be found.'}</Text></SafeAreaView>;
  const strip=device.productType.toLowerCase()==='strip';
  const available=Math.max(420,height-insets.top-insets.bottom); const compact=available<720 || fontScale>1.15;
  const hero=Math.max(90,Math.min(compact?145:205,available*(compact?0.19:0.24)));
  const picker=Math.max(120,Math.min(width-80,compact?150:205,available*(compact?0.20:0.25)));
  return <SafeAreaView style={styles.page} edges={['top','left','right','bottom']}>
    <View pointerEvents="none" style={[styles.hangingHero,{top:-insets.top,height:hero+insets.top}]}>{!strip && device.productType.toLowerCase()==='lamp'?<View style={[styles.rod,{height:Math.max(12,insets.top+hero*0.04)}]}/>:null}{strip?<ProductIllustration strip size={hero}/>:device.productType.toLowerCase()==='lamp'?<LivePendant size={hero} colour={colour} brightness={brightness} power={power}/>:<Lightbulb size={80} color={colour}/>}</View>
    <View style={styles.header}><Header back/></View>
    <View style={{height:Math.max(20,hero-48-insets.top)}} />
    <View style={styles.titleRow}><View style={{flex:1}}><Text style={styles.title} numberOfLines={1}>{device.name}</Text><Text style={styles.muted}>{preview?'● Preview' :enabled?'● Online':device.status==='connecting'?'Connecting':'Offline · last known state'}</Text></View><PowerControl power={power} disabled={!enabled} onPress={()=>update({power:!power},true)}/></View>
    <SegmentedTabs options={modes} value={mode} onChange={setMode} label="Light colour mode"/>
    <Animated.View style={[styles.picker,{height:picker+(compact?92:82),opacity:controlOpacity}]}>
      {mode==='Colour'?<View pointerEvents={controlsEnabled?'auto':'none'} style={{width:Math.max(100,picker-10),height:Math.max(100,picker-10),transform:[{translateY:-32}]}}><ColorPicker color={colour} onColorChange={changeColour} onColorChangeComplete={(value:string)=>changeColour(value,true)} thumbSize={35} sliderHidden swatches={false} useNativeLayout /></View>:mode==='White'?<WhitePicker size={165} disabled={!controlsEnabled} onChange={changeColour}/>:<View style={styles.paletteGrid}>{palette.map(item=><Pressable key={item.name} accessibilityRole="button" accessibilityLabel={`${item.name} palette`} accessibilityState={{selected:colour===item.color,disabled:!controlsEnabled}} disabled={!controlsEnabled} onPress={()=>changeColour(item.color,true)} style={[styles.paletteTile,colour===item.color&&styles.paletteSelected]}><View style={[styles.paletteDot,{backgroundColor:item.color}]}/><Text style={styles.paletteLabel}>{item.name}</Text></Pressable>)}</View>}
      {mode==='Colour' ? <Text style={[styles.pickerCaption,{bottom:compact?3:45}]}>Colour · {colour}</Text> : mode==='Palettes' ? <Text style={styles.pickerCaption}>Choose a colour palette</Text> : null}
    </Animated.View>
    <Animated.View pointerEvents={controlsEnabled?'auto':'none'} style={[styles.slider,{opacity:controlOpacity}]}><LinearGradient colors={primaryGradient} style={{position:'absolute',left:0,top:0,bottom:0,width:`${brightness}%`,borderRadius:999}}/><View style={styles.sliderIcon}><Sun size={20} color={brightness>10?'#21190F':colors.text}/></View><Text pointerEvents="none" style={[styles.sliderValue,{color:brightness>90?'#21190F':colors.text}]}>{Math.round(brightness)}%</Text><Slider disabled={!controlsEnabled} accessibilityState={{disabled:!controlsEnabled}} accessibilityLabel="Brightness" accessibilityValue={{min:0,max:100,now:brightness,text:`${Math.round(brightness)} percent`}} minimumValue={0} maximumValue={100} step={1} value={brightness} minimumTrackTintColor="transparent" maximumTrackTintColor="transparent" thumbTintColor="transparent" style={{width:'100%',height:48}} onValueChange={v=>update({brightness:v})} onSlidingComplete={v=>update({brightness:v},true)}/></Animated.View>
    <View style={styles.actions}>
      <Action label="Save scene" icon={<Heart size={20} color={colors.neon.primary}/>} onPress={()=>void saveScene()} disabled={busy || preview}/>
      <Action label="Schedules" icon={<CalendarClock size={20} color={colors.neon.primary}/>} disabled/>
      <Action label="Effects" icon={<Sparkles size={20} color={colors.neon.primary}/>} disabled/>
    </View>
    {!preview && enabled ? <Pressable accessibilityRole="button" onPress={()=>void openScenes()} style={styles.sceneLink}><Text style={styles.muted}>Saved scenes</Text></Pressable> : null}
    {message?<Text accessibilityRole="alert" numberOfLines={2} style={styles.message}>{message}</Text>:null}
    <Modal visible={sheet==='scenes'} animationType="slide" transparent onRequestClose={()=>setSheet(null)}><View style={styles.overlay}><View style={styles.sheet}><Text style={styles.title}>Scenes on this light</Text>{busy?<Text style={styles.muted}>Loading…</Text>:null}{message?<Text style={styles.message}>{message}</Text>:null}<ScrollView>{!busy&&scenes.length===0?<Text style={styles.muted}>No saved scenes on this light.</Text>:scenes.map(scene=><Pressable key={scene.id} disabled={busy} onPress={()=>void applyScene(scene)} style={styles.scene}><View style={[styles.sceneDot,{backgroundColor:toHex(scene.color)}]}/><Text style={styles.text}>{scene.name}</Text></Pressable>)}</ScrollView><Pressable accessibilityRole="button" onPress={()=>setSheet(null)} style={styles.close}><Text style={styles.text}>Close</Text></Pressable></View></View></Modal>
  </SafeAreaView>;
}
function PowerControl({power,disabled,onPress}:{power:boolean;disabled:boolean;onPress:()=>void}) {
  const [fade]=useState(()=>new Animated.Value(power?1:0));
  useEffect(()=>{const animation=Animated.timing(fade,{toValue:power?1:0,duration:LIGHT_FADE_MS,useNativeDriver:true});animation.start();return()=>animation.stop();},[fade,power]);
  return <Pressable accessibilityRole="switch" accessibilityLabel="Power" accessibilityState={{checked:power,disabled}} disabled={disabled} onPress={onPress} style={[styles.power,disabled&&styles.disabled]}><Animated.View style={[StyleSheet.absoluteFill,{borderRadius:24,backgroundColor:colors.neon.primary,opacity:fade}]}/><Animated.View style={[styles.powerSymbol,{opacity:fade.interpolate({inputRange:[0,1],outputRange:[1,0]})}]}><Power size={21} color="#FFFFFF"/></Animated.View><Animated.View style={[styles.powerSymbol,{opacity:fade}]}><Power size={21} color={colors.background.start}/></Animated.View></Pressable>;
}
function Action({label,icon,onPress,disabled=false}:{label:string;icon:React.ReactNode;onPress?:()=>void;disabled?:boolean}){return <Pressable accessibilityRole="button" accessibilityLabel={disabled?`${label}, unavailable`:label} accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={[styles.action,disabled&&styles.disabled]}>{icon}<Text style={styles.actionText} numberOfLines={1}>{label}</Text></Pressable>;}
const styles=StyleSheet.create({page:{flex:1,backgroundColor:colors.background.start,paddingHorizontal:22},header:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',zIndex:2},power:{width:48,height:48,borderRadius:24,backgroundColor:'transparent',borderWidth:1,borderColor:'#A99573',alignItems:'center',justifyContent:'center'},powerSymbol:{position:'absolute'},disabled:{opacity:0.45},titleRow:{flexDirection:'row',alignItems:'center',marginBottom:18},title:{fontSize:23,color:colors.text,fontWeight:'500'},text:{color:colors.text,fontSize:15},muted:{color:colors.muted,fontSize:12},hangingHero:{position:'absolute',left:0,right:0,alignItems:'center',justifyContent:'flex-start'},rod:{position:'absolute',top:0,width:4,backgroundColor:'#946626'},picker:{alignItems:'center',justifyContent:'center'},paletteGrid:{width:'100%',maxWidth:360,flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',gap:6},paletteTile:{width:'31%',height:80,borderRadius:10,backgroundColor:colors.card,borderWidth:1,borderColor:'#665947',alignItems:'center',justifyContent:'center',gap:3},paletteSelected:{borderColor:colors.neon.primary},paletteDot:{width:36,height:36,borderRadius:18},paletteLabel:{fontSize:11,color:colors.text},pickerCaption:{position:'absolute',bottom:7,color:colors.muted,fontSize:11,textAlign:'center'},slider:{height:48,borderRadius:24,backgroundColor:'#38393B',overflow:'hidden',justifyContent:'center'},sliderIcon:{position:'absolute',left:16},sliderValue:{position:'absolute',right:16,fontSize:13,fontWeight:'600'},actions:{flexDirection:'row',justifyContent:'space-between',marginTop:14},action:{flex:1,minHeight:60,alignItems:'center',justifyContent:'center',gap:4,backgroundColor:colors.card,borderColor:'#665947',borderWidth:1,borderRadius:9,marginHorizontal:3},actionText:{color:colors.text,fontSize:11},sceneLink:{alignItems:'center',minHeight:24,justifyContent:'center'},message:{color:colors.text,fontSize:12,marginTop:2},overlay:{flex:1,backgroundColor:'rgba(0,0,0,0.6)',justifyContent:'flex-end'},sheet:{maxHeight:'70%',minHeight:220,backgroundColor:colors.card,borderTopLeftRadius:24,borderTopRightRadius:24,padding:24,gap:12},scene:{minHeight:56,flexDirection:'row',alignItems:'center',gap:12},sceneDot:{width:32,height:32,borderRadius:16},close:{minHeight:48,alignItems:'center',justifyContent:'center'}});













