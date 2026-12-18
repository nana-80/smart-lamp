import { useState } from 'react';
import { ScrollView } from 'react-native';
import { Box, HStack, Input, Text, VStack } from 'native-base';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Search } from 'lucide-react-native';
import { PrimaryButton, Screen } from '../../components/EuphoriaUI';
import { ProductIllustration } from '../../components/ProductIllustration';
import { SettingsDeviceRow } from '../../components/SettingsDeviceRow';
import { colors } from '../../theme';
import { useRegistry } from '../../context/RegistryContext';

export default function SettingsLightsScreen() {
  const {kind} = useLocalSearchParams<{kind: string}>();
  const router = useRouter();
  const {devices, loading, error} = useRegistry();
  const [search, setSearch] = useState('');

  if (kind !== 'lamp' && kind !== 'strip') {
    return <Screen title="Your lights" back><Text color={colors.muted}>This light category is unavailable.</Text></Screen>;
  }

  const strip = kind === 'strip';
  const title = strip ? 'LED Strips' : 'Lamps';
  const categoryDevices = devices.filter(device => device.productType.toLowerCase() === kind);
  const query = search.trim().toLowerCase();
  const matches = categoryDevices.filter(device => device.name.toLowerCase().includes(query));

  return <Screen title={null} back fixed>
    <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:20,paddingBottom:20}}>
    <VStack alignItems="center" space={2}>
      <ProductIllustration strip={strip} size={132} state={strip ? 'off' : 'warm'}/>
      <Text accessibilityRole="header" color={colors.text} fontFamily="serif" fontSize="3xl">{title}</Text>
      <Text textAlign="center" color={colors.muted}>{strip ? 'Manage and customise your LED light strips' : 'Manage and customise your pendant lamps'}</Text>
    </VStack>
    <HStack alignItems="center" px={4} bg={colors.card} borderWidth={1} borderColor="#393A39" rounded="full">
      <Search color={colors.neon.primary} size={20} strokeWidth={1.5}/>
      <Input accessibilityLabel={strip ? 'Search LED strips' : 'Search lamps'} placeholder={strip ? 'Search strips…' : 'Search lamps…'}
        value={search} onChangeText={setSearch} autoCorrect={false} autoCapitalize="none"
        variant="unstyled" flex={1} minH={12} color={colors.text} placeholderTextColor={colors.muted}/>
    </HStack>
    {loading ? <Text color={colors.muted}>Loading saved lights…</Text> :
      error ? <Text color="red.300" accessibilityRole="alert">{error}</Text> :
      !categoryDevices.length ? <Text color={colors.muted}>{strip ? 'No LED strips registered yet.' : 'No lamps registered yet.'}</Text> :
      !matches.length ? <Text color={colors.muted}>{strip ? 'No LED strips match your search.' : 'No lamps match your search.'}</Text> :
      <Box bg={colors.card} borderWidth={1} borderColor="#393A39" rounded="2xl" overflow="hidden">
        {matches.map((device, index) => <SettingsDeviceRow key={device.id} name={device.name} icon={device.icon} status={device.status} divided={index > 0}
          onPress={() => router.push({pathname: '/device-settings/[id]', params: {id: device.id}})}/>)}
      </Box>}
    </ScrollView>
    <Box pt={2}><PrimaryButton label={strip ? 'Add LED strip' : 'Add lamp'} onPress={() => router.push({pathname: '/discovery', params: {product: kind}})}/></Box>
  </Screen>;
}
