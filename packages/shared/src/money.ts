import Decimal from 'decimal.js';

export { Decimal };

/** 금액은 문자열(소수점 2자리)로 주고받는다. 예: "12500.00" */
export type MoneyString = string;

export function toDecimal(v: Decimal.Value | null | undefined): Decimal {
  if (v === null || v === undefined || v === '') return new Decimal(0);
  try {
    return new Decimal(v);
  } catch {
    return new Decimal(0);
  }
}

export function sumMoney(values: Array<Decimal.Value | null | undefined>): Decimal {
  return values.reduce<Decimal>((acc, v) => acc.plus(toDecimal(v)), new Decimal(0));
}

export function moneyString(v: Decimal.Value): MoneyString {
  return toDecimal(v).toFixed(2);
}

/**
 * 다양한 형식의 금액 문자열을 Decimal 로 변환한다.
 * "12,500", "₩12,500", "12,500원", "-12,500", "(12,500)", "1.5만"(미지원→null), 12500
 * 변환할 수 없으면 null.
 */
export function parseAmount(input: unknown): Decimal | null {
  if (input === null || input === undefined) return null;
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return null;
    return new Decimal(input);
  }
  let s = String(input).trim();
  if (!s) return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  s = s.replace(/[₩￦\s원]|KRW/gi, '').replace(/,/g, '');
  if (s.startsWith('-')) {
    negative = !negative;
    s = s.slice(1);
  } else if (s.startsWith('+')) {
    s = s.slice(1);
  }
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const d = new Decimal(s);
  return negative ? d.negated() : d;
}

const krwFormatter = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 });

/** 12500 → "12,500원" */
export function formatKRW(v: Decimal.Value | null | undefined, opts?: { sign?: boolean }): string {
  const d = toDecimal(v);
  const abs = krwFormatter.format(Number(d.abs().toFixed(0)));
  const sign = d.isNegative() ? '-' : opts?.sign && d.gt(0) ? '+' : '';
  return `${sign}${abs}원`;
}

/** 1,234,567 → "123만원" 같은 축약 표기 (차트 축 등) */
export function formatKRWShort(v: Decimal.Value | null | undefined): string {
  const n = Number(toDecimal(v).toFixed(0));
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 100_000_000) return `${sign}${(abs / 100_000_000).toFixed(1).replace(/\.0$/, '')}억`;
  if (abs >= 10_000) return `${sign}${Math.round(abs / 10_000).toLocaleString('ko-KR')}만`;
  return `${sign}${abs.toLocaleString('ko-KR')}`;
}

/** 증감률(%) - 기준값이 0이면 null */
export function changeRate(current: Decimal.Value, previous: Decimal.Value): number | null {
  const p = toDecimal(previous);
  if (p.isZero()) return null;
  return Number(toDecimal(current).minus(p).div(p.abs()).times(100).toFixed(1));
}
