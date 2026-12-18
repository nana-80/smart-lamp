import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Animated, Image, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronRight, Plus, Repeat, Search, Sunrise, Sunset, X } from 'lucide-react-native';
import { PrimaryButton, SegmentedTabs } from '../components/EuphoriaUI';
import { EuphoriaSwitch } from '../components/EuphoriaSwitch';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { useRegistry } from '../context/RegistryContext';
import { useLocalRooms } from '../context/LocalRoomsContext';
import { colors } from '../theme';
import { changeScheduleDraft, loadScheduleDeliveries, loadScheduleDrafts, schedulePreviewLights, syncSchedules } from '../services/scheduleDrafts';
import { formatDays, formatFade, formatTime, type ScheduleDraft } from '../utils/scheduleDraft';

type ScheduleRow = {
  id:string; name:string; targetType:'Lights'|'Rooms'; targets:string[]; enabled:boolean;
  on:string|null; off:string|null; days:string; white?:'Warm white'|'Cool white';
  fadeIn?:string; fadeOut?:string;
};
export default function SchedulesScreen() {
  const params=useLocalSearchParams<{preview?:string;roomId?:string}>();
  const preview=__DEV__ && Platform.OS==='web' && (params.preview==='populated' || params.preview==='empty');
  const router=useRouter();
  const {loading,error,devices}=useRegistry();
  const {rooms}=useLocalRooms();
  const [drafts,setDrafts]=useState<ScheduleDraft[]|null>(null);
  const [loadError,setLoadError]=useState(false);
  const [updating,setUpdating]=useState<string|null>(null);
  const [deliveries,setDeliveries]=useState<Awaited<ReturnType<typeof loadScheduleDeliveries>>>([]);
  const [retrying,setRetrying]=useState(false);
  const reachable=devices.filter(device=>device.status==='online').map(device=>device.id).sort().join(',');
  const sync=useCallback(async()=>{
    if (preview || Platform.OS!=='android') return;
    await syncSchedules(new Set(reachable.split(',').filter(Boolean)));
    setDeliveries(await loadScheduleDeliveries());
    setDrafts(await loadScheduleDrafts());
  },[preview,reachable]);
  const busy=useRef(false);
  useFocusEffect(useCallback(()=>{
    let active=true;
    void loadScheduleDrafts(preview).then(items=>{
      if(active){setDrafts(items);setLoadError(false);}
    }).catch(()=>{if(active)setLoadError(true);});
    if (!preview) void loadScheduleDeliveries().then(items=>{
      if(active)setDeliveries(items);
    }).then(()=>active?sync():undefined).catch(()=>{if(active)setLoadError(true);});
    const retry=!preview && Platform.OS==='android' ? setInterval(()=>{
      void sync().catch(()=>{if(active)setLoadError(true);});
    },20000) : null;
    return ()=>{active=false;if(retry)clearInterval(retry);};
  },[preview,sync]));
  const [category,setCategory]=useState<'Lights'|'Rooms'|null>(null);
  const selectedCategory=category ?? (params.roomId?'Rooms':'Lights');
  const roomFilter=selectedCategory==='Rooms'?rooms.find(room=>room.id===params.roomId):undefined;
  const [searchOpen,setSearchOpen]=useState(false);
  const [query,setQuery]=useState('');
  const [notice,setNotice]=useState('');
  const reduced=useReducedMotion();
  const [searchAnimation]=useState(()=>new Animated.Value(0));
  const input=useRef<ComponentRef<typeof TextInput>>(null);
  useEffect(()=>{
    const animation=Animated.timing(searchAnimation,{toValue:searchOpen?1:0,duration:reduced?0:220,useNativeDriver:false});
    animation.start(({finished})=>{if(finished && searchOpen) input.current?.focus();});
    return ()=>animation.stop();
  },[searchAnimation,searchOpen,reduced]);
  const targets=preview ? schedulePreviewLights : devices;
  const targetNames=new Map<string,string>(targets.map(light=>[light.id,light.name]));
  const displayEmpty=preview ? params.preview==='empty' : !params.roomId && drafts?.length===0 && !deliveries.length && !loading && !error && !loadError;
  const roomNames=new Map(rooms.map(room=>[room.id,room.name]));
  const rows:ScheduleRow[]=(drafts ?? []).map(draft=>({
    id:draft.id,name:draft.name,targetType:draft.targetType,
    targets:draft.targetIds.length ? draft.targetIds.map(id=>draft.targetType==='Rooms'?(roomNames.get(id) ?? 'Unavailable room'):(targetNames.get(id) ?? 'Unavailable light')) : [draft.targetType==='Rooms'?'No rooms selected':'Choose a light'],
    enabled:draft.enabled,
    on:draft.on.enabled?formatTime(draft.on.minute):null,
    off:draft.off.enabled?formatTime(draft.off.minute):null,
    days:formatDays(draft.days),white:draft.white==='warm'?'Warm white':'Cool white',
    fadeIn:draft.on.enabled && draft.on.fade?'Fade in · '+formatFade(draft.on.seconds):undefined,
    fadeOut:draft.off.enabled && draft.off.fade?'Fade out · '+formatFade(draft.off.seconds):undefined,
  }));
  const categoryRows=rows.filter(row=>row.targetType===selectedCategory &&
    (!roomFilter || drafts?.find(draft=>draft.id===row.id)?.targetIds.includes(roomFilter.id)));
  const visible=categoryRows.filter(row=>[row.name,...row.targets].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const openForm=(id?:string)=>{
    router.push({pathname:'/schedule-form',params:{...(id?{id}:{targetType:selectedCategory}),
      ...(!id && roomFilter?{roomId:roomFilter.id}:{}),...(preview?{preview:'1'}:{})}});
  };
  const toggle=async(id:string,value:boolean)=>{
    const draft=drafts?.find(item=>item.id===id);
    if (!draft || busy.current) return;
    busy.current=true;
    setUpdating(id);
    setNotice('');
    try {
      await changeScheduleDraft(id,{...draft,enabled:value},preview,devices);
      setDrafts(previous=>previous?.map(item=>item.id===id?{...item,enabled:value}:item) ?? null);
      if (!preview) {
        setDeliveries(await loadScheduleDeliveries());
        await sync();
      }
    } catch (reason) {setNotice(reason instanceof Error?reason.message:'Could not update the schedule.');}
    finally{busy.current=false;setUpdating(null);}
  };
  return <SafeAreaView edges={['top','left','right']} style={styles.page}>
    <View style={styles.header}>
      <Text style={styles.brand}>EUPHORIA</Text>
      {!displayEmpty ? <Pressable accessibilityRole="button" accessibilityLabel="Create schedule" onPress={()=>openForm()} style={styles.add}><Plus size={25} color="#1B0D05"/></Pressable> : null}
    </View>
    <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
      <Text accessibilityRole="header" style={styles.title}>Schedules</Text>
      <Text style={styles.subtitle}>Automate your lighting</Text>
      {displayEmpty ? <View style={styles.empty}>
        <Image source={require('../assets/images/schedules-empty-transparent.png')} resizeMode="contain"
          accessibilityIgnoresInvertColors style={styles.illustration}/>
        <Text style={styles.emptyTitle}>No schedules yet</Text>
        <Text style={styles.emptyText}>Set lights to turn on, turn off, or change automatically at the right time.</Text>
        <View style={styles.create}><PrimaryButton label="Create schedule" onPress={()=>openForm()}/></View>
      </View> : <>
        {roomFilter?<Text style={styles.note}>{roomFilter.name}</Text>:null}
        <View style={styles.filterRow}>
          <View style={styles.tabs}><SegmentedTabs options={['Lights','Rooms'] as const} value={selectedCategory} onChange={setCategory} label="Schedule targets"/></View>
          <Pressable accessibilityRole="button" accessibilityLabel={searchOpen?'Close search':'Search schedules'} onPress={()=>{
            if(searchOpen){setQuery('');input.current?.blur();}
            setSearchOpen(!searchOpen);
          }} style={styles.searchButton}>{searchOpen?<X size={22} color={colors.neon.primary}/>:<Search size={22} color={colors.neon.primary}/>}</Pressable>
        </View>
        <Animated.View pointerEvents={searchOpen?'auto':'none'} style={{height:searchAnimation.interpolate({inputRange:[0,1],outputRange:[0,60]}),opacity:searchAnimation,overflow:'hidden'}}>
          <TextInput ref={input} accessibilityLabel="Search schedules" placeholder="Search schedules or lights" placeholderTextColor={colors.muted} value={query} onChangeText={setQuery} style={styles.input} returnKeyType="search"/>
        </Animated.View>
        {loading && !preview ? <Text style={styles.note}>Loading lights…</Text> : null}
        {error && !preview ? <Text accessibilityRole="alert" style={styles.note}>Could not load your lights. {error}</Text> : null}
        {loadError ? <Text accessibilityRole="alert" style={styles.note}>Could not read schedules.</Text> : null}
        {drafts===null && !loadError ? <Text style={styles.note}>Loading schedules…</Text> : null}
        {drafts!==null && !loadError ? <>
          <Text style={styles.note}>{categoryRows.length} {categoryRows.length===1?'schedule':'schedules'}</Text>
          {!preview && deliveries.length>0 ? <>
            <Text style={styles.note}>{deliveries.length} light {deliveries.length===1?'update':'updates'} pending, including any removals.</Text>
            {deliveries.filter(item=>item.scheduleId && !item.definition).map(item=><Text key={item.id+'/'+item.target} style={styles.note}>
              {targetNames.get(item.target) ?? item.target} · Room schedule removal pending. The old schedule can still run until the light confirms removal.
              {item.issue ? ' '+item.issue : ''}
            </Text>)}
            <PrimaryButton label="Retry sync" busy={retrying} onPress={()=>{
              setRetrying(true);
              void sync().catch(()=>setNotice('Could not retry schedule sync.')).finally(()=>setRetrying(false));
            }}/>
          </> : null}
          {visible.length===0 ? <Text style={styles.note}>{query.trim()?'No schedules match your search.':selectedCategory==='Rooms'?'No room schedules yet.':'No light schedules yet.'}</Text> : null}
          {visible.map(row=>{
            const draft=drafts.find(item=>item.id===row.id);
            const pending=deliveries.filter(item=>(item.scheduleId ?? item.id)===row.id);
            const members=draft?.targetType==='Rooms'
              ? new Set(rooms.filter(room=>draft.targetIds.includes(room.id)).flatMap(room=>room.members))
              : null;
            const waiting=members ? pending.filter(item=>members.has(item.target)).length : 0;
            const inactive=members?.size===0;
            return <View key={row.id}>
              {inactive ? <Text style={styles.note}>{draft?.targetIds.length?'Inactive · No lights in the selected rooms':'Inactive · Choose a room to use this schedule again'}</Text> : null}
              {members?.size ? <Text style={styles.note}>{waiting
                ? `${members.size-waiting} of ${members.size} lights confirmed · Sync pending`
                : `Synced to ${members.size} ${members.size===1?'light':'lights'}${pending.length?' · Removal pending':''}`}</Text> : null}
              {pending.filter(item=>!item.scheduleId || item.definition).map(item=><Text key={item.target} style={styles.note}>
                {targetNames.get(item.target) ?? 'Unavailable light'} · {item.issue ?? 'Waiting for confirmation'}
              </Text>)}
              <ScheduleCard row={row} disabled={updating!==null || !draft?.targetIds.length}
                onToggle={value=>void toggle(row.id,value)} onOpen={()=>openForm(row.id)}/>
            </View>;
          })}
        </> : null}
      </>}
      {notice ? <Text accessibilityRole="alert" style={styles.notice}>{notice}</Text> : null}
    </ScrollView>
  </SafeAreaView>;
}

function ScheduleCard({row,onToggle,onOpen,disabled}:{row:ScheduleRow;onToggle:(value:boolean)=>void;onOpen:()=>void;disabled:boolean}) {
  const reduced=useReducedMotion();
  const [opacity]=useState(()=>new Animated.Value(row.enabled?1:0.55));
  useEffect(()=>{
    const animation=Animated.timing(opacity,{toValue:row.enabled?1:0.55,duration:reduced?0:240,useNativeDriver:true});
    animation.start();
    return ()=>animation.stop();
  },[opacity,reduced,row.enabled]);
  return <View style={styles.card}>
    <View style={styles.cardHeader}>
      <Pressable accessibilityRole="button" accessibilityLabel={'Edit '+row.name} onPress={onOpen} style={styles.cardHeading}>
        <Animated.View style={{opacity}}><Text style={styles.cardTitle}>{row.name}</Text><Text style={styles.cardTarget}>{row.targets.join(', ')}</Text></Animated.View>
      </Pressable>
      <EuphoriaSwitch label={'Enable '+row.name} value={row.enabled} disabled={disabled} onValueChange={onToggle}/>
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel={'Open '+row.name} onPress={onOpen}>
      <Animated.View style={{opacity}}>
        <View style={styles.times}>
          <TimeColumn title="Turn on" value={row.on} fade={row.fadeIn} icon={<Sunrise size={17} color={colors.neon.primary}/>}/>
          <TimeColumn title="Turn off" value={row.off} fade={row.fadeOut} icon={<Sunset size={17} color={colors.neon.primary}/>}/>
        </View>
        <View style={styles.divider}/>
        <View style={styles.cardFooter}><Repeat size={17} color={colors.text}/><Text style={styles.days}>{row.days}</Text>
          {row.on && row.white ? <><View style={[styles.dot,{backgroundColor:row.white==='Warm white'?'#FFCE8A':'#D6E9FF'}]}/><Text style={styles.days}>{row.white}</Text></> : null}
          <ChevronRight size={20} color={colors.muted}/>
        </View>
      </Animated.View>
    </Pressable>
  </View>;
}
function TimeColumn({title,value,fade,icon}:{title:string;value:string|null;fade?:string;icon:React.ReactNode}) {
  return <View style={{flex:1}}><View style={styles.timeLabel}>{icon}<Text style={styles.note}>{title}</Text></View>
    <Text style={styles.time}>{value ?? 'Disabled'}</Text>{fade ? <Text style={styles.fade}>{fade}</Text>:null}</View>;
}
const styles=StyleSheet.create({
  page:{flex:1,backgroundColor:colors.background.start},header:{paddingHorizontal:22,minHeight:58,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  brand:{color:colors.text,fontFamily:'Michroma',fontSize:14,letterSpacing:2},add:{width:48,height:48,borderRadius:24,backgroundColor:colors.neon.primary,alignItems:'center',justifyContent:'center'},
  content:{paddingHorizontal:22,paddingBottom:32},title:{fontSize:32,fontWeight:'700',color:colors.text,marginTop:12},subtitle:{fontSize:15,color:colors.muted,marginTop:4,marginBottom:20},
  filterRow:{flexDirection:'row',alignItems:'center',gap:10},tabs:{flex:1},searchButton:{width:48,height:48,borderRadius:24,backgroundColor:colors.card,alignItems:'center',justifyContent:'center'},
  input:{height:46,borderRadius:12,borderWidth:1,borderColor:'#514A40',color:colors.text,paddingHorizontal:14,marginTop:8},
  note:{color:colors.muted,fontSize:14,marginTop:14,marginBottom:12},notice:{color:colors.text,fontSize:14,marginTop:16},
  card:{backgroundColor:colors.card,borderColor:'#393A39',borderWidth:1,borderRadius:18,padding:15,marginBottom:14},
  cardHeader:{flexDirection:'row',alignItems:'center'},cardHeading:{flex:1,minHeight:52,justifyContent:'center'},cardTitle:{fontSize:18,fontWeight:'600',color:colors.text},cardTarget:{fontSize:14,color:colors.muted,marginTop:3},
  times:{flexDirection:'row',gap:10,marginTop:17},timeLabel:{flexDirection:'row',alignItems:'center',gap:6},time:{fontSize:23,fontWeight:'600',color:colors.text},fade:{color:colors.muted,fontSize:11,marginTop:4},
  divider:{height:1,backgroundColor:'#414143',marginVertical:15},cardFooter:{flexDirection:'row',alignItems:'center',gap:8},days:{fontSize:13,color:colors.muted},dot:{width:12,height:12,borderRadius:6,marginLeft:'auto'},
  empty:{alignItems:'center'},illustration:{height:290,width:'100%',marginBottom:8},
  emptyTitle:{color:colors.text,fontSize:24,fontWeight:'600',textAlign:'center'},emptyText:{color:colors.muted,fontSize:15,lineHeight:23,textAlign:'center',marginTop:14,maxWidth:310},create:{width:'100%',marginTop:30},
});
