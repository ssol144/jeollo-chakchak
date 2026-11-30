import { describe, expect, it } from 'vitest';
import { classifyTransaction, merchantRuleKey } from './classifier';
import { buildDedupeKey, isLikelyDuplicate } from './dedupe';
import { formatKRW, parseAmount, changeRate } from './money';
import { parseFlexibleDate, monthRange, toKstParts, shiftMonth, kstDate } from './dates';
import { computeBudgetProgress, crossedThresholds } from './budget';
import { buildMonthlyReport, categoryBreakdown, computeTotals, groupSeries } from './stats';
import { nextOccurrence } from './recurring';
import {
  autoDetectMapping,
  detectHeaderRow,
  mapRowToDraft,
  validateMapping,
} from './excel/columns';

describe('금액', () => {
  it.each([
    ['12,500', '12500'],
    ['₩12,500', '12500'],
    ['12,500원', '12500'],
    ['-3,000', '-3000'],
    ['(3,000)', '-3000'],
    [12500.5, '12500.5'],
  ])('parseAmount(%s)', (input, expected) => {
    expect(parseAmount(input)!.toString()).toBe(expected);
  });
  it('잘못된 값은 null', () => {
    expect(parseAmount('만원')).toBeNull();
    expect(parseAmount('')).toBeNull();
  });
  it('부동소수점 오류 없음', () => {
    expect(
      computeTotals([
        { occurredAt: new Date(), amount: '0.1', type: 'EXPENSE' },
        { occurredAt: new Date(), amount: '0.2', type: 'EXPENSE' },
      ]).expense,
    ).toBe('0.30');
  });
  it('formatKRW / changeRate', () => {
    expect(formatKRW('1234567.00')).toBe('1,234,567원');
    expect(changeRate(120, 100)).toBe(20);
    expect(changeRate(100, 0)).toBeNull();
  });
});

describe('날짜 (KST)', () => {
  it.each(['2026-11-24', '2026.11.24', '2026/11/24', '20261124', '2026년 11월 24일', '26.11.24'])(
    '%s',
    (s) => {
      const r = parseFlexibleDate(s)!;
      const p = toKstParts(r.date);
      expect([p.year, p.month, p.day]).toEqual([2026, 11, 24]);
      expect(r.hasTime).toBe(false);
    },
  );
  it('시간 포함 / 별도 시간 열 / 엑셀 일련번호', () => {
    expect(toKstParts(parseFlexibleDate('2026-11-24 13:05:10')!.date).hour).toBe(13);
    expect(toKstParts(parseFlexibleDate('2026.11.24', '오후 1:05')!.date).hour).toBe(13);
    const serial = parseFlexibleDate(46350)!; // 2026-11-24
    expect(toKstParts(serial.date).day).toBe(24);
  });
  it('존재하지 않는 날짜는 null', () => {
    expect(parseFlexibleDate('2026-02-30')).toBeNull();
  });
  it('월 범위는 KST 자정 기준', () => {
    const { start, end } = monthRange('2026-11');
    expect(start.toISOString()).toBe('2026-10-31T15:00:00.000Z');
    expect(end.toISOString()).toBe('2026-11-30T15:00:00.000Z');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  });
});

