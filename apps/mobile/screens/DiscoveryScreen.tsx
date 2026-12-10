import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useRef, useState } from 'react';
import { Box, HStack, Input, Pressable, Text, VStack } from 'native-base';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Bluetooth, Wifi, WifiOff, Lock, Plus, RefreshCw, CircleCheck, SignalLow, SignalMedium, SignalHigh } from 'lucide-react-native';
import { Image, Modal, Platform, View } from 'react-native';
import { Card, PrimaryButton, Screen, SecondaryAction } from '../components/EuphoriaUI';
import { SelectableCard, SelectionIndicator } from '../components/SelectableCard';
import { DiscoverySearching } from '../components/DiscoverySearching';
import { WifiSearching } from '../components/WifiSearching';
import { ProductIllustration } from '../components/ProductIllustration';
import { colors } from '../theme';
import { bleProvisioning, type DiscoveredLight, type WifiNetwork } from '../services/bleProvisioning';
import { useRegistry } from '../context/RegistryContext';

type Product = 'lamp' | 'strip';
type Step = 'product' | 'prepare' | 'lights' | 'wifi' | 'success' | 'failure';
export default function DiscoveryScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{preview?:string}>();
  const preview = __DEV__ && (params.preview === 'results' || params.preview === 'empty' || params.preview === 'search' || params.preview === 'wifi-scan' || params.preview === 'wifi-connect' || params.preview === 'wifi-empty' || params.preview === 'wifi-results' || params.preview === 'success' || params.preview === 'naming' || params.preview === 'failure') ? params.preview : null;
  const [step,setStep] = useState<Step>(preview === 'success' || preview === 'naming' ? 'success' : preview === 'failure' ? 'failure' : preview === 'wifi-scan' || preview === 'wifi-connect' || preview === 'wifi-empty' || preview === 'wifi-results' ? 'wifi' : preview ? 'lights' : 'product');
  const {devices,registerPaired,rename} = useRegistry();
  const [product,setProduct] = useState<Product>('lamp'); const [message,setMessage] = useState<string | null>(null); const [busy,setBusy] = useState(false);
  const [lights,setLights] = useState<DiscoveredLight[]>(preview === 'results' ? [{name:'Euphoria Lamp',address:'00:00:00:00:A3:F9'},{name:'Euphoria Lamp',address:'00:00:00:00:B7:C4'}] : []);
  const [lightName,setLightName] = useState(preview === 'naming' || preview === 'success' ? 'Euphoria Lamp' : '');
  const [nameSheet,setNameSheet] = useState(preview === 'naming');
  const [confirmedLight,setConfirmedLight] = useState<Parameters<typeof registerPaired>[0] | null>(null);
  const [selectedLight,setSelectedLight] = useState<string | null>(null);
  const [scanComplete,setScanComplete] = useState(!!preview && preview !== 'search');
  const [scanning,setScanning] = useState(preview === 'search');
  const [wifiActivity,setWifiActivity] = useState<'wifi-scan'|'wifi-connect'|null>(preview === 'wifi-scan' || preview === 'wifi-connect' ? preview : null);
  const scanGeneration = useRef(0);
  const [networks,setNetworks] = useState<WifiNetwork[]>(preview === 'wifi-results' ? [{ssid:'Home_Network',rssi:-48,security:3},{ssid:'Euphoria_Guest',rssi:-68,security:3}] : []); const [manualWifi,setManualWifi] = useState(false); const [ssid,setSsid] = useState(''); const [password,setPassword] = useState('');
  const active = useRef(true);
  useEffect(() => { const generation=scanGeneration; active.current=true; return () => { active.current=false; generation.current++; void bleProvisioning.cancel(); }; },[]);
  const failure = (error: unknown) => { if(active.current) setMessage(error instanceof Error ? error.message : 'Setup could not continue. Please try again.'); };
  const scan = async () => {
    if (preview) { setSelectedLight(null); return; }
    if (__DEV__ && Platform.OS === 'web') {
      setStep('lights'); setMessage(null); setLights([]); setSelectedLight(null); setScanComplete(true);
      return;
    }
    const generation = ++scanGeneration.current;
    setBusy(true); setScanning(true); setMessage(null); setStep('lights'); setLights([]); setSelectedLight(null); setScanComplete(false);
    try {
      const results = await bleProvisioning.scan();
      if (active.current && generation === scanGeneration.current) { setLights(results); setScanComplete(true); }
    } catch(error) {
      if (active.current && generation === scanGeneration.current) failure(error);
    } finally {
      if (active.current && generation === scanGeneration.current) { setBusy(false); setScanning(false); }
    }
  };
  const connect = async (light: DiscoveredLight) => {
    if (preview || busy) return;
    setNetworks([]); setSsid(''); setPassword(''); setManualWifi(false);
    setBusy(true); setMessage(null);
    try {
      if (!await bleProvisioning.connect(light.address)) throw new Error('Connection was not confirmed.');
      if(active.current) { setWifiActivity('wifi-scan'); setStep('wifi'); }
      const list=await bleProvisioning.scanNetworks(); if(active.current) {setNetworks(list); setStep('wifi');}
    } catch(error) { await bleProvisioning.cancel(); if(active.current) { setLights([]); setScanComplete(false); setStep('lights'); } failure(error); }
    finally { if(active.current) { setBusy(false); setWifiActivity(null); } }
  };
  const retryWifi = async () => { if (preview) return; setBusy(true); setWifiActivity('wifi-scan'); setMessage(null); try { const list=await bleProvisioning.scanNetworks(); if(active.current) setNetworks(list); } catch(error) { failure(error); } finally { if(active.current) {setBusy(false);setWifiActivity(null);} } };
  const join = async () => {
    if (preview || busy) return;
    if(!ssid.trim()) { setMessage('Enter or select a Wi-Fi network.'); return; }
    const pass=password; setPassword(''); setBusy(true); setWifiActivity('wifi-connect'); setMessage(null);
    try {
      const candidate = lights.find(light => light.address === selectedLight)?.name.toLowerCase();
      if (!candidate || !/^euphoria-[0-9a-f]{12}$/.test(candidate)) throw new Error('Light identity was not found.');
      await AsyncStorage.setItem(`pending-light:${candidate}`, product);
      if (!active.current) return;
      const host = await bleProvisioning.provision(ssid, manualWifi || networks.find(network => network.ssid === ssid)?.security !== 0 ? pass : '');
      if (host !== `${candidate}.local`) throw new Error('Light identity was not confirmed.');
      const id = host.replace('.local', '');
      const existing = devices.find(device => device.id === id);
      const name = existing?.name ?? (product === 'lamp' ? 'Euphoria Lamp' : 'Euphoria Strip');
      const light = {id, name, productType: product, endpoint: `https://${host}:8443/`};
      if (active.current) { setConfirmedLight(light); setLightName(name); }
      if (!existing) await registerPaired(light);
      await AsyncStorage.removeItem(`pending-light:${id}`).catch(()=>{});
      if (active.current) { setStep('success'); setNameSheet(true); }
    } catch(error) {
      if (active.current) setStep('failure');
      failure(error);
    }
    finally { if(active.current) { setBusy(false); setWifiActivity(null); } }
  };
  const finish = async () => {
    if (!confirmedLight || busy || !lightName.trim()) return;
    setBusy(true);
    setMessage(null);
    try {
      if (devices.some(device=>device.id===confirmedLight.id)) {
        await rename(confirmedLight.id,lightName.trim());
      } else {
        await registerPaired({...confirmedLight,name:lightName.trim()});
      }
      await AsyncStorage.removeItem(`pending-light:${confirmedLight.id}`).catch(()=>{});
      if (active.current) router.replace('/(tabs)');
    } catch(error) { failure(error); }
    finally { if (active.current) setBusy(false); }
  };
  const cancel = async () => { scanGeneration.current++; active.current=false; setPassword(''); try { await bleProvisioning.cancel(); } finally { router.replace('/(tabs)'); } };
  return <Screen title={step==='product' ? 'Choose your light' : step==='prepare' ? 'Get ready' : step==='lights' ? (scanComplete ? (lights.length ? 'Select your light' : '') : 'Find your light') : step==='wifi' ? (wifiActivity === 'wifi-scan' ? 'Connect to Wi-Fi' : wifiActivity === 'wifi-connect' ? 'Connecting your light' : 'Connect to Wi-Fi') : ''} back={wifiActivity !== 'wifi-connect' && step !== 'success' && step !== 'failure'}>
    {step === 'product' ? <><Text color={colors.muted}>Choose the light you would like to set up.</Text><HStack space={3}>{(['lamp','strip'] as Product[]).map(item=><SelectableCard key={item} selected={product===item} label={item==='lamp' ? 'Euphoria Lamp' : 'Euphoria Strip'} onPress={()=>setProduct(item)} style={{flex:1,padding:16}}><VStack alignItems="center" space={2}><HStack alignSelf="flex-end"><SelectionIndicator selected={product===item}/></HStack><ProductIllustration strip={item==='strip'} size={100}/><Text color={colors.text} textAlign="center">{item==='lamp' ? 'Euphoria Lamp' : 'Euphoria Strip'}</Text></VStack></SelectableCard>)}</HStack><PrimaryButton label="Continue" onPress={()=>setStep('prepare')} /></> : null}
    {step === 'prepare' ? <><HStack justifyContent="center"><ProductIllustration strip={product==='strip'} size={170} state="warm"/></HStack><Text color={colors.text}>Put your light into pairing mode before we find it. Keep your phone nearby.</Text><Box bg={colors.card} borderWidth={1} borderColor="#514A40" rounded="2xl" overflow="hidden"><HStack alignItems="center" minH={32}><Box width="36%" alignSelf="stretch" justifyContent="center" overflow="hidden"><Image source={require('../assets/images/esp32_boot_button.png')} style={{width:'100%',height:128}} resizeMode="cover" accessible={false}/></Box><Box width="1px" height={20} bg="#665947" mx={3}/><VStack flex={1} py={3} pr={3} space={1}><Text color={colors.text} fontSize="sm">With your light powered on, press and hold the <Text bold>BOOT</Text> button for 3 seconds, then release it.</Text><Text color={colors.muted} fontSize="xs">Pairing stays open for 2 minutes.</Text></VStack></HStack></Box><Card><HStack alignItems="center" space={4}><Bluetooth color={colors.neon.primary} size={24}/><Text flex={1} color={colors.text}>Turn on Bluetooth on your phone</Text></HStack></Card><Card><HStack alignItems="center" space={4}><Wifi color={colors.neon.primary} size={24}/><Text flex={1} color={colors.text}>Have your 2.4 GHz Wi-Fi details ready</Text></HStack></Card><PrimaryButton label="Find my light" onPress={()=>void scan()}/><SecondaryAction label="Choose another light" onPress={()=>setStep('product')}/></> : null}
    {step === 'lights' ? <>
      {preview || (__DEV__ && Platform.OS === 'web' && scanComplete) ? <Text color={colors.muted} fontSize="xs">Browser preview · Bluetooth scanning requires Android</Text> : null}
      {scanning ? <DiscoverySearching strip={product==='strip'}/> : busy ? <Text color={colors.muted}>Connecting securely…</Text> : scanComplete && lights.length === 0 ? <VStack alignItems="center" space={4}><ProductIllustration strip={product==='strip'} size={190}/><Box size={16} rounded="full" borderWidth={2} borderColor={colors.neon.primary} alignItems="center" justifyContent="center"><Bluetooth size={30} color={colors.text}/><Box position="absolute" width={4} height="2px" bg={colors.neon.primary} bottom={0} right={-2} style={{transform:[{rotate:'45deg'}]}}/></Box><Text color={colors.text} fontSize="3xl" textAlign="center">No lights found</Text><Text color={colors.muted} textAlign="center">Make sure your light is powered on, then hold BOOT for 3 seconds and release it to open pairing mode.</Text></VStack> : scanComplete ? <Text color={colors.muted}>Choose the light you want to connect.</Text> : null}
      {lights.map(light=><SelectableCard key={light.address} selected={selectedLight===light.address} disabled={busy} label={`${light.name}, ${light.address.slice(-5)}`} onPress={()=>setSelectedLight(light.address)}><HStack alignItems="center" space={4} p={3}><Box width={76} alignItems="center" borderRightWidth={1} borderColor="#514A40"><ProductIllustration strip={product==='strip'} size={70}/></Box><VStack flex={1}><Text color={colors.text} fontSize="md">{light.name}</Text><Text color={colors.muted} fontSize="sm">…{light.address.slice(-5)}</Text></VStack><Bluetooth size={22} color={colors.muted}/>{selectedLight===light.address ? <SelectionIndicator selected/> : null}</HStack></SelectableCard>)}
      {scanComplete && lights.length>0 ? <PrimaryButton label={busy?'Connecting…':'Connect'} disabled={busy || !selectedLight} onPress={()=>{const selected=lights.find(light=>light.address===selectedLight); if(selected) void connect(selected);}}/> : null}
      {!scanning && (scanComplete && lights.length===0 ? <PrimaryButton label="Try again" onPress={()=>void scan()} disabled={busy}/> : <Pressable accessibilityRole="button" accessibilityState={{disabled:busy}} isDisabled={busy} onPress={()=>void scan()} style={{minHeight:56}} rounded="full" borderWidth={1} borderColor="#99928A" alignItems="center" justifyContent="center"><Text color={colors.text}>{busy?'Searching…':'Search again'}</Text></Pressable>)}
      {!scanning && (!scanComplete || lights.length===0) ? <Pressable accessibilityRole="button" accessibilityState={{disabled:busy}} isDisabled={busy} onPress={()=>{scanGeneration.current++;setMessage(null);setStep('prepare');}} style={{minHeight:56}} rounded="full" borderWidth={1} borderColor="#99928A" alignItems="center" justifyContent="center"><Text color={colors.text}>Back to preparation</Text></Pressable> : null}
    </> : null}
    {step === 'wifi' && wifiActivity ? <>{preview ? <Text color={colors.muted} fontSize="xs" mb={6}>Browser preview · no network connection is being made</Text> : null}{wifiActivity === 'wifi-scan' ? <WifiSearching/> : <DiscoverySearching strip={product==='strip'} mode="wifi-connect"/>}</> : null}
    {step === 'wifi' && !wifiActivity ? <>
      {preview ? <Text color={colors.muted} fontSize="xs" mb={6}>Browser preview · no network connection is being made</Text> : null}
      {!networks.length && !manualWifi ? <VStack alignItems="center" space={4}>
        <Box size={32} rounded="full" borderWidth={1} borderColor="#66543e" bg="#241f19" alignItems="center" justifyContent="center"><WifiOff size={52} color="#DEC49C"/></Box>
        <Text color={colors.text} fontSize="2xl" textAlign="center">No Networks Found</Text><Text color={colors.muted} textAlign="center">We couldn’t find any Wi-Fi networks near your light.</Text>
        <Card><VStack space={4}><HStack space={3} alignItems="center"><Wifi color="#DEC49C" size={22}/><Text flex={1} color={colors.text}>Make sure your router is on and broadcasting.</Text></HStack><HStack space={3} alignItems="center"><RefreshCw color="#DEC49C" size={22}/><Text flex={1} color={colors.text}>Move closer to your router and try again.</Text></HStack></VStack></Card>
        <Box alignSelf="stretch"><PrimaryButton label="Retry" onPress={()=>void retryWifi()}/></Box><SecondaryAction label="Enter a hidden network" onPress={()=>setManualWifi(true)}/>
      </VStack> : <>
        <VStack alignItems="center" space={5}><Box size={28} rounded="full" borderWidth={1} borderColor="#66543e" bg="#191817" alignItems="center" justifyContent="center"><Box size={20} rounded="full" borderWidth={1} borderColor="#4c4030" alignItems="center" justifyContent="center"><Wifi size={38} strokeWidth={2.5} color="#E7C89A"/></Box></Box><Text color={colors.muted} textAlign="center" mt={3}>Choose a 2.4 GHz network for your light.</Text></VStack>
        {networks.length ? <Box borderWidth={1} borderColor="#393A39" rounded="2xl" overflow="hidden">{networks.map((network,index)=>{ const supported=[0,2,3,4,6,7].includes(network.security); const Strength = network.rssi >= -60 ? SignalHigh : network.rssi >= -75 ? SignalMedium : SignalLow; return <Pressable key={`${network.ssid}-${index}`} accessibilityRole="radio" accessibilityState={{checked:ssid===network.ssid,disabled:!supported}} isDisabled={!supported} onPress={()=>{setSsid(network.ssid);setPassword('');setManualWifi(false);}} bg={ssid===network.ssid?'#3A3024':'transparent'}><HStack px={4} py={3} alignItems="center" space={3}><Wifi size={20} color="#DEC49C"/><VStack flex={1}><Text color={colors.text}>{network.ssid}</Text>{!supported ? <Text color={colors.muted} fontSize="xs">Unsupported security</Text> : null}</VStack><Box width={6} alignItems="center" justifyContent="center">{network.security!==0 ? <Lock size={17} color="#DEC49C"/> : null}</Box><Box width={6} alignItems="center" justifyContent="center"><Strength size={20} color={network.rssi >= -60 ? '#DEC49C' : network.rssi >= -75 ? '#B6A78F' : '#888888'}/></Box></HStack></Pressable>; })}</Box> : null}
        <Pressable onPress={()=>{setManualWifi(true);setSsid('');}} borderWidth={1} borderColor="#393A39" rounded="xl" p={4}><HStack alignItems="center" space={3}><Plus size={20} color="#DEC49C"/><Text color={colors.text}>Enter a hidden network</Text></HStack></Pressable>
        {manualWifi ? <><Text color={colors.text}>Network name</Text><Input accessibilityLabel="Wi-Fi network name" value={ssid} onChangeText={setSsid} color={colors.text} minH={12} autoCapitalize="none"/></> : null}
        {ssid && (manualWifi || networks.find(network=>network.ssid===ssid)?.security !== 0) ? <><Text color={colors.text}>Password</Text><Input accessibilityLabel="Wi-Fi password" value={password} onChangeText={setPassword} color={colors.text} minH={12} secureTextEntry autoCapitalize="none" autoCorrect={false} placeholder="Leave blank for an open network"/></> : null}
        <PrimaryButton label={busy ? 'Connecting…' : 'Connect light'} onPress={()=>void join()} disabled={busy || !ssid.trim()}/>
      </>}
    </> : null}
    {step === 'failure' ? <VStack space={5}>
      <Box alignSelf="center" size={32} rounded="full" borderWidth={1} borderColor="#66543e" bg="#241f19" alignItems="center" justifyContent="center"><WifiOff color="#DEC49C" size={48}/></Box>
      <Text color={colors.text} fontSize="2xl" textAlign="center">Connection failed</Text>
      <Card><Text accessibilityRole="alert" color={colors.text}>{message || 'Check that your light is near the router and try setup again.'}</Text></Card>
      {confirmedLight ? <PrimaryButton label="Retry saving light" disabled={busy} onPress={()=>void finish()}/> : <PrimaryButton label="Try again" disabled={busy} onPress={()=>{if (!preview) {setMessage(null);setStep('prepare');}}}/>}
      <SecondaryAction label="Return to setup" onPress={()=>{if (!preview) {setMessage(null);setStep('product');}}}/>
    </VStack> : null}
    {step === 'success' ? <VStack space={5}>
      <Box alignSelf="center" size={32} rounded="full" borderWidth={1} borderColor="#66543e" bg="#241f19" alignItems="center" justifyContent="center"><CircleCheck size={58} color="#DEC49C"/></Box>
      <Text color={colors.text} fontSize="2xl" textAlign="center">Your light is connected</Text>
      <Text color={colors.muted} textAlign="center">Your Euphoria light is ready to use.</Text>
      <PrimaryButton label="Name your light" onPress={()=>setNameSheet(true)}/>
      <Modal visible={nameSheet} transparent animationType="slide" onRequestClose={()=>setNameSheet(false)}>
        <View style={{flex:1,justifyContent:'flex-end',backgroundColor:'rgba(0,0,0,0.55)'}}>
          <VStack space={4} px={6} pt={4} pb={8} bg={colors.card} roundedTop="2xl">
            <Box alignSelf="center" width={9} height={1} rounded="full" bg="#66543e"/>
            <Text accessibilityRole="header" color={colors.text} fontSize="2xl">Name your light</Text>
            <Text color={colors.muted}>Choose a name you’ll recognise on your dashboard.</Text>
            <Input accessibilityLabel="Light name" value={lightName} onChangeText={setLightName} maxLength={64} minH={12} color={colors.text}/>
            {message ? <Text accessibilityRole="alert" color="red.300">{message}</Text> : null}
            <PrimaryButton label="Save & finish" disabled={busy || !lightName.trim()} onPress={()=>void finish()}/>
          </VStack>
        </View>
      </Modal>
    </VStack> : null}
    {message && step !== 'failure' && step !== 'success' ? <Text color="red.300" accessibilityRole="alert">{message}</Text> : null}
    {step !== 'success' && step !== 'failure' ? <Pressable onPress={()=>void cancel()} minH={12} alignItems="center" justifyContent="center" accessibilityRole="button"><Text color={colors.neon.primary}>Cancel setup</Text></Pressable> : null}
  </Screen>;
}
