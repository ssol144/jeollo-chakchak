import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './env';
import { prisma } from './db';
import { logger } from './lib/logger';
import { requireAuth } from './middleware/auth';
import { errorHandler } from './middleware/error';
import { authRouter } from './routes/auth';
import { meRouter } from './routes/me';
import { transactionsRouter } from './routes/transactions';
import { categoriesRouter } from './routes/categories';
import { accountsRouter } from './routes/accounts';
import { budgetsRouter } from './routes/budgets';
import { assetsRouter } from './routes/assets';
import { recurringRouter } from './routes/recurring';
import { statsRouter } from './routes/stats';
import { dashboardRouter } from './routes/dashboard';
import { notificationsRouter } from './routes/notifications';
import { settingsRouter } from './routes/settings';
import { connectionsRouter } from './routes/connections';
import { ingestRouter } from './routes/ingest';
import { importsRouter } from './routes/imports';
import { exportsRouter } from './routes/exports';
import { backupRouter } from './routes/backup';
import { syncRouter } from './routes/sync';
import { troubleshootingRouter } from './routes/troubleshooting';
import type { HealthDTO } from '@jeollo/shared';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet());
  // 웹은 Next.js 가 같은 도메인(/api)으로 프록시하므로 CORS 가 필요 없다.
  // 모바일 앱(네이티브)은 CORS 대상이 아니다. 허용 목록은 APP_URL(또는 CORS_ORIGINS)만.
  app.use(cors({ origin: env.corsOrigins, credentials: true }));
  app.use(cookieParser());
  app.use((req, res, next) => {
    // 복원(대용량 백업)은 라우트에서 별도 크기 제한
    if (req.path === '/api/backup/restore') return next();
    express.json({ limit: '2mb' })(req, res, next);
  });
  app.use((req, res, next) => {
    const t = Date.now();
    res.on('finish', () => {
      if (req.path !== '/api/health')
        logger.info(`${req.method} ${req.path} ${res.statusCode} ${Date.now() - t}ms`);
    });
    next();
  });
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/health', async (_req, res) => {
    let db = false;
    try {
      await prisma.$queryRaw`SELECT 1`;
      db = true;
    } catch {
      db = false;
    }
    const body: HealthDTO = {
      status: db ? 'ok' : 'degraded',
      db,
      bankMode: env.bank.mode,
      mailMode: env.mail.mode,
      version: '0.1.0',
    };
    res.status(db ? 200 : 503).json(body);
  });

  app.use('/api/auth', authRouter);
  const authed = express.Router();
  authed.use(requireAuth);
  authed.use('/me', meRouter);
  authed.use('/dashboard', dashboardRouter);
  authed.use('/transactions', transactionsRouter);
  authed.use('/categories', categoriesRouter);
  authed.use('/accounts', accountsRouter);
  authed.use('/budgets', budgetsRouter);
  authed.use('/', assetsRouter); // /assets, /liabilities, /networth
  authed.use('/recurring', recurringRouter);
  authed.use('/stats', statsRouter);
  authed.use('/notifications', notificationsRouter);
  authed.use('/settings', settingsRouter);
  authed.use('/connections', connectionsRouter);
  authed.use('/ingest', ingestRouter);
  authed.use('/imports', importsRouter);
  authed.use('/exports', exportsRouter);
  authed.use('/backup', backupRouter);
  authed.use('/sync', syncRouter);
  authed.use('/troubleshooting', troubleshootingRouter);
  app.use('/api', authed);

  app.use('/api', (_req, res) =>
    res.status(404).json({ error: { code: 'NOT_FOUND', message: '존재하지 않는 API 입니다.' } }),
  );
  app.use(errorHandler);
  return app;
}
