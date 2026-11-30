/**
 * 서버 환경변수 로더
 * - 필수(REQUIRED): 없으면 서버가 시작되지 않음 → DATABASE_URL
 * - 운영 필수(PROD_REQUIRED): 개발 모드에서는 임시값 + 경고, 운영(NODE_ENV=production)에서는 필수
 *   → AUTH_SECRET, ENCRYPTION_KEY
 * - 선택(OPTIONAL): 없으면 해당 기능이 Mock/콘솔 모드로 동작 → BANK_API_*, SMTP_URL 등
 */
import { z } from 'zod';
import { createHash } from 'node:crypto';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL 이 필요합니다. .env 파일을 확인하세요.'),
  AUTH_SECRET: z.string().optional(),
  ENCRYPTION_KEY: z.string().optional(),
  APP_URL: z.string().url().default('http://localhost:3000'),
  API_BASE_URL: z.string().url().default('http://localhost:4000'),
  API_PORT: z.coerce.number().int().default(4000),
  BANK_API_KEY: z.string().optional(),
  BANK_API_SECRET: z.string().optional(),
  BANK_API_BASE_URL: z.string().url().default('https://testapi.openbanking.or.kr'),
  BANK_API_REDIRECT_URI: z.string().optional(),
  BANK_API_ORG_CODE: z.string().optional(),
  SMTP_URL: z.string().optional(),
  MAIL_FROM: z.string().default('절로착착 <no-reply@example.com>'),
  CORS_ORIGINS: z.string().optional(),
  UPLOAD_DIR: z.string().optional(),
});

export interface ServerEnv {
  nodeEnv: 'development' | 'test' | 'production';
  isProd: boolean;
  databaseUrl: string;
  authSecret: string;
  /** 32바이트 키 */
  encryptionKey: Buffer;
  appUrl: string;
  apiBaseUrl: string;
  apiPort: number;
  bank: {
    mode: 'MOCK' | 'LIVE';
    apiKey?: string;
    apiSecret?: string;
    baseUrl: string;
    redirectUri?: string;
    orgCode?: string;
  };
  mail: { mode: 'CONSOLE' | 'SMTP'; smtpUrl?: string; from: string };
  corsOrigins: string[];
  uploadDir?: string;
  warnings: string[];
}

const empty = (v?: string) => (v && v.trim() ? v.trim() : undefined);

export function loadServerEnv(raw: NodeJS.ProcessEnv = process.env): ServerEnv {
  const parsed = schema.safeParse(
    Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, v === '' ? undefined : v])),
  );
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `- ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(
      `환경변수 설정 오류:\n${msg}\n\n.env.example 을 참고해 .env 를 작성하세요. (npm run setup)`,
    );
  }
  const e = parsed.data;
  const isProd = e.NODE_ENV === 'production';
  const warnings: string[] = [];

  let authSecret = empty(e.AUTH_SECRET);
  if (!authSecret || authSecret.length < 32) {
    if (isProd) throw new Error('운영 환경에서는 32자 이상의 AUTH_SECRET 이 반드시 필요합니다.');
    // 개발용: DATABASE_URL 에서 파생한 고정 키 (재시작해도 로그인 유지). 운영에서는 절대 사용 금지.
    authSecret = createHash('sha256').update(`dev-only-auth:${e.DATABASE_URL}`).digest('base64url');
    warnings.push('AUTH_SECRET 이 없어 개발용 임시 키를 사용합니다. (운영 배포 전 반드시 설정)');
  }

  let encryptionKey: Buffer;
  const rawKey = empty(e.ENCRYPTION_KEY);
  if (rawKey) {
    encryptionKey = Buffer.from(rawKey, 'base64');
    if (encryptionKey.length !== 32) {
      throw new Error(
        'ENCRYPTION_KEY 는 32바이트를 base64 로 인코딩한 값이어야 합니다. (.env.example 의 생성 명령 참고)',
      );
    }
  } else {
    if (isProd) throw new Error('운영 환경에서는 ENCRYPTION_KEY 가 반드시 필요합니다.');
    encryptionKey = createHash('sha256').update(`dev-only-enc:${e.DATABASE_URL}`).digest();
    warnings.push('ENCRYPTION_KEY 가 없어 개발용 임시 키를 사용합니다. (운영 배포 전 반드시 설정)');
  }

  const bankLive = Boolean(empty(e.BANK_API_KEY) && empty(e.BANK_API_SECRET));
  if (!bankLive)
    warnings.push('BANK_API_KEY/SECRET 이 없어 금융 연동이 Mock(모의) 모드로 동작합니다.');
  const smtp = empty(e.SMTP_URL);
  if (!smtp) warnings.push('SMTP_URL 이 없어 비밀번호 재설정 메일을 콘솔에 출력합니다.');

  const corsOrigins = (e.CORS_ORIGINS ?? e.APP_URL)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  return {
    nodeEnv: e.NODE_ENV,
    isProd,
    databaseUrl: e.DATABASE_URL,
    authSecret,
    encryptionKey,
    appUrl: e.APP_URL.replace(/\/$/, ''),
    apiBaseUrl: e.API_BASE_URL.replace(/\/$/, ''),
    apiPort: e.API_PORT,
    bank: {
      mode: bankLive ? 'LIVE' : 'MOCK',
      apiKey: empty(e.BANK_API_KEY),
      apiSecret: empty(e.BANK_API_SECRET),
      baseUrl: e.BANK_API_BASE_URL,
      redirectUri: empty(e.BANK_API_REDIRECT_URI),
      orgCode: empty(e.BANK_API_ORG_CODE),
    },
    mail: { mode: smtp ? 'SMTP' : 'CONSOLE', smtpUrl: smtp, from: e.MAIL_FROM },
    corsOrigins,
    uploadDir: empty(e.UPLOAD_DIR),
    warnings,
  };
}
