import { beforeEach, describe, expect, it } from 'vitest';
import { monthKey } from '@jeollo/shared';
import { createUser, resetDb } from './helpers';

beforeEach(resetDb);

describe('예산', () => {
  it('월 전체·카테고리 예산, 소진율, 단계별 알림(70/90/초과), 알림 OFF 존중', async () => {
    const u = await createUser();
    const month = monthKey(new Date());
    const cats = (await u.get('/api/categories')).body;
    const food = cats.find((c: any) => c.name === '식비');
    const cafe = cats.find((c: any) => c.name === '카페');
    await u.patch('/api/settings', { notificationPrefs: { BUDGET_70: false } }).expect(200);
    await u
      .put('/api/budgets', {
        month,
        total: 100000,
        categories: [
          { categoryId: food.id, amount: 50000 },
          { categoryId: cafe.id, amount: 10000 },
        ],
      })
      .expect(200);
    await u
      .post('/api/transactions', {
        occurredAt: new Date(),
        amount: 46000,
        type: 'EXPENSE',
        categoryId: food.id,
      })
      .expect(201);
    await u
      .post('/api/transactions', {
        occurredAt: new Date(),
        amount: 12000,
        type: 'EXPENSE',
        categoryId: cafe.id,
      })
      .expect(201);
    const b = (await u.get(`/api/budgets?month=${month}`)).body;
    expect(b.total).toMatchObject({ spent: '58000.00', remaining: '42000.00', level: 'OK' });
    const foodB = b.categories.find((c: any) => c.categoryName === '식비');
    expect(foodB).toMatchObject({ ratio: 0.92, level: 'WARN_90' });
    expect(b.categories.find((c: any) => c.categoryName === '카페').level).toBe('OVER');
    const types = (await u.get('/api/notifications')).body.map((n: any) => n.type);
    expect(types).toContain('BUDGET_90');
    expect(types).toContain('BUDGET_OVER');
    expect(types).not.toContain('BUDGET_70'); // 사용자가 끔
    // 같은 단계 알림은 반복 생성되지 않음
    await u
      .post('/api/transactions', {
        occurredAt: new Date(),
        amount: 100,
        type: 'EXPENSE',
        categoryId: cafe.id,
      })
      .expect(201);
    expect(
      (await u.get('/api/notifications')).body.filter((n: any) => n.type === 'BUDGET_OVER'),
    ).toHaveLength(1);
  });

  it('전월 예산 복사', async () => {
    const u = await createUser();
    await u.put('/api/budgets', { month: '2026-10', total: 1500000 }).expect(200);
    const r = await u.post('/api/budgets/copy', { from: '2026-10', to: '2026-11' }).expect(200);
    expect(r.body.total.budget).toBe('1500000.00');
    await u.post('/api/budgets/copy', { from: '2026-01', to: '2026-11' }).expect(400);
  });
});

describe('통계', () => {
  it('월 요약·전월 대비 증감률·저축률·카테고리 비율·연간', async () => {
    const u = await createUser();
    const add = (d: string, amount: number, type: string, merchant: string) =>
      u.post('/api/transactions', { occurredAt: d, amount, type, merchant }).expect(201);
    await add('2026-10-05T03:00:00Z', 100000, 'EXPENSE', '쿠팡');
    await add('2026-11-01T03:00:00Z', 3000000, 'INCOME', '급여');
    await add('2026-11-03T03:00:00Z', 150000, 'EXPENSE', '쿠팡');
    await add('2026-11-04T03:00:00Z', 50000, 'EXPENSE', '배달의민족');
    await add('2026-11-04T05:00:00Z', 70000, 'TRANSFER', '내 적금');
    const s = (await u.get('/api/stats/summary?month=2026-11')).body;
    expect(s.totals).toEqual({
      income: '3000000.00',
      expense: '200000.00',
      savings: '2800000.00',
      savingsRate: 93.3,
    });
    expect(s.expenseChangeRate).toBe(100);
    const cats = (await u.get('/api/stats/categories?month=2026-11')).body;
    expect(cats[0]).toMatchObject({ categoryName: '쇼핑', ratio: 75 });
    const daily = (
      await u.get(
        '/api/stats/series?unit=day&from=2026-11-01T00:00:00%2B09:00&to=2026-12-01T00:00:00%2B09:00',
      )
    ).body;
    expect(daily.map((d: any) => d.key)).toEqual(['2026-11-01', '2026-11-03', '2026-11-04']);
    const y = (await u.get('/api/stats/yearly?year=2026')).body;
    expect(y.months[10].expense).toBe('200000.00');
    const report = (await u.get('/api/stats/report?month=2026-11')).body;
    expect(report.lines.join(' ')).toContain('100% 늘었어요');
  });

  it('대시보드 한 번에 조회 (자산·예산·최근 거래·연동 상태)', async () => {
    const u = await createUser();
    await u.post('/api/assets', { name: '청약통장', type: 'SAVINGS', value: 5000000 }).expect(201);
    await u
      .post('/api/liabilities', { name: '전세대출', type: 'LOAN', balance: 2000000 })
      .expect(201);
    await u
      .post('/api/transactions', {
        occurredAt: new Date(),
        amount: 10000,
        type: 'EXPENSE',
        merchant: 'CU',
      })
      .expect(201);
    const d = (await u.get('/api/dashboard')).body;
    expect(d.netWorth).toMatchObject({
      totalAssets: '5000000.00',
      totalLiabilities: '2000000.00',
      netWorth: '3000000.00',
    });
    expect(d.recentTransactions).toHaveLength(1);
    expect(d.totals.expense).toBe('10000.00');
  });
});

describe('정기 지출', () => {
  it('예정일이 지난 정기 지출은 자동 등록되고 다음 예정일로 이동', async () => {
    const u = await createUser();
    const past = new Date(Date.now() - 40 * 86400000);
    const r = await u
      .post('/api/recurring', {
        name: '헬스장',
        amount: 50000,
        type: 'EXPENSE',
        frequency: 'MONTHLY',
        dayOfPeriod: past.getDate(),
        startDate: past.toISOString(),
        isSubscription: true,
      })
      .expect(201);
    expect(new Date(r.body.nextDate).getTime()).toBeLessThan(Date.now());
    await u.get('/api/dashboard').expect(200); // 화면 진입 시 처리
    const list = (await u.get('/api/transactions?source=RECURRING')).body;
    expect(list.total).toBeGreaterThanOrEqual(1);
    const rec = (await u.get('/api/recurring')).body.items[0];
    expect(new Date(rec.nextDate).getTime()).toBeGreaterThan(Date.now());
  });
});
