import Decimal from 'decimal.js';
import { dayKey, monthKey, weekKey } from './dates';
import { changeRate, toDecimal } from './money';

/** 통계 계산용 최소 거래 형태. TRANSFER·취소·자동제외 건은 집계에서 제외 */
export interface StatTx {
  occurredAt: Date;
  amount: Decimal.Value;
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  status?: 'ACTIVE' | 'CANCELLED';
  categoryId?: string | null;
  categoryName?: string | null;
  /** 내 계좌 간 이체·카드대금 등 자동 제외된 거래 */
  excludedReason?: string | null;
}

/** 수입·지출 통계에 포함되는 거래인지 (이체, 취소, 자동 제외 건은 제외) */
export function countable(t: StatTx): boolean {
  return t.type !== 'TRANSFER' && t.status !== 'CANCELLED' && !t.excludedReason;
}

export interface Totals {
  income: string;
  expense: string;
  savings: string;
  /** 저축률 % (수입 0이면 null) */
  savingsRate: number | null;
}

export function computeTotals(txs: StatTx[]): Totals {
  let income = new Decimal(0);
  let expense = new Decimal(0);
  for (const t of txs) {
    if (!countable(t)) continue;
    if (t.type === 'INCOME') income = income.plus(toDecimal(t.amount));
    else expense = expense.plus(toDecimal(t.amount));
  }
  const savings = income.minus(expense);
  return {
    income: income.toFixed(2),
    expense: expense.toFixed(2),
    savings: savings.toFixed(2),
    savingsRate: income.isZero() ? null : Number(savings.div(income).times(100).toFixed(1)),
  };
}

export interface SeriesPoint {
  key: string;
  income: string;
  expense: string;
}

export function groupSeries(txs: StatTx[], unit: 'day' | 'week' | 'month'): SeriesPoint[] {
  const keyFn = unit === 'day' ? dayKey : unit === 'week' ? weekKey : monthKey;
  const map = new Map<string, { income: Decimal; expense: Decimal }>();
  for (const t of txs) {
    if (!countable(t)) continue;
    const k = keyFn(t.occurredAt);
    const cur = map.get(k) ?? { income: new Decimal(0), expense: new Decimal(0) };
    if (t.type === 'INCOME') cur.income = cur.income.plus(toDecimal(t.amount));
    else cur.expense = cur.expense.plus(toDecimal(t.amount));
    map.set(k, cur);
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, v]) => ({ key, income: v.income.toFixed(2), expense: v.expense.toFixed(2) }));
}

export interface CategoryShare {
  categoryId: string | null;
  categoryName: string;
  amount: string;
  ratio: number; // 0~100 %
  count: number;
}

export function categoryBreakdown(
  txs: StatTx[],
  type: 'EXPENSE' | 'INCOME' = 'EXPENSE',
): CategoryShare[] {
  const map = new Map<string, { id: string | null; name: string; amt: Decimal; count: number }>();
  let total = new Decimal(0);
  for (const t of txs) {
    if (!countable(t) || t.type !== type) continue;
    const id = t.categoryId ?? null;
    const k = id ?? '__none__';
    const cur = map.get(k) ?? {
      id,
      name: t.categoryName ?? '미분류',
      amt: new Decimal(0),
      count: 0,
    };
    cur.amt = cur.amt.plus(toDecimal(t.amount));
    cur.count += 1;
    total = total.plus(toDecimal(t.amount));
    map.set(k, cur);
  }
  return [...map.values()]
    .sort((a, b) => b.amt.comparedTo(a.amt))
    .map((v) => ({
      categoryId: v.id,
      categoryName: v.name,
      amount: v.amt.toFixed(2),
      ratio: total.isZero() ? 0 : Number(v.amt.div(total).times(100).toFixed(1)),
      count: v.count,
    }));
}

export interface MonthlyReport {
  month: string;
  totals: Totals;
  previousTotals: Totals;
  expenseChangeRate: number | null;
  topCategories: CategoryShare[];
  biggestIncrease: { categoryName: string; diff: string } | null;
  lines: string[];
}

/** 월간 소비 리포트 문장 자동 생성 */
export function buildMonthlyReport(
  month: string,
  current: StatTx[],
  previous: StatTx[],
): MonthlyReport {
  const totals = computeTotals(current);
  const previousTotals = computeTotals(previous);
  const expenseChangeRate = changeRate(totals.expense, previousTotals.expense);
  const topCategories = categoryBreakdown(current).slice(0, 3);
  const prevByCat = new Map(
    categoryBreakdown(previous).map((c) => [c.categoryName, toDecimal(c.amount)]),
  );
  let biggestIncrease: MonthlyReport['biggestIncrease'] = null;
  for (const c of categoryBreakdown(current)) {
    const diff = toDecimal(c.amount).minus(prevByCat.get(c.categoryName) ?? 0);
    if (diff.gt(0) && (!biggestIncrease || diff.gt(biggestIncrease.diff))) {
      biggestIncrease = { categoryName: c.categoryName, diff: diff.toFixed(2) };
    }
  }
  const won = (v: string) => `${Number(toDecimal(v).toFixed(0)).toLocaleString('ko-KR')}원`;
  const [y, m] = month.split('-');
  const lines = [
    `${y}년 ${Number(m)}월 수입 ${won(totals.income)}, 지출 ${won(totals.expense)}입니다.`,
    expenseChangeRate === null
      ? '지난달 지출 기록이 없어 비교할 수 없어요.'
      : expenseChangeRate >= 0
        ? `지출이 지난달보다 ${expenseChangeRate}% 늘었어요.`
        : `지출이 지난달보다 ${Math.abs(expenseChangeRate)}% 줄었어요. 잘하고 있어요!`,
    totals.savingsRate === null
      ? '이번 달 수입 기록이 없어요.'
      : `저축률은 ${totals.savingsRate}% (${won(totals.savings)})입니다.`,
  ];
  if (topCategories.length) {
    lines.push(
      `가장 많이 쓴 곳: ${topCategories.map((c) => `${c.categoryName} ${won(c.amount)}(${c.ratio}%)`).join(', ')}`,
    );
  }
  if (biggestIncrease)
    lines.push(
      `${biggestIncrease.categoryName} 지출이 지난달보다 ${won(biggestIncrease.diff)} 늘었어요.`,
    );
  return {
    month,
    totals,
    previousTotals,
    expenseChangeRate,
    topCategories,
    biggestIncrease,
    lines,
  };
}
