import { describe, expect, it } from 'vitest';
import {
  classifySingleTransfer,
  findTransferPairs,
  isSelfTransferPair,
  type TransferCandidate,
} from './transfer';

const base = new Date('2026-11-24T01:00:00Z');
const out: TransferCandidate = {
  type: 'EXPENSE',
  amount: '500000',
  occurredAt: base,
  source: 'SMS',
  institution: 'KB국민은행',
  accountMasked: '123456**789',
  merchant: '홍길동',
  paymentMethod: '계좌이체',
};
const inn: TransferCandidate = {
  type: 'INCOME',
  amount: '500000.00',
  occurredAt: new Date(base.getTime() + 60_000),
  source: 'NOTIFICATION',
  institution: '카카오뱅크',
  accountMasked: '3333-**-1234',
  merchant: '홍길동',
  paymentMethod: '계좌이체',
};

describe('내 계좌 간 이체 판별', () => {
  it('A은행 출금 + B은행 입금(같은 금액, 1분 차이) → 이체 짝', () => {
    expect(isSelfTransferPair(out, inn)).toBe(true);
  });
  it('금액이 다르면 짝 아님', () => {
    expect(isSelfTransferPair(out, { ...inn, amount: '500001' })).toBe(false);
  });
  it('30분을 넘기면 짝 아님', () => {
    expect(
      isSelfTransferPair(out, { ...inn, occurredAt: new Date(base.getTime() + 31 * 60_000) }),
    ).toBe(false);
  });
  it('같은 계좌의 출금/입금(예: 출금 후 환불)은 짝 아님', () => {
    expect(
      isSelfTransferPair(out, { ...inn, institution: 'KB국민은행', accountMasked: '123456**789' }),
    ).toBe(false);
  });
  it('수기 입력 거래는 판정 대상이 아님', () => {
    expect(isSelfTransferPair({ ...out, source: 'MANUAL' }, inn)).toBe(false);
  });
  it('카드 승인과 입금은 짝이 아님 (카드 결제는 실제 지출)', () => {
    expect(isSelfTransferPair({ ...out, paymentMethod: '신용카드' }, inn)).toBe(false);
  });
  it('엑셀(날짜만) 거래는 같은 날이면 짝', () => {
    expect(
      isSelfTransferPair(
        { ...out, source: 'EXCEL', dateOnly: true },
        { ...inn, occurredAt: new Date(base.getTime() + 5 * 3600_000) },
      ),
    ).toBe(true);
  });
  it('묶음 안에서 짝 찾기 - 한 거래는 한 번만 짝지어짐', () => {
    const items = [out, inn, { ...inn, occurredAt: new Date(base.getTime() + 120_000) }];
    expect(findTransferPairs(items)).toEqual([[0, 1]]);
  });
});

describe('단건 판정', () => {
  it('상대방이 본인 이름이면 이체 추정', () => {
    expect(classifySingleTransfer(out, ['홍길동'])).toBe('LIKELY_BY_NAME');
  });
  it('다른 사람 이름이면 일반 거래', () => {
    expect(classifySingleTransfer({ ...out, merchant: '김철수' }, ['홍길동'])).toBe('NONE');
  });
  it('카드대금 출금은 CARD_BILL (카드 승인 건과 이중 계상 방지)', () => {
    expect(classifySingleTransfer({ ...out, merchant: '신한카드' }, ['홍길동'])).toBe('CARD_BILL');
    expect(classifySingleTransfer({ ...out, merchant: '현대카드 대금' }, [])).toBe('CARD_BILL');
  });
  it('카드 승인 자체는 판정 제외', () => {
    expect(
      classifySingleTransfer({ ...out, paymentMethod: '신용카드', merchant: '홍길동' }, ['홍길동']),
    ).toBe('NONE');
  });
});