describe('자동 분류', () => {
  it.each([
    ['스타벅스강남점', '카페'],
    ['쿠팡', '쇼핑'],
    ['배달의민족', '식비'],
    ['GS25역삼점', '식비'],
    ['카카오T 택시', '교통'],
    ['넷플릭스', '구독'],
    ['KT통신요금', '통신'],
    ['서울내과의원', '의료'],
    ['알수없는가게', '기타'],
  ])('%s → %s', (merchant, cat) => {
    expect(classifyTransaction({ type: 'EXPENSE', merchant }).categoryName).toBe(cat);
  });
  it('짧은 영문 키워드는 단어 일치만 (cu가 아닌 단어에 포함돼도 오분류 X)', () => {
    expect(classifyTransaction({ type: 'EXPENSE', merchant: 'CURVE STUDIO' }).categoryName).toBe(
      '기타',
    );
  });
  it('수입 분류', () => {
    expect(classifyTransaction({ type: 'INCOME', merchant: '(주)회사 급여' }).categoryName).toBe(
      '급여',
    );
  });
  it('사용자 학습 규칙이 기본 규칙보다 우선', () => {
    const rules = { [merchantRuleKey('스타벅스')]: '식비' };
    const r = classifyTransaction({ type: 'EXPENSE', merchant: '스타벅스' }, rules);
    expect(r).toMatchObject({ categoryName: '식비', by: 'user' });
  });
});

describe('중복 탐지', () => {
  const t = {
    type: 'EXPENSE' as const,
    amount: '12500',
    occurredAt: kstDate(2026, 11, 24, 12, 30),
    cardLast4: '1234',
    merchant: '스타벅스강남점',
  };
  it('문자와 알림이 같은 거래면 같은 키', () => {
    expect(buildDedupeKey(t)).toBe(
      buildDedupeKey({ ...t, amount: '12500.00', merchant: '스타벅스' }),
    );
  });
  it('엑셀(날짜만)과 문자(시각 포함)도 중복으로 판단', () => {
    expect(
      isLikelyDuplicate(t, {
        ...t,
        occurredAt: kstDate(2026, 11, 24),
        dateOnly: true,
        cardLast4: null,
        merchant: '스타벅스',
      }),
    ).toBe(true);
  });
  it('금액이나 카드가 다르면 중복 아님', () => {
    expect(isLikelyDuplicate(t, { ...t, amount: '12000' })).toBe(false);
    expect(isLikelyDuplicate(t, { ...t, cardLast4: '9999' })).toBe(false);
  });
});

describe('예산', () => {
  it('소진율·남은 금액·경고 단계', () => {
    const now = kstDate(2026, 11, 21, 12);
    const p = computeBudgetProgress('2026-11', '1000000', '920000', now);
    expect(p.ratio).toBe(0.92);
    expect(p.level).toBe('WARN_90');
    expect(p.remaining).toBe('80000.00');
    expect(p.daysLeft).toBe(10);
    expect(p.dailyAllowance).toBe('8000.00');
    expect(computeBudgetProgress('2026-11', '100', '150', now).level).toBe('OVER');
  });
  it('임계값 통과 감지', () => {
    expect(crossedThresholds(0.5, 0.95)).toEqual(['WARN_70', 'WARN_90']);
    expect(crossedThresholds(0.95, 1.2)).toEqual(['OVER']);
    expect(crossedThresholds(0.75, 0.8)).toEqual([]);
  });
});

describe('통계', () => {
  const tx = [
    {
      occurredAt: kstDate(2026, 11, 1, 10),
      amount: '3000000',
      type: 'INCOME' as const,
      categoryName: '급여',
      categoryId: 'c1',
    },
    {
      occurredAt: kstDate(2026, 11, 2, 10),
      amount: '50000',
      type: 'EXPENSE' as const,
      categoryName: '식비',
      categoryId: 'c2',
    },
    {
      occurredAt: kstDate(2026, 11, 2, 11),
      amount: '150000',
      type: 'EXPENSE' as const,
      categoryName: '쇼핑',
      categoryId: 'c3',
    },
    {
      occurredAt: kstDate(2026, 11, 3, 11),
      amount: '500000',
      type: 'TRANSFER' as const,
      categoryName: null,
    },
    {
      occurredAt: kstDate(2026, 11, 3, 12),
      amount: '99999',
      type: 'EXPENSE' as const,
      status: 'CANCELLED' as const,
    },
  ];
  it('이체·취소 건은 수입/지출에서 제외', () => {
    expect(computeTotals(tx)).toEqual({
      income: '3000000.00',
      expense: '200000.00',
      savings: '2800000.00',
      savingsRate: 93.3,
    });
  });
  it('일별 그룹', () => {
    expect(groupSeries(tx, 'day').map((p) => p.key)).toEqual(['2026-11-01', '2026-11-02']);
  });
  it('카테고리 비율', () => {
    const b = categoryBreakdown(tx);
    expect(b[0]).toMatchObject({ categoryName: '쇼핑', ratio: 75 });
  });
  it('월간 리포트 문장', () => {
    const prev = [
      {
        occurredAt: kstDate(2026, 10, 2),
        amount: '100000',
        type: 'EXPENSE' as const,
        categoryName: '식비',
      },
    ];
    const r = buildMonthlyReport('2026-11', tx, prev);
    expect(r.expenseChangeRate).toBe(100);
    expect(r.lines[1]).toContain('100% 늘었어요');
    expect(r.biggestIncrease?.categoryName).toBe('쇼핑');
  });
});

