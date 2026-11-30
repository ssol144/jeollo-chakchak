import Decimal from 'decimal.js';
import { parseAmount } from '../money';
import { parseFlexibleDate } from '../dates';

/** 가져오기에서 매핑 가능한 필드 */
export const IMPORT_FIELDS = [
  'datetime', // 거래일시 (또는 거래일자)
  'time', // 거래시각 (일자와 따로 있는 경우)
  'deposit', // 입금액
  'withdrawal', // 출금액
  'amount', // 거래금액 (부호 또는 구분열로 방향 판단)
  'direction', // 입출금 구분 (입금/출금, 수입/지출)
  'description', // 거래내용 / 적요
  'merchant', // 가맹점 / 거래처 / 받는분
  'balance', // 잔액
  'bank', // 은행명
  'card', // 카드사
  'category', // 카테고리
  'memo', // 메모
] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];

export const IMPORT_FIELD_LABELS: Record<ImportField, string> = {
  datetime: '거래일시',
  time: '거래시각',
  deposit: '입금액',
  withdrawal: '출금액',
  amount: '거래금액',
  direction: '입출금 구분',
  description: '거래내용',
  merchant: '가맹점/거래처',
  balance: '잔액',
  bank: '은행명',
  card: '카드사',
  category: '카테고리',
  memo: '메모',
};

/** 필드 → 열 인덱스 */
export type ColumnMapping = Partial<Record<ImportField, number>>;

export interface MappingOptions {
  /** 금액열만 있고 부호/구분이 없을 때 양수를 무엇으로 볼지 (카드 명세서는 보통 지출) */
  positiveAmountAs: 'EXPENSE' | 'INCOME';
}

const HEADER_KEYWORDS: Record<ImportField, RegExp> = {
  datetime:
    /^(거래\s*일시|거래\s*일자|거래일|이용\s*일시|이용\s*일자|이용일|승인\s*일시|승인\s*일자|승인일|사용일|일자|날짜|일시|date|transaction\s*date)$/i,
  time: /^(거래\s*시각|거래\s*시간|시간|시각|승인\s*시각|이용\s*시간|time)$/i,
  deposit: /^(입금\s*액?|입금\s*금액|맡기신\s*금액|받은\s*금액|deposit|credit)(\(원\))?$/i,
  withdrawal:
    /^(출금\s*액?|출금\s*금액|찾으신\s*금액|보낸\s*금액|지급\s*금액|withdrawal|debit)(\(원\))?$/i,
  amount: /^(거래\s*금액|이용\s*금액|승인\s*금액|결제\s*금액|금액|사용\s*금액|amount)(\(원\))?$/i,
  direction: /^(구분|거래\s*구분|입출금\s*구분|입\/출금|수입\/지출|유형|type)$/i,
  description: /^(거래\s*내용|적요|내용|거래\s*기록\s*사항|기재\s*내용|description|내역)$/i,
  merchant:
    /^(가맹점|가맹점\s*명|이용\s*가맹점|거래처|상호|받는\s*분|보낸\s*분|의뢰인|merchant|payee|이용처|사용처)$/i,
  balance: /^(잔액|거래\s*후\s*잔액|잔고|balance)(\(원\))?$/i,
  bank: /^(은행|은행명|금융기관|bank)$/i,
  card: /^(카드|카드사|카드명|카드\s*번호|이용\s*카드|card)$/i,
  category: /^(카테고리|분류|category|대분류)$/i,
  memo: /^(메모|비고|memo|note|거래점)$/i,
};

function normHeader(v: unknown): string {
  return String(v ?? '')
    .replace(/[\s\u00a0]+/g, ' ')
    .replace(/^\s+|\s+$/g, '');
}

/** 헤더 한 칸이 어떤 필드인지 추정 */
export function guessField(header: unknown): ImportField | null {
  const h = normHeader(header);
  if (!h) return null;
  for (const f of IMPORT_FIELDS) {
    if (HEADER_KEYWORDS[f].test(h)) return f;
  }
  return null;
}

/**
 * 은행 엑셀은 위쪽에 제목·계좌정보 행이 있는 경우가 많아, 상위 30행 중
 * 헤더 키워드가 가장 많이 일치하는 행을 헤더로 선택한다.
 */
