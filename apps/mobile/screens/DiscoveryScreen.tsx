import { emptyCount, resolveCount, StripCountEditor } from '../components/StripCountEditor';
import { saveStripCount, waitForDevice } from '../services/deviceManagement';
import type { DeviceInfo } from '../../../packages/api-client';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useRef, useState } from 'react';
import { Box, HStack, Input, Pressable, Text, VStack } from 'native-base';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Bluetooth, Wifi, WifiOff, Lock, Plus, RefreshCw, CircleCheck, SignalLow, SignalMedium, SignalHigh, Eye, EyeOff, ChevronRight } from 'lucide-react-native';
import { Image, Platform, useWindowDimensions, View } from 'react-native';
import { Card, PrimaryButton, Screen, SecondaryAction } from '../components/EuphoriaUI';
import { SelectableCard, SelectionIndicator } from '../components/SelectableCard';
import { DiscoverySearching, type WifiProgress } from '../components/DiscoverySearching';
import { WifiSearching } from '../components/WifiSearching';
import { DeviceIconGallery, DeviceLocationIcon } from '../components/DeviceIconGallery';
import { SettingsSheet } from '../components/SettingsSheet';
import { deviceIconKey, deviceIconLabels, type DeviceIconKey } from '../services/deviceIcons';
import { ProductIllustration } from '../components/ProductIllustration';
import { colors } from '../theme';
import { bleProvisioning, type DiscoveredLight, type WifiNetwork } from '../services/bleProvisioning';
import { useRegistry } from '../context/RegistryContext';

