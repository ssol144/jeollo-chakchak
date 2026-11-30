import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, createUser, prisma, resetDb } from './helpers';

beforeEach(resetDb);

describe('회원가입 / 로그인', () => {
  it('회원가입 시 기본 카테고리·설정·현금 계좌가 생성되고 비밀번호는 해시로 저장된다', async () => {
    const u = await createUser();
    const cats = await u.get('/api/categories').expect(200);
    expect(cats.body.filter((c: any) => c.kind === 'EXPENSE').map((c: any) => c.name)).toContain(
      '식비',
    );
    expect(cats.body).toHaveLength(22);
    const db = await prisma.user.findUniqueOrThrow({ where: { id: u.userId } });
    expect(db.passwordHash).not.toContain('pass1234word');
    expect(db.passwordHash?.startsWith('$2')).toBe(true);
  });

  it('중복 이메일·약한 비밀번호·약관 미동의 거부', async () => {
    const u = await createUser();
    await request(app)
      .post('/api/auth/signup')
      .send({ email: u.email, password: 'pass1234word', name: 'a', agreeTerms: true })
      .expect(409);
    const weak = await request(app)
      .post('/api/auth/signup')
      .send({ email: 'x@example.com', password: 'short', name: 'a', agreeTerms: true })
      .expect(400);
    expect(weak.body.error.message).toContain('8자');
    await request(app)
      .post('/api/auth/signup')
      .send({ email: 'y@example.com', password: 'pass1234word', name: 'a' })
      .expect(400);
  });

  it('로그인 성공/실패 (계정 존재 여부를 노출하지 않는 같은 메시지)', async () => {
    const u = await createUser();
    await request(app)
      .post('/api/auth/login')
      .send({ email: u.email, password: 'pass1234word', platform: 'ios' })
      .expect(200);
    const a = await request(app)
      .post('/api/auth/login')
      .send({ email: u.email, password: 'wrongpass1' })
      .expect(401);
    const b = await request(app)
      .post('/api/auth/login')
      .send({ email: 'none@example.com', password: 'wrongpass1' })
      .expect(401);
    expect(a.body.error.message).toBe(b.body.error.message);
  });

  it('인증 없이 API 접근 불가', async () => {
    await request(app).get('/api/transactions').expect(401);
    await request(app)
      .get('/api/transactions')
      .set('Authorization', 'Bearer invalid.token')
      .expect(401);
  });

  it('리프레시 토큰 회전 + 재사용 시 전체 세션 폐기(탈취 대응)', async () => {
    const u = await createUser();
    const r1 = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: u.refreshToken })
      .expect(200);
    expect(r1.body.refreshToken).not.toBe(u.refreshToken);
    // 이미 사용한 토큰 재사용 → 거부 + 모든 세션 폐기
    await request(app).post('/api/auth/refresh').send({ refreshToken: u.refreshToken }).expect(401);
    await request(app)
      .get('/api/me')
      .set('Authorization', `Bearer ${r1.body.accessToken}`)
      .expect(401);
  });

  it('로그아웃하면 해당 세션 토큰은 즉시 무효', async () => {
    const u = await createUser();
    await request(app).post('/api/auth/logout').send({ refreshToken: u.refreshToken }).expect(204);
    await u.get('/api/me').expect(401);
  });

  it('웹: httpOnly 쿠키 로그인 + CSRF 헤더 없는 변경 요청 차단', async () => {
    const u = await createUser();
    const agent = request.agent(app);
    const login = await agent
      .post('/api/auth/login')
      .send({ email: u.email, password: 'pass1234word', platform: 'web' })
      .expect(200);
    expect(login.body.accessToken).toBeUndefined(); // 웹은 토큰을 본문으로 노출하지 않음
    const cookies = login.headers['set-cookie'] as unknown as string[];
    expect(cookies.join(';')).toContain('HttpOnly');
    await agent.get('/api/me').expect(200);
    await agent.post('/api/categories').send({ name: '반려동물', kind: 'EXPENSE' }).expect(403);
    await agent
      .post('/api/categories')
      .set('X-Requested-With', 'jeollo')
      .send({ name: '반려동물', kind: 'EXPENSE' })
      .expect(201);
  });

  it('비밀번호 재설정: 토큰 1회용, 사용 후 기존 세션 종료', async () => {
    const u = await createUser();
    const r = await request(app)
      .post('/api/auth/password-reset/request')
      .send({ email: u.email })
      .expect(200);
    const unknown = await request(app)
      .post('/api/auth/password-reset/request')
      .send({ email: 'nobody@example.com' })
      .expect(200);
    expect(unknown.body.message).toBe(r.body.message);
    const token = new URL(r.body.devResetUrl).searchParams.get('token')!;
    await request(app)
      .post('/api/auth/password-reset/confirm')
      .send({ token, password: 'newpass1234' })
      .expect(200);
    await request(app)
      .post('/api/auth/password-reset/confirm')
      .send({ token, password: 'newpass5678' })
      .expect(400);
    await u.get('/api/me').expect(401);
    await request(app)
      .post('/api/auth/login')
      .send({ email: u.email, password: 'newpass1234' })
      .expect(200);
  });

  it('계정 탈퇴 시 모든 데이터 삭제', async () => {
    const u = await createUser();
    await u
      .post('/api/transactions', { occurredAt: new Date(), amount: 1000, type: 'EXPENSE' })
      .expect(201);
    await u.del('/api/me', { password: 'pass1234word', confirm: '탈퇴합니다' }).expect(204);
    expect(await prisma.transaction.count({ where: { userId: u.userId } })).toBe(0);
    expect(await prisma.user.count({ where: { id: u.userId } })).toBe(0);
  });
});
