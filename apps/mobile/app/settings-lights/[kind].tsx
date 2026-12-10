import React from 'react';
import { Text, VStack } from 'native-base';
import { useLocalSearchParams } from 'expo-router';
import { Card, Screen } from '../../components/EuphoriaUI';
import { colors } from '../../theme';
import { useRegistry } from '../../context/RegistryContext';

/** Read-only category list; management actions await their approved design. */
export default function SettingsLightsScreen() {
  const {kind}=useLocalSearchParams<{kind:string}>();
  const {devices,loading,error}=useRegistry();
  const valid=kind==='lamp' || kind==='strip';
  const lights=valid ? devices.filter(device=>device.productType.toLowerCase()===kind) : [];
  return <Screen title={kind==='strip' ? 'Strips' : 'Lamps'} back>
    {loading ? <Text color={colors.muted}>Loading saved lights…</Text> : error ? <Text color="red.300" accessibilityRole="alert">{error}</Text> :
      !valid ? <Text color={colors.muted}>Unknown light category.</Text> :
      !lights.length ? <Text color={colors.muted}>No {kind==='strip' ? 'strips' : 'lamps'} registered yet.</Text> :
      lights.map(device=><Card key={device.id}><VStack space={1}><Text color={colors.text} fontSize="md">{device.name}</Text><Text color={colors.muted} fontSize="sm">{device.status==='online' ? 'Online' : 'Unavailable'}</Text></VStack></Card>)}
  </Screen>;
}
