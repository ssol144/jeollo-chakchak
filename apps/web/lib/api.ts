'use client';
import { ApiError, createApiClient } from '@jeollo/shared';

/**
 * 웹 API 클라이언트 - 같은 도메인 /api 로 요청 (Next.js 가 API 서버로 프록시)
 * 인증은 httpOnly 쿠키, 액세스 토큰 만료 시 /api/auth/refresh 로 자동 갱신
 */
export const api = createApiClient({
  baseUrl: '',
  mode: 'cookie',
  refresh: async () => {
    const r = await fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-Requested-With': 'jeollo' },
    });
    return r.ok;
  },
  onUnauthorized: () => {
    if (
      typeof window !== 'undefined' &&
      !['/login', '/signup', '/reset-password'].includes(window.location.pathname)
    ) {
      window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
    }
  },
});

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  if (e instanceof Error) return e.message;
  return '알 수 없는 오류가 발생했습니다.';
}

export { ApiError };