describe('정기 거래 다음 날짜', () => {
  it('매월 31일 → 30일까지 있는 달은 말일', () => {
    const d = nextOccurrence('MONTHLY', 31, kstDate(2026, 11, 2));
    expect(toKstParts(d)).toMatchObject({ month: 11, day: 30 });
  });
  it('이미 지난 날짜면 다음 달', () => {
    const d = nextOccurrence('MONTHLY', 10, kstDate(2026, 11, 24));
    expect(toKstParts(d)).toMatchObject({ month: 12, day: 10 });
  });
  it('매주 월요일', () => {
    const d = nextOccurrence('WEEKLY', 1, kstDate(2026, 11, 25)); // 수요일
    expect(toKstParts(d)).toMatchObject({ day: 30, weekday: 1 });
  });
});

describe('엑셀 열 인식', () => {
  const rows = [
    ['거래내역조회', '', '', '', ''],
    ['계좌번호', '123-***-456', '', '', ''],
    ['거래일시', '적요', '출금액', '입금액', '잔액'],
    ['2026.11.24 12:30:00', '스타벅스', '5,500', '0', '994,500'],
    ['2026.11.25 09:00:00', '급여', '0', '3,000,000', '3,994,500'],
    ['합계', '', '5,500', '3,000,000', ''],
  ];
  it('제목 행을 건너뛰고 헤더 행 탐지', () => {
    expect(detectHeaderRow(rows)).toBe(2);
  });
  it('열 자동 매핑 + 행 변환', () => {
    const m = autoDetectMapping(rows[2]);
    expect(m).toMatchObject({ datetime: 0, description: 1, withdrawal: 2, deposit: 3, balance: 4 });
    expect(validateMapping(m).ok).toBe(true);
    const r1 = mapRowToDraft(rows[3], m, { positiveAmountAs: 'EXPENSE' });
    expect(r1.ok && r1.draft).toMatchObject({
      type: 'EXPENSE',
      amount: '5500.00',
      merchant: '스타벅스',
      dateOnly: false,
    });
    const r2 = mapRowToDraft(rows[4], m, { positiveAmountAs: 'EXPENSE' });
    expect(r2.ok && r2.draft.type).toBe('INCOME');
    const bad = mapRowToDraft(rows[5], m, { positiveAmountAs: 'EXPENSE' });
    expect(bad.ok).toBe(false);
  });
  it('금액 한 열 + 부호', () => {
    const m = { datetime: 0, amount: 1, merchant: 2 };
    const r = mapRowToDraft(['2026-11-24', '-12,000', '쿠팡'], m, { positiveAmountAs: 'INCOME' });
    expect(r.ok && r.draft).toMatchObject({ type: 'EXPENSE', amount: '12000.00' });
  });
  it('필수 열 누락 검증', () => {
    expect(validateMapping({ description: 1 }).errors).toHaveLength(2);
  });
});
