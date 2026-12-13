import { Box, HStack, Pressable, Text, VStack } from 'native-base';
import { ChevronRight } from 'lucide-react-native';
import { DeviceLocationIcon } from './DeviceIconGallery';
import { colors } from '../theme';
import type { ConnectionStatus } from '../services/deviceRegistry';

const statusText: Record<ConnectionStatus, string> = {
  online: 'Online',
  connecting: 'Offline',
  reconnecting: 'Offline',
  unavailable: 'Offline',
};

export function DeviceConnectivity({status}: {status: ConnectionStatus}) {
  return <HStack space={2} alignItems="center">
    <Box size={2} rounded="full" bg={status === 'online' ? colors.success : colors.muted}/>
    <Text color={colors.muted} fontSize="sm">{statusText[status]}</Text>
  </HStack>;
}

export function SettingsDeviceRow({name, icon, status, divided, onPress}: {
  name: string;
  icon?: string;
  status: ConnectionStatus;
  divided: boolean;
  onPress: () => void;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={name + ', ' + statusText[status] + ', settings'}
    onPress={onPress} borderTopWidth={divided ? 1 : 0} borderColor="#393A39" px={3} py={3}>
    <HStack space={3} alignItems="center">
      <Box size={12} rounded="xl" bg="#282522" alignItems="center" justifyContent="center">
        <DeviceLocationIcon icon={icon} size={23}/>
      </Box>
      <VStack flex={1} minW={0} space={1}>
        <Text color={colors.text} fontSize="md" numberOfLines={2}>{name}</Text>
        <DeviceConnectivity status={status}/>
      </VStack>
      <ChevronRight size={18} strokeWidth={1.5} color={colors.neon.primary}/>
    </HStack>
  </Pressable>;
}
