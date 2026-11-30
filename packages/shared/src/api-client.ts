/**
 * 웹·모바일 공통 API 클라이언트
 * - 웹: 같은 도메인(/api)으로 요청, httpOnly 쿠키 인증 + CSRF 방지 헤더
 * - 모바일: Authorization: Bearer 토큰, 만료 시 리프레시 토큰으로 자동 갱신
 */
import type { ApiErrorBody } from './types';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
    public guideId?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface ApiClientOptions {
  baseUrl: string;
  /** 'cookie' = 웹, 'bearer' = 모바일 */
  mode: 'cookie' | 'bearer';
  getAccessToken?: () => Promise<string | null> | string | null;
  /** 401 발생 시 토큰 갱신 시도. 성공하면 true */
  refresh?: () => Promise<boolean>;
  onUnauthorized?: () => void;
  fetchImpl?: typeof fetch;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | null | undefined>;
  /** FormData 업로드 */
  form?: FormData;
  /** 응답을 Blob 으로 받기 (파일 다운로드) */
  raw?: boolean;
  signal?: AbortSignal;
}

export function buildQuery(query?: RequestOptions['query']): string {
  if (!query) return '';
  const params = Object.entries(query)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  return params.length ? `?${params.join('&')}` : '';
}

export function createApiClient(opts: ApiClientOptions) {
  const f = opts.fetchImpl ?? fetch;
  let refreshing: Promise<boolean> | null = null;

  async function send(path: string, ro: RequestOptions, retry: boolean): Promise<Response> {
    const headers: Record<string, string> = { 'X-Requested-With': 'jeollo' };
    if (ro.body !== undefined && !ro.form) headers['Content-Type'] = 'application/json';
    if (opts.mode === 'bearer' && opts.getAccessToken) {
      const t = await opts.getAccessToken();
      if (t) headers.Authorization = `Bearer ${t}`;
    }
    const res = await f(`${opts.baseUrl}${path}${buildQuery(ro.query)}`, {
      method: ro.method ?? (ro.body !== undefined || ro.form ? 'POST' : 'GET'),
      headers,
      body: ro.form ?? (ro.body !== undefined ? JSON.stringify(ro.body) : undefined),
      credentials: opts.mode === 'cookie' ? 'include' : 'omit',
      signal: ro.signal,
    });
    if (res.status === 401 && retry && opts.refresh && !path.startsWith('/api/auth/')) {
      refreshing ??= opts.refresh().finally(() => {
        refreshing = null;
      });
      if (await refreshing) return send(path, ro, false);
      opts.onUnauthorized?.();
    } else if (res.status === 401 && !path.startsWith('/api/auth/')) {
      opts.onUnauthorized?.();
    }
    return res;
  }

  async function request<T>(path: string, ro: RequestOptions = {}): Promise<T> {
    let res: Response;
    try {
      res = await send(path, ro, true);
    } catch (e) {
      throw new ApiError(
        0,
        'NETWORK_ERROR',
        '서버에 연결할 수 없습니다. 인터넷 연결을 확인해 주세요.',
        String(e),
      );
    }
    if (!res.ok) {
      let body: ApiErrorBody | null = null;
      try {
        body = (await res.json()) as ApiErrorBody;
      } catch {
        /* 본문 없음 */
      }
      throw new ApiError(
        res.status,
        body?.error?.code ?? 'HTTP_ERROR',
        body?.error?.message ?? `요청이 실패했습니다. (${res.status})`,
        body?.error?.details,
        body?.error?.guideId,
      );
    }
    if (ro.raw) return (await res.blob()) as T;
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  }

  return {
    request,
    get: <T>(path: string, query?: RequestOptions['query']) => request<T>(path, { query }),
    post: <T>(path: string, body?: unknown) =>
      request<T>(path, { method: 'POST', body: body ?? {} }),
    put: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PUT', body }),
    patch: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PATCH', body }),
    del: <T>(path: string, body?: unknown) => request<T>(path, { method: 'DELETE', body }),
    upload: <T>(path: string, form: FormData) => request<T>(path, { method: 'POST', form }),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
