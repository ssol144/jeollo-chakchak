import { Router } from 'express';
import {
  categoryBreakdown,
  computeTotals,
  changeRate,
  isValidMonthKey,
  monthKey,
  monthRange,
  shiftMonth,
  guideForErrorCode,
  type DashboardDTO,
} from '@jeollo/shared';
import { prisma } from '../db';
import { badRequest } from '../lib/errors';
import { categorySelect, transactionDTO } from '../lib/serialize';
import { computeNetWorth } from '../services/networth';
import { runUserHousekeeping } from '../services/recurring';
import { getSettings } from '../services/notifications';
import { buildBudget } from './budgets';
import { upcomingRecurring } from './recurring';
import { loadStatTxs } from './stats';

export const dashboardRouter = Router();

dashboardRouter.get('/', async (req, res) => {
  const month =
    typeof req.query.month === 'string' && req.query.month ? req.query.month : monthKey(new Date());
  if (!isValidMonthKey(month)) throw badRequest('월 형식은 YYYY-MM 입니다.');
  await runUserHousekeeping(req.userId);
  const cur = monthRange(month);
  const prev = monthRange(shiftMonth(month, -1));
  const [
    curTx,
    prevTx,
    netWorth,
    budget,
    recent,
    upcoming,
    connections,
    settings,
    lastCapture,
    unread,
  ] = await Promise.all([
    loadStatTxs(req.userId, cur.start, cur.end),
    loadStatTxs(req.userId, prev.start, prev.end),
    computeNetWorth(req.userId),
    buildBudget(req.userId, month),
    prisma.transaction.findMany({
      where: { userId: req.userId, deletedAt: null },
      include: { category: categorySelect },
      orderBy: [{ occurredAt: 'desc' }, { createdAt: 'desc' }],
      take: 6,
    }),
    upcomingRecurring(req.userId, 14),
    prisma.financialConnection.findMany({
      where: { userId: req.userId },
      orderBy: { createdAt: 'asc' },
    }),
    getSettings(req.userId),
    prisma.syncLog.findFirst({
      where: { userId: req.userId, kind: 'CAPTURE' },
      orderBy: { startedAt: 'desc' },
    }),
    prisma.notification.count({ where: { userId: req.userId, readAt: null } }),
  ]);
  const totals = computeTotals(curTx);
  const previousTotals = computeTotals(prevTx);
  const body: DashboardDTO = {
    month,
    totals,
    previousTotals,
    expenseChangeRate: changeRate(totals.expense, previousTotals.expense),
    budget: budget.total,
    netWorth,
    categories: categoryBreakdown(curTx),
    recentTransactions: recent.map(transactionDTO),
    upcoming,
    connections: connections.map((c) => ({
      id: c.id,
      institutionName: c.institutionName,
      status: c.status,
      lastSyncedAt: c.lastSyncedAt?.toISOString() ?? null,
      isMock: c.provider === 'MOCK',
      guideId: guideForErrorCode(c.lastErrorCode)?.id ?? null,
    })),
    capture: {
      smsConsent: Boolean(settings.smsCaptureConsentAt),
      notificationConsent: Boolean(settings.notificationCaptureConsentAt),
      lastCapturedAt: lastCapture?.startedAt.toISOString() ?? null,
    },
    unreadNotifications: unread,
  };
  res.json(body);
});
