import { env } from './env';
import { createApp } from './app';
import { prisma } from './db';
import { logger } from './lib/logger';
import { materializeDueRecurring } from './services/recurring';

async function main() {
  for (const w of env.warnings) logger.warn(w);
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    logger.error(
      '데이터베이스에 연결할 수 없습니다. PostgreSQL 이 실행 중인지, .env 의 DATABASE_URL 이 맞는지 확인하세요. (docs/SETUP.md 참고)',
    );
  }
  const app = createApp();
  const server = app.listen(env.apiPort, () => {
    logger.info(
      `절로착착 API 서버 실행: http://localhost:${env.apiPort}  (금융 연동: ${env.bank.mode})`,
    );
  });
  // 정기 거래 자동 생성 (1시간마다)
  const timer = setInterval(
    () => {
      materializeDueRecurring().catch((e) => logger.error('정기 거래 처리 실패', e));
    },
    60 * 60 * 1000,
  );
  const shutdown = async () => {
    clearInterval(timer);
    server.close();
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((e) => {
  logger.error('서버 시작 실패', e);
  process.exit(1);
});
