import React from 'react';
import { Box, HStack, Pressable, ScrollView, Text, VStack } from 'native-base';
import { ArrowLeft } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { colors } from '../theme';

export function Screen({ children, title, back = false }: { children: React.ReactNode; title: string; back?: boolean }) {
  const router = useRouter();
  return <Box flex={1} bg={colors.background.start} safeAreaTop><ScrollView px={6} contentContainerStyle={{ paddingBottom: 36 }}>
    <VStack space={6} pt={5}><HStack alignItems="center" space={4} minH={12}>{back ? <Pressable onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)')} accessibilityRole="button" accessibilityLabel="Go back" minW={12} minH={12} justifyContent="center"><ArrowLeft size={23} color={colors.text} /></Pressable> : null}<Text color={colors.text} letterSpacing={4} fontSize="sm">EUPHORIA</Text></HStack>
      <Text fontSize="4xl" fontWeight="medium" color={colors.text}>{title}</Text>{children}</VStack></ScrollView></Box>;
}
export function PrimaryButton({ label, onPress, disabled = false }: { label: string; onPress: () => void; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} isDisabled={disabled} onPress={onPress} minH={12} px={6} rounded="full" bg={disabled ? '#41403D' : colors.neon.primary} alignItems="center" justifyContent="center"><Text color={disabled ? colors.muted : colors.background.start} fontWeight="bold">{label}</Text></Pressable>;
}
export function Card({ children }: { children: React.ReactNode }) { return <Box bg={colors.card} rounded="2xl" p={5} borderWidth={1} borderColor="#393A39">{children}</Box>; }
