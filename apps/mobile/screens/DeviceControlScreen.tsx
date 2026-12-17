import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { DeviceLocationIcon } from '../components/DeviceIconGallery';
import { ColourWheel } from '../components/ColourWheel';
import { Heart, Lightbulb, Settings, Sparkles, Sun } from 'lucide-react-native';
import { BrightnessTrack } from '../components/BrightnessTrack';
import { Header, SegmentedTabs, primaryGradient } from '../components/EuphoriaUI';
import { PendantStem } from '../components/PendantStem';
import { LivePendant } from '../components/LivePendant';
import { StripPreview } from '../components/StripPreview';
import { readDeviceInfo } from '../services/deviceManagement';
import { PowerControl } from '../components/PowerControl';
import { WhitePicker } from '../components/WhitePicker';
import { DISABLED_LIGHT_CONTROL_OPACITY, LIGHT_FADE_MS } from '../theme/lightMotion';
import { colors } from '../theme';
import { useRegistry } from '../context/RegistryContext';
import { sceneDrafts } from '../services/sceneDrafts';
import { secureDevice } from '../services/secureDevice';
import { useEffectPreviewClock } from '../hooks/useEffectPreviewClock';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { effectFrame } from '../utils/effectFrame';
import { effectHasSpeed } from '../utils/effectCatalog';
import type { DeviceInfo, Effect, Scene, StatePatch } from '../../../packages/api-client';

const defaultEffect: Effect = {name:'static',periodMs:2000};
type Mode = 'Colour' | 'White' | 'Palettes';
const modes: readonly Mode[] = ['Colour', 'White', 'Palettes'];
const palette = [{name:'Sunset',color:'#FF9545'},{name:'Lavender',color:'#B65BFF'},{name:'Ocean',color:'#299DFA'},{name:'Rose',color:'#F14981'},{name:'Forest',color:'#43D687'},{name:'Amber',color:'#FFC36A'}];
const toHex = (rgb: {r:number;g:number;b:number}) => '#' + [rgb.r,rgb.g,rgb.b].map(v=>v.toString(16).padStart(2,'0')).join('').toUpperCase();
const newDraftId = () => `draft-${Date.now()}-${Math.random().toString(36).slice(2,10)}`;
const toRgb = (hex:string) => ({r:parseInt(hex.slice(1,3),16),g:parseInt(hex.slice(3,5),16),b:parseInt(hex.slice(5,7),16)});

