/**
 * 내 계좌 간 이체 / 카드대금 출금 판별
 *
 * 배경: A은행 → B은행(둘 다 내 계좌)으로 옮긴 돈은 수입도 지출도 아니다.
 * 자동 수집(SMS·알림·은행API·엑셀)으로 출금/입금이 각각 들어오면 지출과 수입이 동시에
 * 부풀려지므로, 짝을 찾아 기록하지 않거나 '이체(TRANSFER)'로 바꾼다.
 *
 * 판정 등급
 *  - CONFIRMED_PAIR : 반대 방향·같은 금액·서로 다른 내 계좌·30분 이내 → 기본 설정에서 기록하지 않음
 *  - LIKELY_BY_NAME : 상대방 이름이 본인 이름 → 이체로 기록(통계 제외), 삭제하지 않음(오판 복구 가능)
 *  - CARD_BILL      : 은행 출금이 카드대금 결제 → 카드 승인 건과 이중 계상 방지 위해 이체로 기록
 */
import Decimal from 'decimal.js';

export type TransferVerdict = 'CONFIRMED_PAIR' | 'LIKELY_BY_NAME' | 'CARD_BILL' | 'NONE';

/** 자동 수집 출처만 판정 대상 (수기 입력은 사용자의 의도를 존중해 건드리지 않음) */
export const AUTO_SOURCES = [
  'BANK_API',
  'CARD_API',
  'SMS',
  'NOTIFICATION',
  'EXCEL',
  'CSV',
] as const;

export interface TransferCandidate {
  id?: string;
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  amount: Decimal.Value;
  occurredAt: Date;
  /** 시각 정보가 없는 거래(엑셀 일자만)인지 */
  dateOnly?: boolean;
  source: string;
  institution?: string | null;
  accountId?: string | null;
  accountMasked?: string | null;
  cardLast4?: string | null;
  merchant?: string | null;
  paymentMethod?: string | null;
}

export const PAIR_WINDOW_MS = 30 * 60 * 1000;

function sameDayKst(a: Date, b: Date): boolean {
  const k = (d: Date) => new Date(d.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  return k(a) === k(b);
}

/** 두 거래가 '같은 계좌'에서 발생했는지 (같은 계좌끼리는 이체 짝이 될 수 없음) */
function sameAccount(a: TransferCandidate, b: TransferCandidate): boolean {
  if (a.accountId && b.accountId) return a.accountId === b.accountId;
  if (a.accountMasked && b.accountMasked) return a.accountMasked === b.accountMasked;
  if (a.institution && b.institution && a.institution === b.institution) {
    // 같은 은행 내 다른 계좌 간 이체도 있으므로 계좌 식별값이 없으면 판단 보류(=다른 계좌로 보지 않음)
    return true;
  }
  return false;
}

/**
 * 출금(EXPENSE)과 입금(INCOME)이 내 계좌 간 이체 한 쌍인지 확인
 * - 카드 승인/취소는 계좌이체가 아니므로 제외
 */
export function isSelfTransferPair(a: TransferCandidate, b: TransferCandidate): boolean {
  if (!AUTO_SOURCES.includes(a.source as any) || !AUTO_SOURCES.includes(b.source as any))
    return false;
  const types = new Set([a.type, b.type]);
  if (!(types.has('INCOME') && types.has('EXPENSE'))) return false;
  if (!new Decimal(a.amount).equals(new Decimal(b.amount))) return false;
  if ([a, b].some((t) => /카드/.test(t.paymentMethod ?? ''))) return false;
  if (sameAccount(a, b)) return false;
  if (a.dateOnly || b.dateOnly) return sameDayKst(a.occurredAt, b.occurredAt);
  return Math.abs(a.occurredAt.getTime() - b.occurredAt.getTime()) <= PAIR_WINDOW_MS;
}

const CARD_BILL_RE =
  /(카드\s*대금|카드\s*결제\s*대금|카드\s*출금|[가-힣A-Z]+카드\s*$|^[가-힣A-Z]*카드\s*\d*$)/;

function normalizeName(s: string): string {
  return s.replace(/\s+/g, '').replace(/님$/, '').toLowerCase();
}

/**
 * 단건 판정 (짝이 아직 도착하지 않았을 때)
 * @param ownerAliases 본인 이름 목록 (회원 이름 + 사용자가 등록한 별칭)
 */
export function classifySingleTransfer(
  t: TransferCandidate,
  ownerAliases: string[],
): TransferVerdict {
  if (!AUTO_SOURCES.includes(t.source as any)) return 'NONE';
  if (/카드/.test(t.paymentMethod ?? '')) return 'NONE'; // 카드 승인 건 자체는 지출
  const counterpart = (t.merchant ?? '').trim();
  if (!counterpart) return 'NONE';
  if (t.type === 'EXPENSE' && CARD_BILL_RE.test(counterpart)) return 'CARD_BILL';
  const c = normalizeName(counterpart);
  const aliases = ownerAliases.map(normalizeName).filter((n) => n.length >= 2);
  if (
    aliases.some(
      (a) => c === a || c === `${a}(본인)` || (c.startsWith(`${a}`) && /본인|내계좌/.test(c)),
    )
  ) {
    return 'LIKELY_BY_NAME';
  }
  if (/본인\s*이체|내\s*계좌|본인계좌/.test(counterpart)) return 'LIKELY_BY_NAME';
  return 'NONE';
}

/**
 * 같은 묶음(예: 엑셀 한 파일) 안에서 이체 짝을 찾는다.
 * @returns 짝지어진 인덱스 쌍 목록. 한 거래는 한 번만 짝지어진다.
 */
export function findTransferPairs(items: TransferCandidate[]): Array<[number, number]> {
  const used = new Set<number>();
  const pairs: Array<[number, number]> = [];
  const order = items
    .map((_, i) => i)
    .sort((x, y) => items[x].occurredAt.getTime() - items[y].occurredAt.getTime());
  for (let oi = 0; oi < order.length; oi++) {
    const i = order[oi];
    if (used.has(i)) continue;
    for (let oj = oi + 1; oj < order.length; oj++) {
      const j = order[oj];
      if (used.has(j)) continue;
      const gap = items[j].occurredAt.getTime() - items[i].occurredAt.getTime();
      if (gap > 24 * 3600 * 1000) break;
      if (isSelfTransferPair(items[i], items[j])) {
        used.add(i);
        used.add(j);
        pairs.push([i, j]);
        break;
      }
    }
  }
  return pairs;
}

export const EXCLUDED_REASON_LABEL: Record<string, string> = {
  SELF_TRANSFER: '내 계좌 간 이체',
  SELF_TRANSFER_LIKELY: '내 계좌 이체(추정)',
  CARD_BILL: '카드대금 출금(카드 사용분과 중복)',
};
