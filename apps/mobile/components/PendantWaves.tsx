import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import { LivePendant } from './LivePendant';
import { ProductIllustration } from './ProductIllustration';
import { WaveRings } from './WaveRings';

export function PendantWaves({strip = false}: {strip?: boolean}) {
  const [glow] = useState(() => new Animated.Value(0));
  const [reduce, setReduce] = useState(false);
  useEffect(() => { let alive = true; void AccessibilityInfo.isReduceMotionEnabled().then(v => {if (alive) setReduce(v);}); const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce); return () => {alive = false; sub.remove();}; }, []);
  useEffect(() => {
    if (reduce) { glow.setValue(0.7); return; }
    const b = Animated.loop(Animated.sequence([Animated.timing(glow,{toValue:1,duration:1200,easing:Easing.inOut(Easing.sin),useNativeDriver:true}),Animated.timing(glow,{toValue:0,duration:1200,easing:Easing.inOut(Easing.sin),useNativeDriver:true})]));
    b.start(); return () => { b.stop(); };
  }, [glow,reduce]);
  return <View style={styles.hero} accessible={false}>
    <WaveRings/>
    {strip ? <Animated.View style={{opacity:glow.interpolate({inputRange:[0,1],outputRange:[0.7,1]})}}>
      <ProductIllustration strip size={180}/>
    </Animated.View> : <View style={styles.pendant}><LivePendant size={180} colour="#FFC06C" brightness={100} power glowOpacity={glow.interpolate({inputRange:[0,1],outputRange:[0.3,1]})}/></View>}
  </View>;
}
const styles=StyleSheet.create({hero:{width:260,height:250,alignItems:'center',justifyContent:'center'},wave:{position:'absolute',width:210,height:210,borderRadius:105,borderColor:'#B39A77',borderWidth:1},pendant:{width:180,height:180,alignItems:'center',justifyContent:'center',transform:[{translateY:-35}]}});

