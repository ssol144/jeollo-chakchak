import { beforeEach, describe, expect, it } from 'vitest';
import { createUser, resetDb } from './helpers';

beforeEach(resetDb);

describe('백업 / 복원 / 동기화', () => {
  it('백업 → 다른 계정에 replace 복원, 같은 백업 merge 시 중복 없음', async () => {
    const a = await createUser();
    const cats = (await a.get('/api/categories')).body;
    await a.post('/api/categories', { name: '반려동물', kind: 'EXPENSE' }).expect(201);
    await a
      .post('/api/transactions', {
        occurredAt: '2026-11-10T03:00:00Z',
        amount: 12345.67,
        type: 'EXPENSE',
        merchant: '동물병원',
        categoryId: cats[10].id,
      })
      .expect(201);
    await a
      .post('/api/transactions', {
        occurredAt: '2026-11-11T03:00:00Z',
        amount: 1000,
        type: 'INCOME',
        merchant: '이자',
      })
      .expect(201);
    await a.put('/api/budgets', { month: '2026-11', total: 500000 }).expect(200);
    await a.post('/api/assets', { name: '주식', type: 'INVESTMENT', value: 1000000 }).expect(201);
    const backup = (await a.get('/api/backup').expect(200)).body;
    expect(backup.format).toBe('jeollo-backup');
    expect(JSON.stringify(backup)).not.toContain('passwordHash');
    expect(JSON.stringify(backup)).not.toContain(a.userId);

    const b = await createUser();
    const r = await b.post('/api/backup/restore', { mode: 'replace', data: backup }).expect(200);
    expect(r.body.restored.transactions).toBe(2);
    const list = (await b.get('/api/transactions')).body.items;
    expect(list.map((t: any) => t.amount).sort()).toEqual(['1000.00', '12345.67']);
    expect((await b.get('/api/categories')).body.map((c: any) => c.name)).toContain('반려동물');
    expect((await b.get('/api/budgets?month=2026-11')).body.total.budget).toBe('500000.00');

    const m = await b.post('/api/backup/restore', { mode: 'merge', data: backup }).expect(200);
    expect(m.body.restored.transactions).toBe(0);
    // 원래 계정은 영향 없음
    expect((await a.get('/api/transactions')).body.total).toBe(2);
  });

  it('잘못된 백업 파일 거부', async () => {
    const u = await createUser();
    await u.post('/api/backup/restore', { mode: 'replace', data: { foo: 1 } }).expect(400);
  });

  it('증분 동기화: since 이후 변경·삭제만 전달', async () => {
    const u = await createUser();
    const t1 = (
      await u.post('/api/transactions', { occurredAt: new Date(), amount: 1000, type: 'EXPENSE' })
    ).body;
    const first = (await u.get('/api/sync/changes')).body;
    expect(first.transactions).toHaveLength(1);
    await new Promise((r) => setTimeout(r, 20));
    await u.post('/api/transactions', { occurredAt: new Date(), amount: 2000, type: 'EXPENSE' });
    await u.del(`/api/transactions/${t1.id}`);
    const next = (await u.get(`/api/sync/changes?since=${encodeURIComponent(first.serverTime)}`))
      .body;
    expect(next.transactions.map((t: any) => t.amount)).toEqual(['2000.00']);
    expect(next.deletedTransactionIds).toEqual([t1.id]);
  });
});
