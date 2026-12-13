import React, { useEffect, useRef, useState } from 'react';
import { ImageBackground, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { PrimaryButton } from '../components/EuphoriaUI';
import { PendantStem } from '../components/PendantStem';
import { LivePendant } from '../components/LivePendant';
import { storage } from '../services/storage';

const backgrounds = [
  require('../assets/images/bg_onboarding_01.png'),
  require('../assets/images/bg_onboarding_02.png'),
  require('../assets/images/bg_onboarding_03.png'),
];
const pages = [
  { title: 'Light your world\nwith EUPHORIA', description: 'Intelligent, beautiful lighting\nfor every moment at home.', lamp: 'warm' },
  { title: 'Set the mood', description: 'Find the perfect light\nfor every moment.', lamp: 'purple' },
  { title: 'Make it yours', description: 'Personalise your lights\nto suit the way you live.', lamp: 'warm' },
] as const;

export default function OnboardingScreen() {
  const router = useRouter();
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const { height, width } = useWindowDimensions();
  const pager = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const selectedPage = useRef(0);
  const compact = height < 680;
  const size = Math.min(width * .83, height * (compact ? .32 : .39), 340);
  useEffect(() => { pager.current?.scrollTo({ x: selectedPage.current * width, animated: false }); }, [width]);
  const showPage = (index: number) => {
    selectedPage.current = index;
    setPage(index);
    pager.current?.scrollTo({ x: index * width, animated: true });
  };
  const start = async () => {
    if (busy) return;
    setBusy(true);
    try { await storage.setHasSeenOnboarding(true); router.replace('/discovery'); }
    catch { setBusy(false); }
  };
  return <View style={styles.background}>
    <ScrollView ref={pager} style={styles.pager} horizontal pagingEnabled directionalLockEnabled
    disableIntervalMomentum bounces={false} overScrollMode="never" showsHorizontalScrollIndicator={false}
    onMomentumScrollEnd={({ nativeEvent }) => {
      const index = Math.max(0, Math.min(pages.length - 1, Math.round(nativeEvent.contentOffset.x / width)));
      selectedPage.current = index;
      setPage(index);
    }}>
    {pages.map((current, index) => <ImageBackground key={current.title} source={backgrounds[index]} resizeMode="cover" style={[styles.slide, { width }]}
      accessibilityElementsHidden={page !== index} importantForAccessibility={page === index ? 'auto' : 'no-hide-descendants'}>
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.safe}>
        <View style={[styles.content, compact && { paddingVertical: 12 }]}>
          <View style={styles.brand}><Text style={styles.wordmark}>EUPHORIA</Text><Text style={styles.tagline}>SMART LIGHTING</Text></View>
          <View style={styles.hero}>
            <View style={{ width: size, height: size, alignItems: 'center' }}>
              <PendantStem size={size} reach={height} />
              <LivePendant size={size} colour={current.lamp === 'purple' ? '#BC83FF' : '#FFC06C'} brightness={100} power />
            </View>
          </View>
          <View style={[styles.bottom, compact && { gap: 8 }]}>
            <Text style={[styles.title, compact && { fontSize: 29, lineHeight: 34 }]}>{index === 0 ? <>Light your world{'\n'}with <Text style={{fontFamily:'Michroma',fontSize:compact?20:24}}>EUPHORIA</Text></> : current.title}</Text>
            <Text style={styles.description}>{current.description}</Text>
          </View>
        </View>
      </SafeAreaView>
    </ImageBackground>)}
    </ScrollView>
    <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.footer, compact && { paddingBottom: 12, gap: 8 }]}>
      <View style={styles.pagination} accessibilityLabel={`Page ${page + 1} of ${pages.length}`}>
        {pages.map((item, dot) => <Pressable key={item.title} accessibilityRole="button"
          accessibilityLabel={`Show onboarding page ${dot + 1}`} accessibilityState={{ selected: page === dot }}
          onPress={() => showPage(dot)} style={styles.dotTarget}><View style={[styles.dot, page === dot && styles.dotActive]} /></Pressable>)}
      </View>
      <PrimaryButton label="Get started" onPress={() => void start()} disabled={busy} arrow />
    </SafeAreaView>
  </View>;
}
const styles = StyleSheet.create({
  background: { flex: 1, overflow: 'hidden', backgroundColor: '#100b08' }, pager: { flex: 1 }, slide: { flexShrink: 0, overflow: 'hidden' }, footer: { paddingHorizontal: 28, paddingBottom: 28, gap: 16 }, safe: { flex: 1 }, content: { flex: 1, paddingHorizontal: 28, paddingTop: 24, paddingBottom: 8, justifyContent: 'space-between' },
  brand: { zIndex: 1, alignItems: 'center', gap: 7 }, wordmark: { color: '#F3D29D', fontFamily: 'Michroma', fontSize: 25, letterSpacing: 4, textAlign: 'center' }, tagline: { color: '#E8C190', fontSize: 11, letterSpacing: 5 },
  hero: { alignItems: 'center', justifyContent: 'center', flexGrow: 1 }, bottom: { width: '100%', gap: 16 }, title: { color: '#F5D9A7', textAlign: 'center', fontFamily: 'serif', fontSize: 36, lineHeight: 42 }, description: { color: '#F4DDB8', textAlign: 'center', fontFamily: 'serif', fontStyle: 'italic', fontSize: 19, lineHeight: 25 }, pagination: { flexDirection: 'row', justifyContent: 'center' }, dotTarget: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#624631' }, dotActive: { backgroundColor: '#EFC37B' },
});
