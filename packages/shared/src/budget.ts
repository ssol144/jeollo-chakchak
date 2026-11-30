import Decimal from 'decimal.js';
import { daysInMonth, toKstParts, monthKey } from './dates';
import { toDecimal } from './money';

export type BudgetLevel = 'OK' | 'WARN_70' | 'WARN_90' | 'OVER';

export interface BudgetProgress {
  budget: string;
  spent: string;
  remaining: string; // 음수 가능 (초과)
  ratio: number; // 0~ (1 = 100%)
  level: BudgetLevel;
  /** 남은 기간 하루 권장 지출 (지난 달이면 null) */
  dailyAllowance: string | null;
  daysLeft: number;
}

export function budgetLevel(ratio: number): BudgetLevel {
  if (ratio > 1) return 'OVER';
  if (ratio >= 0.9) return 'WARN_90';
  if (ratio >= 0.7) return 'WARN_70';
  return 'OK';
}

export function computeBudgetProgress(
  month: string,
  budget: Decimal.Value,
  spent: Decimal.Value,
  now: Date = new Date(),
): BudgetProgress {
  const b = toDecimal(budget);
  const s = toDecimal(spent);
  const remaining = b.minus(s);
  const ratio = b.isZero() ? (s.gt(0) ? Infinity : 0) : Number(s.div(b).toFixed(4));
  const total = daysInMonth(month);
  let daysLeft = 0;
  const current = monthKey(now);
  if (current === month) daysLeft = total - toKstParts(now).day + 1;
  else if (current < month) daysLeft = total;
  const dailyAllowance =
    daysLeft > 0
      ? Decimal.max(remaining, 0).div(daysLeft).toDecimalPlaces(0, Decimal.ROUND_DOWN).toFixed(2)
      : null;
  return {
    budget: b.toFixed(2),
    spent: s.toFixed(2),
    remaining: remaining.toFixed(2),
    ratio: Number.isFinite(ratio) ? ratio : 9.99,
    level: budgetLevel(ratio),
    dailyAllowance,
    daysLeft,
  };
}

/** 이전 비율 → 새 비율로 넘어갈 때 새로 도달한 경고 단계 (알림 발송용) */
export function crossedThresholds(prevRatio: number, nextRatio: number): BudgetLevel[] {
  const out: BudgetLevel[] = [];
  if (prevRatio < 0.7 && nextRatio >= 0.7) out.push('WARN_70');
  if (prevRatio < 0.9 && nextRatio >= 0.9) out.push('WARN_90');
  if (prevRatio <= 1 && nextRatio > 1) out.push('OVER');
  return out;
}
