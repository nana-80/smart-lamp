import React, { useState } from 'react';
import { ImageBackground, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { PrimaryButton } from '../components/EuphoriaUI';
import { ProductIllumination } from '../components/ProductIllustration';
import { storage } from '../services/storage';

const pages = [
  { title: 'Light your world\nwith EUPHORIA', description: 'Intelligent, beautiful lighting\nfor every moment at home.', image: require('../assets/images/bg_onboarding_01.png'), lamp: 'warm' },
  { title: 'Set the mood', description: 'Find the perfect light\nfor every moment.', image: require('../assets/images/bg_onboarding_02.png'), lamp: 'purple' },
  { title: 'Make it yours', description: 'Personalise your lights\nto suit the way you live.', image: require('../assets/images/bg_onboarding_03.png'), lamp: 'warm' },
] as const;

export default function OnboardingScreen() {
  const router = useRouter();
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const { height, width } = useWindowDimensions();
  const current = pages[page];
  const start = async () => {
    if (busy) return;
    setBusy(true);
    try { await storage.setHasSeenOnboarding(true); router.replace('/discovery'); }
    catch { setBusy(false); }
  };
  return <ImageBackground source={current.image} resizeMode="cover" imageStyle={styles.backgroundImage} style={styles.background}>
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={[styles.content, { minHeight: Math.max(580, height - 48) }]} keyboardShouldPersistTaps="handled">
        <View style={styles.brand}><Text style={styles.wordmark}>EUPHORIA</Text><Text style={styles.tagline}>SMART LIGHTING</Text></View>
        <View style={styles.hero}><ProductIllumination state={current.lamp} size={Math.min(width * .83, height * .39, 340)} /></View>
        <View style={styles.bottom}>
          <Text style={styles.title}>{current.title}</Text>
          <Text style={styles.description}>{current.description}</Text>
          <View style={styles.pagination} accessibilityLabel={`Page ${page + 1} of 3`}>
            {pages.map((item, index) => <Pressable key={item.title} accessibilityRole="button" accessibilityLabel={`Show onboarding page ${index + 1}`} accessibilityState={{ selected: page === index }} onPress={() => setPage(index)} style={styles.dotTarget}><View style={[styles.dot, page === index && styles.dotActive]} /></Pressable>)}
          </View>
          <PrimaryButton label="Get started" onPress={() => void start()} disabled={busy} arrow />
        </View>
      </ScrollView>
    </SafeAreaView>
  </ImageBackground>;
}
const styles = StyleSheet.create({
  background: { flex: 1, backgroundColor: '#100b08' }, backgroundImage: { width: '100%', height: '100%' }, safe: { flex: 1 }, content: { paddingHorizontal: 28, paddingTop: 24, paddingBottom: 28, justifyContent: 'space-between' },
  brand: { alignItems: 'center', gap: 7 }, wordmark: { color: '#F3D29D', fontSize: 25, letterSpacing: 8, textAlign: 'center' }, tagline: { color: '#E8C190', fontSize: 11, letterSpacing: 5 },
  hero: { alignItems: 'center', justifyContent: 'center', flexGrow: 1 }, bottom: { width: '100%', gap: 16 }, title: { color: '#F5D9A7', textAlign: 'center', fontFamily: 'serif', fontSize: 36, lineHeight: 42 }, description: { color: '#F4DDB8', textAlign: 'center', fontFamily: 'serif', fontStyle: 'italic', fontSize: 19, lineHeight: 25 }, pagination: { flexDirection: 'row', justifyContent: 'center' }, dotTarget: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#624631' }, dotActive: { backgroundColor: '#EFC37B' },
});
