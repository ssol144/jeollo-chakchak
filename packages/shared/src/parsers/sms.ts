import Decimal from 'decimal.js';
import { detectInstitution, type InstitutionType } from '../institutions';
import { kstDate, toKstParts } from '../dates';

export type MessageKind =
  | 'CARD_APPROVAL'
  | 'CARD_CANCEL'
  | 'DEPOSIT'
  | 'WITHDRAWAL'
  | 'AUTO_TRANSFER'
  | 'ATM';

export interface ParsedFinancialMessage {
  kind: MessageKind;
  /** 가계부 거래 유형 */
  transactionType: 'INCOME' | 'EXPENSE';
  isCancel: boolean;
  amount: string; // "12500.00"
  occurredAt: Date;
  /** 문자에 시각이 있었는지 (없으면 수신 시각 사용) */
  hasExplicitTime: boolean;
  institution: string | null;
  institutionType: InstitutionType | null;
  cardLast4: string | null;
  accountMasked: string | null;
  merchant: string | null;
  balance: string | null;
  installment: string | null;
  paymentMethod: string | null;
  /** 0~1 파싱 신뢰도 */
  confidence: number;
}

const NOISE_PREFIX = /\[(?:Web발신|국외발신|국제발신|광고)\]/g;
const CANCEL_RE = /(승인\s*취소|취소\s*승인|결제\s*취소|매출\s*취소|취소)/;
const APPROVAL_RE = /(승인|결제|사용)/;
const DEPOSIT_RE = /(입금|이체입금|받은\s*돈|급여)/;
const AUTO_RE = /(자동이체|CMS|자동납부)/i;
const ATM_RE = /(ATM|현금\s*인출|CD\s*출금)/i;
const WITHDRAW_RE = /(출금|이체|송금|지급|인출)/;
const AD_RE = /(광고|무료수신거부|이벤트|혜택|할인\s*쿠폰|대출\s*가능|금리\s*인하)/;

/**
 * 금융 거래 문자/알림 본문을 분석해 거래 정보를 추출한다.
 * 금융 거래로 판단되지 않으면 null (→ 앱은 해당 문자를 서버로 보내지 않는다)
 *
 * @param text 문자 또는 알림 본문
 * @param receivedAt 수신 시각 (본문에 연도가 없으므로 연도 추정에 사용)
 */
export function parseFinancialMessage(
  text: string,
  receivedAt: Date = new Date(),
): ParsedFinancialMessage | null {
  if (!text) return null;
  const normalized = text
    .replace(NOISE_PREFIX, '')
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim();
  if (normalized.length < 8 || normalized.length > 400) return null;
  if (AD_RE.test(normalized) && !/승인|입금|출금/.test(normalized)) return null;

  const inst = detectInstitution(normalized);

  // ---- 거래 종류 판별 ----
  let kind: MessageKind | null = null;
  const isCard = inst?.type === 'CARD' || /카드/.test(normalized);
  if (CANCEL_RE.test(normalized) && (isCard || /승인|결제/.test(normalized))) kind = 'CARD_CANCEL';
  else if (isCard && APPROVAL_RE.test(normalized)) kind = 'CARD_APPROVAL';
  else if (ATM_RE.test(normalized) && /출금|인출/.test(normalized)) kind = 'ATM';
  else if (AUTO_RE.test(normalized)) kind = 'AUTO_TRANSFER';
  else if (/입금/.test(normalized)) kind = 'DEPOSIT';
  else if (WITHDRAW_RE.test(normalized)) kind = 'WITHDRAWAL';
  else if (/승인/.test(normalized)) kind = 'CARD_APPROVAL';
  else if (DEPOSIT_RE.test(normalized)) kind = 'DEPOSIT';
  if (!kind) return null;

  // ---- 토큰 추출 ----
  const dateTime = extractDateTime(normalized, receivedAt);
  const balance = extractLabeledNumber(normalized, /잔액|잔고/);
  const amount = extractAmount(normalized);
  if (!amount || amount.lte(0)) return null;

  const cardLast4 = extractCardLast4(normalized);
  const accountMasked = extractAccount(normalized);
  const installmentMatch = normalized.match(/(일시불|\d{1,2}\s*개월)/);
  const merchant = extractMerchant(normalized, dateTime?.endIndex ?? -1, kind);

  const isCancel = kind === 'CARD_CANCEL';
  const transactionType: 'INCOME' | 'EXPENSE' = kind === 'DEPOSIT' ? 'INCOME' : 'EXPENSE';

  let confidence = 0.4;
  if (inst) confidence += 0.2;
  if (dateTime?.hasTime) confidence += 0.15;
  if (merchant) confidence += 0.15;
  if (/원/.test(normalized)) confidence += 0.1;

  const paymentMethod =
    kind === 'CARD_APPROVAL' || kind === 'CARD_CANCEL'
      ? /체크/.test(normalized)
        ? '체크카드'
        : '신용카드'
      : kind === 'ATM'
        ? '현금'
        : kind === 'AUTO_TRANSFER'
          ? '자동이체'
          : '계좌이체';

  return {
    kind,
    transactionType,
    isCancel,
    amount: amount.toFixed(2),
    occurredAt: dateTime?.date ?? receivedAt,
    hasExplicitTime: Boolean(dateTime?.hasTime),
    institution: inst?.name ?? null,
    institutionType: inst?.type ?? (isCard ? 'CARD' : null),
    cardLast4,
    accountMasked,
    merchant,
    balance: balance ? balance.toFixed(2) : null,
    installment: installmentMatch ? installmentMatch[1].replace(/\s+/g, '') : null,
    paymentMethod,
    confidence: Math.min(1, Number(confidence.toFixed(2))),
  };
}

