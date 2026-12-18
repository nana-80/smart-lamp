import { emptyCount, resolveCount, StripCountEditor } from '../../components/StripCountEditor';
import { isValidElement, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Box, HStack, Input, Pressable, Text, VStack } from 'native-base';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ChevronRight, Download, Info, Layers, Pencil, Power, RefreshCw, RotateCcw, Sun, Trash2, Wifi,
  type LucideIcon,
} from 'lucide-react-native';
import { PrimaryButton, Screen, SecondaryAction } from '../../components/EuphoriaUI';
import { DeviceIconGallery, DeviceLocationIcon } from '../../components/DeviceIconGallery';
import { LivePendant } from '../../components/LivePendant';
import { ProductIllustration } from '../../components/ProductIllustration';
import { DeviceConnectivity } from '../../components/SettingsDeviceRow';
import { SelectableCard, SelectionIndicator } from '../../components/SelectableCard';
import { SettingsSheet } from '../../components/SettingsSheet';
import { useRegistry } from '../../context/RegistryContext';
import { useLocalRooms } from '../../context/LocalRoomsContext';
import { deviceIconKey, deviceIconLabels, type DeviceIconKey } from '../../services/deviceIcons';
import { canForgetDevice, secureDevice } from '../../services/secureDevice';
import { changeDeviceWifi, readDeviceInfo, saveStripCount, resetAndRemoveDevice, restartAndConfirm } from '../../services/deviceManagement';
import type { DeviceInfo, DeviceSettings } from '../../../../packages/api-client';
import { colors } from '../../theme';

const powerOptions = {off:'Stay off',on:'Turn on',restore:'Restore previous state'} as const;
type Editor = 'strip' | 'name' | 'icon' | 'info' | 'power' | 'transition' | 'wifi' | 'restart' | 'reset' | 'remove';

function SettingsSection({title, children}: {title: string; children: ReactNode}) {
  return <VStack space={2}>
    <Text accessibilityRole="header" color={colors.muted} fontSize="md">{title}</Text>
    <Box bg={colors.card} borderWidth={1} borderColor="#393A39" rounded="2xl" overflow="hidden">{children}</Box>
  </VStack>;
}

function SettingsRow({title, description, icon, first = false, destructive = false, onPress}: {
  title: string;
  description: string;
  icon: LucideIcon | ReactElement;
  first?: boolean;
  destructive?: boolean;
  onPress?: () => void;
}) {
  const tint = !onPress ? colors.muted : destructive ? '#D7817D' : colors.neon.primary;
  const Icon = isValidElement(icon) ? null : icon;
  return <Pressable accessibilityRole="button" accessibilityLabel={title + ', ' + description}
    accessibilityState={{disabled: !onPress}} isDisabled={!onPress} onPress={onPress}>
    <HStack mx={3} minH={14} py={2} space={3} alignItems="center" borderTopWidth={first ? 0 : 1} borderColor="#393A39">
      <Box width={10} alignItems="center">{Icon ? <Icon color={tint} size={23} strokeWidth={1.5}/> : icon as ReactNode}</Box>
      <VStack flex={1} minW={0} space={0.5}>
        <Text color={!onPress || destructive ? tint : colors.text} fontSize="md">{title}</Text>
        <Text color={colors.muted} fontSize="sm">{description}</Text>
      </VStack>
      {onPress ? <ChevronRight size={17} strokeWidth={1.5} color={colors.neon.primary}/> : null}
    </HStack>
  </Pressable>;
}

