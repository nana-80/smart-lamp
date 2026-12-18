import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { Circle, CircleCheck, LoaderCircle } from 'lucide-react-native';
import { PendantWaves } from './PendantWaves';
import { colors } from '../theme';

import type { WifiProvisioningProgress } from '../services/bleProvisioning';

export type WifiProgress = WifiProvisioningProgress | 'sending' | 'saving' | 'connecting-control';

function ProgressSpinner() {
  const rotation = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const animation = Animated.loop(Animated.timing(rotation, {
      toValue: 1, duration: 1000, easing: Easing.linear, useNativeDriver: true,
    }));
    animation.start();
    return () => animation.stop();
  }, [rotation]);
  return <Animated.View style={{transform: [{rotate: rotation.interpolate({inputRange: [0, 1], outputRange: ['0deg', '360deg']})}]}}>
    <LoaderCircle size={17} color="#DEC6A1"/>
  </Animated.View>;
}

export function DiscoverySearching({strip, wifiPhase}:{strip:boolean;wifiPhase?:WifiProgress}) {
  const connecting=wifiPhase !== undefined;
  const joined=wifiPhase === 'confirming' || wifiPhase === 'checking-local' || wifiPhase === 'saving' || wifiPhase === 'connecting-control';
  const product = strip ? 'strip' : 'light';
  return <View accessibilityRole="progressbar" accessibilityLabel={connecting?`Connecting your ${product}`:`Searching for your ${product}`} style={styles.container}>
    <Text style={styles.subtitle}>{connecting?`Getting your Euphoria ${product} ready.`:`Keep your phone close to your ${product}.`}</Text>
    <PendantWaves strip={strip}/>
    {connecting ? <>
      <View style={styles.status}>
        <View style={styles.row}><CircleCheck size={17} color="#A7C2AF"/><Text style={styles.rowText}>Connected to your light</Text></View>
        <View style={styles.row}>
          {joined ? <CircleCheck size={17} color="#A7C2AF"/> : <ProgressSpinner/>}
          <Text style={styles.rowText}>{joined ? 'Light connected to Wi-Fi' : wifiPhase === 'sending' ? 'Sending Wi-Fi details to your light' : wifiPhase === 'joining' ? 'Waiting for the light to join Wi-Fi' : 'Joining Wi-Fi and waiting for confirmation'}</Text>
        </View>
        <View style={styles.row}>
          {joined ? <ProgressSpinner/> : <Circle size={17} color="#777777"/>}
          <Text style={joined ? styles.rowText : styles.pending}>{wifiPhase === 'saving' ? 'Saving your light to the dashboard' : wifiPhase === 'connecting-control' ? 'Connecting securely and receiving your light’s state' : wifiPhase === 'checking-local' ? 'Verifying your light on the local network' : 'Waiting for the light to confirm setup'}</Text>
        </View>
      </View>
    </> : <><Text style={styles.title}>Searching for your light…</Text><Text style={styles.muted}>Looking for nearby Euphoria devices</Text><View style={styles.tip}><Text style={styles.tipText}>Make sure your light is in pairing mode.</Text></View></>}
  </View>;
}
const styles=StyleSheet.create({container:{alignItems:'center'},subtitle:{alignSelf:'flex-start',color:colors.muted,fontSize:14},title:{color:colors.text,fontSize:19,fontWeight:'600',textAlign:'center'},muted:{color:colors.muted,fontSize:13,marginTop:6,textAlign:'center'},status:{alignSelf:'stretch',backgroundColor:colors.card,borderColor:'#393A39',borderWidth:1,borderRadius:14,padding:16,gap:18},row:{flexDirection:'row',alignItems:'center',gap:12},rowText:{color:colors.text,fontSize:14},pending:{color:colors.muted,fontSize:14},tip:{backgroundColor:colors.card,borderColor:'#393A39',borderWidth:1,borderRadius:12,padding:14,marginTop:22,alignSelf:'stretch'},tipText:{color:colors.text,fontSize:13,textAlign:'center'}});
