import React, { useEffect, useState } from 'react';
import { Animated, Image, View } from 'react-native';

const states = ['off', 'warm', 'blue', 'purple'] as const;
type LampState = typeof states[number];
const artwork = {
  off: require('../assets/images/pendant_off.png'),
  warm: require('../assets/images/pendant_warm.png'),
  blue: require('../assets/images/pendant_blue.png'),
  purple: require('../assets/images/pendant_purple.png'),
};

// Positions are relative to the 1199 × 1312 off image canvas. The lit PNGs
// contain entire lamps with different framing, so register their shades first.
const registration: Record<LampState, { left: number; top: number; width: number; height: number }> = {
  off: { left: 0, top: 0, width: 1, height: 1 },
  warm: { left: -207.36 / 1199, top: 62.22 / 1312, width: 1312 * 1.226 / 1199, height: 1199 * 1.226 / 1312 },
  blue: { left: -39.68 / 1199, top: 22.8 / 1312, width: 1.068, height: 1.068 },
  purple: { left: -201.2 / 1199, top: 67.4 / 1312, width: 1312 * 1.22 / 1199, height: 1199 * 1.22 / 1312 },
};

/** Approved images stay unchanged; aligned layers fade as the requested state changes. */
export function ProductIllumination({ state = 'off', size = 180 }: { state?: LampState; size?: number }) {
  const [layers] = useState(() => Object.fromEntries(states.map(item => [item, new Animated.Value(item === state ? 1 : 0)])) as Record<LampState, Animated.Value>);
  useEffect(() => {
    const animation = Animated.parallel(states.map(item => Animated.timing(layers[item], {
      toValue: item === state ? 1 : 0,
      duration: 350,
      useNativeDriver: true,
    })));
    animation.start();
    return () => animation.stop();
  }, [layers, state]);

  const width = size * 1199 / 1312;
  return <View style={{ width: size, height: size, alignItems: 'center' }} accessible={false} pointerEvents="none">
    <View style={{ width, height: size }}>
      {states.map(item => {
        const box = registration[item];
        return <Animated.Image key={item} source={artwork[item]} resizeMode="stretch" style={{ position: 'absolute', left: box.left * width, top: box.top * size, width: box.width * width, height: box.height * size, opacity: layers[item] }} />;
      })}
    </View>
  </View>;
}

/** Existing call sites default to the off lamp; the strip retains its approved artwork. */
export function ProductIllustration({ strip = false, size = 180, state = 'off' }: { strip?: boolean; size?: number; state?: LampState }) {
  return strip ? <Image source={require('../assets/images/euphoria-strip.png')} style={{ width: size, height: size }} resizeMode="contain" accessible={false} /> : <ProductIllumination size={size} state={state} />;
}
