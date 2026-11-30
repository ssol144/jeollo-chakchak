import { describe, expect, it } from 'vitest';
import { parseFinancialMessage } from './parsers/sms';
import { parseFinancialNotification } from './parsers/notification';
import { toKstParts } from './dates';

// 모든 문자 예시는 테스트용 가상 데이터입니다 (실제 금융정보 아님)
const received = new Date('2026-11-25T03:00:00Z'); // KST 2026-11-25 12:00

describe('카드 승인 문자', () => {
  it('신한카드 한 줄 형식', () => {
    const r = parseFinancialMessage(
      '[Web발신]\n신한카드(1234)승인 홍*동 12,500원(일시불)11/24 12:30 스타벅스강남점 누적1,234,560원',
      received,
    )!;
    expect(r.kind).toBe('CARD_APPROVAL');
    expect(r.transactionType).toBe('EXPENSE');
    expect(r.amount).toBe('12500.00');
    expect(r.institution).toBe('신한카드');
    expect(r.cardLast4).toBe('1234');
    expect(r.merchant).toBe('스타벅스강남점');
    expect(r.installment).toBe('일시불');
    const p = toKstParts(r.occurredAt);
    expect([p.year, p.month, p.day, p.hour, p.minute]).toEqual([2026, 11, 24, 12, 30]);
  });

  it('KB국민카드 여러 줄 형식', () => {
    const r = parseFinancialMessage(
      '[Web발신]\nKB국민카드1234승인\n홍*동님\n45,000원 일시불\n11/24 13:05\n쿠팡\n누적1,500,000원',
      received,
    )!;
    expect(r.kind).toBe('CARD_APPROVAL');
    expect(r.amount).toBe('45000.00');
    expect(r.institution).toBe('KB국민카드');
    expect(r.cardLast4).toBe('1234');
    expect(r.merchant).toBe('쿠팡');
  });

  it('삼성카드 - 누적금액을 거래금액으로 오인하지 않음', () => {
    const r = parseFinancialMessage(
      '[Web발신]\n삼성카드 승인 1234\n8,900원 일시불\n11/24 14:22 GS25역삼점\n누적 500,000원',
      received,
    )!;
    expect(r.amount).toBe('8900.00');
    expect(r.merchant).toBe('GS25역삼점');
  });

  it('현대카드 할부', () => {
    const r = parseFinancialMessage(
      '[Web발신]\n현대카드 M 승인\n홍*동\n320,000원 3개월\n11/24 19:40\n하이마트\n누적 890,000원',
      received,
    )!;
    expect(r.amount).toBe('320000.00');
    expect(r.installment).toBe('3개월');
    expect(r.merchant).toBe('하이마트');
  });

  it('롯데카드 승인취소', () => {
    const r = parseFinancialMessage(
      '[Web발신]\n롯데카드 승인취소 1234 홍*동 12,500원 11/24 15:00 스타벅스',
      received,
    )!;
    expect(r.kind).toBe('CARD_CANCEL');
    expect(r.isCancel).toBe(true);
    expect(r.amount).toBe('12500.00');
    expect(r.merchant).toBe('스타벅스');
  });

  it('체크카드는 결제수단이 체크카드', () => {
    const r = parseFinancialMessage(
      '하나카드 체크승인 홍*동 5,500원 11/25 08:10 이디야커피',
      received,
    )!;
    expect(r.paymentMethod).toBe('체크카드');
    expect(r.merchant).toBe('이디야커피');
  });
});

describe('계좌 입출금 문자', () => {
  it('KB 입금 (줄 단위, 원 표기 없음)', () => {
    const r = parseFinancialMessage(
      '[KB]11/25 09:00\n123456**789\n홍*동\n입금\n3,000,000\n잔액5,123,000\n급여',
      received,
    )!;
    expect(r.kind).toBe('DEPOSIT');
    expect(r.transactionType).toBe('INCOME');
    expect(r.amount).toBe('3000000.00');
    expect(r.balance).toBe('5123000.00');
    expect(r.institution).toBe('KB국민은행');
    expect(r.merchant).toBe('급여');
  });

  it('신한은행 ATM 출금', () => {
    const r = parseFinancialMessage(
      '[신한은행] 11/25 10:11 110-***-123456 출금 50,000원 잔액 1,000,000원 ATM출금',
      received,
    )!;
    expect(r.kind).toBe('ATM');
    expect(r.amount).toBe('50000.00');
    expect(r.accountMasked).toBe('110-***-123456');
    expect(r.paymentMethod).toBe('현금');
  });

  it('우리은행 자동이체', () => {
    const r = parseFinancialMessage(
      '우리은행 11/25 출금 자동이체 55,000원 KT통신요금 잔액 945,000',
      received,
    )!;
    expect(r.kind).toBe('AUTO_TRANSFER');
    expect(r.amount).toBe('55000.00');
    expect(r.merchant).toContain('KT통신요금');
  });

  it('농협 입금 - 입금 뒤에 붙은 금액', () => {
    const r = parseFinancialMessage(
      '농협 입금50,000원 11/25 11:30 352-****-1234-53 홍길동 잔액1,050,000원',
      received,
    )!;
    expect(r.kind).toBe('DEPOSIT');
    expect(r.amount).toBe('50000.00');
    expect(r.merchant).toBe('홍길동');
  });

  it('카카오뱅크 출금 - 상대방 이름', () => {
    const r = parseFinancialMessage(
      '[카카오뱅크] 홍*동(1234) 11/25 12:00 출금 30,000원 김철수',
      received,
    )!;
    expect(r.kind).toBe('WITHDRAWAL');
    expect(r.amount).toBe('30000.00');
    expect(r.institution).toBe('카카오뱅크');
    expect(r.merchant).toBe('김철수');
  });

  it('카드대금 출금 - 상대방(카드사)을 가맹점으로 유지', () => {
    const r = parseFinancialMessage(
      '우리은행 11/25 출금 55,000원 신한카드 잔액 945,000',
      received,
    )!;
    expect(r.kind).toBe('WITHDRAWAL');
    expect(r.merchant).toBe('신한카드');
  });

  it('연도 추정: 1월에 받은 12월 거래 문자는 작년', () => {
    const jan = new Date('2027-01-02T00:00:00Z');
    const r = parseFinancialMessage('신한카드(1234)승인 홍*동 10,000원 12/31 23:50 편의점', jan)!;
    expect(toKstParts(r.occurredAt).year).toBe(2026);
  });
});

describe('금융 거래가 아닌 문자', () => {
  it.each([
    '안녕하세요 내일 3시에 만나요',
    '[Web발신]\n(광고) 신한카드 이벤트! 최대 50% 할인 무료수신거부 080-000-0000',
    '인증번호 [123456] 를 입력해 주세요.',
  ])('무시: %s', (text) => {
    expect(parseFinancialMessage(text, received)).toBeNull();
  });
});

describe('알림 파서', () => {
  it('허용 목록 앱의 알림만 처리', () => {
    const ok = parseFinancialNotification({
      packageName: 'com.shcard.smartpay',
      title: '신한카드 승인',
      text: '홍*동 12,500원 일시불 11/24 12:30 스타벅스',
      postedAt: received,
    });
    expect(ok?.amount).toBe('12500.00');
    expect(ok?.institution).toBe('신한카드');

    const ignored = parseFinancialNotification({
      packageName: 'com.kakao.talk',
      title: '친구',
      text: '12,500원 보냈어',
      postedAt: received,
    });
    expect(ignored).toBeNull();
  });
});
