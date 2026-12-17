import { useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Screen, PrimaryButton, SegmentedTabs } from '../components/EuphoriaUI';
import { EuphoriaSwitch } from '../components/EuphoriaSwitch';
import { PowerControl } from '../components/PowerControl';
import { SelectableCard, SelectionIndicator } from '../components/SelectableCard';
import { colors } from '../theme';

export default function SharedControlsPreview() {
  const [enabled,setEnabled]=useState(true);
  const [power,setPower]=useState(true);
  const [tab,setTab]=useState<'Lights'|'Rooms'>('Lights');
  const [selected,setSelected]=useState(true);
  if (!__DEV__ || Platform.OS!=='web') return null;
  return <Screen title="Shared controls" back>
    <Text style={styles.description}>Preview the champagne finish and control transitions.</Text>
    <PrimaryButton label="Primary button" onPress={()=>{}}/>
    <SegmentedTabs options={['Lights','Rooms'] as const} value={tab} onChange={setTab} label="Preview tabs"/>
    <View style={styles.row}>
      <Text style={styles.text}>Active power control</Text>
      <PowerControl power={power} disabled={false} onPress={()=>setPower(!power)}/>
    </View>
    <View style={styles.row}>
      <Text style={styles.text}>Enable card</Text>
      <EuphoriaSwitch label="Enable card" value={enabled} onValueChange={setEnabled}/>
    </View>
    <SelectableCard label="Example selection" selected={selected} disabled={!enabled} onPress={()=>setSelected(!selected)}>
      <View style={styles.card}><Text style={styles.text}>Selectable card</Text><SelectionIndicator selected={selected}/></View>
    </SelectableCard>
  </Screen>;
}

const styles=StyleSheet.create({
  description:{color:colors.muted,fontSize:14},
  row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',minHeight:52},
  text:{color:colors.text,fontSize:16},
  card:{padding:16,minHeight:70,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
});
