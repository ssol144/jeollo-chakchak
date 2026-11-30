#!/usr/bin/env node
/**
 * 절로착착 초기 설정 자동화 (개발자가 아니어도 실행 가능)
 *   npm run setup
 * 1) Node.js 버전 확인
 * 2) .env 가 없으면 .env.example 을 복사하고 보안 키를 자동 생성
 * 3) 모바일 앱용 apps/mobile/.env 생성 (PC 의 내부 IP 로 API 주소 설정)
 * 4) Prisma 클라이언트 생성
 * 5) DB 에 연결되면 마이그레이션 적용 + 데모 데이터 생성 여부 안내
 */
import { existsSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import { spawnSync } from 'node:child_process';

const ok = (m) => console.log(`✔ ${m}`);
const warn = (m) => console.log(`⚠ ${m}`);
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';

const [major] = process.versions.node.split('.').map(Number);
if (major < 20) {
  console.error(
    `✖ Node.js 20 이상이 필요합니다. (현재 ${process.versions.node}) https://nodejs.org 에서 LTS 버전을 설치하세요.`,
  );
  process.exit(1);
}
ok(`Node.js ${process.versions.node}`);

if (!existsSync('.env')) {
  copyFileSync('.env.example', '.env');
  let env = readFileSync('.env', 'utf8');
  env = env
    .replace(/^AUTH_SECRET=""/m, `AUTH_SECRET="${randomBytes(48).toString('base64url')}"`)
    .replace(/^ENCRYPTION_KEY=""/m, `ENCRYPTION_KEY="${randomBytes(32).toString('base64')}"`);
  writeFileSync('.env', env);
  ok('.env 생성 (AUTH_SECRET, ENCRYPTION_KEY 자동 생성) - 이 파일은 절대 공유·커밋하지 마세요');
} else {
  ok('.env 이미 존재 (덮어쓰지 않음)');
}

const ip = Object.values(networkInterfaces())
  .flat()
  .find((i) => i && i.family === 'IPv4' && !i.internal)?.address;
if (!existsSync('apps/mobile/.env')) {
  writeFileSync(
    'apps/mobile/.env',
    `# 휴대폰에서 접속할 API 주소 (PC 와 휴대폰이 같은 Wi-Fi 에 있어야 함)\nEXPO_PUBLIC_API_URL=http://${ip ?? 'localhost'}:4000\n`,
  );
  ok(`apps/mobile/.env 생성 (API 주소 http://${ip ?? 'localhost'}:4000)`);
}

const gen = spawnSync(npx, ['prisma', 'generate'], { stdio: 'ignore' });
if (gen.status === 0) ok('Prisma 클라이언트 생성');
else warn('Prisma 클라이언트 생성 실패 - npm install 을 먼저 실행하세요.');

const mig = spawnSync(npx, ['prisma', 'migrate', 'deploy'], { encoding: 'utf8' });
if (mig.status === 0) {
  ok('데이터베이스 마이그레이션 적용');
  console.log(
    '\n다음 단계:\n  npm run db:seed   (선택) 데모 데이터 생성 → demo@jeollo.dev / demo1234\n  npm run dev       웹 http://localhost:3000 + API http://localhost:4000 실행\n',
  );
} else {
  warn('데이터베이스에 연결하지 못했습니다.');
  console.log(
    '\nPostgreSQL 을 먼저 실행하세요:\n  방법 1) Docker Desktop 설치 후:  docker compose up -d db\n  방법 2) PostgreSQL 직접 설치 후 .env 의 DATABASE_URL 수정\n그 다음 다시 npm run setup 을 실행하세요. (자세한 내용: docs/SETUP.md)\n',
  );
}
