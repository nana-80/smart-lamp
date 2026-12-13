import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Defs, RadialGradient, Stop } from 'react-native-svg';
import { colors } from '../theme';
import { WaveRings } from './WaveRings';

export function WifiSearching({verifyingLight = false}: {verifyingLight?: boolean}) {
  const [pulse] = useState(() => new Animated.Value(0));
  const [reducedMotion, setReducedMotion] = useState(false);
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted) setReducedMotion(value); });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducedMotion);
    return () => { mounted = false; subscription.remove(); };
  }, []);
  useEffect(() => {
    if (reducedMotion) { pulse.setValue(1); return; }
    pulse.setValue(0);
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 2000, easing: Easing.linear, useNativeDriver: true, isInteraction: false }),
      Animated.timing(pulse, { toValue: 0, duration: 0, useNativeDriver: true, isInteraction: false }),
    ]));
    animation.start();
    return () => animation.stop();
  }, [pulse, reducedMotion]);
  const opacity = (start: number, end: number) => pulse.interpolate({ inputRange: [0, start, end, 1], outputRange: [0.25, 0.25, 1, 1] });
  return <View accessibilityRole="progressbar" accessibilityLabel={verifyingLight ? 'Verifying your light' : 'Searching for Wi-Fi networks'} style={styles.container}>
    
    <View style={styles.icon}>
      <WaveRings size={138}/>
      <Animated.View style={[styles.glow, { opacity: pulse.interpolate({inputRange:[0,0.5,1],outputRange:[0.12,0.25,0.12]}) }]}><Svg width="100%" height="100%" viewBox="0 0 200 200"><Defs><RadialGradient id="wifiGlow"><Stop offset="0" stopColor="#E5B873" stopOpacity="0.25"/><Stop offset="1" stopColor="#E5B873" stopOpacity="0"/></RadialGradient></Defs><Circle cx="100" cy="100" r="100" fill="url(#wifiGlow)"/></Svg></Animated.View>
      <Animated.View style={[styles.arc, {opacity:opacity(0.05, 0.35)}]}><Svg width={72} height={60} viewBox="0 0 180 150"><Circle cx="90" cy="126" r="8" fill="#D8C5A6"/></Svg></Animated.View>
      <Animated.View style={[styles.arc, {opacity:opacity(0.2, 0.5)}]}><Svg width={72} height={60} viewBox="0 0 180 150"><Path d="M58 100 Q90 68 122 100" fill="none" stroke="#D8C5A6" strokeWidth="9" strokeLinecap="round"/></Svg></Animated.View>
      <Animated.View style={[styles.arc, {opacity:opacity(0.35, 0.7)}]}><Svg width={72} height={60} viewBox="0 0 180 150"><Path d="M34 77 Q90 21 146 77" fill="none" stroke="#D8C5A6" strokeWidth="9" strokeLinecap="round"/></Svg></Animated.View>
      <Animated.View style={[styles.arc, {opacity:opacity(0.5, 0.85)}]}><Svg width={72} height={60} viewBox="0 0 180 150"><Path d="M12 54 Q90 -24 168 54" fill="none" stroke="#D8C5A6" strokeWidth="9" strokeLinecap="round"/></Svg></Animated.View>
    </View>
    <Text style={styles.title}>{verifyingLight ? 'Verifying your light…' : 'Searching for Wi-Fi…'}</Text>
    <Text style={styles.muted}>{verifyingLight ? 'Opening a secure Bluetooth connection' : 'Finding networks near your light'}</Text>
    
  </View>;
}
const styles = StyleSheet.create({
  container:{alignItems:'center'}, subtitle:{alignSelf:'flex-start',color:colors.muted,fontSize:14},
  icon:{height:180,width:180,alignItems:'center',justifyContent:'center'},
  glow:{position:'absolute',width:180,height:180},
  arc:{position:'absolute'}, title:{color:colors.text,fontSize:19,fontWeight:'600',textAlign:'center'},
  muted:{color:colors.muted,fontSize:13,marginTop:6,textAlign:'center'},
  tip:{backgroundColor:colors.card,borderColor:'#393A39',borderWidth:1,borderRadius:12,paddingVertical:14,paddingHorizontal:16,marginTop:22,alignSelf:'stretch'},
  tipText:{color:colors.text,fontSize:13,textAlign:'center'},
});


