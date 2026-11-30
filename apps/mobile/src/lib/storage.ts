import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

/** 토큰은 기기 보안 저장소(Android Keystore / iOS Keychain)에 저장. 웹 미리보기에서는 세션 메모리만 사용 */
const memory = new Map<string, string>();

export const secure = {
  async get(key: string) {
    if (Platform.OS === 'web') return memory.get(key) ?? null;
    return SecureStore.getItemAsync(key);
  },
  async set(key: string, value: string) {
    if (Platform.OS === 'web') return void memory.set(key, value);
    await SecureStore.setItemAsync(key, value);
  },
  async del(key: string) {
    if (Platform.OS === 'web') return void memory.delete(key);
    await SecureStore.deleteItemAsync(key);
  },
};

/** 민감하지 않은 일반 데이터(오프라인 대기열 등) */
export const plain = {
  async getJSON<T>(key: string, fallback: T): Promise<T> {
    try {
      const v = await AsyncStorage.getItem(key);
      return v ? (JSON.parse(v) as T) : fallback;
    } catch {
      return fallback;
    }
  },
  setJSON: (key: string, value: unknown) => AsyncStorage.setItem(key, JSON.stringify(value)),
};
