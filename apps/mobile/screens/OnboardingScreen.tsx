import React from 'react';
import { Box, Pressable, Text, VStack } from 'native-base';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { ArrowRight } from 'lucide-react-native';
import { ProductIllustration } from '../components/ProductIllustration';
import { colors } from '../theme';
import { storage } from '../services/storage';

export default function OnboardingScreen() {
  const router = useRouter();
  const start = async () => { await storage.setHasSeenOnboarding(true); router.replace('/discovery'); };
  const home = async () => { await storage.setHasSeenOnboarding(true); router.replace('/(tabs)'); };
  return <Box flex={1} bg="#141210" safeAreaTop safeAreaBottom>
    <Box position="absolute" top={0} left={0} right={0} bottom={0}>
      <LinearGradient colors={['#141414', '#2C211B', '#171514']} locations={[0, 0.58, 1]} style={{flex:1}} />
    </Box>
    <VStack flex={1} px={7} alignItems="center" justifyContent="space-between" pt={8} pb={4}>
      <VStack alignItems="center" space={2}>
        <Text color="#F6EBDD" fontSize="2xl" letterSpacing={8}>EUPHORIA</Text>
        <Text color={colors.muted} fontSize="xs" letterSpacing={5}>SMART LIGHTING</Text>
      </VStack>
      <Box flex={1} width="100%" alignItems="center" justifyContent="center">
        <Box position="absolute" size={56} rounded="full" bg="#D69554" opacity={0.12}/>
        <ProductIllustration size={310}/>
      </Box>
      <VStack width="100%" alignItems="center" space={5}>
        <Text color="#F6EBDD" fontSize="4xl" lineHeight="sm" textAlign="center">Light your world{ '\n' }with EUPHORIA</Text>
        <Text color="#D5CBC0" fontSize="md" textAlign="center">Intelligent, beautiful lighting for every moment at home.</Text>
        <Pressable onPress={() => void start()} accessibilityRole="button" minH="14" width="100%" rounded="full" bg={colors.neon.primary} flexDirection="row" alignItems="center" justifyContent="center">
          <Text color="#171512" fontSize="lg" fontWeight="bold">Get started</Text><Box position="absolute" right={5}><ArrowRight size={22} color="#171512"/></Box>
        </Pressable>
        <Pressable onPress={() => void home()} accessibilityRole="button" minH="10" justifyContent="center"><Text color={colors.muted}>Go to my lights</Text></Pressable>
      </VStack>
    </VStack>
  </Box>;
}
