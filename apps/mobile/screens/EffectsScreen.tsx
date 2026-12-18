import { memo, useCallback, useState } from 'react';
import { FlatList, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Gauge, Sparkles, Sun } from 'lucide-react-native';
import type { DeviceInfo, Effect, StatePatch } from '../../../packages/api-client';
import { BrightnessTrack } from '../components/BrightnessTrack';
import { DeviceLocationIcon } from '../components/DeviceIconGallery';
import { Header, primaryGradient } from '../components/EuphoriaUI';
import { LivePendant } from '../components/LivePendant';
import { PendantStem } from '../components/PendantStem';
import { PowerControl } from '../components/PowerControl';
import { SelectableCard, SelectionIndicator } from '../components/SelectableCard';
import { StripPreview } from '../components/StripPreview';
import { useRegistry } from '../context/RegistryContext';
import { useEffectPreviewClock } from '../hooks/useEffectPreviewClock';
import { readDeviceInfo } from '../services/deviceManagement';
import { colors } from '../theme';
import { effectFrame } from '../utils/effectFrame';
import { effectHasSpeed, effectLabels, lampEffects, stripEffects, type EffectName } from '../utils/effectCatalog';

const fallbackEffect: Effect = {name:'static',periodMs:2000};
const base: [number,number,number] = [255,190,108];
const viewabilityConfig={itemVisiblePercentThreshold:25};

const AnimatedCard = memo(function AnimatedCard({name,selected,disabled,strip,count,width,cycles,onSelect}:{
  name:EffectName; selected:boolean; disabled:boolean; strip:boolean; count:number; width:number; cycles:number;
  onSelect:(name:EffectName)=>void;
}) {
  const phase=name==='sunrise' ? (cycles%3+0.3)*20 : cycles+0.32;
  const artworkSize=Math.min(width*0.68,126);
  const pendant=effectFrame(name,phase,0,base,false);
  return <SelectableCard selected={selected} disabled={disabled} label={effectLabels[name]}
    onPress={()=>onSelect(name)} style={{width,minHeight:Math.max(134,artworkSize+38)}}>
    <View pointerEvents="none" style={styles.indicator}><SelectionIndicator selected={selected}/></View>
    <View pointerEvents="none" style={[styles.artwork,{height:Math.max(99,artworkSize+7)}]}>
      {strip ? <StripPreview count={count} size={artworkSize*1.16} colour="#FFC36A" brightness={95}
        power effect={name} cycles={phase} downwardGlow={false}/>
        : <View style={{position:'absolute',top:7,width:artworkSize,height:artworkSize}}>
          <PendantStem size={artworkSize} reach={7}/>
          <LivePendant size={artworkSize} colour={pendant.colour} brightness={pendant.level*100} power focusedGlow/>
        </View>}
    </View>
    <Text style={[styles.cardName,selected && styles.selectedName]}>{effectLabels[name]}</Text>
  </SelectableCard>;
});

