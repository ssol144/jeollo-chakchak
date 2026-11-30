import { Router } from 'express';
import {
  detectSubscriptionCandidates,
  nextOccurrence,
  recurringSchema,
  type UpcomingRecurringDTO,
} from '@jeollo/shared';
import { prisma } from '../db';
import { notFound } from '../lib/errors';
import { assertOwnedRefs } from '../lib/ownership';
import { money } from '../lib/serialize';

export const recurringRouter = Router();
const DAY = 24 * 3600 * 1000;

const dto = (r: any) => ({
  id: r.id,
  name: r.name,
  amount: money(r.amount),
  type: r.type,
  categoryId: r.categoryId,
  category: r.category ? { id: r.category.id, name: r.category.name, icon: r.category.icon } : null,
  merchant: r.merchant,
  paymentMethod: r.paymentMethod,
  frequency: r.frequency,
  dayOfPeriod: r.dayOfPeriod,
  monthOfYear: r.monthOfYear,
  nextDate: r.nextDate.toISOString(),
  isSubscription: r.isSubscription,
  autoCreate: r.autoCreate,
  isActive: r.isActive,
});

export async function upcomingRecurring(
  userId: string,
  days = 14,
): Promise<UpcomingRecurringDTO[]> {
  const now = Date.now();
  const list = await prisma.recurringTransaction.findMany({
    where: { userId, isActive: true, nextDate: { lte: new Date(now + days * DAY) } },
    include: { category: true },
    orderBy: { nextDate: 'asc' },
  });
  return list.map((r) => ({
    id: r.id,
    name: r.name,
    amount: money(r.amount),
    type: r.type as 'INCOME' | 'EXPENSE',
    nextDate: r.nextDate.toISOString(),
    daysLeft: Math.max(0, Math.ceil((r.nextDate.getTime() - now) / DAY)),
    isSubscription: r.isSubscription,
    category: r.category
      ? { id: r.category.id, name: r.category.name, icon: r.category.icon }
      : null,
  }));
}

recurringRouter.get('/', async (req, res) => {
  const list = await prisma.recurringTransaction.findMany({
    where: { userId: req.userId },
    include: { category: true },
    orderBy: { nextDate: 'asc' },
  });
  const monthlySubscription = list
    .filter((r) => r.isActive && r.isSubscription && r.type === 'EXPENSE')
    .reduce(
      (s, r) =>
        s +
        Number(r.amount) *
          (r.frequency === 'WEEKLY' ? 52 / 12 : r.frequency === 'YEARLY' ? 1 / 12 : 1),
      0,
    );
  res.json({ items: list.map(dto), monthlySubscriptionTotal: monthlySubscription.toFixed(2) });
});

recurringRouter.get('/upcoming', async (req, res) =>
  res.json(await upcomingRecurring(req.userId, Number(req.query.days ?? 14))),
);

/** 최근 6개월 거래에서 매월 반복되는 지출을 구독 후보로 제안 */
recurringRouter.get('/suggestions', async (req, res) => {
  const txs = await prisma.transaction.findMany({
    where: {
      userId: req.userId,
      deletedAt: null,
      type: 'EXPENSE',
      recurringId: null,
      occurredAt: { gte: new Date(Date.now() - 180 * DAY) },
    },
    select: { merchant: true, amount: true, occurredAt: true, type: true },
  });
  const existing = new Set(
    (await prisma.recurringTransaction.findMany({ where: { userId: req.userId } })).map((r) =>
      (r.merchant ?? r.name).trim(),
    ),
  );
  res.json(
    detectSubscriptionCandidates(txs.map((t) => ({ ...t, amount: t.amount.toString() }))).filter(
      (c) => !existing.has(c.merchant),
    ),
  );
});

recurringRouter.post('/', async (req, res) => {
  const input = recurringSchema.parse(req.body);
  await assertOwnedRefs(req.userId, input);
  const { startDate, ...data } = input;
  const r = await prisma.recurringTransaction.create({
    data: {
      userId: req.userId,
      ...data,
      nextDate: nextOccurrence(input.frequency, input.dayOfPeriod, startDate ?? new Date(), {
        monthOfYear: input.monthOfYear,
      }),
    },
    include: { category: true },
  });
  res.status(201).json(dto(r));
});

recurringRouter.patch('/:id', async (req, res) => {
  const input = recurringSchema.partial().parse(req.body);
  await assertOwnedRefs(req.userId, input);
  const cur = await prisma.recurringTransaction.findFirst({
    where: { id: req.params.id, userId: req.userId },
  });
  if (!cur) throw notFound('정기 거래');
  const { startDate, ...data } = input;
  const freq = input.frequency ?? cur.frequency;
  const day = input.dayOfPeriod ?? cur.dayOfPeriod;
  const reschedule =
    input.frequency !== undefined ||
    input.dayOfPeriod !== undefined ||
    input.monthOfYear !== undefined ||
    startDate;
  const r = await prisma.recurringTransaction.update({
    where: { id: cur.id },
    data: {
      ...data,
      ...(reschedule
        ? {
            nextDate: nextOccurrence(freq, day, startDate ?? new Date(), {
              monthOfYear: input.monthOfYear ?? cur.monthOfYear,
            }),
          }
        : {}),
    },
    include: { category: true },
  });
  res.json(dto(r));
});

recurringRouter.delete('/:id', async (req, res) => {
  const r = await prisma.recurringTransaction.deleteMany({
    where: { id: req.params.id, userId: req.userId },
  });
  if (!r.count) throw notFound('정기 거래');
  res.status(204).end();
});
