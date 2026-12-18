import { useImperativeHandle, useRef, useState, type Ref } from 'react';
import { Box, HStack, Text, VStack } from 'native-base';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { usePreventRemove } from 'expo-router';
import { DeviceLocationIcon } from './DeviceIconGallery';
import { Header, PrimaryButton, SecondaryAction } from './EuphoriaUI';
import { ProductIllustration } from './ProductIllustration';
import { SelectableCard, SelectionIndicator } from './SelectableCard';
import { SettingsSheet } from './SettingsSheet';
import type { ConnectionStatus, RegisteredDevice } from '../services/deviceRegistry';
import type { DeviceIconKey } from '../services/deviceIcons';
import { roomCapacity, roomNameLimit, type RoomDraft } from '../services/roomStore';
import { colors } from '../theme';
import { useFeedback } from '../context/FeedbackContext';

export type RoomLight = RegisteredDevice & {status: ConnectionStatus};
const icons = [
  ['sofa', 'Living room'], ['bedroom', 'Bedroom'], ['kitchen', 'Kitchen'], ['office', 'Office'],
  ['dining', 'Dining'], ['bathroom', 'Bathroom'], ['garden', 'Outdoor'], ['entrance', 'Other'],
] as const satisfies readonly (readonly [DeviceIconKey, string])[];

export function roomComposition(lights: readonly RegisteredDevice[]) {
  const strips = lights.filter(light => light.productType === 'strip').length;
  const lamps = lights.length - strips;
  return [lamps && `${lamps} ${lamps === 1 ? 'lamp' : 'lamps'}`,
    strips && `${strips} ${strips === 1 ? 'strip' : 'strips'}`].filter(Boolean).join(' · ') || 'No lights';
}

