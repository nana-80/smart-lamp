import { Tabs } from 'expo-router';
import { CalendarClock, Home, Layers, Settings } from 'lucide-react-native';
import { colors } from '../../theme';

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: colors.background.end,
          borderTopColor: 'rgba(220,195,154,0.14)',
          borderTopWidth: 1,
          height: 70,
          paddingBottom: 10,
          paddingTop: 10,
        },
        tabBarActiveTintColor: colors.neon.primary,
        tabBarInactiveTintColor: 'gray',
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ size, color }) => <Home size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="scenes"
        options={{
          title: 'Scenes',
          tabBarIcon: ({ size, color }) => <Layers size={size} color={color} />,
        }}
      />
      <Tabs.Screen name="schedules" options={{ title: 'Schedules', tabBarIcon: ({ size, color }) => <CalendarClock size={size} color={color}/> }} />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ size, color }) => <Settings size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}
