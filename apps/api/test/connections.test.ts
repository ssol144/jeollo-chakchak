import { beforeEach, describe, expect, it } from 'vitest';
import { createUser, prisma, resetDb } from './helpers';

beforeEach(resetDb);

describe('금융 연동 (Mock 모드)', () => {
  it('Mock 모드 표시 + 연결 시 가상 계좌·거래 동기화, 토큰은 암호화 저장', async () => {
    const u = await createUser('홍길동');
    const inst = (await u.get('/api/connections/institutions')).body;
    expect(inst.mode).toBe('MOCK');
    expect(inst.notice).toContain('Mock');
    const r = await u
      .post('/api/connections', { institutionCode: 'CARD_SHINHAN', consent: true })
      .expect(201);
    expect(r.body.connection).toMatchObject({ status: 'CONNECTED', isMock: true });
    expect(r.body.connection.accounts[0].type).toBe('CREDIT_CARD');
    expect(r.body.sync.ok).toBe(true);
    const db = await prisma.financialConnection.findFirstOrThrow({ where: { userId: u.userId } });
    expect(db.accessTokenEnc).toMatch(/^v1:/);
    expect(db.accessTokenEnc).not.toContain('mock-at');
    // 재동기화해도 같은 거래가 중복 생성되지 않음
    const before = (await u.get('/api/transactions?pageSize=200')).body.total;
    await u.post(`/api/connections/${r.body.connection.id}/sync`).expect(200);
    expect((await u.get('/api/transactions?pageSize=200')).body.total).toBe(before);
  });

  it('동의 없이 연결 불가, 중복 연결 불가, 미지원 기관 안내', async () => {
    const u = await createUser();
    await u.post('/api/connections', { institutionCode: 'BANK_KB' }).expect(400);
    await u.post('/api/connections', { institutionCode: 'BANK_KB', consent: true }).expect(201);
    await u.post('/api/connections', { institutionCode: 'BANK_KB', consent: true }).expect(409);
    const x = await u
      .post('/api/connections', { institutionCode: 'NOPE', consent: true })
      .expect(502);
    expect(x.body.error).toMatchObject({
      code: 'INSTITUTION_UNSUPPORTED',
      guideId: 'bank-unsupported',
    });
  });

  it('연결 실패 시 원인 코드와 해결 안내 ID 반환', async () => {
    const u = await createUser();
    const r = await u
      .post('/api/connections', {
        institutionCode: 'BANK_WOORI',
        consent: true,
        simulateError: 'INSTITUTION_MAINTENANCE',
      })
      .expect(502);
    expect(r.body.error).toMatchObject({
      code: 'INSTITUTION_MAINTENANCE',
      guideId: 'bank-maintenance',
    });
  });

  it('동기화 실패 → 상태 EXPIRED + 실패 알림 + 재연결로 복구', async () => {
    const u = await createUser();
    const r = await u
      .post('/api/connections', {
        institutionCode: 'BANK_HANA',
        consent: true,
        simulateSyncError: 'AUTH_EXPIRED',
      })
      .expect(201);
    expect(r.body.sync).toMatchObject({ ok: false, errorCode: 'AUTH_EXPIRED' });
    expect(r.body.connection).toMatchObject({ status: 'EXPIRED', guideId: 'bank-auth-expired' });
    const notes = (await u.get('/api/notifications')).body;
    expect(notes[0].type).toBe('SYNC_FAILED');
    const re = await u.post(`/api/connections/${r.body.connection.id}/reconnect`).expect(200);
    expect(re.body.connection.status).toBe('CONNECTED');
    const st = (await u.get('/api/troubleshooting/status')).body;
    expect(st.connections[0].errorCode).toBeNull();
  });

  it('두 은행 연결 시 내 계좌 간 이체(26일 가상 이체)는 기록되지 않음', async () => {
    const u = await createUser('홍길동');
    await u.post('/api/connections', { institutionCode: 'BANK_KB', consent: true }).expect(201);
    await u.post('/api/connections', { institutionCode: 'BANK_KAKAO', consent: true }).expect(201);
    const all = (await u.get('/api/transactions?pageSize=200&q=홍길동')).body.items;
    // 60일 안에 26일이 1~2번 있음: 남아있는 건은 짝을 못 찾은 경우뿐이며 모두 통계 제외 상태여야 함
    expect(all.every((t: any) => t.excludedReason)).toBe(true);
    const tomb = await prisma.transaction.count({
      where: { userId: u.userId, excludedReason: 'SELF_TRANSFER', deletedAt: { not: null } },
    });
    expect(tomb).toBeGreaterThanOrEqual(2);
  });

  it('연동 해제 시 토큰 삭제, 거래는 보존(옵션으로 삭제)', async () => {
    const u = await createUser();
    const r = await u
      .post('/api/connections', { institutionCode: 'BANK_SHINHAN', consent: true })
      .expect(201);
    const count = (await u.get('/api/transactions?pageSize=200')).body.total;
    await u.del(`/api/connections/${r.body.connection.id}`).expect(204);
    expect(await prisma.financialConnection.count({ where: { userId: u.userId } })).toBe(0);
    expect((await u.get('/api/transactions?pageSize=200')).body.total).toBe(count);
    const r2 = await u
      .post('/api/connections', { institutionCode: 'CARD_HYUNDAI', consent: true })
      .expect(201);
    await u.del(`/api/connections/${r2.body.connection.id}?deleteData=true`).expect(204);
    expect((await u.get('/api/transactions?pageSize=200')).body.total).toBe(count);
  });
});
