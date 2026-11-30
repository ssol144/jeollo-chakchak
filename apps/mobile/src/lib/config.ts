import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * API 서버 주소 결정 순서
 * 1) EXPO_PUBLIC_API_URL (apps/mobile/.env)
 * 2) 개발 중이면 Metro 서버가 실행 중인 PC 의 IP + :4000 (실제 휴대폰에서도 동작)
 * 3) Android 에뮬레이터 기본값 10.0.2.2:4000, 그 외 localhost:4000
 */
function resolveApiUrl(): string {
  const env = process.env.EXPO_PUBLIC_API_URL;
  if (env && !(env.includes('localhost') && Platform.OS !== 'web')) return env.replace(/\/$/, '');
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (host) return `http://${host}:4000`;
  if (Platform.OS === 'android') return 'http://10.0.2.2:4000';
  return 'http://localhost:4000';
}

export const API_URL = resolveApiUrl();
