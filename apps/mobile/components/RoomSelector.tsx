import { Box, HStack, Text, VStack } from 'native-base';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import { Plus } from 'lucide-react-native';
import { roomCapacity, type LocalRoom, type RoomDraft } from '../services/roomStore';
import { colors } from '../theme';
import { DeviceLocationIcon } from './DeviceIconGallery';
import { SecondaryAction } from './EuphoriaUI';
import { SelectableCard, SelectionIndicator } from './SelectableCard';

export type RoomSelection = {id: string; revision: number} | {draft: RoomDraft} | null;
export function RoomSelector({rooms, selection, lightId, disabled, unavailable, onChange, onCreate}: {
  rooms: LocalRoom[];
  selection: RoomSelection;
  lightId?: string;
  disabled?: boolean;
  unavailable?: string;
  onChange(value: RoomSelection): void;
  onCreate?: () => void;
}) {
  const {width} = useWindowDimensions();
  const cardWidth = Math.max(98, Math.min(132,(width-56)/3.1));
  const draft = selection && 'draft' in selection ? selection.draft : null;
  const hasRoom = rooms.find(room=>lightId && room.members.includes(lightId));
  const selectedId = selection && 'id' in selection ? selection.id : null;
  return <VStack space={2} pt={3} borderTopWidth={1} borderColor="#393A39">
    <Text color={colors.text} fontSize="lg" fontWeight="medium">Assign to a room</Text>
    <Text color={colors.muted}>{unavailable ?? (hasRoom ? `This light already belongs to ${hasRoom.name}.` :
      rooms.length || draft ? 'Organise your lights for convenient control.' : 'Create your first room or keep this light on its own.')}</Text>
    {rooms.length || draft ? <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.cards}>
      {draft && onCreate ? <SelectableCard label={draft.name} selected onPress={onCreate} disabled={disabled}
        style={[styles.card,{width:cardWidth}]}>
        <HStack justifyContent="space-between"><DeviceLocationIcon icon={draft.icon} size={18}/><SelectionIndicator selected/></HStack>
        <Text color={colors.text} numberOfLines={2}>{draft.name}</Text><Text color={colors.muted} fontSize="xs">New room</Text>
      </SelectableCard> : null}
      {rooms.map(room=>{
        const full = room.members.length >= roomCapacity && room.id !== hasRoom?.id;
        const selected = room.id === (selectedId ?? (!draft ? hasRoom?.id : undefined));
        return <SelectableCard key={room.id} label={room.name} selected={selected}
          disabled={disabled || !!unavailable || full || !!hasRoom}
          onPress={()=>onChange({id:room.id,revision:room.revision})} style={[styles.card,{width:cardWidth}]}>
          <HStack justifyContent="space-between"><DeviceLocationIcon icon={room.icon} size={18}/>{selected ? <SelectionIndicator selected/> : null}</HStack>
          <Text color={colors.text} numberOfLines={2}>{room.name}</Text>
          <Text color={colors.muted} fontSize="xs">{full?'Room full':`${room.members.length} ${room.members.length===1?'light':'lights'}`}</Text>
        </SelectableCard>;
      })}
    </ScrollView> : null}
    {!hasRoom ? <>
      {onCreate?<Pressable style={styles.create} accessibilityRole="button" disabled={disabled || !!unavailable} onPress={onCreate}>
        <Plus size={20} color={colors.neon.primary}/><Text color={colors.text}>Create a room</Text>
      </Pressable>:null}
      {onCreate || selection?<Box><SecondaryAction label={onCreate?'Keep as an individual light':'Clear selection'} onPress={()=>onChange(null)} disabled={disabled || !selection}/></Box>:null}
    </> : null}
  </VStack>;
}

const styles = StyleSheet.create({
  cards:{gap:8,paddingVertical:4},
  card:{minHeight:88,padding:10,gap:5},
  create:{minHeight:44,borderRadius:12,paddingHorizontal:12,flexDirection:'row',gap:10,alignItems:'center',backgroundColor:colors.card},
});
