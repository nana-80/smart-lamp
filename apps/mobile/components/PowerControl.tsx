import { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet } from 'react-native';
import { Power } from 'lucide-react-native';
import { colors } from '../theme';
import { LIGHT_FADE_MS } from '../theme/lightMotion';
import { useReducedMotion } from '../hooks/useReducedMotion';

export function PowerControl({power, disabled, onPress, label = 'Power', busy = false}: {
  power: boolean;
  disabled: boolean;
  onPress: () => void;
  label?: string;
  busy?:boolean;
}) {
  const [fade] = useState(() => new Animated.Value(power ? 1 : 0));
  const reduced = useReducedMotion();
  useEffect(() => {
    const animation = Animated.timing(fade, {toValue: power ? 1 : 0, duration: reduced ? 0 : LIGHT_FADE_MS, useNativeDriver: true});
    animation.start();
    return () => animation.stop();
  }, [fade, power, reduced]);

  return <Pressable accessibilityRole="switch" accessibilityLabel={label} aria-checked={power}
    accessibilityState={{checked: power, disabled:disabled || busy,busy}} disabled={disabled || busy} onPress={onPress}
    style={[styles.button, disabled && styles.disabled]}>
    <Animated.View style={[StyleSheet.absoluteFill, styles.fill, {opacity: fade}]}/>
    {busy?<ActivityIndicator color={power?colors.background.start:colors.neon.primary}/>:<>
    <Animated.View style={[styles.symbol, {opacity: fade.interpolate({inputRange: [0, 1], outputRange: [1, 0]})}]}>
      <Power size={21} color="#FFFFFF"/>
    </Animated.View>
    <Animated.View style={[styles.symbol, {opacity: fade}]}>
      <Power size={21} color={colors.background.start}/>
    </Animated.View>
    </>}
  </Pressable>;
}

const styles = StyleSheet.create({
  button: {width: 48, height: 48, borderRadius: 24, backgroundColor: 'transparent', borderWidth: 1, borderColor: '#A99573', alignItems: 'center', justifyContent: 'center'},
  fill: {borderRadius: 24, backgroundColor: colors.neon.primary},
  symbol: {position: 'absolute'},
  disabled: {opacity: 0.45},
});