export default function DeviceControlScreen() {
  const { id, product } = useLocalSearchParams<{id:string;product?:string}>();
  const router = useRouter();
  const insets=useSafeAreaInsets(); const {height,width,fontScale}=useWindowDimensions();
  const {devices,loading,error,observe,pendingControls,controlErrors,updateLight}=useRegistry(); const preview=id==='preview';
  const stripPreview=preview && __DEV__ && Platform.OS==='web' && product==='strip';
  const device=preview ? {id:'preview',name:stripPreview ? 'Living room strip' : 'Living room',productType:stripPreview ? 'strip' : 'lamp',status:'online' as const,lastKnownState:undefined} : devices.find(item=>item.id===id); const state=device?.lastKnownState;
  const [mode,setMode]=useState<Mode>('Colour');
  const [previewDraft,setPreviewDraft]=useState<StatePatch>(stripPreview ? {color:{r:0,g:41,b:235},brightness:75} : {});
  const draft = preview ? previewDraft : pendingControls[id] ?? {}; const [message,setMessage]=useState<string|null>(null);
  const [sheet,setSheet]=useState<'scenes'|null>(null); const [scenes,setScenes]=useState<Scene[]>([]); const [busy,setBusy]=useState(false);
  const enabled=preview || (device?.status==='online' && !!state);
  const [reported,setReported]=useState<DeviceInfo|null>(null);
  useFocusEffect(useCallback(() => {
    if (!id || preview || !enabled) return;
    let active=true;
    void readDeviceInfo(id).then(info => { if (active) setReported(info); }).catch(() => {});
    return () => { active=false; };
  },[id,preview,enabled]));
  const info=reported?.id===id ? reported : null;
  const selectedEffect=draft.effect ?? state?.effect ?? defaultEffect;
  const stripCount=stripPreview ? 44 : info?.strip?.count ?? 0;
  const colour=toHex(draft.color ?? state?.color ?? {r:220,g:195,b:154});
  const brightness=draft.brightness ?? state?.brightness ?? 70; const power=draft.power ?? state?.power ?? preview;
  const pendingControl = useRef<StatePatch>({});
  const controlFrame = useRef<number | null>(null);
  useEffect(() => () => {
    if (controlFrame.current !== null) cancelAnimationFrame(controlFrame.current);
    controlFrame.current = null;
    pendingControl.current = {};
  }, [id]);
  const controlsEnabled=!!enabled && power;
  const [controlOpacity]=useState(()=>new Animated.Value(controlsEnabled?1:DISABLED_LIGHT_CONTROL_OPACITY));
  const reduced=useReducedMotion();
  useEffect(()=>{const animation=Animated.timing(controlOpacity,{toValue:controlsEnabled?1:DISABLED_LIGHT_CONTROL_OPACITY,duration:reduced?0:LIGHT_FADE_MS,useNativeDriver:true});animation.start();return()=>animation.stop();},[controlOpacity,controlsEnabled,reduced]);
  const update = (patch: StatePatch, immediate = false) => {
    if (!enabled || (!power && (patch.color !== undefined || patch.brightness !== undefined))) return;
    pendingControl.current = {...pendingControl.current, ...patch};
    const flush = () => {
      controlFrame.current = null;
      const next = pendingControl.current;
      pendingControl.current = {};
      setMessage(null);
      if (preview) setPreviewDraft(current => {
        const sameColour = !next.color || (current.color && toHex(current.color) === toHex(next.color));
        const sameBrightness = next.brightness === undefined || current.brightness === next.brightness;
        const samePower = next.power === undefined || current.power === next.power;
        const sameEffect = !next.effect || (current.effect?.name === next.effect.name && current.effect.periodMs === next.effect.periodMs);
        return sameColour && sameBrightness && samePower && sameEffect ? current : {...current, ...next};
      });
      if (!preview && id) updateLight(id, next, immediate);
    };
    if (immediate) {
      if (controlFrame.current !== null) cancelAnimationFrame(controlFrame.current);
      flush();
    } else if (controlFrame.current === null) {
      controlFrame.current = requestAnimationFrame(flush);
    }
  };
  const changeColour = (value: string, final = false) => {
    if (!/^#[0-9a-fA-F]{6}$/.test(value) || !controlsEnabled) return;
    update({color:toRgb(value),...(selectedEffect.name==='static' ? {} :
      {effect:{name:'static',periodMs:selectedEffect.periodMs}})},final);
  };
  const saveScene=async()=>{if(!id || busy)return;setBusy(true);try{await sceneDrafts.save({id:newDraftId(),name:'My scene',color:colour,brightness,deviceId:id});setMessage('Scene draft saved. You can name and edit it in Scenes.');}catch{setMessage('Could not save the scene draft.');}finally{setBusy(false);}};
  const openScenes=async()=>{if(!id || !enabled)return;setSheet('scenes');setBusy(true);setMessage(null);try{setScenes(await secureDevice(id).client.listScenes());}catch{setScenes([]);setMessage('Could not load scenes from this light.');}finally{setBusy(false);}};
  const applyScene=async(scene:Scene)=>{if(!id || busy)return;setBusy(true);try{const next=await secureDevice(id).applyScene(scene.id);await observe(id,next);setSheet(null);}catch{setMessage('The light did not confirm the scene.');}finally{setBusy(false);}};
  if((loading && !preview) || !device) return <SafeAreaView style={styles.page}><Header back/><Text style={styles.text}>{loading?'Loading saved light…':error || 'This light could not be found.'}</Text></SafeAreaView>;
  const strip=device.productType.toLowerCase()==='strip';
  const available=Math.max(420,height-insets.top-insets.bottom); const compact=available<720 || fontScale>1.15;
  const pendantDrop = device.productType.toLowerCase() === 'lamp' ? (compact ? 20 : 30) : 0;
  const hero=Math.max(90,Math.min(compact?145:205,available*(compact?0.19:0.24)));
  const stripWidth=Math.min((width-44)*0.76,340,available*(compact?0.34:0.39));
  const picker=Math.max(120,Math.min(width-80,compact?150:205,available*(compact?0.20:0.25)));
  const wheelDiameter = Math.max(100, picker - 10);
  return <SafeAreaView style={styles.page} edges={['top','left','right','bottom']}>
    {!strip ? <View pointerEvents="none" style={[styles.hangingHero,{top:-insets.top,height:hero+insets.top+pendantDrop,paddingTop:pendantDrop}]}>
      {pendantDrop > 0 ? <View style={{width:hero,height:hero}}>
        <PendantStem size={hero} reach={pendantDrop}/>
        <ControlArtwork size={hero} colour={colour} brightness={brightness} power={power} effect={selectedEffect}/>
      </View> : <Lightbulb size={80} color={colour}/>}
    </View> : null}
    <View style={styles.header}><Header back/></View>
    {strip ? <View pointerEvents="none" style={{alignItems:'center',marginTop:compact ? 4 : 12,marginBottom:compact ? 8 : 14}}>
      <ControlArtwork stripCount={stripCount} size={stripWidth} colour={colour} brightness={brightness} power={power} effect={selectedEffect}/>
    </View> : <View style={{height:Math.max(20,hero-48-insets.top)+pendantDrop}} />}
    <View style={styles.titleRow}><View style={{flex:1}}><View style={{flexDirection:'row',alignItems:'center',gap:8}}><DeviceLocationIcon icon={'icon' in device ? device.icon : undefined}/><Text style={[styles.title,{flexShrink:1}]} numberOfLines={1}>{device.name}</Text></View><Text style={styles.muted}>{preview?'● Preview' :enabled?'● Online':device.status==='connecting'?'Connecting':'Offline · last known state'}</Text></View><PowerControl power={power} disabled={!enabled} onPress={()=>update({power:!power},true)}/></View>
    <SegmentedTabs options={modes} value={mode} onChange={setMode} label="Light colour mode"/>
    <Animated.View style={[styles.picker,{height:picker+(compact?92:82),opacity:controlOpacity}]}>
      {mode !== 'Palettes' ? <View pointerEvents={controlsEnabled ? 'auto' : 'none'}
        style={{width:wheelDiameter,height:wheelDiameter,transform:[{translateY:-32}]}}>
        {mode === 'Colour'
          ? <ColourWheel size={wheelDiameter} colour={colour} disabled={!controlsEnabled} syncFailed={!!controlErrors[id]} onChange={changeColour}/>
          : <WhitePicker size={wheelDiameter} colour={colour} disabled={!controlsEnabled} syncFailed={!!controlErrors[id]} onChange={changeColour}/>}
      </View> : <View style={styles.paletteGrid}>{palette.map(item=><Pressable key={item.name} accessibilityRole="button" accessibilityLabel={`${item.name} palette`} accessibilityState={{selected:colour===item.color,disabled:!controlsEnabled}} disabled={!controlsEnabled} onPress={()=>changeColour(item.color,true)} style={[styles.paletteTile,colour===item.color&&styles.paletteSelected]}><View style={[styles.paletteDot,{backgroundColor:item.color}]}/><Text style={styles.paletteLabel}>{item.name}</Text></Pressable>)}</View>}
      {mode === 'Palettes' ? <Text style={styles.pickerCaption}>Choose a colour palette</Text> :
        <Text style={[styles.pickerCaption,{bottom:compact?3:45}]}>
          {mode === 'Colour' ? 'Colour · ' + colour : 'Warm     ·     Approximate RGB white     ·     Cool'}
        </Text>}
    </Animated.View>
    <Animated.View pointerEvents={controlsEnabled?'auto':'none'} style={[styles.slider,{opacity:controlOpacity}]}><BrightnessTrack value={brightness} disabled={!controlsEnabled} syncFailed={!!controlErrors[id]} colors={primaryGradient} onChange={(value,final)=>update({brightness:value},final)}/><View pointerEvents="none" style={styles.sliderIcon}><Sun size={20} color={brightness>10?'#21190F':colors.text}/></View><Text pointerEvents="none" style={[styles.sliderValue,{color:brightness>90?'#21190F':colors.text}]}>{Math.round(brightness)}%</Text></Animated.View>
    <View style={styles.actions}>
      <Action label="Save scene" icon={<Heart size={20} color={colors.neon.primary}/>} onPress={()=>void saveScene()} disabled={busy || preview}/>
      <Action label="Effects" icon={<Sparkles size={20} color={colors.neon.primary}/>} disabled={!enabled} onPress={()=>router.push({pathname:'/effects/[id]',params:{id,...(preview ? {product:strip ? 'strip' : 'lamp'} : {})}})}/>
      <Action label="Settings" icon={<Settings size={20} color={colors.neon.primary}/>} onPress={()=>{if(id)router.push({pathname:'/device-settings/[id]',params:{id}});}} disabled={preview}/>
    </View>
    {!preview && enabled ? <Pressable accessibilityRole="button" onPress={()=>void openScenes()} style={styles.sceneLink}><Text style={styles.muted}>Saved scenes</Text></Pressable> : null}
    {message || controlErrors[id] ? <Text accessibilityRole="alert" numberOfLines={2} style={styles.message}>{message ?? controlErrors[id]}</Text> : null}
    <Modal visible={sheet==='scenes'} animationType="fade" transparent onRequestClose={()=>setSheet(null)}><View style={styles.overlay}><View style={styles.sheet}><Text style={styles.title}>Scenes on this light</Text>{busy?<Text style={styles.muted}>Loading…</Text>:null}{message?<Text style={styles.message}>{message}</Text>:null}<ScrollView>{!busy&&scenes.length===0?<Text style={styles.muted}>No saved scenes on this light.</Text>:scenes.map(scene=><Pressable key={scene.id} disabled={busy} onPress={()=>void applyScene(scene)} style={styles.scene}><View style={[styles.sceneDot,{backgroundColor:toHex(scene.color)}]}/><Text style={styles.text}>{scene.name}</Text></Pressable>)}</ScrollView><Pressable accessibilityRole="button" onPress={()=>setSheet(null)} style={styles.close}><Text style={styles.text}>Close</Text></Pressable></View></View></Modal>
  </SafeAreaView>;
}
function ControlArtwork({stripCount,size,colour,brightness,power,effect}: {
  stripCount?:number;size:number;colour:string;brightness:number;power:boolean;effect:Effect;
}) {
  const elapsed=useEffectPreviewClock(power && effectHasSpeed(effect.name));
  const strip=stripCount!==undefined;
  const cycles=elapsed/effect.periodMs;
  if (strip) return <StripPreview count={stripCount} size={size} colour={colour}
    brightness={brightness} power={power} effect={effect.name} cycles={cycles}/>;
  const {r,g,b}=toRgb(colour);
  const frame=effectFrame(effect.name,cycles,0,[r,g,b],false);
  return <LivePendant size={size} colour={frame.colour} brightness={brightness*frame.level} power={power} brighterGlow/>;
}
function Action({label,icon,onPress,disabled=false}:{label:string;icon:React.ReactNode;onPress?:()=>void;disabled?:boolean}){return <Pressable accessibilityRole="button" accessibilityLabel={disabled?`${label}, unavailable`:label} accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={[styles.action,disabled&&styles.disabled]}>{icon}<Text style={styles.actionText} numberOfLines={2}>{label}</Text></Pressable>;}
const styles=StyleSheet.create({page:{flex:1,backgroundColor:colors.background.start,paddingHorizontal:22},header:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',zIndex:2},disabled:{opacity:0.45},titleRow:{flexDirection:'row',alignItems:'center',marginBottom:18},title:{fontSize:23,color:colors.text,fontWeight:'500'},text:{color:colors.text,fontSize:15},muted:{color:colors.muted,fontSize:12},hangingHero:{position:'absolute',left:0,right:0,alignItems:'center',justifyContent:'flex-start'},picker:{alignItems:'center',justifyContent:'center'},paletteGrid:{width:'100%',maxWidth:360,flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',gap:6},paletteTile:{width:'31%',height:80,borderRadius:10,backgroundColor:colors.card,borderWidth:1,borderColor:'#665947',alignItems:'center',justifyContent:'center',gap:3},paletteSelected:{borderColor:colors.neon.primary},paletteDot:{width:36,height:36,borderRadius:18},paletteLabel:{fontSize:11,color:colors.text},pickerCaption:{position:'absolute',bottom:7,color:colors.muted,fontSize:11,textAlign:'center'},slider:{height:48,borderRadius:24,backgroundColor:'#38393B',overflow:'hidden',justifyContent:'center'},sliderIcon:{position:'absolute',left:16},sliderValue:{position:'absolute',right:16,fontSize:13,fontWeight:'600'},actions:{flexDirection:'row',gap:6,marginTop:14},action:{flex:1,minHeight:60,alignItems:'center',justifyContent:'center',gap:4,backgroundColor:colors.card,borderColor:'#665947',borderWidth:1,borderRadius:9,minWidth:0,paddingHorizontal:3},actionText:{color:colors.text,fontSize:11,textAlign:'center'},sceneLink:{alignItems:'center',minHeight:24,justifyContent:'center'},message:{color:colors.text,fontSize:12,marginTop:2},overlay:{flex:1,backgroundColor:'rgba(0,0,0,0.6)',justifyContent:'center',paddingHorizontal:20},sheet:{width:'100%',maxWidth:520,alignSelf:'center',maxHeight:'70%',minHeight:220,backgroundColor:colors.card,borderRadius:24,padding:24,gap:12},scene:{minHeight:56,flexDirection:'row',alignItems:'center',gap:12},sceneDot:{width:32,height:32,borderRadius:16},close:{minHeight:48,alignItems:'center',justifyContent:'center'}});













