import { beforeEach, describe, expect, it } from 'vitest';
import { createUser, prisma, resetDb } from './helpers';

beforeEach(resetDb);

describe('거래 CRUD', () => {
  it('등록 시 거래처로 자동 분류, 금액은 Decimal 문자열', async () => {
    const u = await createUser();
    const r = await u
      .post('/api/transactions', {
        occurredAt: '2026-11-20T03:00:00Z',
        amount: '4,500',
        type: 'EXPENSE',
        merchant: '스타벅스 역삼',
        paymentMethod: '신용카드',
      })
      .expect(201);
    expect(r.body.amount).toBe('4500.00');
    expect(r.body.category.name).toBe('카페');
    expect(r.body.source).toBe('MANUAL');
  });

  it('잘못된 금액·날짜 거부', async () => {
    const u = await createUser();
    await u
      .post('/api/transactions', { occurredAt: 'x', amount: 100, type: 'EXPENSE' })
      .expect(400);
    await u
      .post('/api/transactions', { occurredAt: new Date(), amount: -100, type: 'EXPENSE' })
      .expect(400);
    await u
      .post('/api/transactions', { occurredAt: new Date(), amount: 0, type: 'EXPENSE' })
      .expect(400);
  });

  it('수정·삭제, 카테고리 수정 시 학습되어 다음 거래에 적용', async () => {
    const u = await createUser();
    const cats = (await u.get('/api/categories')).body;
    const food = cats.find((c: any) => c.name === '식비');
    const t = (
      await u.post('/api/transactions', {
        occurredAt: new Date(),
        amount: 6000,
        type: 'EXPENSE',
        merchant: '동네빵집',
      })
    ).body;
    expect(t.category.name).toBe('기타');
    const upd = await u
      .patch(`/api/transactions/${t.id}`, { categoryId: food.id, memo: '아침' })
      .expect(200);
    expect(upd.body.category.name).toBe('식비');
    const t2 = (
      await u.post('/api/transactions', {
        occurredAt: new Date(),
        amount: 7000,
        type: 'EXPENSE',
        merchant: '동네빵집',
      })
    ).body;
    expect(t2.category.name).toBe('식비');
    await u.del(`/api/transactions/${t.id}`).expect(204);
    await u.get(`/api/transactions/${t.id}`).expect(404);
  });

  it('검색·필터·페이지', async () => {
    const u = await createUser();
    for (const [m, a, type] of [
      ['쿠팡', 30000, 'EXPENSE'],
      ['쿠팡', 12000, 'EXPENSE'],
      ['회사', 3000000, 'INCOME'],
      ['GS25', 2500, 'EXPENSE'],
    ] as const) {
      await u
        .post('/api/transactions', {
          occurredAt: '2026-11-10T03:00:00Z',
          amount: a,
          type,
          merchant: m,
        })
        .expect(201);
    }
    expect((await u.get('/api/transactions?q=쿠팡')).body.total).toBe(2);
    expect((await u.get('/api/transactions?type=INCOME')).body.total).toBe(1);
    expect((await u.get('/api/transactions?minAmount=10000&maxAmount=40000')).body.total).toBe(2);
    const p = (await u.get('/api/transactions?pageSize=3&page=2')).body;
    expect(p.items).toHaveLength(1);
  });

  it('오프라인 재전송(같은 clientRequestId)은 한 번만 등록', async () => {
    const u = await createUser();
    const body = {
      occurredAt: new Date(),
      amount: 1000,
      type: 'EXPENSE',
      clientRequestId: 'offline-1',
    };
    const a = await u.post('/api/transactions', body).expect(201);
    const b = await u.post('/api/transactions', body).expect(200);
    expect(a.body.id).toBe(b.body.id);
  });

  it('반복 거래 설정 시 정기 거래가 함께 생성', async () => {
    const u = await createUser();
    await u
      .post('/api/transactions', {
        occurredAt: '2026-11-03T03:00:00Z',
        amount: 17000,
        type: 'EXPENSE',
        merchant: '넷플릭스',
        repeat: { frequency: 'MONTHLY', isSubscription: true },
      })
      .expect(201);
    const rec = (await u.get('/api/recurring')).body;
    expect(rec.items).toHaveLength(1);
    expect(rec.items[0].dayOfPeriod).toBe(3);
    expect(rec.monthlySubscriptionTotal).toBe('17000.00');
  });
});

describe('사용자별 데이터 분리', () => {
  it('다른 사용자의 거래·카테고리·영수증에 접근할 수 없다', async () => {
    const a = await createUser('김에이');
    const b = await createUser('이비');
    const t = (
      await a.post('/api/transactions', {
        occurredAt: new Date(),
        amount: 5000,
        type: 'EXPENSE',
        merchant: 'A의 거래',
      })
    ).body;
    await b.get(`/api/transactions/${t.id}`).expect(404);
    await b.patch(`/api/transactions/${t.id}`, { amount: 1 }).expect(404);
    await b.del(`/api/transactions/${t.id}`).expect(404);
    await b.get(`/api/transactions/${t.id}/receipt`).expect(404);
    expect((await b.get('/api/transactions')).body.total).toBe(0);
    // B가 A의 카테고리 ID 로 거래를 만들 수 없음
    const aCat = (await a.get('/api/categories')).body[0];
    await b
      .post('/api/transactions', {
        occurredAt: new Date(),
        amount: 1,
        type: 'EXPENSE',
        categoryId: aCat.id,
      })
      .expect(400);
    await b.patch(`/api/categories/${aCat.id}`, { name: '해킹' }).expect(404);
    expect(
      (await prisma.transaction.findUniqueOrThrow({ where: { id: t.id } })).amount.toString(),
    ).toBe('5000');
  });
});

describe('영수증 첨부', () => {
  it('이미지 업로드·다운로드·삭제, 허용되지 않은 형식 거부', async () => {
    const u = await createUser();
    const t = (
      await u.post('/api/transactions', { occurredAt: new Date(), amount: 5000, type: 'EXPENSE' })
    ).body;
    const png = Buffer.from(
      '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da6364f8ff1f0003030200ef9a8d4e0000000049454e44ae426082',
      'hex',
    );
    const up = await u.upload(`/api/transactions/${t.id}/receipt`, png, 'receipt.png').expect(200);
    expect(up.body.hasReceipt).toBe(true);
    const get = await u.get(`/api/transactions/${t.id}/receipt`).expect(200);
    expect(get.headers['content-type']).toContain('image/png');
    await u.upload(`/api/transactions/${t.id}/receipt`, Buffer.from('MZ'), 'virus.exe').expect(400);
    await u.del(`/api/transactions/${t.id}/receipt`).expect(204);
  });
});
