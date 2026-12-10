import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Circle, CircleCheck, LoaderCircle } from 'lucide-react-native';
import { PendantWaves } from './PendantWaves';
import { colors } from '../theme';

export function DiscoverySearching({strip, mode = 'bluetooth'}:{strip:boolean;mode?:'bluetooth'|'wifi-connect'}) {
  const connecting=mode==='wifi-connect';
  return <View accessibilityRole="progressbar" accessibilityLabel={connecting?'Connecting your light':'Searching for your light'} style={styles.container}>
    <Text style={styles.subtitle}>{connecting?'Getting your Euphoria light ready.':'Keep your phone close to your light.'}</Text>
    <PendantWaves strip={strip}/>
    {connecting ? <>
      <View style={styles.status}>
        <View style={styles.row}><CircleCheck size={17} color="#A7C2AF"/><Text style={styles.rowText}>Light paired securely</Text></View>
        <View style={styles.row}><LoaderCircle size={17} color="#DEC6A1"/><Text style={styles.rowText}>Connecting to Wi-Fi</Text></View>
        <View style={styles.row}><Circle size={17} color="#777777"/><Text style={styles.pending}>Finalising setup</Text></View>
      </View>
      <Text style={styles.tipLabel}>DID YOU KNOW?</Text><Text style={styles.tipTitle}>Create a scene for every mood.</Text><Text style={styles.muted}>Save your favourite colours and brightness.</Text>
    </> : <><Text style={styles.title}>Searching for your light…</Text><Text style={styles.muted}>Looking for nearby Euphoria devices</Text><View style={styles.tip}><Text style={styles.tipText}>Make sure your light is in pairing mode.</Text></View></>}
  </View>;
}
const styles=StyleSheet.create({container:{alignItems:'center'},subtitle:{alignSelf:'flex-start',color:colors.muted,fontSize:14},title:{color:colors.text,fontSize:19,fontWeight:'600',textAlign:'center'},muted:{color:colors.muted,fontSize:13,marginTop:6,textAlign:'center'},status:{alignSelf:'stretch',backgroundColor:colors.card,borderColor:'#393A39',borderWidth:1,borderRadius:14,padding:16,gap:18},row:{flexDirection:'row',alignItems:'center',gap:12},rowText:{color:colors.text,fontSize:14},pending:{color:colors.muted,fontSize:14},tipLabel:{color:'#DCC5A2',fontSize:12,fontWeight:'700',marginTop:32},tipTitle:{color:colors.text,fontSize:14,marginTop:10},tip:{backgroundColor:colors.card,borderColor:'#393A39',borderWidth:1,borderRadius:12,padding:14,marginTop:22,alignSelf:'stretch'},tipText:{color:colors.text,fontSize:13,textAlign:'center'}});
