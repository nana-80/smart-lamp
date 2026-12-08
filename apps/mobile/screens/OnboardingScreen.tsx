import React from 'react';
import { Box, Text, VStack } from 'native-base';
import { useRouter } from 'expo-router';
import { ProductIllustration } from '../components/ProductIllustration';
import { PrimaryButton, Screen } from '../components/EuphoriaUI';
import { colors } from '../theme';
import { storage } from '../services/storage';

export default function OnboardingScreen() {
  const router = useRouter();
  const start = async () => { await storage.setHasSeenOnboarding(true); router.replace('/discovery'); };
  return <Screen title="Make light your own">
    <Box alignItems="center" py={2}><ProductIllustration size={240} /></Box>
    <VStack space={3}><Text color={colors.text} fontSize="xl">Light the way you feel.</Text>
      <Text color={colors.muted} fontSize="md">Create a little more atmosphere, one light at a time.</Text></VStack>
    <PrimaryButton label="Get started" onPress={start} />
    <PrimaryButton label="Go to my lights" onPress={async () => { await storage.setHasSeenOnboarding(true); router.replace('/(tabs)'); }} />
  </Screen>;
}

