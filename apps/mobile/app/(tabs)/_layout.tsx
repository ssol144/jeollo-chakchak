import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { t } from '../../src/theme';

const ICON: Record<string, keyof typeof Ionicons.glyphMap> = {
  index: 'home',
  transactions: 'list',
  stats: 'pie-chart',
  budget: 'disc',
  settings: 'settings',
};

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={({ route }) => ({
        tabBarActiveTintColor: t.brand,
        tabBarInactiveTintColor: '#B0B8C1',
        tabBarLabelStyle: { fontWeight: '700', fontSize: 11 },
        headerTitleStyle: { fontWeight: '800' },
        tabBarIcon: ({ color, size }) => (
          <Ionicons name={ICON[route.name] ?? 'ellipse'} color={color as string} size={size} />
        ),
      })}
    >
      <Tabs.Screen name="index" options={{ title: '홈', headerTitle: '절로착착' }} />
      <Tabs.Screen name="transactions" options={{ title: '내역' }} />
      <Tabs.Screen name="stats" options={{ title: '통계' }} />
      <Tabs.Screen name="budget" options={{ title: '예산' }} />
      <Tabs.Screen name="settings" options={{ title: '설정' }} />
    </Tabs>
  );
}
