import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { PendantStem } from '../components/PendantStem';
import { storage } from '../services/storage';

const pendant = require('../assets/images/pendant_off.png');
const letters = 'EUPHORIA'.split('');
export default function SplashScreen() {
  const router = useRouter();
  const { preview } = useLocalSearchParams<{ preview?: string }>();
  const holdPreview = __DEV__ && preview === 'splash';
  const { width, height } = useWindowDimensions();
  const [drop] = useState(() => new Animated.Value(-Math.min(height * .45, 350)));
  const [reveal] = useState(() => letters.map(() => new Animated.Value(0)));
  const [motto] = useState(() => new Animated.Value(0));
  const [bulb] = useState(() => new Animated.Value(0));
  const navigated = useRef(false);
  useEffect(() => {
    let active = true;
    let sequence: Animated.CompositeAnimation | undefined;
    const go = async () => {
      if (holdPreview || navigated.current) return;
      navigated.current = true;
      const seen = await storage.getHasSeenOnboarding().catch(() => false);
      if (active) router.replace(seen ? '/(tabs)' : '/onboarding');
    };
    const start = async () => {
      const reduced = await AccessibilityInfo.isReduceMotionEnabled().catch(() => false);
      if (!active) return;
      if (reduced) { drop.setValue(0); bulb.setValue(1); reveal.forEach(value => value.setValue(1)); motto.setValue(1); void go(); return; }
      sequence = Animated.sequence([
        Animated.timing(drop, { toValue: 0, duration: 1100, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.sequence([
          Animated.timing(bulb, { toValue: .52, duration: 240, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          Animated.timing(bulb, { toValue: .38, duration: 105, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          Animated.timing(bulb, { toValue: .88, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
          Animated.timing(bulb, { toValue: .81, duration: 130, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          Animated.timing(bulb, { toValue: 1, duration: 360, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ]),
        Animated.stagger(90, reveal.map(value => Animated.timing(value, { toValue: 1, duration: 350, useNativeDriver: true }))),
        Animated.timing(motto, { toValue: 1, duration: 450, useNativeDriver: true }),
        Animated.delay(500),
      ]);
      sequence.start(({ finished }) => { if (finished) void go(); });
    };
    void start();
    return () => { active = false; sequence?.stop(); };
  }, [bulb, drop, holdPreview, motto, reveal, router]);
  const size = Math.min(width * .75, height * .39, 320);
  const imageWidth = size * 1199 / 1312;
  return <View style={styles.screen}>
    <Animated.View style={{ width: imageWidth, height: size, transform: [{ translateY: drop }] }}>
      <PendantStem size={size} reach={height} />
      <Animated.Image source={pendant} resizeMode="stretch" style={{ width: imageWidth, height: size }} />
      <Animated.Image source={require('../assets/images/pendant_bulb.png')} resizeMode="stretch" style={{ position: 'absolute', left: imageWidth * .004, top: size * .04, width: imageWidth * 1190 / 1199, height: size * 1322 / 1312, opacity: bulb }} />
    </Animated.View>
    <View accessibilityLabel="Euphoria" style={styles.letters}>{letters.map((letter, index) => <Animated.Text key={index} style={[styles.letter, { opacity: reveal[index] }]}>{letter}</Animated.Text>)}</View>
    <Animated.View style={{ opacity: motto }}><Text style={styles.motto}>Light the way you feel.</Text></Animated.View>
  </View>;
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#141516', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', gap: 22 },
  letters: { flexDirection: 'row', justifyContent: 'center' }, letter: { color: '#E6D8C2', fontFamily: 'Michroma', fontSize: 23, letterSpacing: 3 }, motto: { color: '#A6A6A6', fontSize: 14 },
});
