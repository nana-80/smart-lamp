import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { colors } from '../theme';

export function SelectionIndicator({ selected }: { selected: boolean }) {
  return <View style={[styles.indicator, selected && styles.indicatorSelected]}>{selected ? <Check size={16} color="#1B0D05" strokeWidth={3}/> : null}</View>;
}

export function SelectableCard({ selected, disabled = false, label, onPress, children, multiple = false, style }: { selected: boolean; disabled?: boolean; label: string; onPress: () => void; children: React.ReactNode; multiple?: boolean; style?: object }) {
  return <Pressable accessibilityRole={multiple ? 'checkbox' : 'radio'} accessibilityLabel={label} accessibilityState={{ checked: selected, disabled }} disabled={disabled} onPress={onPress} style={[styles.card, selected && styles.selected, disabled && styles.disabled, style]}>{children}</Pressable>;
}
const styles = StyleSheet.create({card:{backgroundColor:colors.card,borderWidth:1,borderColor:'#393A39',borderRadius:18,overflow:'hidden',minHeight:48},selected:{borderWidth:2,borderColor:colors.neon.primary},disabled:{opacity:0.45},indicator:{width:24,height:24,borderRadius:12,borderWidth:1,borderColor:'#625E57',alignItems:'center',justifyContent:'center'},indicatorSelected:{backgroundColor:colors.neon.primary,borderColor:colors.neon.primary}});