type Product = 'lamp' | 'strip';
type Step = 'product' | 'prepare' | 'lights' | 'wifi' | 'success' | 'failure';
export default function DiscoveryScreen() {
  const router = useRouter();
  const {width, height} = useWindowDimensions();
  const [artworkHeight, setArtworkHeight] = useState(0);
  const params = useLocalSearchParams<{preview?:string; product?:string}>();
  const preview = __DEV__ && Platform.OS === 'web' && (params.preview === 'results' || params.preview === 'empty' || params.preview === 'search' || params.preview === 'wifi-scan' || params.preview === 'wifi-connect' || params.preview === 'wifi-empty' || params.preview === 'wifi-results' || params.preview === 'success' || params.preview === 'naming' || params.preview === 'failure') ? params.preview : null;
  const preselected = params.product === 'lamp' || params.product === 'strip' ? params.product : undefined;
  const stripNamingPreview = preview === 'naming' && preselected === 'strip';
  const [step,setStep] = useState<Step>(preview === 'success' || preview === 'naming' ? 'success' : preview === 'failure' ? 'failure' : preview === 'wifi-scan' || preview === 'wifi-connect' || preview === 'wifi-empty' || preview === 'wifi-results' ? 'wifi' : preview ? 'lights' : preselected ? 'prepare' : 'product');
  const {devices,registerPaired,personalise,reconnect} = useRegistry();
  const [product,setProduct] = useState<Product>(preselected ?? 'lamp'); const [message,setMessage] = useState<string | null>(null); const [busy,setBusy] = useState(false);
  const [lights,setLights] = useState<DiscoveredLight[]>(preview === 'results' ? [{name:'Euphoria Lamp',address:'00:00:00:00:A3:F9'},{name:'Euphoria Lamp',address:'00:00:00:00:B7:C4'}] : []);
  const [lightName,setLightName] = useState(stripNamingPreview ? 'Euphoria Strip' : preview === 'naming' || preview === 'success' ? 'Euphoria Lamp' : '');
  const [nameSheet,setNameSheet] = useState(preview === 'naming');
  const [lightIcon,setLightIcon] = useState<DeviceIconKey>('sofa');
  const [galleryIcon,setGalleryIcon] = useState<DeviceIconKey>('sofa');
  const [iconGallery,setIconGallery] = useState(false);
  const [pendingId,setPendingId] = useState('');
  const [limits,setLimits] = useState<DeviceInfo['strip']>(stripNamingPreview
    ? {min:1,max:10,count:0,restartRequired:false} : undefined);
  const [draft,setDraft] = useState(stripNamingPreview ? {...emptyCount,direct:'10'} : emptyCount);
  const count = resolveCount(draft,limits);
  const [confirmedLight,setConfirmedLight] = useState<Parameters<typeof registerPaired>[0] | null>(null);
  const [awaitingControl,setAwaitingControl] = useState(false);
  const [controlTimedOut,setControlTimedOut] = useState(false);
  const [controlAttempt,setControlAttempt] = useState(0);
  const [continueOffline,setContinueOffline] = useState(false);
  const controlStartedAt = useRef(0);
  const [selectedLight,setSelectedLight] = useState<string | null>(null);
  const [scanComplete,setScanComplete] = useState(!!preview && preview !== 'search');
  const [scanning,setScanning] = useState(preview === 'search');
  const [wifiActivity,setWifiActivity] = useState<'wifi-scan'|'wifi-connect'|null>(preview === 'wifi-scan' || preview === 'wifi-connect' ? preview : null);
  const [wifiPhase,setWifiPhase] = useState<WifiProgress>('joining');
  const [verifyingLight,setVerifyingLight] = useState(false);
  const [showPassword,setShowPassword] = useState(false);
  const [wifiSheet,setWifiSheet] = useState(false);
  const scanGeneration = useRef(0);
  const [networks,setNetworks] = useState<WifiNetwork[]>(preview === 'wifi-results' ? [{ssid:'Home_Network',rssi:-48,security:3},{ssid:'Euphoria_Guest',rssi:-68,security:3}] : []); const [manualWifi,setManualWifi] = useState(false); const [ssid,setSsid] = useState(''); const [password,setPassword] = useState('');
  const active = useRef(true);
  useEffect(() => { const generation=scanGeneration; active.current=true; return () => { active.current=false; generation.current++; void bleProvisioning.cancel(); }; },[]);
  useEffect(() => {
    if (!awaitingControl || !confirmedLight) return;
    const light = devices.find(device => device.id === confirmedLight.id);
    if (light?.status === 'online' && light.lastKnownState && !light.stateIsStale) {
      console.info('[EuphoriaSetup]', 'secure control ready after ms', Date.now() - controlStartedAt.current);
      // The registry watcher is an external connection; advance setup when it becomes ready.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAwaitingControl(false);
      setControlTimedOut(false);
      setBusy(false);
      setWifiActivity(null);
      setStep('success');
      setNameSheet(true);
      return;
    }
  }, [awaitingControl, confirmedLight, devices]);
  useEffect(() => {
    if (!awaitingControl) return;
    const timer = setTimeout(() => {
      console.info('[EuphoriaSetup]', 'secure control still unavailable after ms', Date.now() - controlStartedAt.current);
      setControlTimedOut(true);
    }, 60000);
    return () => clearTimeout(timer);
  }, [awaitingControl, controlAttempt]);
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
      if (active.current && generation === scanGeneration.current) {
        failure(error);
        setScanComplete(true);
      }
    } finally {
      if (active.current && generation === scanGeneration.current) { setBusy(false); setScanning(false); }
    }
  };
  const connect = async (light: DiscoveredLight) => {
    if (preview || busy) return;
    setNetworks([]); setSsid(''); setPassword(''); setShowPassword(false); setManualWifi(false);
    setBusy(true); setMessage(null);
    setVerifyingLight(true); setWifiActivity('wifi-scan'); setStep('wifi');
    try {
      if (!await bleProvisioning.connect(light.address)) throw new Error('Connection was not confirmed.');
      if (!active.current) return;
      setVerifyingLight(false);
      const list = await bleProvisioning.scanNetworks();
      if (active.current) setNetworks(list);
    } catch(error) {
      if (active.current) {
        setStep('failure');
        failure(error);
      }
      await bleProvisioning.cancel().catch(() => {});
    }
    finally { if(active.current) { setVerifyingLight(false); setBusy(false); setWifiActivity(null); } }
  };
  const retryWifi = async () => { if (preview) return; setBusy(true); setWifiActivity('wifi-scan'); setMessage(null); try { const list=await bleProvisioning.scanNetworks(); if(active.current) setNetworks(list); } catch(error) { failure(error); } finally { if(active.current) {setBusy(false);setWifiActivity(null);} } };
  const confirmProfile = async (id: string) => {
    const profile = await waitForDevice(id,30000,() => true,() => active.current);
    if (!active.current) return false;
    if (!profile) throw new Error('Could not confirm the paired light. Check Wi-Fi and retry.');
    if (profile.productType !== 'lamp' && profile.productType !== 'strip') throw new Error('Unsupported light.');
    const existing = devices.find(device => device.id === id);
    const name = existing?.name ?? (profile.productType === 'lamp' ? 'Euphoria Lamp' : 'Euphoria Strip');
    const light = {id, name, icon: deviceIconKey(existing?.icon), productType: profile.productType, endpoint: `https://${id}.local:8443/`};
    await registerPaired(light);
    if (!active.current) return false;
    if (profile.productType !== product) {
      setProduct(profile.productType);
      throw new Error(`This light identifies as a ${profile.productType}. Continue with that profile instead.`);
    }
    if (product === 'strip') {
      if (!profile.strip) throw new Error('Update the strip firmware to enable LED count setup, then retry.');
      setLimits(profile.strip);
      setDraft({...emptyCount,direct:profile.strip.count ? String(profile.strip.count) : ''});
    }
    setPendingId('');
    reconnect(id);
    await AsyncStorage.removeItem(`pending-light:${id}`).catch(()=>{});
    if (active.current) {
      setConfirmedLight(light); setLightName(name); setLightIcon(light.icon);

      controlStartedAt.current = Date.now();
      setContinueOffline(false); setControlTimedOut(false); setWifiPhase('connecting-control'); setAwaitingControl(true);
    }
    return true;
  };
  const join = async () => {
    if (busy) return;
    if(!ssid.trim()) { setMessage('Enter or select a Wi-Fi network.'); return; }
    setWifiSheet(false);
    if (preview) { setPassword(''); setShowPassword(false); return; }
    const pass=password; setPassword(''); setShowPassword(false); setBusy(true); setWifiPhase('sending'); setWifiActivity('wifi-connect'); setMessage(null);
    let waitingForControl = false;
    try {
      const candidate = lights.find(light => light.address === selectedLight)?.name.toLowerCase();
      if (!candidate || !/^euphoria-[0-9a-f]{12}$/.test(candidate)) throw new Error('Light identity was not found.');
      await AsyncStorage.setItem(`pending-light:${candidate}`, product);
      if (!active.current) return;
      const wifiPassword = manualWifi || networks.find(network => network.ssid === ssid)?.security !== 0 ? pass : '';
      const provisioningStartedAt = Date.now();
      const host = await bleProvisioning.provision(ssid, wifiPassword, phase => {
        console.info('[EuphoriaSetup]', 'wifi phase', phase, 'after ms', Date.now() - provisioningStartedAt);
        if (active.current) setWifiPhase(phase);
      });
      console.info('[EuphoriaSetup]', 'wifi confirmed after ms', Date.now() - provisioningStartedAt);
      if (!active.current) return;
      if (host !== `${candidate}.local`) throw new Error('Light identity was not confirmed.');
      setWifiPhase('saving');
      const id = host.replace('.local', '');
      setPendingId(id);
      waitingForControl = await confirmProfile(id);
    } catch(error) {
      if (active.current) setStep('failure');
      failure(error);
    }
    finally { if(active.current && !waitingForControl) { setBusy(false); setWifiActivity(null); } }
  };
  const retryProfile = async () => {
    setBusy(true); setMessage(null); setStep('wifi'); setWifiActivity('wifi-connect'); setWifiPhase('saving');
    try { await confirmProfile(pendingId); }
    catch (error) {
      if (active.current) { setBusy(false); setWifiActivity(null); setStep('failure'); failure(error); }
    }
  };
  const dismissNaming = () => {
    if (busy) return;
    setNameSheet(false);
    setIconGallery(false);
    setLightName(confirmedLight?.name ?? (product === 'strip' ? 'Euphoria Strip' : 'Euphoria Lamp'));
    setLightIcon(deviceIconKey(confirmedLight?.icon));
    setMessage(null);
  };
  const finish = async () => {
    if (preview === 'naming') {
      setNameSheet(false);
      return;
    }
    if (!confirmedLight || busy || !lightName.trim()) return;
    setBusy(true);
    setMessage(null);
    try {
      if (confirmedLight.productType === 'strip') {
        if (count === null) throw new Error('Check the LED count.');
        await saveStripCount(confirmedLight.id,count);
      }
      if (devices.some(device=>device.id===confirmedLight.id)) {
        await personalise(confirmedLight.id,{name:lightName.trim(),icon:lightIcon});
      } else {
        await registerPaired({...confirmedLight,name:lightName.trim(),icon:lightIcon});
      }
      await AsyncStorage.removeItem(`pending-light:${confirmedLight.id}`).catch(()=>{});
      if (active.current) router.replace('/(tabs)');
    } catch(error) { failure(error); }
    finally { if (active.current) setBusy(false); }
  };
  const cancel = async () => { scanGeneration.current++; active.current=false; setPassword(''); setShowPassword(false); try { await bleProvisioning.cancel(); } finally { router.replace('/(tabs)'); } };
  if (step === 'prepare') {
    const compact = height < 720 || width < 360;
    const artworkSize = Math.floor(Math.min(170, artworkHeight, width * 0.52));
    return <Screen title="Get ready" back fixed>
      <View onLayout={event => setArtworkHeight(event.nativeEvent.layout.height)}
        style={{flex: 1, minHeight: 0, maxHeight: 190, alignItems: 'center', justifyContent: 'center'}}>
        {artworkSize >= 32 ? <ProductIllustration strip={product === 'strip'} size={artworkSize} state="warm"/> : null}
      </View>
      <VStack space={compact ? 2 : 4}>
        <Text color={colors.text}>Put your light into pairing mode before we find it. Keep your phone nearby.</Text>
        <Box bg={colors.card} borderWidth={1} borderColor="#514A40" rounded="2xl" overflow="hidden">
          <HStack alignItems="center">
            <Box width={compact ? '28%' : '36%'} alignSelf="stretch" position="relative" overflow="hidden">
              <Image source={require('../assets/images/esp32_boot_button.png')}
                style={{position: 'absolute', width: '100%', height: '100%'}} resizeMode="cover" accessible={false}/>
            </Box>
            <Box width="1px" height={compact ? 12 : 20} bg="#665947" mx={compact ? 2 : 3}/>
            <VStack flex={1} py={compact ? 2 : 3} pr={3} space={1}>
              <Text color={colors.text} fontSize="sm">With your light powered on, press and hold the <Text bold>BOOT</Text> button for 3 seconds, then release it.</Text>
              <Text color={colors.muted} fontSize="xs">Pairing stays open for 2 minutes.</Text>
            </VStack>
          </HStack>
        </Box>
        <Box bg={colors.card} rounded="2xl" px={4} py={compact ? 2 : 4} borderWidth={1} borderColor="#393A39">
          <HStack alignItems="center" space={3}>
            <Bluetooth color={colors.neon.primary} size={22}/>
            <Text flex={1} color={colors.text}>Turn on Bluetooth on your phone</Text>
          </HStack>
        </Box>
        <Box bg={colors.card} rounded="2xl" px={4} py={compact ? 2 : 4} borderWidth={1} borderColor="#393A39">
          <HStack alignItems="center" space={3}>
            <Wifi color={colors.neon.primary} size={22}/>
            <Text flex={1} color={colors.text}>Have your 2.4 GHz Wi-Fi details ready</Text>
          </HStack>
        </Box>
        <PrimaryButton label="Find my light" onPress={()=>void scan()}/>
        <HStack justifyContent="space-between">
          <Box flex={1}><SecondaryAction label="Choose another light" onPress={()=>setStep('product')}/></Box>
          <Box flex={1}><SecondaryAction label="Cancel setup" onPress={()=>void cancel()}/></Box>
        </HStack>
      </VStack>
    </Screen>;
  }
  return <Screen title={step==='product' ? 'Choose your light' : step==='lights' ? (scanComplete ? (lights.length ? 'Select your light' : '') : 'Find your light') : step==='wifi' ? (wifiActivity === 'wifi-scan' ? 'Connect to Wi-Fi' : wifiActivity === 'wifi-connect' ? 'Connecting your light' : 'Connect to Wi-Fi') : ''} back={wifiActivity !== 'wifi-connect' && step !== 'success' && step !== 'failure'}>
    {step === 'product' ? <><Text color={colors.muted}>Choose the light you would like to set up.</Text><HStack space={3}>{(['lamp','strip'] as Product[]).map(item=><SelectableCard key={item} selected={product===item} label={item==='lamp' ? 'Euphoria Lamp' : 'Euphoria Strip'} onPress={()=>setProduct(item)} style={{flex:1,padding:16}}><VStack alignItems="center" space={2}><HStack alignSelf="flex-end"><SelectionIndicator selected={product===item}/></HStack><ProductIllustration strip={item==='strip'} size={100}/><Text color={colors.text} textAlign="center">{item==='lamp' ? 'Euphoria Lamp' : 'Euphoria Strip'}</Text></VStack></SelectableCard>)}</HStack><PrimaryButton label="Continue" onPress={()=>setStep('prepare')} /></> : null}
    {step === 'lights' ? <>
      {preview || (__DEV__ && Platform.OS === 'web' && scanComplete) ? <Text color={colors.muted} fontSize="xs">Browser preview Â· Bluetooth scanning requires Android</Text> : null}
      {scanning ? <DiscoverySearching strip={product==='strip'}/> : busy ? <Text color={colors.muted}>Connecting securelyâ€¦</Text> : scanComplete && lights.length === 0 ? <VStack alignItems="center" space={4}><ProductIllustration strip={product==='strip'} size={190}/><Box size={16} rounded="full" borderWidth={2} borderColor={colors.neon.primary} alignItems="center" justifyContent="center"><Bluetooth size={30} color={colors.text}/><Box position="absolute" width={4} height="2px" bg={colors.neon.primary} bottom={0} right={-2} style={{transform:[{rotate:'45deg'}]}}/></Box><Text color={colors.text} fontSize="3xl" textAlign="center">{message ? "Bluetooth search failed" : "No lights found"}</Text><Text color={colors.muted} textAlign="center" accessibilityRole={message ? "alert" : undefined}>{message ?? "Make sure your light is powered on, then hold BOOT for 3 seconds and release it to open pairing mode."}</Text></VStack> : scanComplete ? <Text color={colors.muted}>Choose the light you want to connect.</Text> : null}
      {lights.map(light=><SelectableCard key={light.address} selected={selectedLight===light.address} disabled={busy} label={`${light.name}, ${light.address.slice(-5)}`} onPress={()=>setSelectedLight(light.address)}><HStack alignItems="center" space={4} p={3}><Box width={76} alignItems="center" borderRightWidth={1} borderColor="#514A40"><ProductIllustration strip={product==='strip'} size={70}/></Box><VStack flex={1}><Text color={colors.text} fontSize="md">{light.name}</Text><Text color={colors.muted} fontSize="sm">â€¦{light.address.slice(-5)}</Text></VStack><Bluetooth size={22} color={colors.muted}/>{selectedLight===light.address ? <SelectionIndicator selected/> : null}</HStack></SelectableCard>)}
      {scanComplete && lights.length>0 ? <PrimaryButton label={busy?'Connectingâ€¦':'Connect'} disabled={busy || !selectedLight} onPress={()=>{const selected=lights.find(light=>light.address===selectedLight); if(selected) void connect(selected);}}/> : null}
      {!scanning && (scanComplete && lights.length===0 ? <PrimaryButton label="Try again" onPress={()=>void scan()} disabled={busy}/> : <Pressable accessibilityRole="button" accessibilityState={{disabled:busy}} isDisabled={busy} onPress={()=>void scan()} style={{minHeight:56}} rounded="full" borderWidth={1} borderColor="#99928A" alignItems="center" justifyContent="center"><Text color={colors.text}>{busy?'Searchingâ€¦':'Search again'}</Text></Pressable>)}
      {!scanning && (!scanComplete || lights.length===0) ? <Pressable accessibilityRole="button" accessibilityState={{disabled:busy}} isDisabled={busy} onPress={()=>{scanGeneration.current++;setMessage(null);setStep('prepare');}} style={{minHeight:56}} rounded="full" borderWidth={1} borderColor="#99928A" alignItems="center" justifyContent="center"><Text color={colors.text}>Back to preparation</Text></Pressable> : null}
    </> : null}
    {step === 'wifi' && wifiActivity ? <>{preview ? <Text color={colors.muted} fontSize="xs" mb={6}>Browser preview Â· no network connection is being made</Text> : null}{wifiActivity === 'wifi-scan' ? <WifiSearching verifyingLight={verifyingLight}/> : <DiscoverySearching strip={product==='strip'} wifiPhase={wifiPhase}/>}</> : null}
    {step === 'wifi' && wifiActivity === 'wifi-connect' && controlTimedOut ? <VStack space={3} mt={4}>
      <Text accessibilityRole="alert" color={colors.muted} textAlign="center">Your light was saved, but its secure connection is taking longer than expected.</Text>
      <PrimaryButton label="Keep trying" onPress={()=>{setControlTimedOut(false); setControlAttempt(value=>value+1);}}/>
      <SecondaryAction label="Continue with light offline" onPress={()=>{setContinueOffline(true); setAwaitingControl(false); setControlTimedOut(false); setBusy(false); setWifiActivity(null); setStep('success'); setNameSheet(true);}}/>
    </VStack> : null}
    {step === 'wifi' && !wifiActivity ? <>
      {preview ? <Text color={colors.muted} fontSize="xs" mb={6}>Browser preview Â· no network connection is being made</Text> : null}
      {!networks.length && !manualWifi ? <VStack alignItems="center" space={4}>
        <Box size={32} rounded="full" borderWidth={1} borderColor="#66543e" bg="#241f19" alignItems="center" justifyContent="center"><WifiOff size={52} color="#DEC49C"/></Box>
        <Text color={colors.text} fontSize="2xl" textAlign="center">No Networks Found</Text><Text color={colors.muted} textAlign="center">We couldnâ€™t find any Wi-Fi networks near your light.</Text>
        <Card><VStack space={4}><HStack space={3} alignItems="center"><Wifi color="#DEC49C" size={22}/><Text flex={1} color={colors.text}>Make sure your router is on and broadcasting.</Text></HStack><HStack space={3} alignItems="center"><RefreshCw color="#DEC49C" size={22}/><Text flex={1} color={colors.text}>Move closer to your router and try again.</Text></HStack></VStack></Card>
        <Box alignSelf="stretch"><PrimaryButton label="Retry" onPress={()=>void retryWifi()}/></Box><SecondaryAction label="Enter a hidden network" onPress={()=>{setManualWifi(true);setSsid('');setPassword('');setShowPassword(false);setWifiSheet(true);}}/>
      </VStack> : <>
        <VStack alignItems="center" space={5}><Box size={28} rounded="full" borderWidth={1} borderColor="#66543e" bg="#191817" alignItems="center" justifyContent="center"><Box size={20} rounded="full" borderWidth={1} borderColor="#4c4030" alignItems="center" justifyContent="center"><Wifi size={38} strokeWidth={2.5} color="#E7C89A"/></Box></Box><Text color={colors.muted} textAlign="center" mt={3}>Choose a 2.4 GHz network for your light.</Text></VStack>
        {networks.length ? <Box borderWidth={1} borderColor="#393A39" rounded="2xl" overflow="hidden">{networks.map((network,index)=>{ const supported=[0,2,3,4,6,7].includes(network.security); const Strength = network.rssi >= -60 ? SignalHigh : network.rssi >= -75 ? SignalMedium : SignalLow; return <Pressable key={`${network.ssid}-${index}`} accessibilityRole="radio" accessibilityState={{checked:ssid===network.ssid,disabled:!supported}} isDisabled={!supported} onPress={()=>{setSsid(network.ssid);setPassword('');setShowPassword(false);setManualWifi(false);setWifiSheet(network.security!==0);}} bg={ssid===network.ssid?'#3A3024':'transparent'}><HStack px={4} py={3} alignItems="center" space={3}><Wifi size={20} color="#DEC49C"/><VStack flex={1}><Text color={colors.text}>{network.ssid}</Text>{!supported ? <Text color={colors.muted} fontSize="xs">Unsupported security</Text> : null}</VStack><Box width={6} alignItems="center" justifyContent="center">{network.security!==0 ? <Lock size={17} color="#DEC49C"/> : null}</Box><Box width={6} alignItems="center" justifyContent="center"><Strength size={20} color={network.rssi >= -60 ? '#DEC49C' : network.rssi >= -75 ? '#B6A78F' : '#888888'}/></Box></HStack></Pressable>; })}</Box> : null}
        <Pressable onPress={()=>{setManualWifi(true);setSsid('');setPassword('');setShowPassword(false);setWifiSheet(true);}} borderWidth={1} borderColor="#393A39" rounded="xl" p={4}><HStack alignItems="center" space={3}><Plus size={20} color="#DEC49C"/><Text color={colors.text}>Enter a hidden network</Text></HStack></Pressable>
        <PrimaryButton label={busy ? 'Connectingâ€¦' : 'Connect light'} onPress={()=>{if(manualWifi || networks.find(network=>network.ssid===ssid)?.security !== 0) setWifiSheet(true); else void join();}} disabled={busy || !ssid.trim()}/>
      </>}
      <SettingsSheet visible={wifiSheet} onClose={()=>{setWifiSheet(false);setPassword('');setShowPassword(false);}}>
        <VStack space={4}>
          <Text accessibilityRole="header" color={colors.text} fontSize="2xl">{manualWifi ? 'Hidden network' : 'Connect to Wi-Fi'}</Text>
          {manualWifi ? <><Text color={colors.text}>Network name</Text><Input accessibilityLabel="Wi-Fi network name" value={ssid} onChangeText={setSsid} color={colors.text} minH={12} autoCapitalize="none" autoCorrect={false}/></> : <Text color={colors.muted}>{ssid}</Text>}
          <Text color={colors.text}>Password</Text>
          <Input accessibilityLabel="Wi-Fi password" value={password} onChangeText={setPassword} color={colors.text} minH={12}
            secureTextEntry={!showPassword} autoCapitalize="none" autoCorrect={false} placeholder={manualWifi ? 'Leave blank for an open network' : 'Enter Wi-Fi password'}
            InputRightElement={<Pressable accessibilityRole="button" accessibilityLabel={showPassword ? 'Hide Wi-Fi password' : 'Show Wi-Fi password'}
              onPress={()=>setShowPassword(value=>!value)} minW={12} minH={12} alignItems="center" justifyContent="center">
              {showPassword ? <EyeOff size={20} color={colors.muted}/> : <Eye size={20} color={colors.muted}/>}
            </Pressable>}/>
          <PrimaryButton label="Connect light" onPress={()=>void join()} disabled={busy || !ssid.trim()}/>
          <SecondaryAction label="Cancel" onPress={()=>{setWifiSheet(false);setPassword('');setShowPassword(false);}}/>
        </VStack>
      </SettingsSheet>
    </> : null}
    {step === 'failure' ? <VStack space={5}>
      <Box alignSelf="center" size={32} rounded="full" borderWidth={1} borderColor="#66543e" bg="#241f19" alignItems="center" justifyContent="center"><WifiOff color="#DEC49C" size={48}/></Box>
      <Text color={colors.text} fontSize="2xl" textAlign="center">Connection failed</Text>
      <Card><Text accessibilityRole="alert" color={colors.text}>{message || 'Check that your light is near the router and try setup again.'}</Text></Card>
      {pendingId ? <PrimaryButton label={busy ? 'Checking light…' : 'Continue with ' + product} disabled={busy} onPress={()=>void retryProfile()}/> : confirmedLight ? <PrimaryButton label="Retry saving light" disabled={busy} onPress={()=>void finish()}/> : <PrimaryButton label="Try again" disabled={busy} onPress={()=>{if (!preview) {setMessage(null);setStep('prepare');}}}/>}
      {pendingId ? <SecondaryAction label="Return to dashboard" onPress={()=>router.replace('/(tabs)')}/> : <SecondaryAction label="Return to setup" onPress={()=>{if (!preview) {setMessage(null);setStep('product');}}}/>}
    </VStack> : null}
    {step === 'success' ? <VStack space={5}>
      <Box alignSelf="center" size={32} rounded="full" borderWidth={1} borderColor="#66543e" bg="#241f19" alignItems="center" justifyContent="center"><CircleCheck size={58} color="#DEC49C"/></Box>
      <Text color={colors.text} fontSize="2xl" textAlign="center">{continueOffline ? 'Your light is saved' : 'Your light is connected'}</Text>
      <Text color={colors.muted} textAlign="center">{continueOffline ? 'Your light is offline. The app will keep trying to reconnect.' : product === 'strip' ? 'Confirm your LED count to finish setup.' : 'Your Euphoria light is ready to use.'}</Text>
      <PrimaryButton label="Name your light" onPress={()=>setNameSheet(true)}/>
      <SettingsSheet visible={nameSheet} onClose={iconGallery ? () => setIconGallery(false) : dismissNaming}>
        {iconGallery ? <DeviceIconGallery icon={galleryIcon} onSelect={setGalleryIcon}
          onSave={() => {setLightIcon(galleryIcon); setIconGallery(false);}} onCancel={() => setIconGallery(false)}/> :
        <VStack space={4}>
          <Box alignSelf="center" width={9} height={1} rounded="full" bg="#66543e"/>
          <Text accessibilityRole="header" color={colors.text} fontSize="2xl">Name your light</Text>
          <Text color={colors.muted}>Choose a name you will recognise on your dashboard.</Text>
          <Input accessibilityLabel="Light name" value={lightName} onChangeText={setLightName} isDisabled={busy}
            maxLength={64} minH={12} color={colors.text}/>
          <Pressable accessibilityRole="button" alignSelf="flex-start" minH={10} justifyContent="center" isDisabled={busy}
            onPress={() => setLightName('Living room')}><Text color={colors.neon.primary}>Use Living room</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={'Device icon, ' + deviceIconLabels[lightIcon]} isDisabled={busy}
            onPress={() => {setGalleryIcon(lightIcon); setIconGallery(true);}} rounded="xl" borderWidth={1} borderColor="#393A39" px={3} py={3}>
            <HStack alignItems="center" space={3}>
              <DeviceLocationIcon icon={lightIcon}/>
              <VStack flex={1}>
                <Text color={colors.text}>Device icon</Text>
                <Text color={colors.muted} fontSize="sm">{deviceIconLabels[lightIcon]}</Text>
              </VStack>
              <ChevronRight size={18} strokeWidth={1.5} color={colors.neon.primary}/>
            </HStack>
          </Pressable>
          {message ? <Text accessibilityRole="alert" color="red.300">{message}</Text> : null}
          {product === 'strip' && limits ? <StripCountEditor bounds={limits} value={draft} change={setDraft} busy={busy}/> : null}
          <PrimaryButton label={product === 'strip' && busy ? 'Confirming LED count…' : message ? 'Retry saving' : 'Save & finish'} disabled={busy || !lightName.trim() || (product === 'strip' && count === null)} onPress={()=>void finish()}/>
          <SecondaryAction label="Cancel" onPress={dismissNaming} disabled={busy}/>
        </VStack>}
      </SettingsSheet>
    </VStack> : null}
    {message && step !== 'failure' && step !== 'success' && !(step === 'lights' && scanComplete && !lights.length) ? <Text color="red.300" accessibilityRole="alert">{message}</Text> : null}
    {step !== 'success' && step !== 'failure' ? <Pressable onPress={()=>void cancel()} minH={12} alignItems="center" justifyContent="center" accessibilityRole="button"><Text color={colors.neon.primary}>Cancel setup</Text></Pressable> : null}
  </Screen>;
}
