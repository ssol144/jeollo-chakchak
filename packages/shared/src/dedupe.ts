import Decimal from 'decimal.js';
import { dayKey, toKstParts } from './dates';
import { normalizeMerchant } from './classifier';

export interface DedupeInput {
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  amount: Decimal.Value;
  occurredAt: Date;
  /** 시각 정보가 없는 거래(엑셀에 날짜만 있는 경우) */
  dateOnly?: boolean;
  cardLast4?: string | null;
  institution?: string | null;
  merchant?: string | null;
}

/**
 * 중복 확인용 식별값. 출처(SMS/알림/엑셀/API)와 무관하게 같은 거래면 같은 값이 나오도록
 * 거래유형·금액·일시(분 단위)·카드끝자리(또는 기관)로 구성한다.
 */
export function buildDedupeKey(t: DedupeInput): string {
  const p = toKstParts(t.occurredAt);
  const when = t.dateOnly
    ? dayKey(t.occurredAt)
    : `${dayKey(t.occurredAt)}T${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
  const who = t.cardLast4 ?? normalizeMerchant(t.institution) ?? '';
  return [t.type, new Decimal(t.amount).toFixed(2), when, who].join('|');
}

/**
 * 식별값이 다르더라도(예: 엑셀은 날짜만, 문자는 시각 포함) 같은 거래일 가능성 판정
 * - 같은 유형·같은 금액
 * - 시각이 둘 다 있으면 ±3분, 한쪽이라도 날짜만 있으면 같은 날
 * - 가맹점이 둘 다 있으면 한쪽이 다른 쪽을 포함(문자에서 가맹점명이 잘리는 경우 대비)
 */
export function isLikelyDuplicate(a: DedupeInput, b: DedupeInput): boolean {
  if (a.type !== b.type) return false;
  if (!new Decimal(a.amount).equals(new Decimal(b.amount))) return false;
  if (a.dateOnly || b.dateOnly) {
    if (dayKey(a.occurredAt) !== dayKey(b.occurredAt)) return false;
  } else if (Math.abs(a.occurredAt.getTime() - b.occurredAt.getTime()) > 3 * 60 * 1000) {
    return false;
  }
  if (a.cardLast4 && b.cardLast4 && a.cardLast4 !== b.cardLast4) return false;
  const ma = normalizeMerchant(a.merchant);
  const mb = normalizeMerchant(b.merchant);
  if (ma && mb && !(ma.includes(mb) || mb.includes(ma))) return false;
  return true;
}