function extractDateTime(
  s: string,
  receivedAt: Date,
): { date: Date; hasTime: boolean; endIndex: number } | null {
  const now = toKstParts(receivedAt);
  // 11/24 12:30 | 11-24 12:30 | 11.24 12:30 | 11월24일 12:30
  const re =
    /(\d{1,2})\s*[/.\-월]\s*(\d{1,2})\s*일?(?:\s*\([^)]*\))?\s*(?:(\d{1,2}):(\d{2})(?::(\d{2}))?)?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    const month = +m[1];
    const day = +m[2];
    if (month < 1 || month > 12 || day < 1 || day > 31) continue;
    // 계좌번호 일부(예: 110-123) 오인 방지: 앞뒤가 숫자/하이픈이면 건너뜀
    const before = s[m.index - 1];
    if (before && /[\d\-*]/.test(before)) continue;
    let year = now.year;
    // 1월에 받은 12월 거래 문자 → 작년
    if (month > now.month + 1) year -= 1;
    const hasTime = m[3] !== undefined;
    const date = kstDate(
      year,
      month,
      day,
      hasTime ? +m[3] : 12,
      hasTime ? +m[4] : 0,
      m[5] ? +m[5] : 0,
    );
    return { date, hasTime, endIndex: m.index + m[0].length };
  }
  // 날짜 없이 시각만 있는 경우 → 수신일 + 시각
  const t = s.match(/(?:^|\s)(\d{1,2}):(\d{2})(?:\s|$)/);
  if (t) {
    const date = kstDate(now.year, now.month, now.day, +t[1], +t[2]);
    return { date, hasTime: true, endIndex: (t.index ?? 0) + t[0].length };
  }
  return null;
}

const NUM = '(\\d{1,3}(?:,\\d{3})+|\\d+)';

function extractLabeledNumber(s: string, label: RegExp): Decimal | null {
  const re = new RegExp(`(?:${label.source})\\s*:?\\s*${NUM}\\s*원?`);
  const m = s.match(re);
  return m ? new Decimal(m[1].replace(/,/g, '')) : null;
}

