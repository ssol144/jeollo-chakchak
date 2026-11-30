#!/usr/bin/env node
/**
 * 테스트 전용 DB(<원래DB이름>_test)를 준비하고 명령을 실행한다.
 * 개발 데이터가 들어있는 DB 는 절대 건드리지 않는다.
 * 사용: node scripts/with-test-db.mjs vitest run --project api
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';

function loadEnvFile() {
  if (!existsSync('.env')) return {};
  const out = {};
  for (const line of readFileSync('.env', 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"]*)"?\s*$/);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

const fileEnv = loadEnvFile();
const base = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || fileEnv.DATABASE_URL;
if (!base) {
  console.error('DATABASE_URL 이 없습니다. npm run setup 을 먼저 실행하세요.');
  process.exit(1);
}
const url = new URL(base);
if (!process.env.TEST_DATABASE_URL) {
  const db = url.pathname.replace(/^\//, '');
  url.pathname = `/${db.endsWith('_test') ? db : `${db}_test`}`;
}
const env = {
  ...process.env,
  ...fileEnv,
  DATABASE_URL: url.toString(),
  NODE_ENV: 'test',
  // 테스트는 항상 Mock 금융 모드 + 콘솔 메일
  BANK_API_KEY: '',
  BANK_API_SECRET: '',
  SMTP_URL: '',
  UPLOAD_DIR: 'apps/api/test-uploads',
};
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const migrate = spawnSync(npx, ['prisma', 'migrate', 'deploy'], {
  env,
  stdio: ['ignore', 'ignore', 'inherit'],
});
if (migrate.status !== 0) {
  console.error(
    '테스트 DB 마이그레이션 실패. PostgreSQL 사용자에게 CREATEDB 권한이 있는지 확인하세요.',
  );
  process.exit(migrate.status ?? 1);
}
const [cmd, ...args] = process.argv.slice(2);
const r = spawnSync(npx, [cmd, ...args], { env, stdio: 'inherit' });
process.exit(r.status ?? 1);
