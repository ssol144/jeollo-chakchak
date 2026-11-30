import {
  dayKey,
  formatKRW,
  monthKey,
  nextOccurrence,
  shiftMonth,
  monthRange,
  buildMonthlyReport,
} from '@jeollo/shared';
import { prisma } from '../db';
import { notify } from './notifications';
import { checkBudgetAlerts } from './budgetAlerts';
import { countableWhere } from '../lib/serialize';
import { logger } from '../lib/logger';

const DAY = 24 * 3600 * 1000;

/** 예정일이 지난 정기 거래를 실제 거래로 생성 (멱등: clientRequestId 로 같은 날짜 중복 생성 방지) */
export async function materializeDueRecurring(userId?: string, now = new Date()) {
  const due = await prisma.recurringTransaction.findMany({
    where: { isActive: true, nextDate: { lte: now }, ...(userId ? { userId } : {}) },
    take: 500,
  });
  let created = 0;
  for (const r of due) {
    let next = r.nextDate;
    let guard = 0;
    while (next <= now && guard++ < 24) {
      if (r.autoCreate) {
        const res = await prisma.transaction.createMany({
          data: [
            {
              userId: r.userId,
              occurredAt: next,
              amount: r.amount,
              type: r.type,
              categoryId: r.categoryId,
              merchant: r.merchant ?? r.name,
              paymentMethod: r.paymentMethod,
              source: 'RECURRING',
              recurringId: r.id,
              memo: r.isSubscription ? '구독(자동 등록)' : '정기 거래(자동 등록)',
              clientRequestId: `rec:${r.id}:${dayKey(next)}`,
            },
          ],
          skipDuplicates: true,
        });
        created += res.count;
        if (res.count && r.type === 'EXPENSE')
          await checkBudgetAlerts(r.userId, next).catch(() => undefined);
      }
      next = nextOccurrence(r.frequency, r.dayOfPeriod, new Date(next.getTime() + DAY), {
        monthOfYear: r.monthOfYear,
      });
    }
    await prisma.recurringTransaction.update({ where: { id: r.id }, data: { nextDate: next } });
  }
  return created;
}

/** 3일 이내 정기결제·카드 결제일 알림 */
export async function notifyUpcoming(userId: string, now = new Date()) {
  const soon = new Date(now.getTime() + 3 * DAY);
  const items = await prisma.recurringTransaction.findMany({
    where: { userId, isActive: true, type: 'EXPENSE', nextDate: { gte: now, lte: soon } },
  });
  for (const r of items) {
    await notify(
      userId,
      'RECURRING_DUE',
      `${r.name} 결제 예정`,
      `${dayKey(r.nextDate)}에 ${formatKRW(r.amount.toString())}이(가) 결제될 예정이에요.`,
      { dedupeKey: `RECURRING_DUE:${r.id}:${dayKey(r.nextDate)}` },
    );
  }
  const cards = await prisma.liability.findMany({
    where: { userId, type: 'CREDIT_CARD_UNPAID', dueDay: { not: null } },
  });
  for (const c of cards) {
    const due = nextOccurrence('MONTHLY', c.dueDay!, now);
    if (due.getTime() - now.getTime() <= 3 * DAY && Number(c.balance) > 0) {
      await notify(
        userId,
        'CARD_PAYMENT',
        `${c.name} 결제일이 다가와요`,
        `${dayKey(due)} 결제 예정 금액 ${formatKRW(c.balance.toString())}`,
        { dedupeKey: `CARD_PAYMENT:${c.id}:${dayKey(due)}` },
      );
    }
  }
}

/** 새 달이 시작되면 지난달 소비 리포트 알림 생성 */
export async function notifyMonthlyReport(userId: string, now = new Date()) {
  const prevMonth = shiftMonth(monthKey(now), -1);
  const { start, end } = monthRange(prevMonth);
  const prev2 = monthRange(shiftMonth(prevMonth, -1));
  const [cur, before] = await Promise.all([
    prisma.transaction.findMany({
      where: { userId, ...countableWhere, occurredAt: { gte: start, lt: end } },
      include: { category: true },
    }),
    prisma.transaction.findMany({
      where: { userId, ...countableWhere, occurredAt: { gte: prev2.start, lt: prev2.end } },
      include: { category: true },
    }),
  ]);
  if (!cur.length) return;
  const map = (t: (typeof cur)[number]) => ({
    occurredAt: t.occurredAt,
    amount: t.amount.toString(),
    type: t.type,
    categoryId: t.categoryId,
    categoryName: t.category?.name ?? '미분류',
  });
  const report = buildMonthlyReport(prevMonth, cur.map(map), before.map(map));
  await notify(
    userId,
    'MONTHLY_REPORT',
    `${prevMonth} 월간 소비 리포트가 도착했어요`,
    report.lines.join('\n'),
    {
      dedupeKey: `MONTHLY_REPORT:${prevMonth}`,
      data: { month: prevMonth },
    },
  );
}

const lastRun = new Map<string, number>();

/** 사용자 화면 진입 시 가벼운 정리 작업 (10분에 한 번) */
export async function runUserHousekeeping(userId: string) {
  const t = lastRun.get(userId) ?? 0;
  if (Date.now() - t < 10 * 60 * 1000) return;
  lastRun.set(userId, Date.now());
  try {
    await materializeDueRecurring(userId);
    await notifyUpcoming(userId);
    await notifyMonthlyReport(userId);
  } catch (e) {
    logger.error('housekeeping 실패', e);
  }
}

export function resetHousekeepingThrottle() {
  lastRun.clear();
}
