import { Router } from 'express';
import { z } from 'zod';
import {
  buildMonthlyReport,
  categoryBreakdown,
  changeRate,
  computeTotals,
  groupSeries,
  isValidMonthKey,
  kstDate,
  monthKey,
  monthRange,
  shiftMonth,
  type StatTx,
  type StatsSummaryDTO,
} from '@jeollo/shared';
import { prisma } from '../db';
import { badRequest } from '../lib/errors';
import { countableWhere } from '../lib/serialize';

export const statsRouter = Router();

export async function loadStatTxs(userId: string, from: Date, to: Date): Promise<StatTx[]> {
  const rows = await prisma.transaction.findMany({
    where: { userId, ...countableWhere, occurredAt: { gte: from, lt: to } },
    include: { category: { select: { name: true } } },
  });
  return rows.map((t) => ({
    occurredAt: t.occurredAt,
    amount: t.amount.toString(),
    type: t.type,
    status: t.status,
    categoryId: t.categoryId,
    categoryName: t.category?.name ?? '미분류',
  }));
}

const month = (v: unknown) => {
  const m = typeof v === 'string' && v ? v : monthKey(new Date());
  if (!isValidMonthKey(m)) throw badRequest('월 형식은 YYYY-MM 입니다.');
  return m;
};

export async function summary(userId: string, m: string): Promise<StatsSummaryDTO> {
  const cur = monthRange(m);
  const prev = monthRange(shiftMonth(m, -1));
  const [a, b] = await Promise.all([
    loadStatTxs(userId, cur.start, cur.end),
    loadStatTxs(userId, prev.start, prev.end),
  ]);
  const totals = computeTotals(a);
  const previousTotals = computeTotals(b);
  return {
    month: m,
    totals,
    previousTotals,
    expenseChangeRate: changeRate(totals.expense, previousTotals.expense),
    incomeChangeRate: changeRate(totals.income, previousTotals.income),
  };
}

statsRouter.get('/summary', async (req, res) =>
  res.json(await summary(req.userId, month(req.query.month))),
);

/** 기간별 추이: unit=day|week|month, 기본 최근 6개월 */
statsRouter.get('/series', async (req, res) => {
  const q = z
    .object({
      unit: z.enum(['day', 'week', 'month']).default('month'),
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
    })
    .parse(req.query);
  const to = q.to ?? monthRange(monthKey(new Date())).end;
  const from = q.from ?? monthRange(shiftMonth(monthKey(new Date()), -5)).start;
  if (to.getTime() - from.getTime() > 3 * 366 * 86400000)
    throw badRequest('조회 기간은 최대 3년입니다.');
  res.json(groupSeries(await loadStatTxs(req.userId, from, to), q.unit));
});

/** 연간: 1~12월 수입·지출·저축률 */
statsRouter.get('/yearly', async (req, res) => {
  const year = Number(req.query.year ?? new Date().getFullYear());
  if (!Number.isInteger(year) || year < 2000 || year > 2100)
    throw badRequest('연도를 확인해 주세요.');
  const txs = await loadStatTxs(req.userId, kstDate(year, 1, 1), kstDate(year + 1, 1, 1));
  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`);
  res.json({
    year,
    totals: computeTotals(txs),
    months: months.map((m) => ({
      month: m,
      ...computeTotals(txs.filter((t) => monthKey(t.occurredAt) === m)),
    })),
    categories: categoryBreakdown(txs),
  });
});

statsRouter.get('/categories', async (req, res) => {
  const q = z
    .object({
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
      month: z.string().optional(),
      type: z.enum(['EXPENSE', 'INCOME']).default('EXPENSE'),
    })
    .parse(req.query);
  const r = q.from && q.to ? { start: q.from, end: q.to } : monthRange(month(q.month));
  res.json(categoryBreakdown(await loadStatTxs(req.userId, r.start, r.end), q.type));
});

statsRouter.get('/report', async (req, res) => {
  const m = month(req.query.month);
  const cur = monthRange(m);
  const prev = monthRange(shiftMonth(m, -1));
  const [a, b] = await Promise.all([
    loadStatTxs(req.userId, cur.start, cur.end),
    loadStatTxs(req.userId, prev.start, prev.end),
  ]);
  res.json(buildMonthlyReport(m, a, b));
});
