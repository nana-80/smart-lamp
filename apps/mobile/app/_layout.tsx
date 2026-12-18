import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { NativeBaseProvider } from 'native-base';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useFrameworkReady } from '@/hooks/useFrameworkReady';
import { theme } from '../theme';
import { DevicesProvider } from '../context/DevicesContext';
import { RegistryProvider } from '../context/RegistryContext';
import { RoomsProvider } from '../context/RoomsContext';
import { LocalRoomsProvider } from '../context/LocalRoomsContext';
import { FeedbackProvider } from '../context/FeedbackContext';
import { SchedulesProvider } from '../context/SchedulesContext';

export default function RootLayout() {
  useFrameworkReady();
  const [fontsLoaded, fontError] = useFonts({ Michroma: require('../assets/fonts/Michroma-Regular.ttf') });
  if (!fontsLoaded && !fontError) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <NativeBaseProvider theme={theme}>
        <FeedbackProvider>
        <RegistryProvider>
        <LocalRoomsProvider>
        <DevicesProvider>
          <RoomsProvider>
            <SchedulesProvider>
              <Stack screenOptions={{ headerShown: false }}>
                <Stack.Screen name="index" />
                <Stack.Screen name="onboarding" />
                <Stack.Screen name="discovery" />
                <Stack.Screen name="(tabs)" />
                <Stack.Screen name="device/[id]" />
                <Stack.Screen name="effects/[id]" />
                <Stack.Screen name="device-settings/[id]" />
                <Stack.Screen name="settings-lights/[kind]" />
                <Stack.Screen name="lamps" />
                <Stack.Screen name="room/[name]" />
                <Stack.Screen name="rooms-setup" />
                <Stack.Screen name="room-control" />
                <Stack.Screen name="+not-found" />
              </Stack>
              <StatusBar style="light" />
            </SchedulesProvider>
          </RoomsProvider>
        </DevicesProvider>
        </LocalRoomsProvider>
        </RegistryProvider>
        </FeedbackProvider>
      </NativeBaseProvider>
    </GestureHandlerRootView>
  );
}

