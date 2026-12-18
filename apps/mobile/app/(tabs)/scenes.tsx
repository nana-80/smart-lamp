import React, { useCallback, useRef, useState } from 'react';
import { Box, HStack, Input, Pressable, ScrollView, Slider, Text, VStack } from 'native-base';
import { ImageBackground } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowRight } from 'lucide-react-native';
import { useFocusEffect } from 'expo-router';
import { colors } from '../../theme';
import { useRegistry } from '../../context/RegistryContext';
import { sceneDrafts, type SceneDraft } from '../../services/sceneDrafts';
import { secureDevice } from '../../services/secureDevice';
import type { Scene } from '../../../../packages/api-client';

const makeId = () => `draft-${Date.now()}-${Math.random().toString(36).slice(2,10)}`;
const inspirations = [
  {name:'Relax', description:'Soft, warm light to unwind and recharge.', color:'#F6C994', brightness:45, image:require('../../assets/images/scene-relax.png')},
  {name:'Focus', description:'Clear, balanced light to help you concentrate.', color:'#FFF2DE', brightness:85, image:require('../../assets/images/scene-focus.png')},
  {name:'Sunset', description:'Rich, golden tones that feel like magic hour.', color:'#FF984F', brightness:65, image:require('../../assets/images/scene-sunset.png')},
];
export default function ScenesTab() {
  const { devices } = useRegistry();
  const [drafts,setDrafts] = useState<SceneDraft[]>([]);
  const [editing,setEditing] = useState<SceneDraft | null>(null);
  const [error,setError] = useState<string | null>(null);
  const [confirmId,setConfirmId] = useState<string | null>(null);
  const [saving,setSaving] = useState(false);
  const [selectedDevice,setSelectedDevice] = useState('');
  const [remoteScenes,setRemoteScenes] = useState<Scene[]>([]);
  const [remoteEditing,setRemoteEditing] = useState(false);
  const [remoteOriginal,setRemoteOriginal] = useState<Scene | null>(null);
  const [remoteBusy,setRemoteBusy] = useState(false);
  const [remoteError,setRemoteError] = useState<string | null>(null);
  const [confirmRemoteId,setConfirmRemoteId] = useState<string | null>(null);
  const requestGeneration=useRef(0);
  const refreshRemote = useCallback(async (id:string) => { const current=++requestGeneration.current; if(!id) {setRemoteScenes([]);return;} setRemoteBusy(true); setRemoteError(null); try {const scenes=await secureDevice(id).client.listScenes(); if(current===requestGeneration.current) setRemoteScenes(scenes);} catch {if(current===requestGeneration.current) {setRemoteScenes([]);setRemoteError('Unable to load scenes from this light.');}} finally {if(current===requestGeneration.current) setRemoteBusy(false);} },[]);
  const refresh = useCallback(async () => { try { setDrafts(await sceneDrafts.list()); setError(null); } catch { setError('Unable to read scene drafts. Existing data has been preserved.'); } }, []);
  useFocusEffect(useCallback(() => { void refresh(); },[refresh]));
  const save = async () => {
    if (!editing || saving) return;
    setSaving(true);
    try {
      if(remoteEditing) {
        if(!editing.deviceId || !remoteOriginal || remoteOriginal.id!==editing.id || !/^#[0-9a-fA-F]{6}$/.test(editing.color)) throw new Error('Invalid scene');
        const c=editing.color.slice(1); const colour={r:parseInt(c.slice(0,2),16),g:parseInt(c.slice(2,4),16),b:parseInt(c.slice(4,6),16)};
        await secureDevice(editing.deviceId).saveScene({...remoteOriginal,name:editing.name.trim(),brightness:editing.brightness,color:colour},true);
        await refreshRemote(editing.deviceId);
      } else { await sceneDrafts.save({...editing,name:editing.name.trim()}); await refresh(); }
      setEditing(null); setRemoteEditing(false); setRemoteOriginal(null);
    }
    catch { setError('Could not save the draft. Check the name and colour, then try again.'); }
    finally { setSaving(false); }
  };
  const remove = async (id: string) => { try { await sceneDrafts.remove(id); setConfirmId(null); await refresh(); } catch { setError('Could not delete the draft.'); } };
  const saveToLight = async (draft:SceneDraft) => {
    if(!draft.deviceId) {setRemoteError('Choose a light when editing this draft first.');return;}
    setRemoteBusy(true); setRemoteError(null);
    try { const c=draft.color.slice(1); await secureDevice(draft.deviceId).saveScene({id:draft.id,name:draft.name,power:true,brightness:draft.brightness,color:{r:parseInt(c.slice(0,2),16),g:parseInt(c.slice(2,4),16),b:parseInt(c.slice(4,6),16)},effect:{name:'static',periodMs:1000}}); setSelectedDevice(draft.deviceId); await refreshRemote(draft.deviceId); }
    catch {setRemoteError('Could not save this scene to the light. It may already exist or the light may be unavailable.');}
    finally {setRemoteBusy(false);}
  };
  const remoteAction = async (id:string, action:'apply'|'delete') => {
    if(!selectedDevice) return; setRemoteBusy(true); setRemoteError(null);
    try { const device=secureDevice(selectedDevice); if(action==='apply') await device.applyScene(id); else {await device.deleteScene(id); setConfirmRemoteId(null); await refreshRemote(selectedDevice);} }
    catch {setRemoteError(`Could not ${action} the scene on this light.`);} finally {setRemoteBusy(false);}
  };
  return <Box flex={1} bg={colors.background.start} safeAreaTop><ScrollView showsVerticalScrollIndicator={false} px={6} contentContainerStyle={{paddingBottom:32}}>
    <VStack space={5} pt={6}>
      <Text color={colors.text} fontFamily="Michroma" letterSpacing={2} fontSize="sm">EUPHORIA</Text>
      <Text color={colors.text} fontSize="4xl" fontWeight="medium">Scenes</Text>
      <Text color={colors.muted}>Light settings for the moments that matter.</Text>
      {error ? <Text color="red.300" accessibilityRole="alert">{error}</Text> : null}
      {remoteError ? <Text color="red.300" accessibilityRole="alert">{remoteError}</Text> : null}
      {!editing ? <><Text color={colors.muted} fontSize="sm">Choose an inspiration to create a scene draft.</Text>{inspirations.map(scene =>
        <Pressable key={scene.name} accessibilityRole="button" accessibilityLabel={`Create a ${scene.name} scene draft`} onPress={() => {setRemoteEditing(false);setEditing({id:makeId(),name:scene.name,color:scene.color,brightness:scene.brightness});}}>
          <Box overflow="hidden" rounded="2xl" borderWidth={1} borderColor="#3A3835">
            <ImageBackground source={scene.image} resizeMode="cover" style={{height:145,width:'100%',justifyContent:'center'}}>
              <LinearGradient colors={['rgba(16,15,14,0.88)','rgba(16,15,14,0.38)','transparent']} start={{x:0,y:0.5}} end={{x:1,y:0.5}} style={{position:'absolute',top:0,bottom:0,left:0,right:0}}/>
              <HStack alignItems="center" justifyContent="space-between" px={5}><VStack flex={1} space={1} pr={4}><Text color="#FAF2E7" fontSize="2xl">{scene.name}</Text><Text color="#E3D9CD" fontSize="sm">{scene.description}</Text></VStack><Box rounded="full" bg={colors.neon.primary} size={10} alignItems="center" justifyContent="center"><ArrowRight size={20} color="#171512"/></Box></HStack>
            </ImageBackground>
          </Box>
        </Pressable>)}</> : null}
      {editing ? <Box bg={colors.card} rounded="2xl" p={5}><VStack space={4}>
        <Text color={colors.text} fontSize="xl">{remoteEditing ? 'Edit light scene' : drafts.some(d => d.id === editing.id) ? 'Edit draft' : 'New draft'}</Text>
        <Text color={colors.muted}>Name</Text><Input accessibilityLabel="Scene name" value={editing.name} onChangeText={name => setEditing({...editing,name})} placeholder="Scene name" color={colors.text} maxLength={64} minH={12} />
        <Text color={colors.muted}>Colour (hex)</Text><HStack space={3} alignItems="center"><Box size={10} rounded="full" bg={/^#[0-9a-fA-F]{6}$/.test(editing.color) ? editing.color : colors.card} /><Input flex={1} accessibilityLabel="Scene colour hex" value={editing.color} onChangeText={color => setEditing({...editing,color})} autoCapitalize="characters" color={colors.text} maxLength={7} minH={12} /></HStack>
        <HStack justifyContent="space-between"><Text color={colors.muted}>Brightness</Text><Text color={colors.text}>{editing.brightness}%</Text></HStack>
        <Slider accessibilityLabel="Scene brightness" minValue={0} maxValue={100} step={1} value={editing.brightness} onChange={brightness => setEditing({...editing,brightness})}><Slider.Track bg="gray.600"><Slider.FilledTrack bg={colors.neon.primary} /></Slider.Track><Slider.Thumb bg={colors.neon.primary} /></Slider>
        {!remoteEditing ? <><Text color={colors.muted}>Associated light</Text><HStack flexWrap="wrap" space={2}>{[{id:'',name:'None'},...devices].map(device => <Pressable key={device.id || 'none'} onPress={() => setEditing({...editing,deviceId:device.id || undefined})} minH={12} px={4} justifyContent="center" rounded="full" bg={(editing.deviceId || '')===device.id ? colors.neon.primary : colors.background.start}><Text color={(editing.deviceId || '')===device.id ? colors.background.start : colors.text}>{device.name}</Text></Pressable>)}</HStack></> : null}
        <HStack space={3}><Pressable accessibilityRole="button" onPress={save} isDisabled={saving} bg={colors.neon.primary} rounded="full" minH={12} px={6} justifyContent="center"><Text color={colors.background.start}>{remoteEditing ? 'Save to light' : 'Save draft'}</Text></Pressable><Pressable accessibilityRole="button" onPress={() => {setEditing(null);setRemoteEditing(false);}} minH={12} px={5} justifyContent="center"><Text color={colors.text}>Cancel</Text></Pressable></HStack>
      </VStack></Box> : <Pressable accessibilityRole="button" onPress={() => setEditing({id:makeId(),name:'',color:'#DCC39A',brightness:70})} bg={colors.neon.primary} rounded="full" minH={12} alignItems="center" justifyContent="center"><Text color={colors.background.start} fontWeight="bold">Create a scene draft</Text></Pressable>}
      {drafts.length === 0 ? <Text color={colors.muted}>No drafts yet. Create one to explore your look.</Text> : drafts.map(draft => <Box key={draft.id} bg={colors.card} rounded="2xl" p={5}><VStack space={3}><HStack space={3} alignItems="center"><Box size={12} rounded="full" bg={draft.color} /><VStack flex={1}><Text color={colors.text} fontSize="lg">{draft.name}</Text><Text color={colors.muted} fontSize="sm">Local draft · {draft.brightness}%{draft.deviceId ? ` · ${devices.find(d=>d.id===draft.deviceId)?.name || 'Saved light'}` : ''}</Text></VStack></HStack>
        {confirmId===draft.id ? <HStack space={3}><Text color={colors.text}>Delete this draft?</Text><Pressable onPress={() => void remove(draft.id)}><Text color="red.300">Delete</Text></Pressable><Pressable onPress={() => setConfirmId(null)}><Text color={colors.muted}>Cancel</Text></Pressable></HStack> : <HStack space={5}><Pressable accessibilityRole="button" onPress={() => {setRemoteEditing(false);setEditing({...draft});}} minH={12} justifyContent="center"><Text color={colors.neon.primary}>Edit</Text></Pressable><Pressable accessibilityRole="button" onPress={() => void saveToLight(draft)} isDisabled={remoteBusy} minH={12} justifyContent="center"><Text color={colors.neon.primary}>Save to light</Text></Pressable><Pressable accessibilityRole="button" onPress={() => setConfirmId(draft.id)} minH={12} justifyContent="center"><Text color={colors.muted}>Delete</Text></Pressable></HStack>}
      </VStack></Box>)}
      <Text color={colors.text} fontSize="xl">Scenes on your light</Text><HStack flexWrap="wrap" space={2}>{devices.map(device=><Pressable key={device.id} onPress={()=>{setRemoteScenes([]);setConfirmRemoteId(null);setSelectedDevice(device.id);void refreshRemote(device.id);}} minH={12} px={4} justifyContent="center" rounded="full" bg={selectedDevice===device.id?colors.neon.primary:colors.card}><Text color={selectedDevice===device.id?colors.background.start:colors.text}>{device.name}</Text></Pressable>)}</HStack>
      {selectedDevice ? <Pressable onPress={()=>void refreshRemote(selectedDevice)} isDisabled={remoteBusy} minH={12} justifyContent="center"><Text color={colors.neon.primary}>{remoteBusy?'Loading…':'Refresh light scenes'}</Text></Pressable> : <Text color={colors.muted}>Choose a light to view its saved scenes.</Text>}
      {remoteScenes.map(scene=><Box key={scene.id} bg={colors.card} rounded="2xl" p={5}><VStack space={2}><Text color={colors.text}>{scene.name} · {scene.brightness}%</Text>{confirmRemoteId===scene.id ? <HStack space={4}><Text color={colors.text}>Delete from this light?</Text><Pressable onPress={()=>void remoteAction(scene.id,'delete')} isDisabled={remoteBusy}><Text color="red.300">Delete</Text></Pressable><Pressable onPress={()=>setConfirmRemoteId(null)}><Text color={colors.muted}>Cancel</Text></Pressable></HStack> : <HStack space={5}><Pressable onPress={()=>void remoteAction(scene.id,'apply')} isDisabled={remoteBusy}><Text color={colors.neon.primary}>Apply</Text></Pressable><Pressable onPress={()=>{setRemoteEditing(true);setRemoteOriginal(scene);setEditing({id:scene.id,name:scene.name,color:'#'+[scene.color.r,scene.color.g,scene.color.b].map(x=>x.toString(16).padStart(2,'0')).join('').toUpperCase(),brightness:scene.brightness,deviceId:selectedDevice});}}><Text color={colors.neon.primary}>Edit</Text></Pressable><Pressable onPress={()=>setConfirmRemoteId(scene.id)} isDisabled={remoteBusy}><Text color="red.300">Delete</Text></Pressable></HStack>}</VStack></Box>)}
    </VStack></ScrollView></Box>;
}

