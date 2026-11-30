import { computeBudgetProgress, formatKRW, monthKey, monthRange } from '@jeollo/shared';
import { prisma } from '../db';
import { countableWhere } from '../lib/serialize';
import { notify } from './notifications';

const LEVEL_TO_TYPE = { WARN_70: 'BUDGET_70', WARN_90: 'BUDGET_90', OVER: 'BUDGET_OVER' } as const;
const LEVEL_TEXT = {
  WARN_70: '70%에 도달했어요',
  WARN_90: '90%에 도달했어요',
  OVER: '초과했어요',
} as const;

/** 지출이 추가/수정된 달의 예산 소진율을 확인하고 단계별 알림을 생성한다 */
export async function checkBudgetAlerts(userId: string, at: Date) {
  const month = monthKey(at);
  const budgets = await prisma.budget.findMany({
    where: { userId, month },
    include: { category: true },
  });
  if (!budgets.length) return;
  const { start, end } = monthRange(month);
  const spentRows = await prisma.transaction.groupBy({
    by: ['categoryId'],
    where: { userId, ...countableWhere, type: 'EXPENSE', occurredAt: { gte: start, lt: end } },
    _sum: { amount: true },
  });
  const total = spentRows.reduce((s, r) => s + Number(r._sum.amount ?? 0), 0);
  for (const b of budgets) {
    const spent = b.categoryId
      ? Number(spentRows.find((r) => r.categoryId === b.categoryId)?._sum.amount ?? 0)
      : total;
    const p = computeBudgetProgress(month, b.amount.toString(), spent);
    const levels = (['WARN_70', 'WARN_90', 'OVER'] as const).filter((l) =>
      l === 'OVER' ? p.ratio > 1 : p.ratio >= (l === 'WARN_70' ? 0.7 : 0.9),
    );
    for (const level of levels) {
      const name = b.category ? `${b.category.name} 예산` : '이번 달 전체 예산';
      await notify(
        userId,
        LEVEL_TO_TYPE[level],
        `${name}을 ${LEVEL_TEXT[level]}`,
        `${month} ${name} ${formatKRW(b.amount.toString())} 중 ${formatKRW(spent)} 사용 (${Math.round(p.ratio * 100)}%). 남은 예산 ${formatKRW(p.remaining)}`,
        {
          dedupeKey: `${LEVEL_TO_TYPE[level]}:${month}:${b.categoryId ?? 'total'}`,
          data: { month, categoryId: b.categoryId },
        },
      );
    }
  }
}
