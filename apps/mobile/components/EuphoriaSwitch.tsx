import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet } from 'react-native';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { colors } from '../theme';

export function EuphoriaSwitch({value,onValueChange,disabled=false,label}: {
  value:boolean; onValueChange:(value:boolean)=>void; disabled?:boolean; label:string;
}) {
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(value ? 1 : 0));
  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue:value ? 1 : 0, duration:reduced ? 0 : 240, useNativeDriver:false,
    });
    animation.start();
    return () => animation.stop();
  },[progress,reduced,value]);
  return <Pressable accessibilityRole="switch" accessibilityLabel={label} aria-checked={value}
    accessibilityState={{checked:value,disabled}} disabled={disabled} onPress={()=>onValueChange(!value)}
    style={[styles.target,disabled && styles.disabled]}>
    <Animated.View style={[styles.track,{backgroundColor:progress.interpolate({
      inputRange:[0,1],outputRange:['#424244',colors.neon.primary],
    })}]}>
      <Animated.View style={[styles.thumb,{transform:[{translateX:progress.interpolate({
        inputRange:[0,1],outputRange:[0,20],
      })}]}]}/>
    </Animated.View>
  </Pressable>;
}

const styles=StyleSheet.create({
  target:{width:52,height:48,justifyContent:'center',alignItems:'center'},
  track:{width:48,height:28,borderRadius:14,padding:3},
  thumb:{width:22,height:22,borderRadius:11,backgroundColor:'#FCF7EF'},
  disabled:{opacity:0.45},
});