export default function EffectsScreen() {
  const {id,product}=useLocalSearchParams<{id:string;product?:string}>();
  const {width}=useWindowDimensions();
  const {devices,pendingControls,controlErrors,updateLight}=useRegistry();
  const preview=__DEV__ && Platform.OS==='web' && id==='preview';
  const device=devices.find(light=>light.id===id);
  const strip=preview ? product==='strip' : device?.productType==='strip';
  const names=strip ? stripEffects : lampEffects;
  const state=device?.lastKnownState;
  const online=preview || (device?.status==='online' && !!state);
  const [local,setLocal]=useState<StatePatch>({});
  const draft=preview ? local : pendingControls[id];
  const power=draft?.power ?? state?.power ?? preview;
  const brightness=draft?.brightness ?? state?.brightness ?? 75;
  const effect=draft?.effect ?? state?.effect ?? fallbackEffect;
  const [reported,setReported]=useState<DeviceInfo|null>(null);
  useFocusEffect(useCallback(()=>{
    if (preview || !id || !online) return;
    let live=true;
    void readDeviceInfo(id).then(info=>{if(live)setReported(info);}).catch(()=>{});
    return ()=>{live=false;};
  },[preview,id,online]));
  const info=reported?.id===id ? reported : null;
  const supported=preview ? names : info?.effects ?? ['static','pulse'];
  const send=useCallback((patch:StatePatch,final:boolean)=>{
    if (!online) return;
    if (preview) setLocal(current=>({...current,...patch}));
    else if (id) updateLight(id,patch,final);
  },[id,online,preview,updateLight]);
  const select=useCallback((name:EffectName)=>{
    if (power && name!==effect.name) send({effect:{name,periodMs:effect.periodMs}},true);
  },[effect.name,effect.periodMs,power,send]);
  const [visible,setVisible]=useState<Set<EffectName>>(()=>new Set(names.slice(0,4)));
  const onViewableItemsChanged=useCallback(({viewableItems}:{viewableItems:{item:EffectName}[]})=>{
    setVisible(new Set(viewableItems.map(token=>token.item)));
  },[]);
  const elapsed=useEffectPreviewClock(power && visible.has(effect.name));
  const rowWidth=Math.min(width,620)-36;
  const cardWidth=(rowWidth-10)/2;
  const previewCount=preview ? 32 : Math.min(32,info?.strip?.count ?? 0);
  const speed=Math.round((10000-effect.periodMs)/90);
  const adjustable=online && power;
  const speedEnabled=adjustable && effectHasSpeed(effect.name) && supported.includes(effect.name);
  const name=preview ? (strip ? 'Living room strip' : 'Living room lamp') : device?.name;
  const currentLabel=effectLabels[effect.name];
  return <SafeAreaView style={styles.page} edges={['top','left','right','bottom']}>
    <View style={styles.column}>
      <Header back/>
      <View style={styles.device}>
        <View style={styles.deviceText}>
          <View style={styles.heading}><Sparkles size={23} color={colors.neon.primary}/><Text accessibilityRole="header" style={styles.title}>Effects</Text></View>
          <View style={styles.deviceLine}><DeviceLocationIcon icon={device?.icon}/><Text numberOfLines={1} style={styles.name}>{name ?? 'Light unavailable'}</Text></View>
          <Text style={styles.status}>{preview ? 'Preview' : online ? 'Online' : 'Offline'} · {currentLabel}</Text>
        </View>
        <PowerControl power={power} disabled={!online} onPress={()=>send({power:!power},true)}/>
      </View>
      {!preview && online && info && names.some(item=>!supported.includes(item))
        ? <Text style={styles.notice}>Update firmware to unlock the full catalogue.</Text> : null}
      <Pressable accessibilityRole="button" accessibilityState={{selected:effect.name==='static',disabled:!adjustable}}
        disabled={!adjustable} onPress={()=>select('static')} style={styles.static}>
        <Text style={styles.staticText}>{effect.name==='static' ? 'Static colour selected' : 'Return to static colour'}</Text>
      </Pressable>
      <FlatList showsVerticalScrollIndicator={false} data={names} numColumns={2} keyExtractor={name=>name} columnWrapperStyle={styles.row}
        style={styles.list} contentContainerStyle={styles.listContent} onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewabilityConfig} initialNumToRender={6} windowSize={5}
        renderItem={({item,index})=>{
          const sample=effect.name===item && visible.has(item) && power ? elapsed : 0;
          const period=effect.name===item ? effect.periodMs : 3400;
          return <AnimatedCard width={cardWidth} name={item} selected={effect.name===item}
            count={previewCount} disabled={!adjustable || !supported.includes(item)} strip={strip}
            cycles={item==='rainbow' ? 0 : sample/period+index*0.16} onSelect={select}/>;
        }}/>
      <View style={styles.panel}>
        {controlErrors[id] ? <Text accessibilityRole="alert" style={styles.notice}>{controlErrors[id]}</Text> : null}
        <SliderRow label="Effect speed" icon={<Gauge size={19} color={colors.neon.primary}/>}
          value={speed} disabled={!speedEnabled} inactiveText={effectHasSpeed(effect.name) ? undefined : 'Fixed'}
          onChange={(value,final)=>send({effect:{name:effect.name,periodMs:10000-90*Math.round(value)}},final)}/>
        <SliderRow label="Brightness" icon={<Sun size={19} color={colors.neon.primary}/>}
          value={brightness} disabled={!adjustable} onChange={(value,final)=>send({brightness:value},final)}/>
      </View>
    </View>
  </SafeAreaView>;
}

function SliderRow({label,icon,value,disabled,inactiveText,onChange}:{
  label:string;icon:React.ReactNode;value:number;disabled:boolean;inactiveText?:string;onChange:(value:number,final:boolean)=>void;
}) {
  return <View style={[styles.sliderRow,disabled && styles.dim]}>
    {icon}
    <Text style={styles.sliderLabel}>{label}</Text>
    <View style={styles.track}><BrightnessTrack label={label} value={inactiveText ? 0 : value} disabled={disabled}
      colors={primaryGradient} trackHeight={16} onChange={onChange}/></View>
    <Text style={styles.sliderValue}>{inactiveText ?? value+'%'}</Text>
  </View>;
}

const styles=StyleSheet.create({
  page:{flex:1,backgroundColor:colors.background.start},
  column:{flex:1,width:'100%',maxWidth:620,alignSelf:'center',paddingHorizontal:18},
  device:{flexDirection:'row',alignItems:'center',gap:14,marginBottom:4},
  deviceText:{flex:1,gap:4},
  heading:{flexDirection:'row',alignItems:'center',gap:9},
  title:{color:colors.neon.primary,fontSize:27,fontWeight:'600'},
  deviceLine:{flexDirection:'row',alignItems:'center',gap:6},
  name:{color:colors.text,fontSize:15,flexShrink:1},
  status:{color:colors.muted,fontSize:12},
  static:{minHeight:40,alignSelf:'flex-start',justifyContent:'center'},
  staticText:{color:colors.neon.primary,fontSize:13},
  list:{flex:1},
  listContent:{paddingBottom:10},
  row:{gap:10,marginBottom:10},
  artwork:{alignItems:'center',justifyContent:'center'},
  indicator:{position:'absolute',zIndex:1,top:7,right:7},
  cardName:{color:colors.text,fontSize:14,textAlign:'center',paddingHorizontal:4,paddingBottom:10},
  selectedName:{color:colors.neon.primary},
  panel:{backgroundColor:colors.card,borderRadius:18,paddingHorizontal:10,marginBottom:6},
  sliderRow:{flexDirection:'row',alignItems:'center',minHeight:45,gap:6},
  sliderLabel:{color:colors.text,fontSize:11,width:68},
  sliderValue:{color:colors.text,fontSize:11,minWidth:30,textAlign:'right'},
  track:{position:'relative',flex:1,height:44},
  dim:{opacity:0.45},
  notice:{color:colors.muted,fontSize:12,paddingVertical:3},
});
