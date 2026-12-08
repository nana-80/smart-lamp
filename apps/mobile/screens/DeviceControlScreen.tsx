import React, { useEffect, useState } from 'react';
import { Box, HStack, Input, Pressable, Slider, Text, VStack } from 'native-base';
import { useLocalSearchParams, useRouter } from 'expo-router';
import ColorPicker from 'react-native-wheel-color-picker';
import { Lightbulb, Power } from 'lucide-react-native';
import { Card, PrimaryButton, Screen } from '../components/EuphoriaUI';
import { ProductIllustration } from '../components/ProductIllustration';
import { colors } from '../theme';
import { useRegistry } from '../context/RegistryContext';
import { sceneDrafts } from '../services/sceneDrafts';
import { secureDevice } from '../services/secureDevice';
import { watchDevice } from '../services/reconnectDevice';
import { controlDraftFor, updateControlDraft, type ControlDraft } from '../utils/controlDraft';

type Mode = 'Colour' | 'White' | 'Palette';
const palette = ['#DCC39A','#FFBE83','#FF7078','#B79DFF','#87C8FF','#8FBC9E','#FFFFFF'];
const newDraftId = () => `draft-${Date.now()}-${Math.random().toString(36).slice(2,10)}`;
export default function DeviceControlScreen() {
  const params = useLocalSearchParams<{id:string}>(); const router = useRouter();
  const { devices, loading, error, observe, setStatus } = useRegistry(); const device = devices.find(item => item.id === params.id);
  const preview = params.id === 'preview'; const state=device?.lastKnownState;
  const [mode,setMode] = useState<Mode>('Colour');
  const [draft,setDraft] = useState<ControlDraft | null>(null);
  const current=controlDraftFor(state,draft,device?.id);
  const {colour,hexInput,brightness,power}=current;
  const changeDraft=(updates:Partial<Omit<ControlDraft,'source' | 'deviceId'>>) => setDraft(previous => updateControlDraft(state,previous,updates,device?.id));
  const setColour=(value:string)=>changeDraft({colour:value});
  const setHexInput=(value:string)=>changeDraft({hexInput:value});
  const setBrightness=(value:number)=>changeDraft({brightness:value});
  const setPower=(value:boolean)=>changeDraft({power:value});
  const [saveError,setSaveError] = useState<string | null>(null); const [saving,setSaving] = useState(false);
  const [controlError,setControlError] = useState<string | null>(null); const [applying,setApplying] = useState(false);
  const deviceId=device?.id;
  useEffect(() => {
    if(!deviceId) return;
    let active=true; let stop:(()=>void)|undefined;
    Promise.resolve().then(() => {
      if(!active) return;
      try { stop=watchDevice(secureDevice(deviceId),{status:value=>setStatus(deviceId,value),snapshot:(next,accept)=>observe(deviceId,next,accept)}); }
      catch { setStatus(deviceId,'unavailable'); setControlError('Could not establish a verified connection to the light.'); }
    });
    return () => { active=false; stop?.(); };
  },[deviceId,observe,setStatus]);
  const setColor = (value: string) => { if (/^#[0-9a-fA-F]{6}$/.test(value)) { setColour(value.toUpperCase()); setHexInput(value.toUpperCase()); } };
  const apply = async () => {
    if(!deviceId || applying) return; setApplying(true); setControlError(null);
    try { const value=colour.slice(1); const updated=await secureDevice(deviceId).update({power,brightness,color:{r:parseInt(value.slice(0,2),16),g:parseInt(value.slice(2,4),16),b:parseInt(value.slice(4,6),16)}}); await observe(deviceId,updated); setStatus(deviceId,'online'); }
    catch { setControlError('The light did not confirm the change.'); setStatus(deviceId,'unavailable'); }
    finally { setApplying(false); }
  };
  const saveDraft = async () => {
    if (saving) return; setSaving(true); setSaveError(null);
    try {
      await sceneDrafts.save({id:newDraftId(),name:'My scene',color:colour,brightness,...(device ? {deviceId:device.id} : {})});
      router.push('/(tabs)/scenes');
    } catch { setSaveError('Unable to save the scene draft. Please try again.'); }
    finally { setSaving(false); }
  };
  if (loading && !preview) return <Screen title="Your light" back><Text color={colors.muted}>Loading saved light…</Text></Screen>;
  if (!device && !preview) return <Screen title="Your light" back><Card><Text color={colors.text}>{error || 'This light could not be found.'}</Text></Card></Screen>;
  return <Screen title={preview ? 'Light preview' : device!.name} back>
    <Card><Text color={colors.text} fontWeight="medium">{preview ? 'Design preview' : 'Light controls'}</Text><Text color={colors.muted} fontSize="sm">{preview ? 'Changes on this screen are previews only.' : 'Choose your settings, then apply them to your light.'}</Text></Card>
    <HStack justifyContent="space-between" alignItems="center"><VStack space={1}><Text color={colors.text}>{preview ? 'Preview' : device!.status === 'online' ? 'Online' : 'Unavailable'}</Text><Text color={colors.muted} fontSize="sm">{state ? `Last confirmed: ${state.power ? 'On' : 'Off'} · ${state.brightness}%` : 'No confirmed state yet'}</Text></VStack>
      <Pressable accessibilityRole="switch" accessibilityLabel="Preview power" accessibilityState={{checked:power}} onPress={() => setPower(!power)} minW={12} minH={12} alignItems="center" justifyContent="center" rounded="full" bg={power ? colors.neon.primary : colors.card}><Power size={24} color={power ? colors.background.start : colors.muted} /></Pressable></HStack>
    <Box alignItems="center" justifyContent="center" minH={210} opacity={power ? 1 : 0.45}>
      {power ? <Box position="absolute" size={28} rounded="full" bg={colour} opacity={Math.max(0.08,brightness / 500)} /> : null}
      {preview || ['lamp','strip'].includes(device!.productType.toLowerCase()) ? <ProductIllustration strip={!preview && device!.productType.toLowerCase() === 'strip'} size={210} /> : <Lightbulb size={90} color={colour} />}
    </Box>
    <Card><HStack justifyContent="space-between" space={1}>{(['Colour','White','Palette'] as Mode[]).map(item => <Pressable key={item} onPress={() => setMode(item)} accessibilityRole="tab" accessibilityState={{selected:mode===item}} flex={1} minH={12} rounded="full" bg={mode===item ? colors.neon.primary : 'transparent'} alignItems="center" justifyContent="center"><Text color={mode===item ? colors.background.start : colors.text}>{item}</Text></Pressable>)}</HStack></Card>
    <Card><VStack space={4}><Text color={colors.text} fontSize="lg">{mode}</Text>
      {mode === 'Colour' ? <Box height={240}><ColorPicker color={colour} onColorChange={setColor} sliderHidden useNativeLayout /></Box> : mode === 'White' ? <><Text color={colors.muted}>White uses approximate RGB mixing.</Text><HStack space={3}>{['#FFD8A3','#FFF0DC','#FFFFFF'].map(c=><Pressable key={c} accessibilityRole="button" accessibilityLabel={`Preview ${c}`} onPress={()=>setColor(c)} size={12} rounded="full" bg={c} borderWidth={colour===c?3:0} borderColor={colors.neon.primary} />)}</HStack></> : <HStack flexWrap="wrap" space={3}>{palette.map(c=><Pressable key={c} accessibilityRole="button" accessibilityLabel={`Preview ${c}`} onPress={()=>setColor(c)} size={12} rounded="full" bg={c} borderWidth={colour===c?3:0} borderColor={colors.text} />)}</HStack>}
      <HStack space={3} alignItems="center"><Box size={10} rounded="full" bg={colour}/><Input flex={1} value={hexInput} accessibilityLabel="Preview colour hex" color={colors.text} maxLength={7} onChangeText={v=>{setHexInput(v); if(/^#[0-9a-fA-F]{6}$/.test(v)) setColor(v);}} /></HStack>
    </VStack></Card>
    <Card><VStack space={2}><HStack justifyContent="space-between"><Text color={colors.text}>Preview brightness</Text><Text color={colors.text}>{brightness}%</Text></HStack><Slider value={brightness} minValue={0} maxValue={100} step={1} onChange={setBrightness} accessibilityLabel="Preview brightness"><Slider.Track bg="gray.600"><Slider.FilledTrack bg={colors.neon.primary} /></Slider.Track><Slider.Thumb bg={colors.neon.primary} /></Slider></VStack></Card>
    {saveError ? <Text color="red.300" accessibilityRole="alert">{saveError}</Text> : null}
    {controlError ? <Text color="red.300" accessibilityRole="alert">{controlError}</Text> : null}
    {!preview ? <PrimaryButton label={applying ? 'Applying…' : 'Apply to light'} onPress={()=>void apply()} disabled={applying || device!.status!=='online'}/> : null}
    <PrimaryButton label={saving ? 'Saving…' : 'Save as scene draft'} onPress={() => void saveDraft()} disabled={saving} />
    {!preview ? <PrimaryButton label="Effects" onPress={() => router.push({pathname:'/effects',params:{deviceId:device!.id}})} /> : null}
  </Screen>;
}

