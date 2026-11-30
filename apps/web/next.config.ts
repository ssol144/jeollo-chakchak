import type { NextConfig } from 'next';
import { config as loadEnv } from 'dotenv';
import { resolve } from 'node:path';

// 모노레포 루트 .env 사용 (API_BASE_URL 등)
loadEnv({ path: resolve(__dirname, '../../.env'), quiet: true } as any);

const apiBase = (process.env.API_BASE_URL || 'http://localhost:4000').replace(/\/$/, '');
const isProd = process.env.NODE_ENV === 'production';

const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  ...(isProd
    ? [
        { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
        {
          key: 'Content-Security-Policy',
          value:
            "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
        },
      ]
    : []),
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // 린트는 루트 ESLint(npm run lint)로 일괄 실행
  eslint: { ignoreDuringBuilds: true },
  poweredByHeader: false,
  transpilePackages: ['@jeollo/shared', '@jeollo/ui'],
  // 웹은 같은 도메인의 /api 로 요청 → API 서버로 전달 (쿠키 인증을 같은 출처로 유지, CORS 불필요)
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiBase}/api/:path*` }];
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
