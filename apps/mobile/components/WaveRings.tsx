import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';

/** Two staggered outward waves; they run until the parent unmounts. */
export function WaveRings({size = 210}:{size?:number}) {
  const [first] = useState(() => new Animated.Value(0));
  const [second] = useState(() => new Animated.Value(0));
  const [reducedMotion, setReducedMotion] = useState(false);
  useEffect(() => { let mounted=true; void AccessibilityInfo.isReduceMotionEnabled().then(v=>{if(mounted)setReducedMotion(v);}); const sub=AccessibilityInfo.addEventListener('reduceMotionChanged',setReducedMotion); return()=>{mounted=false;sub.remove();}; }, []);
  useEffect(() => {
    if (reducedMotion) { first.setValue(0.45); second.setValue(0.75); return; }
    first.setValue(0); second.setValue(0);
    const cycle=(value:Animated.Value)=>Animated.loop(Animated.sequence([
      Animated.timing(value,{toValue:1,duration:2600,easing:Easing.linear,useNativeDriver:true,isInteraction:false}),
      Animated.timing(value,{toValue:0,duration:0,useNativeDriver:true,isInteraction:false}),
    ]));
    const a=cycle(first);
    const b=Animated.sequence([Animated.delay(1300),cycle(second)]);
    a.start(); b.start(); return()=>{a.stop();b.stop();};
  },[first,second,reducedMotion]);
  return <View pointerEvents="none" accessible={false} style={[styles.container,{width:size,height:size}]}>
    {[first,second].map((value,index)=><Animated.View key={index} style={[styles.ring,{width:size,height:size,borderRadius:size/2,opacity:value.interpolate({inputRange:[0,0.12,0.8,1],outputRange:[0,0.48,0.2,0]}),transform:[{scale:value.interpolate({inputRange:[0,1],outputRange:[0.4,1.2]})}]}]}/>)}
  </View>;
}
const styles=StyleSheet.create({container:{position:'absolute',alignItems:'center',justifyContent:'center'},ring:{position:'absolute',borderWidth:1,borderColor:'#B39A77'}});