export function RoomEditor({lights, initial, requiredId, addingTo, available, unavailable, modalBack, onClose, onSave, onSaved}: {
  lights: RoomLight[];
  initial?: RoomDraft;
  requiredId?: string;
  addingTo?: string;
  available?: number;
  unavailable?: string;
  modalBack?: Ref<() => void>;
  onClose: () => void;
  onSave: (draft: RoomDraft) => Promise<void> | void;
  onSaved?: () => void;
}) {
  const [draft, setDraft] = useState<RoomDraft>(()=>initial ?? {name:'', icon:'sofa', members: requiredId ? [requiredId] : []});
  const notify=useFeedback();
  const [grid, setGrid] = useState<string[] | null>(()=>addingTo ? draft.members : null);
  const [query, setQuery] = useState('');
  const [issue, setIssue] = useState('');
  const [saving, setSaving] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const submitting = useRef(false);
  const resumeNavigation = useRef<(() => void) | undefined>(undefined);
  const limit = available ?? roomCapacity;
  const selection = grid ?? draft.members;
  const changed = draft.name !== (initial?.name ?? '') || draft.icon !== (initial?.icon ?? 'sofa') ||
    selection.join(',') !== (initial?.members ?? (requiredId ? [requiredId] : [])).join(',');
  const stopPrevention = usePreventRemove(!modalBack && !leaving && (!!grid || changed || saving),({repeat})=>{
    if (submitting.current) return;
    if (grid && !addingTo) {setGrid(null);setQuery('');setIssue('');return;}
    if (changed) {resumeNavigation.current=repeat;setDiscard(true);}
    else {setLeaving(true);stopPrevention();repeat();}
  });
  const eligibleIds = new Set(lights.map(light=>light.id));
  const invalidSelection = selection.some(id=>!eligibleIds.has(id));
  const editSelection = (members: string[]) => {
    setIssue('');
    if (grid) setGrid(members);
    else setDraft(current=>({...current, members}));
  };
  const toggle = (id: string) => {
    if (id === requiredId) return;
    if (selection.includes(id)) editSelection(selection.filter(member=>member!==id));
    else if (selection.length < limit) editSelection([...selection,id]);
    else setIssue(addingTo ? `This room has ${limit} spaces available.` : 'A room can hold up to 10 lights.');
  };
  const leave = (action: () => void) => {
    setLeaving(true);
    stopPrevention();
    action();
  };
  const close = () => {
    if (submitting.current) return;
    if (grid && !addingTo) {setGrid(null);setQuery('');setIssue('');return;}
    if (changed) setDiscard(true);
    else leave(onClose);
  };
  useImperativeHandle(modalBack,()=>close);
  const save = async () => {
    if (submitting.current || unavailable) return;
    if (invalidSelection) {setIssue('A selected light is no longer available. Remove it from the selection.');return;}
    if (grid && !addingTo) {
      setDraft({...draft,members:selection});
      setGrid(null);
      setQuery('');
      setIssue('');
      return;
    }
    submitting.current = true;
    setSaving(true);
    setIssue('');
    try {
      await onSave({...draft,name:draft.name.trim(),members:selection});
      if (onSaved) leave(onSaved);
    }
    catch (error) {
      const message=error instanceof Error ? error.message : 'Could not save the room.';
      setIssue(message);
      if(!modalBack) notify(message,'error',130);
    }
    finally { submitting.current = false; setSaving(false); }
  };
  const shown = grid ? lights.filter(light=>light.name.toLowerCase().includes(query.trim().toLowerCase())) : lights.slice(0,4);
  const shownIds = new Set(shown.map(light=>light.id));
  const allSelected = shown.length > 0 && shown.every(light=>selection.includes(light.id));
  return <SafeAreaView edges={['top','left','right','bottom']} style={styles.page}>
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS==='ios'?'padding':undefined}>
      <Box px={5}><Header back onBack={close}/></Box>
      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <VStack space={4}>
          <VStack space={1}>
            <Text accessibilityRole="header" fontSize="3xl" color={colors.text}>{grid ? 'Add lights' : 'Create a room'}</Text>
            <Text color={colors.muted}>{grid ? (addingTo ?? 'Choose lights for your room.') : 'Bring your lights together'}</Text>
          </VStack>
          {!grid ? <>
            <Text color={colors.text} fontWeight="medium">Room name</Text>
            <TextInput accessibilityLabel="Room name" placeholder="e.g. Living room" placeholderTextColor={colors.muted} maxLength={roomNameLimit}
              style={styles.input} editable={!saving} value={draft.name} onChangeText={name=>setDraft(current=>({...current,name}))}/>
            <Text color={colors.text} fontWeight="medium">Room icon</Text>
            <HStack flexWrap="wrap" justifyContent="space-between" style={styles.grid}>
              {icons.map(([icon,label])=><SelectableCard key={icon} label={label} selected={draft.icon===icon}
                disabled={saving} onPress={()=>setDraft(current=>({...current,icon}))} style={styles.icon}>
                <DeviceLocationIcon icon={icon} size={19}/><Text color={colors.text} fontSize="xs" textAlign="center">{label}</Text>
              </SelectableCard>)}
            </HStack>
            <HStack alignItems="center" justifyContent="space-between">
              <Text color={colors.text} fontWeight="medium">Add lights</Text>
              <SecondaryAction label="See all" disabled={saving || !lights.length} onPress={()=>{setIssue('');setGrid([...draft.members]);}}/>
            </HStack>
          </> : <>
          {lights.length ? <TextInput accessibilityLabel="Search lights" placeholder="Search lights" placeholderTextColor={colors.muted}
            value={query} onChangeText={setQuery} style={styles.input} editable={!saving}/> : null}
          <HStack alignItems="center" justifyContent="space-between">
            <Text color={colors.text}>All lights ({lights.length})</Text>
            <SecondaryAction label={`${allSelected ? 'Deselect all' : 'Select all'} (${shown.length})`} disabled={saving || !shown.length}
              onPress={()=>{
                if(allSelected) {editSelection(selection.filter(id=>id===requiredId || !shownIds.has(id)));return;}
                const next = [...new Set([...selection,...shownIds])];
                if(next.length > limit) {setIssue(`Choose up to ${limit} lights. There are more eligible lights than spaces.`);return;}
                editSelection(next);
              }}/>
          </HStack></>}
          {unavailable ? <Text accessibilityRole="alert" color={colors.muted}>{unavailable}</Text> : null}
          {!lights.length && !unavailable ? <Text color={colors.muted}>There are no ungrouped lights available.</Text> : null}
          {grid && lights.length>0 && !shown.length ? <Text color={colors.muted}>No lights match your search.</Text> : null}
          <HStack flexWrap="wrap" justifyContent="space-between" style={styles.grid}>
            {shown.map(light=><SelectableCard key={light.id} label={light.name} multiple selected={selection.includes(light.id)}
              disabled={saving || light.id===requiredId} onPress={()=>toggle(light.id)}
              style={grid ? styles.tile : styles.row}>
              {grid ? <>
                <Box position="absolute" top={3} right={3}><SelectionIndicator selected={selection.includes(light.id)}/></Box>
                <ProductIllustration strip={light.productType==='strip'} size={66}/>
              </> : <DeviceLocationIcon icon={light.icon}/>}
              <VStack flex={grid?undefined:1} space={1}>
                <Text color={colors.text} numberOfLines={2}>{light.name}</Text>
                <HStack alignItems="center" space={1}>
                  <Box size={2} rounded="full" bg={light.status==='online'?'#A7C2AF':'#81766A'}/>
                  <Text color={colors.muted} fontSize="xs">{light.productType==='strip'?'Strip':'Lamp'} · {light.id===requiredId?'New':light.status==='online'?'Online':'Offline'}</Text>
                </HStack>
              </VStack>
              {!grid ? <SelectionIndicator selected={selection.includes(light.id)}/> : null}
            </SelectableCard>)}
          </HStack>
          {selection.filter(id=>!eligibleIds.has(id)).map(id=><SecondaryAction key={id} label="Remove unavailable light"
            onPress={()=>editSelection(selection.filter(member=>member!==id))}/>)}
        </VStack>
      </ScrollView>
      <VStack px={5} pt={2} pb={1} space={2} borderTopWidth={1} borderColor="#393A39">
        {issue ? <Text accessibilityRole="alert" color="red.300">{issue}</Text> : null}
        <Text color={colors.muted}>{selection.length} of {limit} selected · {roomComposition(lights.filter(light=>selection.includes(light.id)))}</Text>
        <PrimaryButton label={grid ? (addingTo ? 'Add selected lights' : 'Save selection') : 'Create room'} busy={saving}
          disabled={saving || !!unavailable || invalidSelection || (addingTo ? !selection.length : !grid && !draft.name.trim())}
          onPress={()=>void save()}/>
        <SecondaryAction label="Cancel" onPress={close} disabled={saving}/>
      </VStack>
    </KeyboardAvoidingView>
    <SettingsSheet visible={discard} onClose={()=>setDiscard(false)}>
      <VStack space={3}>
        <Text color={colors.text}>Discard your room changes?</Text>
        <PrimaryButton label="Discard changes" onPress={()=>{setDiscard(false);leave(resumeNavigation.current ?? onClose);}}/>
        <SecondaryAction label="Keep editing" onPress={()=>{resumeNavigation.current=undefined;setDiscard(false);}}/>
      </VStack>
    </SettingsSheet>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  page:{flex:1,backgroundColor:colors.background.start},
  content:{paddingHorizontal:20,paddingBottom:20},
  grid:{rowGap:8},
  icon:{width:'24%',minHeight:72,alignItems:'center',justifyContent:'center',gap:5,padding:4},
  row:{width:'100%',flexDirection:'row',alignItems:'center',gap:10,padding:10},
  tile:{width:'48.5%',minHeight:126,padding:10,justifyContent:'flex-end',gap:6},
  input:{minHeight:48,color:colors.text,borderWidth:1,borderColor:'#514A40',borderRadius:14,paddingHorizontal:14},
});
