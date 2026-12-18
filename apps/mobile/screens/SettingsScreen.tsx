import React from 'react';
import { Box, HStack, Pressable, Text, VStack } from 'native-base';
import { useRouter, type Href } from 'expo-router';
import { ChevronRight, Info, Layers, Plus } from 'lucide-react-native';
import { Card, PrimaryButton, Screen } from '../components/EuphoriaUI';
import { ProductIllustration } from '../components/ProductIllustration';
import { colors } from '../theme';
import { useRegistry } from '../context/RegistryContext';
import { useLocalRooms } from '../context/LocalRoomsContext';
import { AppUpdatesCard } from '../components/AppUpdatesCard';

export default function SettingsScreen() {
  const router=useRouter();
  const {devices,loading,error}=useRegistry();
  const {rooms,loading:roomsLoading,error:roomsError}=useLocalRooms();
  const lamps=devices.filter(device=>device.productType.toLowerCase()==='lamp').length;
  const strips=devices.filter(device=>device.productType.toLowerCase()==='strip').length;
  return <Screen title="Settings">
    <VStack space={3}>
      <HStack justifyContent="space-between" alignItems="center">
        <Text color={colors.muted} fontSize="sm" letterSpacing={1}>YOUR LIGHTS</Text>
        {!loading && !error ? <Text color={colors.muted} fontSize="xs">{devices.length} registered</Text> : null}
      </HStack>
      {loading ? <Text color={colors.muted}>Loading saved lights…</Text> : error ? <Text color="red.300" accessibilityRole="alert">{error}</Text> :
        <Box bg={colors.card} rounded="2xl" p={3} borderWidth={1} borderColor="#393A39"><VStack space={4}>
          <HStack space={2}>
            {([{kind:'lamp',title:'Lamps',count:lamps},{kind:'strip',title:'LED Strips',count:strips}] as const).map(item =>
              <Pressable key={item.kind} flex={1} accessibilityRole="button" accessibilityLabel={`${item.title}, ${item.count} registered`} onPress={()=>router.push(`/settings-lights/${item.kind}` as Href)} minH={24} rounded="xl" overflow="hidden" borderWidth={1} borderColor="#393A39" bg="#181819">
                <HStack alignItems="center" flex={1}>
                  <Box width="35%" alignSelf="stretch" alignItems="center" justifyContent="center" borderRightWidth={1} borderColor="#393A39" bg="#211E19"><ProductIllustration strip={item.kind==='strip'} size={64} state={item.kind==='lamp'?'warm':'off'}/></Box>
                  <VStack flex={1} space={1} pl={2}><Text color={colors.text} fontWeight="medium" fontSize="sm" numberOfLines={1} adjustsFontSizeToFit>{item.title}</Text><Text color={colors.muted} fontSize={10} numberOfLines={1} adjustsFontSizeToFit>{item.count} registered</Text></VStack>
                  <Box pr={1}><ChevronRight size={16} color={colors.muted}/></Box>
                </HStack>
              </Pressable>)}
          </HStack>
          <PrimaryButton label="Add a light" onPress={()=>router.push('/discovery')} />
        </VStack></Box>}
    </VStack>
    <VStack space={3}>
      <HStack justifyContent="space-between">
        <Text color={colors.muted} fontSize="sm" letterSpacing={1}>ROOMS</Text>
        {!roomsLoading && !roomsError ? <Text color={colors.muted} fontSize="xs">{rooms.length} {rooms.length===1?'room':'rooms'}</Text> : null}
      </HStack>
      <Card><VStack space={3}>
        {([{label:'Create a room',mode:'create',icon:Plus},{label:'Manage rooms',mode:'list',icon:Layers}] as const).map(({label,mode,icon:Icon})=>
          <Pressable key={mode} accessibilityRole="button" onPress={()=>router.push({pathname:'/rooms-setup',params:{mode}})}>
            <HStack minH={11} space={3} alignItems="center">
              <Icon size={20} color={colors.neon.primary}/><Text flex={1} color={colors.text}>{label}</Text>
              <ChevronRight size={18} color={colors.neon.primary}/>
            </HStack>
          </Pressable>)}
      </VStack></Card>
    </VStack>
    <VStack space={3}><Text color={colors.muted} fontSize="sm" letterSpacing={1}>ABOUT</Text>
      <Card><HStack space={3} alignItems="center"><Info size={24} color={colors.neon.primary}/><VStack flex={1}><Text color={colors.text} fontSize="md">About Euphoria</Text><Text color={colors.muted}>Light the way you feel.</Text></VStack></HStack></Card>
      <AppUpdatesCard />
    </VStack>
  </Screen>;
}

