import { kstDate, toKstParts } from './dates';

export type Frequency = 'WEEKLY' | 'MONTHLY' | 'YEARLY';

function clampDay(y: number, m: number, d: number): number {
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Math.min(d, last);
}

/**
 * 기준일(from) 이후(포함 여부: inclusive) 첫 발생일 계산 (KST 기준 오전 9시로 고정)
 * MONTHLY: dayOfPeriod 1~31 (31일인데 30일까지 있는 달은 말일)
 * WEEKLY: dayOfPeriod 0(일)~6(토)
 * YEARLY: monthOfYear + dayOfPeriod
 */
export function nextOccurrence(
  freq: Frequency,
  dayOfPeriod: number,
  from: Date,
  opts: { monthOfYear?: number | null; inclusive?: boolean } = {},
): Date {
  const p = toKstParts(from);
  const inclusive = opts.inclusive ?? true;
  const fromDay = kstDate(p.year, p.month, p.day);
  const ok = (d: Date) =>
    inclusive ? d.getTime() >= fromDay.getTime() : d.getTime() > fromDay.getTime();
  if (freq === 'WEEKLY') {
    for (let i = 0; i < 8; i++) {
      const d = kstDate(p.year, p.month, p.day + i, 9);
      if (toKstParts(d).weekday === dayOfPeriod && ok(kstDate(p.year, p.month, p.day + i)))
        return d;
    }
  }
  if (freq === 'YEARLY') {
    const mo = opts.monthOfYear ?? 1;
    for (let y = p.year; y <= p.year + 1; y++) {
      const d = kstDate(y, mo, clampDay(y, mo, dayOfPeriod), 9);
      if (ok(kstDate(y, mo, clampDay(y, mo, dayOfPeriod)))) return d;
    }
  }
  // MONTHLY
  for (let i = 0; i < 13; i++) {
    const idx = p.year * 12 + (p.month - 1) + i;
    const y = Math.floor(idx / 12);
    const m = (idx % 12) + 1;
    const day = clampDay(y, m, dayOfPeriod);
    if (ok(kstDate(y, m, day))) return kstDate(y, m, day, 9);
  }
  throw new Error('nextOccurrence: 계산 실패');
}

/** 같은 거래처·비슷한 금액이 매월 반복되는 거래를 구독 후보로 탐지 */
export function detectSubscriptionCandidates(
  txs: Array<{ merchant: string | null; amount: string; occurredAt: Date; type: string }>,
): Array<{ merchant: string; amount: string; months: number; dayOfMonth: number }> {
  const byMerchant = new Map<string, Array<{ amount: number; at: Date }>>();
  for (const t of txs) {
    if (t.type !== 'EXPENSE' || !t.merchant) continue;
    const k = t.merchant.trim();
    const arr = byMerchant.get(k) ?? [];
    arr.push({ amount: Number(t.amount), at: t.occurredAt });
    byMerchant.set(k, arr);
  }
  const out: Array<{ merchant: string; amount: string; months: number; dayOfMonth: number }> = [];
  for (const [merchant, arr] of byMerchant) {
    const months = new Set(arr.map((a) => `${toKstParts(a.at).year}-${toKstParts(a.at).month}`));
    if (months.size < 2) continue;
    const amounts = arr.map((a) => a.amount);
    const avg = amounts.reduce((s, v) => s + v, 0) / amounts.length;
    const stable = amounts.every((a) => Math.abs(a - avg) / avg <= 0.1);
    if (!stable || months.size < arr.length * 0.8) continue;
    const latest = arr.sort((a, b) => b.at.getTime() - a.at.getTime())[0];
    out.push({
      merchant,
      amount: latest.amount.toFixed(2),
      months: months.size,
      dayOfMonth: toKstParts(latest.at).day,
    });
  }
  return out;
}
