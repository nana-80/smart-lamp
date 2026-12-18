import React from 'react';
import { Box, HStack, ScrollView, Text, VStack } from 'native-base';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Slider from '@react-native-community/slider';
import { ArrowLeft, ArrowRight } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { colors } from '../theme';

export const primaryGradient = [colors.neon.primary, colors.neon.primary, colors.neon.primary] as const;
const ink = '#1B0D05';

export function Header({ back = false, onBack }: { back?: boolean; onBack?: () => void }) {
  const router = useRouter();
  return <HStack alignItems="center" minH={12} space={2}>
    {back ? <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={onBack ?? (() => router.canGoBack() ? router.back() : router.replace('/(tabs)'))} style={styles.back}><ArrowLeft size={23} color={colors.text} /></Pressable> : null}
    <Text color={colors.text} fontFamily="Michroma" letterSpacing={2} fontSize="sm">EUPHORIA</Text>
  </HStack>;
}

export function Screen({ children, title, back = false, fixed = false }: { children: React.ReactNode; title: string | null; back?: boolean; fixed?: boolean }) {
  if (fixed) return <SafeAreaView style={styles.screen} edges={['top', 'left', 'right', 'bottom']}>
    <VStack flex={1} px={5} pb={2}>
      <Header back={back} />
      {title !== null ? <Text fontSize="3xl" fontWeight="medium" color={colors.text}>{title}</Text> : null}
      {children}
    </VStack>
  </SafeAreaView>;
  return <SafeAreaView style={styles.screen} edges={['top', 'left', 'right', 'bottom']}><ScrollView showsVerticalScrollIndicator={false} px={6} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 36 }}>
    <VStack space={6} pt={5}><Header back={back} />{title !== null ? <Text fontSize="4xl" fontWeight="medium" color={colors.text}>{title}</Text> : null}{children}</VStack>
  </ScrollView></SafeAreaView>;
}

export function PrimaryButton({ label, onPress, disabled = false, arrow = false, busy = false }: { label: string; onPress: () => void; disabled?: boolean; arrow?: boolean; busy?:boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled:disabled || busy,busy }} disabled={disabled || busy} onPress={onPress} style={({ pressed }) => [styles.button, (pressed || (disabled && !busy)) && styles.dimmed]}>
    <LinearGradient colors={primaryGradient} style={styles.buttonFill}><Text color={ink} fontFamily="serif" fontSize="lg" fontWeight="bold" textAlign="center">{label}</Text>{busy || arrow ? <View style={styles.buttonArrow}>{busy?<ActivityIndicator size="small" color={ink}/>:<ArrowRight size={22} color={ink} />}</View> : null}</LinearGradient>
  </Pressable>;
}

export function SecondaryAction({ label, onPress, disabled = false }: { label: string; onPress: () => void; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={[styles.action, disabled && styles.dimmed]}><Text color={colors.text} textAlign="center">{label}</Text></Pressable>;
}

export function Card({ children }: { children: React.ReactNode }) { return <Box bg={colors.card} rounded="2xl" p={5} borderWidth={1} borderColor="#393A39">{children}</Box>; }

export function SegmentedTabs<T extends string>({ options, value, onChange, label }: { options: readonly T[]; value: T; onChange: (value: T) => void; label: string }) {
  return <View accessibilityRole="tablist" accessibilityLabel={label} style={styles.segments}>{options.map(option => <Pressable key={option} accessibilityRole="tab" accessibilityState={{ selected: option === value }} onPress={() => onChange(option)} style={[styles.segment, option === value && styles.segmentSelected]}><Text color={option === value ? ink : colors.text} textAlign="center">{option}</Text></Pressable>)}</View>;
}

export function BrightnessSlider({ value, onChange, onComplete, label = 'Brightness' }: { value: number; onChange: (value: number) => void; onComplete?: (value: number) => void; label?: string }) {
  return <Slider accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: value, text: `${Math.round(value)} percent` }} minimumValue={0} maximumValue={100} step={1} value={value} onValueChange={onChange} onSlidingComplete={onComplete} minimumTrackTintColor={colors.neon.primary} maximumTrackTintColor="#444444" thumbTintColor={colors.neon.primary} style={styles.slider} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background.start },
  back: { minWidth: 48, minHeight: 48, justifyContent: 'center' },
  button: { minHeight: 56, borderRadius: 999, overflow: 'hidden', elevation: 2 },
  buttonFill: { minHeight: 56, paddingHorizontal: 24, alignItems: 'center', justifyContent: 'center' },
  buttonArrow: { position: 'absolute', right: 20 },
  dimmed: { opacity: 0.5 },
  action: { minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  segments: { flexDirection: 'row', borderRadius: 999, backgroundColor: colors.card, padding: 4 },
  segment: { flex: 1, minHeight: 48, justifyContent: 'center', borderRadius: 999, paddingHorizontal: 8 },
  segmentSelected: { backgroundColor: colors.neon.primary },
  slider: { width: '100%', height: 48 },
});