function extractAmount(s: string): Decimal | null {
  // 금액이 아닌 숫자(날짜·시각·계좌/카드번호·누적·잔액·한도)를 지운 뒤 후보를 찾는다
  const cleaned = s
    .replace(/(누적|잔액|잔고|한도|잔여한도|포인트|적립)\s*:?\s*[\d,]+\s*원?/g, ' ')
    .replace(/\d{1,2}\s*[/.\-월]\s*\d{1,2}\s*일?(\s*\d{1,2}:\d{2}(:\d{2})?)?/g, ' ')
    .replace(/\d{1,2}:\d{2}(:\d{2})?/g, ' ')
    .replace(/[\d*]+(?:-[\d*]+){1,}/g, ' ') // 계좌번호 110-***-123456
    .replace(/\d*\*+\d*/g, ' ') // 마스킹 번호 123456**789
    .replace(/\(\s*\d{3,4}\s*\)/g, ' ') // (1234)
    .replace(/카드\s*\d{4}/g, '카드 ')
    .replace(/\d{1,2}\s*개월/g, ' ');

  // 1순위: "원" 이 붙은 숫자
  const won = cleaned.match(new RegExp(`${NUM}\\s*원`));
  if (won) return new Decimal(won[1].replace(/,/g, ''));
  // 2순위: 입금/출금 키워드 바로 뒤 숫자
  const afterKeyword = cleaned.match(
    new RegExp(`(?:입금|출금|이체|승인|결제|인출)\\s*:?\\s*${NUM}`),
  );
  if (afterKeyword) return new Decimal(afterKeyword[1].replace(/,/g, ''));
  // 3순위: 천 단위 콤마가 있는 첫 숫자
  const comma = cleaned.match(/\d{1,3}(?:,\d{3})+/);
  if (comma) return new Decimal(comma[0].replace(/,/g, ''));
  // 4순위: 단독 줄의 숫자 (KB 형식: "입금\n3000000")
  const lone = cleaned.match(/(?:^|\n)\s*(\d{3,})\s*(?:\n|$)/);
  if (lone) return new Decimal(lone[1]);
  return null;
}

function extractCardLast4(s: string): string | null {
  const m =
    s.match(/카드\s*\(?\s*(\d{4})\s*\)?/) ||
    s.match(/\((\d{4})\)/) ||
    s.match(/\*{2,}\s*(\d{4})(?!\d)/) ||
    s.match(/(\d{4})\s*승인/);
  return m ? m[1] : null;
}

function extractAccount(s: string): string | null {
  const m = s.match(/(\d{2,6}[-*][\d*-]{3,}\d)/) || s.match(/(\d{3,}\*{2,}\d{2,})/);
  return m ? m[1] : null;
}

// 카드 문자에서 발신 카드사명 제거용 (은행 문자에서는 '신한카드' 등이 출금 상대방이므로 지우지 않음)
const CARD_ISSUER_NOISE = /(?:KB|NH|IBK|BC)?\s*[가-힣A-Za-z]*카드(?:\s*[A-Z])?/g;

const MERCHANT_NOISE: RegExp[] = [
  /\[[^\]]*\]/g,
  /[가-힣A-Za-z]\*[가-힣A-Za-z]{1,3}\s*님?/g, // 홍*동, 홍*동님
  /[가-힣]*은행|우체국|새마을금고|신협|카카오뱅크|토스뱅크|케이뱅크/g,
  /승인\s*취소|취소\s*승인|결제\s*취소|승인|취소|결제|사용/g,
  /(누적|잔액|잔고|한도|잔여한도)\s*:?\s*[\d,]+\s*원?/g,
  /[\d,]+\s*원/g,
  /\(?일시불\)?|\(?\d{1,2}\s*개월\)?|할부/g,
  /\d{1,2}\s*[/.\-월]\s*\d{1,2}\s*일?/g,
  /\d{1,2}:\d{2}(:\d{2})?/g,
  /[\d*]+(?:-[\d*]+)+/g,
  /\d*\*+\d*/g,
  /\(\s*\d{3,4}\s*\)/g,
  /\b\d{3,}\b/g,
  /입금|출금|이체|자동이체|송금|지급|체크|해외|국내/g,
  /^(?:KB|신한|우리|하나|농협|NH|IBK)\b/g,
];

function extractMerchant(s: string, afterIndex: number, kind: MessageKind): string | null {
  // 카드 문자는 보통 "일시 + 가맹점" 순서 → 시각 뒤쪽 텍스트를 우선 사용
  const candidates: string[] = [];
  if (afterIndex > 0) candidates.push(s.slice(afterIndex));
  candidates.push(s);
  for (const c of candidates) {
    const lines = c.split('\n');
    for (const rawLine of lines) {
      let line = rawLine;
      if (kind === 'CARD_APPROVAL' || kind === 'CARD_CANCEL')
        line = line.replace(CARD_ISSUER_NOISE, ' ');
      for (const re of MERCHANT_NOISE) line = line.replace(re, ' ');
      line = line.replace(/[|,:]/g, ' ').replace(/\s+/g, ' ').trim();
      if (line.length >= 2 && /[가-힣A-Za-z]/.test(line)) {
        // ATM 출금은 가맹점 대신 'ATM' 표기
        if (kind === 'ATM' && !/ATM/i.test(line)) return 'ATM 출금';
        return line.slice(0, 60);
      }
    }
  }
  if (kind === 'ATM') return 'ATM 출금';
  return null;
}
