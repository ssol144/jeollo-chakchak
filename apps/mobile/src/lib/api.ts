import { ApiError, createApiClient, type AuthResponse } from '@jeollo/shared';
import { Platform } from 'react-native';
import { API_URL } from './config';
import { secure } from './storage';

const AT = 'jc_access';
const RT = 'jc_refresh';
let onLogout: (() => void) | null = null;
export const setLogoutHandler = (fn: () => void) => (onLogout = fn);

export async function saveTokens(r: AuthResponse) {
  if (r.accessToken) await secure.set(AT, r.accessToken);
  if (r.refreshToken) await secure.set(RT, r.refreshToken);
}

export async function clearTokens() {
  await secure.del(AT);
  await secure.del(RT);
}

export const platform = Platform.OS === 'ios' ? 'ios' : 'android';

/** 모바일 API 클라이언트 - Bearer 토큰, 만료 시 리프레시 토큰으로 자동 갱신 */
export const api = createApiClient({
  baseUrl: API_URL,
  mode: 'bearer',
  getAccessToken: () => secure.get(AT),
  refresh: async () => {
    const refreshToken = await secure.get(RT);
    if (!refreshToken) return false;
    try {
      const res = await fetch(`${API_URL}/api/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) return false;
      await saveTokens((await res.json()) as AuthResponse);
      return true;
    } catch {
      return false;
    }
  },
  onUnauthorized: () => {
    void clearTokens();
    onLogout?.();
  },
});

export async function logoutRemote() {
  const refreshToken = await secure.get(RT);
  await api.post('/api/auth/logout', { refreshToken }).catch(() => undefined);
  await clearTokens();
}

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  if (e instanceof Error) return e.message;
  return '알 수 없는 오류가 발생했습니다.';
}

export { ApiError };
export const hasToken = async () => Boolean(await secure.get(AT));