export default function DeviceSettingsScreen() {
  const {id} = useLocalSearchParams<{id: string}>();
  const {devices, loading, error, personalise, remove} = useRegistry();
  const {rooms} = useLocalRooms();
  const room = rooms.find(item=>item.members.includes(id));
  const router = useRouter();
  const device = devices.find(item => item.id === id);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<DeviceIconKey>('sofa');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [notice, setNotice] = useState('');
  const [progress, setProgress] = useState('');
  const [reported, setReported] = useState<DeviceInfo | null>(null);
  const [powerOn, setPowerOn] = useState<DeviceSettings['powerOn']>('off');
  const [draft,setDraft] = useState(emptyCount);
  const [transition, setTransition] = useState('');
  const [ssid, setSsid] = useState('');
  const [password, setPassword] = useState('');
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, [id]);
  const connected = device?.status === 'online';
  useEffect(() => {
    if (!id || !connected) return;
    let current = true;
    void readDeviceInfo(id).then(info => { if (current) setReported(info); })
      .catch(() => { if (current) setReported(null); });
    return () => { current = false; };
  }, [connected, id]);

  if (loading || error || !device) {
    return <Screen title="Settings" back>
      <Text color={error ? 'red.300' : colors.muted}>{loading ? 'Loading saved light…' : error || 'This light is no longer registered.'}</Text>
    </Screen>;
  }

  const strip = device.productType.toLowerCase() === 'strip';
  const productLabel = strip ? 'Euphoria LED Strip' : 'Euphoria Lamp';
  const state = device.lastKnownState;
  const rgb = state?.color;
  const colour = rgb ? '#' + [rgb.r, rgb.g, rgb.b].map(channel => channel.toString(16).padStart(2, '0')).join('') : '#FFC36A';
  const savedIcon = deviceIconKey(device.icon);

  const open = (next: Editor) => {
    setName(device.name);
    setIcon(savedIcon);
    setMessage('');
    setNotice('');
    setPowerOn(info?.settings.powerOn ?? 'off');
    setTransition(info ? String(info.settings.transitionMs) : '');
    setSsid(info?.network.ssid ?? '');
    setPassword('');
    setDraft({...emptyCount,direct:info?.strip?.count ? String(info.strip.count) : ''});
    setEditor(next);
  };
  const save = async () => {
    if (saving || (editor !== 'name' && editor !== 'icon') || (editor === 'name' && !name.trim())) return;
    setSaving(true);
    setMessage('');
    try {
      await personalise(device.id, editor === 'name' ? {name} : {icon});
      setEditor(null);
    } catch {
      setMessage('Could not save your changes. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const info = reported?.id === device.id ? reported : null;
  const online = device.status === 'online';
  const supports = (capability: string) => online && !!info?.capabilities.includes(capability);
  const canRemove = canForgetDevice();
  const safeClose = () => {
    if (!saving) {
      setPassword('');
      setEditor(null);
    }
  };
  const leaveSettings = () => { if (router.canGoBack()) router.back(); else router.replace('/(tabs)'); };
  const submit = async () => {
    if (saving || !editor) return;
    if (editor === 'name' || editor === 'icon') { await save(); return; }
    const target = device.id;
    setSaving(true);
    setMessage('');
    setProgress('');
    try {
      if (editor === 'strip') {
        const count = resolveCount(draft,info?.strip);
        if (count === null || !strip || !online) throw new Error('Reconnect the strip and check the count.');
        const updated = await saveStripCount(target,count);
        if (active.current) { setReported(updated); setEditor(null); setNotice('LED count confirmed.'); }
        return;
      }
      if (editor === 'remove') {
        await remove(target);
        leaveSettings();
        return;
      }
      if ((editor === 'power' || editor === 'transition') && info) {
        const {client, newCommandId} = secureDevice(target);
        const commandId = await newCommandId();
        if (editor === 'transition' && (!/^\d+$/.test(transition) || Number(transition)>3000)) {
          setMessage('Enter a whole number from 0 to 3000 milliseconds.');
          return;
        }
        const settings = await client.updateDeviceSettings(commandId, {
          powerOn: editor === 'power' ? powerOn : info.settings.powerOn,
          transitionMs: editor === 'transition' ? Number(transition) : info.settings.transitionMs,
        });
        setReported({...info,settings});
        setEditor(null);
        return;
      }
      if (editor === 'restart' && info) {
        const result = await restartAndConfirm(target, info.bootId, setProgress, () => active.current);
        if (!result || !active.current) return;
        setReported(result);
        setNotice('The light restarted.');
        setEditor(null);
        return;
      }
      if (editor === 'reset') {
        await resetAndRemoveDevice(target, remove);
        leaveSettings();
        return;
      }
      if (editor === 'wifi') {
        const wifi = {ssid,password};
        setPassword('');
        const confirmed = await changeDeviceWifi(target,wifi,setProgress,() => active.current);
        if (!confirmed || !active.current) return;
        setReported(confirmed);
        setNotice('The light confirmed the new Wi-Fi network.');
        setEditor(null);
      }
    } catch (cause) {
      if (active.current) setMessage(cause instanceof Error ? cause.message : 'The light did not confirm the change.');
    } finally {
      if (active.current) { setSaving(false); setProgress(''); }
    }
  };
  return <Screen title={null} back>
    <HStack alignItems="center" space={3}>
      {strip ? <ProductIllustration strip size={98}/> :
        <LivePendant size={98} colour={colour} power={state?.power ?? false} brightness={state?.brightness ?? 0} focusedGlow/>}
      <VStack flex={1} minW={0} space={2}>
        <Text accessibilityRole="header" color={colors.text} fontFamily="serif" fontSize="2xl">{device.name}</Text>
        <DeviceConnectivity status={device.status}/>
      </VStack>
    </HStack>

    {notice ? <Text accessibilityLiveRegion="polite" color={colors.success}>{notice}</Text> : null}
    <SettingsSection title="Personalisation">
      <SettingsRow first title="Device name" description={device.name} icon={Pencil} onPress={() => open('name')}/>
      <SettingsRow title="Device icon" description={deviceIconLabels[savedIcon]} icon={<DeviceLocationIcon icon={savedIcon}/>} onPress={() => open('icon')}/>
      <SettingsRow title={room?'Room':'Create or join a group'} description={room?.name ?? 'Assign this light to a room'} icon={Layers}
        onPress={()=>router.push({pathname:'/rooms-setup',params:{mode:'assign',device:id}})}/>
    </SettingsSection>
    <SettingsSection title="Light behaviour">
      <SettingsRow first title="Power-on behaviour" description={info ? powerOptions[info.settings.powerOn] : 'Device configuration unavailable'} icon={Power} onPress={supports('settings') ? () => open('power') : undefined}/>
      {strip ? <SettingsRow title="LED count" icon={Layers}
        description={!online ? 'Offline' : info?.strip ? info.strip.count ? String(info.strip.count) + ' LEDs' : 'Finish strip setup' : 'Check firmware or retry'}
        onPress={!online ? undefined : info?.strip ? () => open('strip') : () => {
          void readDeviceInfo(device.id).then(result => {
            setReported(result);
            setNotice(result.strip ? 'LED count available.' : 'Update the strip firmware to configure LEDs.');
          }).catch(() => setNotice('Could not read strip settings. Try again.'));
        }}/> : null}
      <SettingsRow title="Transition duration" description={info ? info.settings.transitionMs + ' ms for power and scenes' : 'Device configuration unavailable'} icon={Sun} onPress={supports('settings') ? () => open('transition') : undefined}/>
    </SettingsSection>
    <SettingsSection title="Device and connectivity">
      <SettingsRow first title="Wi-Fi network" description={info?.network.ssid || 'Network details unavailable'} icon={Wifi} onPress={supports('wifi-change') ? () => open('wifi') : undefined}/>
      <SettingsRow title="Firmware update" description={info ? info.firmwareVersion + ' installed · Updates unavailable' : 'Device firmware updates unavailable'} icon={Download}/>
      <SettingsRow title="Device information" description="Product, device ID and connection status" icon={Info} onPress={() => open('info')}/>
      <SettingsRow title="Restart device" description={supports('restart') ? 'Preserves ownership and settings' : 'Restart requires a compatible online light'} icon={RefreshCw} onPress={supports('restart') ? () => open('restart') : undefined}/>
    </SettingsSection>
    <SettingsSection title="Device management">
      <SettingsRow first destructive title="Factory reset" description={supports('factory-reset') && canRemove ? 'Clear settings and ownership' : 'Reset requires a compatible online light and app'} icon={RotateCcw} onPress={supports('factory-reset') && canRemove ? () => open('reset') : undefined}/>
      <SettingsRow destructive title="Remove device" description={canRemove ? 'Remove this light and its saved credentials from this app' : 'Requires the updated Android app'} icon={Trash2} onPress={canRemove ? () => open('remove') : undefined}/>
    </SettingsSection>

    <SettingsSheet visible={editor !== null} onClose={safeClose}>
      <VStack space={4}>
        {progress ? <Text accessibilityLiveRegion="polite" color={colors.muted}>{progress}</Text> : null}
        {message ? <Text accessibilityRole="alert" color="red.300">{message}</Text> : null}
        {editor === 'icon' ? <DeviceIconGallery icon={icon} onSelect={setIcon} onSave={() => void save()} onCancel={safeClose} busy={saving}/> : null}
        {editor === 'name' ? <>
          <Text accessibilityRole="header" color={colors.text} fontSize="2xl">Device name</Text>
          <Input accessibilityLabel="Device name" value={name} onChangeText={setName} maxLength={64} minH={12}
            isDisabled={saving} color={colors.text} autoCapitalize="sentences"/>
          <PrimaryButton label="Save name" disabled={saving || !name.trim()} onPress={() => void save()}/>
          <SecondaryAction label="Cancel" onPress={safeClose} disabled={saving}/>
        </> : null}
        {editor === 'power' ? <>
          <Text accessibilityRole="header" color={colors.text} fontSize="2xl">Power-on behaviour</Text>
          {(Object.keys(powerOptions) as DeviceSettings['powerOn'][]).map(value => (
            <SelectableCard key={value} label={powerOptions[value]} selected={powerOn === value} disabled={saving}
              onPress={() => setPowerOn(value)}>
              <HStack alignItems="center" justifyContent="space-between" p={3}>
                <Text color={colors.text}>{powerOptions[value]}</Text>
                <SelectionIndicator selected={powerOn === value}/>
              </HStack>
            </SelectableCard>
          ))}
          <PrimaryButton label="Save behaviour" disabled={saving} onPress={() => void submit()}/>
          <SecondaryAction label="Cancel" onPress={safeClose} disabled={saving}/>
        </> : null}
        {editor === 'strip' && info?.strip ? <>
          <StripCountEditor bounds={info.strip} value={draft} change={setDraft} busy={saving}/>
          <PrimaryButton label={saving ? 'Confirming�' : message ? 'Retry saving' : 'Save LED count'}
            disabled={saving || !online || resolveCount(draft,info.strip) === null} onPress={() => void submit()}/>
        </> : null}
        {editor === 'transition' ? <>
          <Text accessibilityRole="header" color={colors.text} fontSize="2xl">Transition duration</Text>
          <Text color={colors.muted}>Set the fade for power changes and scenes, from 0 to 3000 milliseconds.</Text>
          <Input accessibilityLabel="Duration in milliseconds" value={transition} onChangeText={setTransition}
            keyboardType="number-pad" maxLength={4} minH={12} isDisabled={saving} color={colors.text}/>
          <PrimaryButton label="Save duration" disabled={saving || !transition} onPress={() => void submit()}/>
          <SecondaryAction label="Cancel" onPress={safeClose} disabled={saving}/>
        </> : null}
        {editor === 'wifi' ? <>
          <Text accessibilityRole="header" color={colors.text} fontSize="2xl">Change Wi-Fi network</Text>
          <Text color={colors.muted}>Enter a 2.4 GHz network. After sending the details, connect this phone to the new network. The light keeps its previous network if setup cannot be confirmed.</Text>
          <Input accessibilityLabel="New Wi-Fi network name" value={ssid} onChangeText={setSsid} minH={12}
            isDisabled={saving} autoCapitalize="none" autoCorrect={false} color={colors.text}/>
          <Input accessibilityLabel="New Wi-Fi password" placeholder="Password" value={password} onChangeText={setPassword}
            isDisabled={saving} secureTextEntry autoCapitalize="none" autoCorrect={false} minH={12} color={colors.text}/>
          <PrimaryButton label="Try new network" disabled={saving || !ssid.trim()} onPress={() => void submit()}/>
          <SecondaryAction label="Cancel" onPress={safeClose} disabled={saving}/>
        </> : null}
        {editor === 'restart' || editor === 'reset' || editor === 'remove' ? <>
          <Text accessibilityRole="header" color={colors.text} fontSize="2xl">
            {editor === 'restart' ? 'Restart light?' : editor === 'reset' ? 'Factory reset light?' : 'Remove light from app?'}
          </Text>
          <Text color={colors.muted}>
            {editor === 'restart' ? 'The light will briefly go offline. Its ownership and settings are preserved.' :
              editor === 'reset' ? 'This clears Wi-Fi, settings, onboard scenes and ownership. After the light confirms the reset, the app removes its registration and credentials. Hold BOOT to set it up again.' :
              'This removes the light and its saved credentials from this app. If it is still paired, hold BOOT for 10 seconds to reset the light before setting it up again.'}
          </Text>
          <PrimaryButton label={editor === 'restart' ? 'Restart device' : editor === 'reset' ? 'Factory reset' : 'Remove device'}
            disabled={saving} onPress={() => void submit()}/>
          <SecondaryAction label="Cancel" onPress={safeClose} disabled={saving}/>
        </> : null}
        {editor === 'info' ? <>
          <Text accessibilityRole="header" color={colors.text} fontSize="2xl">Device information</Text>
          <Text color={colors.text}>{productLabel}</Text>
          {info ? <>
            <Text color={colors.muted}>Model · {info.model}</Text>
            <Text color={colors.muted}>Firmware · {info.firmwareVersion}</Text>
            <Text color={colors.muted}>Network · {info.network.ssid}</Text>
            <Text color={colors.muted} selectable>Address · {info.network.ipAddress}</Text>
          </> : <Text color={colors.muted}>Live device information is unavailable.</Text>}
          <Text color={colors.muted} selectable>Device ID · {device.id}</Text>
          <DeviceConnectivity status={device.status}/>
          <SecondaryAction label="Close" onPress={safeClose}/>
        </> : null}
      </VStack>
    </SettingsSheet>
  </Screen>;
}