export function detectHeaderRow(rows: unknown[][]): number {
  let best = 0;
  let bestScore = -1;
  const limit = Math.min(rows.length, 30);
  for (let i = 0; i < limit; i++) {
    const score = (rows[i] ?? []).filter((c) => guessField(c) !== null).length;
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best;
}

export function autoDetectMapping(headers: unknown[]): ColumnMapping {
  const mapping: ColumnMapping = {};
  headers.forEach((h, idx) => {
    const f = guessField(h);
    if (f && mapping[f] === undefined) mapping[f] = idx;
  });
  return mapping;
}

/** 같은 양식 파일을 다시 올렸을 때 저장된 매핑을 찾기 위한 헤더 지문 */
export function headerSignature(headers: unknown[]): string {
  return headers.map((h) => normHeader(h).toLowerCase()).join('|');
}

export interface MappingValidation {
  ok: boolean;
  errors: string[];
}

export function validateMapping(m: ColumnMapping): MappingValidation {
  const errors: string[] = [];
  if (m.datetime === undefined) errors.push('거래일시(또는 거래일자) 열을 지정해 주세요.');
  const hasSplit = m.deposit !== undefined || m.withdrawal !== undefined;
  if (!hasSplit && m.amount === undefined)
    errors.push('금액 열(거래금액 또는 입금액/출금액)을 지정해 주세요.');
  return { ok: errors.length === 0, errors };
}

export interface ImportDraft {
  occurredAt: Date;
  dateOnly: boolean;
  type: 'INCOME' | 'EXPENSE';
  amount: string;
  merchant: string | null;
  memo: string | null;
  institution: string | null;
  categoryName: string | null;
  balance: string | null;
}

export type RowResult =
  | { ok: true; draft: ImportDraft }
  | { ok: false; errors: string[]; skip?: boolean };

const INCOME_WORDS = /(입금|수입|income|credit|받음|환급|취소)/i;
const EXPENSE_WORDS = /(출금|지출|expense|debit|결제|승인|사용|이체)/i;

/** 한 행을 거래 초안으로 변환 */
export function mapRowToDraft(
  row: unknown[],
  mapping: ColumnMapping,
  opts: MappingOptions,
): RowResult {
  const cell = (f: ImportField) =>
    mapping[f] === undefined ? undefined : row[mapping[f] as number];
  const errors: string[] = [];
  const isEmpty = row.every((c) => c === null || c === undefined || String(c).trim() === '');
  if (isEmpty) return { ok: false, errors: ['빈 행'], skip: true };

  const dt = parseFlexibleDate(cell('datetime'), cell('time'));
  if (!dt) errors.push(`날짜를 인식할 수 없습니다: "${String(cell('datetime') ?? '')}"`);

  let type: 'INCOME' | 'EXPENSE' | null = null;
  let amount: Decimal | null = null;
  if (mapping.deposit !== undefined || mapping.withdrawal !== undefined) {
    const dep = parseAmount(cell('deposit'));
    const wd = parseAmount(cell('withdrawal'));
    if (dep && dep.gt(0)) {
      type = 'INCOME';
      amount = dep;
    } else if (wd && wd.gt(0)) {
      type = 'EXPENSE';
      amount = wd;
    } else if (mapping.amount === undefined) {
      const depRaw = String(cell('deposit') ?? '').trim();
      const wdRaw = String(cell('withdrawal') ?? '').trim();
      if ((depRaw && !dep) || (wdRaw && !wd))
        errors.push(`금액을 숫자로 인식할 수 없습니다: "${depRaw || wdRaw}"`);
      else errors.push('입금액과 출금액이 모두 비어 있거나 0입니다.');
    }
  }
  if (!amount && mapping.amount !== undefined) {
    const raw = cell('amount');
    const a = parseAmount(raw);
    if (!a) errors.push(`금액을 숫자로 인식할 수 없습니다: "${String(raw ?? '')}"`);
    else if (a.isZero()) errors.push('금액이 0입니다.');
    else {
      const dir = String(cell('direction') ?? '');
      if (a.isNegative()) type = 'EXPENSE';
      else if (dir && INCOME_WORDS.test(dir) && !/출금/.test(dir)) type = 'INCOME';
      else if (dir && EXPENSE_WORDS.test(dir)) type = 'EXPENSE';
      else type = opts.positiveAmountAs;
      amount = a.abs();
    }
  }

  if (errors.length || !dt || !amount || !type)
    return { ok: false, errors: errors.length ? errors : ['금액 정보가 없습니다.'] };

  const text = (f: ImportField) => {
    const v = cell(f);
    const s = v === undefined || v === null ? '' : String(v).trim();
    return s ? s.slice(0, 120) : null;
  };
  const merchant = text('merchant') ?? text('description');
  const memoParts = [
    mapping.merchant !== undefined ? text('description') : null,
    text('memo'),
  ].filter(Boolean);
  const bal = parseAmount(cell('balance'));
  return {
    ok: true,
    draft: {
      occurredAt: dt.date,
      dateOnly: !dt.hasTime,
      type,
      amount: amount.toFixed(2),
      merchant,
      memo: memoParts.length ? memoParts.join(' / ') : null,
      institution: text('bank') ?? text('card'),
      categoryName: text('category'),
      balance: bal ? bal.toFixed(2) : null,
    },
  };
}
