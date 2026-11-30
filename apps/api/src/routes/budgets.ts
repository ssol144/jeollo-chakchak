import { Router } from 'express';
import { z } from 'zod';
import {
  budgetUpsertSchema,
  computeBudgetProgress,
  groupSeries,
  isValidMonthKey,
  monthKey,
  monthRange,
  type BudgetDTO,
} from '@jeollo/shared';
import { prisma } from '../db';
import { badRequest } from '../lib/errors';
import { countableWhere } from '../lib/serialize';
import { checkBudgetAlerts } from '../services/budgetAlerts';

export const budgetsRouter = Router();

export async function buildBudget(userId: string, month: string): Promise<BudgetDTO> {
  const { start, end } = monthRange(month);
  const [budgets, txs] = await Promise.all([
    prisma.budget.findMany({ where: { userId, month }, include: { category: true } }),
    prisma.transaction.findMany({
      where: { userId, ...countableWhere, type: 'EXPENSE', occurredAt: { gte: start, lt: end } },
      include: { category: true },
    }),
  ]);
  const spentBy = new Map<string | null, number>();
  let total = 0;
  for (const t of txs) {
    const v = Number(t.amount);
    total += v;
    spentBy.set(t.categoryId, (spentBy.get(t.categoryId) ?? 0) + v);
  }
  const totalBudget = budgets.find((b) => !b.categoryId);
  const catBudgets = budgets.filter((b) => b.categoryId);
  const budgetedIds = new Set(catBudgets.map((b) => b.categoryId));
  const unbudgeted = new Map<
    string | null,
    { categoryId: string | null; categoryName: string; spent: number }
  >();
  for (const t of txs) {
    if (budgetedIds.has(t.categoryId)) continue;
    const cur = unbudgeted.get(t.categoryId) ?? {
      categoryId: t.categoryId,
      categoryName: t.category?.name ?? '미분류',
      spent: 0,
    };
    cur.spent += Number(t.amount);
    unbudgeted.set(t.categoryId, cur);
  }
  return {
    month,
    total: totalBudget
      ? {
          id: totalBudget.id,
          ...computeBudgetProgress(month, totalBudget.amount.toString(), total.toFixed(2)),
        }
      : null,
    categories: catBudgets
      .map((b) => ({
        id: b.id,
        categoryId: b.categoryId!,
        categoryName: b.category?.name ?? '',
        icon: b.category?.icon ?? null,
        ...computeBudgetProgress(
          month,
          b.amount.toString(),
          (spentBy.get(b.categoryId) ?? 0).toFixed(2),
        ),
      }))
      .sort((a, b) => b.ratio - a.ratio),
    unbudgeted: [...unbudgeted.values()]
      .sort((a, b) => b.spent - a.spent)
      .map((u) => ({ ...u, spent: u.spent.toFixed(2) })),
    daily: groupSeries(
      txs.map((t) => ({ occurredAt: t.occurredAt, amount: t.amount.toString(), type: t.type })),
      'day',
    ),
  };
}

const monthParam = (v: unknown) => {
  const m = typeof v === 'string' && v ? v : monthKey(new Date());
  if (!isValidMonthKey(m)) throw badRequest('월 형식은 YYYY-MM 입니다.');
  return m;
};

budgetsRouter.get('/', async (req, res) => {
  res.json(await buildBudget(req.userId, monthParam(req.query.month)));
});

/** 해당 월 예산 전체를 저장 (0 원이면 삭제) */
budgetsRouter.put('/', async (req, res) => {
  const input = budgetUpsertSchema.parse(req.body);
  const cats = await prisma.category.findMany({
    where: { userId: req.userId, id: { in: input.categories.map((c) => c.categoryId) } },
  });
  if (cats.length !== new Set(input.categories.map((c) => c.categoryId)).size)
    throw badRequest('존재하지 않는 카테고리가 포함되어 있습니다.');
  await prisma.$transaction(async (tx) => {
    const upsert = async (categoryId: string | null, amount: string | null | undefined) => {
      const existing = await tx.budget.findFirst({
        where: { userId: req.userId, month: input.month, categoryId },
      });
      if (!amount || Number(amount) <= 0) {
        if (existing) await tx.budget.delete({ where: { id: existing.id } });
        return;
      }
      if (existing) await tx.budget.update({ where: { id: existing.id }, data: { amount } });
      else
        await tx.budget.create({
          data: { userId: req.userId, month: input.month, categoryId, amount },
        });
    };
    if (input.total !== undefined) await upsert(null, input.total);
    for (const c of input.categories) await upsert(c.categoryId, c.amount);
  });
  await checkBudgetAlerts(req.userId, monthRange(input.month).start).catch(() => undefined);
  res.json(await buildBudget(req.userId, input.month));
});

/** 전월 예산 복사 */
budgetsRouter.post('/copy', async (req, res) => {
  const { from, to } = z.object({ from: z.string(), to: z.string() }).parse(req.body);
  if (!isValidMonthKey(from) || !isValidMonthKey(to)) throw badRequest('월 형식은 YYYY-MM 입니다.');
  const src = await prisma.budget.findMany({ where: { userId: req.userId, month: from } });
  if (!src.length) throw badRequest(`${from} 에 설정된 예산이 없습니다.`);
  await prisma.$transaction(async (tx) => {
    await tx.budget.deleteMany({ where: { userId: req.userId, month: to } });
    await tx.budget.createMany({
      data: src.map((b) => ({
        userId: req.userId,
        month: to,
        categoryId: b.categoryId,
        amount: b.amount,
      })),
    });
  });
  res.json(await buildBudget(req.userId, to));
});
