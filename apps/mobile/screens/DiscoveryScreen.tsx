import React, { useEffect, useRef, useState } from 'react';
import Constants from 'expo-constants';
import { HStack, Input, Pressable, Text, VStack } from 'native-base';
import { useRouter } from 'expo-router';
import { Bluetooth, Wifi } from 'lucide-react-native';
import { Card, PrimaryButton, Screen } from '../components/EuphoriaUI';
import { ProductIllustration } from '../components/ProductIllustration';
import { colors } from '../theme';
import { bleProvisioning, type DiscoveredLight, type WifiNetwork } from '../services/bleProvisioning';
import { useRegistry } from '../context/RegistryContext';
import { developmentTestProof } from '../utils/developmentPairing';

type Product = 'lamp' | 'strip';
type Step = 'product' | 'prepare' | 'lights' | 'code' | 'wifi' | 'success';
export default function DiscoveryScreen() {
  const router = useRouter(); const [step,setStep] = useState<Step>('product');
  const {devices,registerPaired} = useRegistry();
  const [product,setProduct] = useState<Product>('lamp'); const [message,setMessage] = useState<string | null>(null); const [busy,setBusy] = useState(false);
  const [lights,setLights] = useState<DiscoveredLight[]>([]); const [selected,setSelected] = useState<DiscoveredLight | null>(null);
  const [proof,setProof] = useState(''); const [networks,setNetworks] = useState<WifiNetwork[]>([]); const [ssid,setSsid] = useState(''); const [password,setPassword] = useState('');
  const active = useRef(true);
  useEffect(() => { active.current=true; return () => { active.current=false; void bleProvisioning.cancel(); }; },[]);
  const failure = (error: unknown) => { if(active.current) setMessage(error instanceof Error ? error.message : 'Setup could not continue. Please try again.'); };
  const scan = async () => {
    setBusy(true); setMessage(null); setStep('lights'); setLights([]); setSelected(null);
    try { const results=await bleProvisioning.scan(); if(active.current) {setLights(results); if(!results.length) setMessage('No lights found. Make sure your light is in setup mode and try again.');} }
    catch(error) { failure(error); } finally { if(active.current) setBusy(false); }
  };
  const connect = async (testMode = false) => {
    const setupProof = testMode ? developmentTestProof(Constants.expoConfig?.android?.package) : proof;
    if (setupProof === null) { setMessage('Development pairing is available only in the staging app.'); return; }
    if(!selected || !/^[0-9a-f]{64}$/.test(setupProof)) { setMessage('Enter the 64-character setup code supplied with your light.'); return; }
    setBusy(true); setMessage(null);
    try {
      if (!await bleProvisioning.connect(selected.address,setupProof)) throw new Error('Connection was not confirmed.'); setProof('');
      const list=await bleProvisioning.scanNetworks(); if(active.current) {setNetworks(list); setStep('wifi');}
    } catch(error) { setProof(''); await bleProvisioning.cancel(); if(active.current) { setLights([]); setStep('lights'); } failure(error); }
    finally { if(active.current) setBusy(false); }
  };
  const join = async () => {
    if(!ssid.trim()) { setMessage('Enter or select a Wi-Fi network.'); return; }
    const pass=password; setPassword(''); setBusy(true); setMessage(null);
    try { const host=await bleProvisioning.provision(ssid,pass); if (!/^euphoria-[0-9a-f]{12}\.local$/.test(host)) throw new Error('Light identity was not confirmed.'); if(!devices.some(device=>device.id===host.replace('.local',''))) await registerPaired({id:host.replace('.local',''),name:product==='lamp'?'Euphoria Lamp':'Euphoria Strip',productType:product,endpoint:`https://${host}:8443/`}); if(active.current) setStep('success'); }
    catch(error) { if(active.current) { setLights([]); setStep('lights'); } failure(error); }
    finally { if(active.current) setBusy(false); }
  };
  const cancel = async () => { setProof(''); setPassword(''); await bleProvisioning.cancel(); if(active.current) router.replace('/(tabs)'); };
  return <Screen title={step==='product' ? 'Choose your light' : step==='prepare' ? 'Get ready' : step==='lights' ? 'Find your light' : step==='code' ? 'Connect securely' : step==='wifi' ? 'Connect to Wi-Fi' : 'Wi-Fi connected'} back>
    {step === 'product' ? <><Text color={colors.muted}>Choose the light you would like to set up.</Text><HStack space={3}>{(['lamp','strip'] as Product[]).map(item=><Pressable key={item} flex={1} accessibilityRole="radio" accessibilityState={{checked:product===item}} onPress={()=>setProduct(item)}><Card><VStack alignItems="center"><ProductIllustration strip={item==='strip'} size={120}/><Text color={colors.text}>{item==='lamp' ? 'Euphoria Lamp' : 'Euphoria Strip'}</Text></VStack></Card></Pressable>)}</HStack><Text color={colors.muted}>Selected: {product==='lamp' ? 'Lamp' : 'Strip'}</Text><PrimaryButton label="Continue" onPress={()=>setStep('prepare')} /></> : null}
    {step === 'prepare' ? <><HStack justifyContent="center"><ProductIllustration strip={product==='strip'} size={170}/></HStack><Text color={colors.muted}>Power your light and keep your phone nearby.</Text><Card><HStack alignItems="center" space={4}><Bluetooth color={colors.neon.primary} size={24}/><Text flex={1} color={colors.text}>Turn on Bluetooth on your phone</Text></HStack></Card><Card><HStack alignItems="center" space={4}><Wifi color={colors.neon.primary} size={24}/><Text flex={1} color={colors.text}>Have your 2.4 GHz Wi-Fi details ready</Text></HStack></Card><PrimaryButton label="Find my light" onPress={()=>void scan()}/><PrimaryButton label="Choose another light" onPress={()=>setStep('product')}/></> : null}
    {step === 'lights' ? <><Text color={colors.muted}>Select a nearby light. Its setup code will verify it before credentials are sent.</Text>{lights.map(light=><Pressable key={light.address} onPress={()=>{setSelected(light);setMessage(null);setStep('code');}} minH={12} accessibilityRole="button"><Card><Text color={colors.text}>{light.name}</Text><Text color={colors.muted} fontSize="sm">Nearby device · {light.address.slice(-5)}</Text></Card></Pressable>)}<PrimaryButton label={busy ? 'Searching…' : 'Search again'} onPress={()=>void scan()} disabled={busy}/><PrimaryButton label="Back to preparation" onPress={()=>setStep('prepare')} disabled={busy}/></> : null}
    {step === 'code' ? <><Text color={colors.muted}>Enter the unique setup code provided with your light. It is used to authenticate the secure session.</Text><Input accessibilityLabel="Setup code" value={proof} onChangeText={setProof} autoCapitalize="none" autoCorrect={false} secureTextEntry maxLength={64} color={colors.text} minH={12} placeholder="64-character setup code"/><PrimaryButton label={busy ? 'Connecting…' : 'Connect'} onPress={()=>void connect()} disabled={busy}/>{developmentTestProof(Constants.expoConfig?.android?.package) ? <Card><VStack space={3}><Text color={colors.text}>Development test</Text><Text color={colors.muted}>Connect without typing a code on a trusted test network. This test mode does not verify the light’s identity.</Text><PrimaryButton label={busy ? 'Connecting…' : 'Connect to test light'} onPress={()=>void connect(true)} disabled={busy}/></VStack></Card> : null}<PrimaryButton label="Choose another light" onPress={()=>setStep('lights')} disabled={busy}/></> : null}
    {step === 'wifi' ? <><Text color={colors.muted}>Your light scans nearby Wi-Fi. Select a network or enter a hidden network name.</Text>{networks.map((network,index)=>{ const supported=[0,2,3,4,6,7].includes(network.security); return <Pressable key={`${network.ssid}-${index}`} onPress={()=>setSsid(network.ssid)} isDisabled={!supported} minH={12}><Card><Text color={colors.text}>{network.ssid}</Text><Text color={colors.muted} fontSize="sm">{!supported ? 'Unsupported security' : network.security===0 ? 'Open' : 'Secured'} · {network.rssi} dBm</Text></Card></Pressable>; })}<Text color={colors.text}>Network name</Text><Input accessibilityLabel="Wi-Fi network name" value={ssid} onChangeText={setSsid} color={colors.text} minH={12} autoCapitalize="none"/><Text color={colors.text}>Password</Text><Input accessibilityLabel="Wi-Fi password" value={password} onChangeText={setPassword} color={colors.text} minH={12} secureTextEntry autoCapitalize="none" autoCorrect={false} placeholder="Leave blank for an open network"/><PrimaryButton label={busy ? 'Connecting…' : 'Connect light'} onPress={()=>void join()} disabled={busy}/></> : null}
    {step === 'success' ? <><Card><Text color={colors.text} fontSize="lg">Your light confirmed its Wi-Fi connection and its identity was saved.</Text><Text color={colors.muted} mt={2}>The app will verify the light again when connecting over your local network.</Text></Card><PrimaryButton label="Go to my lights" onPress={()=>router.replace('/(tabs)')}/></> : null}
    {message ? <Text color="red.300" accessibilityRole="alert">{message}</Text> : null}
    {step !== 'success' ? <Pressable onPress={()=>void cancel()} minH={12} alignItems="center" justifyContent="center" accessibilityRole="button"><Text color={colors.neon.primary}>Cancel setup</Text></Pressable> : null}
  </Screen>;
}

