import React, { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { colors } from '../theme';
import { useReducedMotion } from '../hooks/useReducedMotion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function SelectionIndicator({ selected }: { selected: boolean }) {
  return <View style={[styles.indicator, selected && styles.indicatorSelected]}>{selected ? <Check size={16} color="#1B0D05" strokeWidth={3}/> : null}</View>;
}

export function SelectableCard({ selected, disabled = false, label, onPress, children, multiple = false, style }: { selected: boolean; disabled?: boolean; label: string; onPress: () => void; children: React.ReactNode; multiple?: boolean; style?: object }) {
  const reduced = useReducedMotion();
  const [opacity] = useState(() => new Animated.Value(disabled ? 0.45 : 1));
  useEffect(() => {
    const animation = Animated.timing(opacity,{toValue:disabled ? 0.45 : 1,duration:reduced ? 0 : 220,useNativeDriver:true});
    animation.start();
    return () => animation.stop();
  },[disabled,opacity,reduced]);
  return <AnimatedPressable accessibilityRole={multiple ? 'checkbox' : 'radio'} accessibilityLabel={label} aria-checked={selected} accessibilityState={{ checked: selected, disabled }} disabled={disabled} onPress={onPress} style={[styles.card, selected && styles.selected, style, {opacity}]}>{children}</AnimatedPressable>;
}
const styles = StyleSheet.create({card:{backgroundColor:colors.card,borderWidth:1,borderColor:'#393A39',borderRadius:18,overflow:'hidden',minHeight:48},selected:{borderWidth:2,borderColor:colors.neon.primary},indicator:{width:24,height:24,borderRadius:12,borderWidth:1,borderColor:'#625E57',alignItems:'center',justifyContent:'center'},indicatorSelected:{backgroundColor:colors.neon.primary,borderColor:colors.neon.primary}});
