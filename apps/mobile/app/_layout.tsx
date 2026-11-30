import { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider, useAuth } from '../src/lib/auth';
import { startAutoFlush, flushQueue } from '../src/lib/offline';
import { startCaptureSync } from '../src/lib/capture';
import { Loading } from '../src/components/ui';
import { t } from '../src/theme';

function Gate() {
  const { user, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  useEffect(() => {
    if (loading) return;
    const inAuth = segments[0] === 'login' || segments[0] === 'signup';
    if (!user && !inAuth) router.replace('/login');
    if (user && inAuth) router.replace('/');
    if (user) {
      startAutoFlush();
      void flushQueue();
      startCaptureSync();
    }
  }, [user, loading, segments, router]);
  if (loading) return <Loading />;
  return (
    <Stack
      screenOptions={{
        headerTintColor: t.text,
        headerTitleStyle: { fontWeight: '800' },
        contentStyle: { backgroundColor: t.bg },
        headerBackTitle: '뒤로',
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="login" options={{ headerShown: false }} />
      <Stack.Screen name="signup" options={{ title: '회원가입' }} />
      <Stack.Screen name="tx/[id]" options={{ title: '거래', presentation: 'modal' }} />
      <Stack.Screen name="paste" options={{ title: '문자 붙여넣기' }} />
      <Stack.Screen name="settings/connections" options={{ title: '은행 및 카드 연동' }} />
      <Stack.Screen name="settings/capture" options={{ title: '문자·알림 연동' }} />
      <Stack.Screen name="settings/excel" options={{ title: '엑셀 연동' }} />
      <Stack.Screen name="settings/troubleshooting" options={{ title: '연동 문제 해결 센터' }} />
      <Stack.Screen name="settings/categories" options={{ title: '카테고리 관리' }} />
      <Stack.Screen name="settings/notifications" options={{ title: '알림 설정' }} />
      <Stack.Screen name="settings/backup" options={{ title: '데이터 백업·복원' }} />
      <Stack.Screen name="settings/security" options={{ title: '보안 설정' }} />
      <Stack.Screen name="settings/support" options={{ title: '고객지원' }} />
      <Stack.Screen name="assets" options={{ title: '자산·부채' }} />
      <Stack.Screen name="recurring" options={{ title: '정기지출·구독' }} />
      <Stack.Screen name="notifications" options={{ title: '알림' }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="dark" />
      <Gate />
    </AuthProvider>
  );
}
