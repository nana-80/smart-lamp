import { HStack, Text, VStack } from 'native-base';
import { Sofa, BedDouble, CookingPot, Bath, Utensils, Laptop, DoorOpen, CarFront, Flower2, Fence, Tv, Gamepad2, LampCeiling, LampDesk, Lamp, BookOpen } from 'lucide-react-native';
import { deviceIconKey, deviceIconLabels, type DeviceIconKey } from '../services/deviceIcons';
import { colors } from '../theme';
import { PrimaryButton, SecondaryAction } from './EuphoriaUI';
import { SelectableCard, SelectionIndicator } from './SelectableCard';

const icons = {
  sofa: Sofa, bedroom: BedDouble, kitchen: CookingPot, bathroom: Bath,
  dining: Utensils, office: Laptop, entrance: DoorOpen, garage: CarFront,
  garden: Flower2, balcony: Fence, tv: Tv, gaming: Gamepad2,
  ceiling: LampCeiling, desk: LampDesk, bedside: Lamp, reading: BookOpen,
};

export function DeviceLocationIcon({icon, size = 22}: {icon?: string; size?: number}) {
  const Icon = icons[deviceIconKey(icon)];
  return <Icon size={size} strokeWidth={1.5} color={colors.neon.primary}/>;
}

export function DeviceIconGallery({icon, onSelect, onSave, onCancel, busy, title = 'Choose a device icon'}: {
  icon: DeviceIconKey;
  onSelect: (icon: DeviceIconKey) => void;
  onSave: () => void;
  onCancel: () => void;
  busy?: boolean;
  title?: string;
}) {
  return <VStack space={4}>
    <Text accessibilityRole="header" fontSize="2xl" color={colors.text}>{title}</Text>
    <HStack flexWrap="wrap" justifyContent="space-between" accessibilityRole="radiogroup" style={{rowGap: 8}}>
      {(Object.keys(deviceIconLabels) as DeviceIconKey[]).map(key => (
        <SelectableCard key={key} label={deviceIconLabels[key]} selected={icon === key} disabled={busy}
          onPress={() => onSelect(key)} style={{width: '48%', padding: 8, minHeight: 56, justifyContent: 'center'}}>
          <HStack space={2} alignItems="center">
            <DeviceLocationIcon icon={key} size={18}/>
            <Text flex={1} fontSize="xs" color={colors.text}>{deviceIconLabels[key]}</Text>
            <SelectionIndicator selected={icon === key}/>
          </HStack>
        </SelectableCard>
      ))}
    </HStack>
    <PrimaryButton label="Save icon" onPress={onSave} busy={busy}/>
    <SecondaryAction label="Cancel" onPress={onCancel} disabled={busy}/>
  </VStack>;
}
