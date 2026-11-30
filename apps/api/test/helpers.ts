import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/db';
import { resetHousekeepingThrottle } from '../src/services/recurring';

export const app = createApp();
export { prisma };

if (!process.env.DATABASE_URL?.includes('_test')) {
  throw new Error(
    '통합 테스트는 *_test 데이터베이스에서만 실행됩니다. npm run test:api 를 사용하세요.',
  );
}

export async function resetDb() {
  resetHousekeepingThrottle();
  const tables = await prisma.$queryRaw<Array<{ tablename: string }>>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe(
    `TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(', ')} CASCADE`,
  );
}

let n = 0;
/** 모바일(Bearer) 방식 사용자 생성 */
export async function createUser(name = '홍길동') {
  const email = `user${Date.now()}${n++}@example.com`;
  const res = await request(app)
    .post('/api/auth/signup')
    .send({ email, password: 'pass1234word', name, agreeTerms: true, platform: 'android' })
    .expect(201);
  const token: string = res.body.accessToken;
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  return {
    email,
    token,
    userId: res.body.user.id as string,
    refreshToken: res.body.refreshToken as string,
    get: (url: string) => auth(request(app).get(url)),
    post: (url: string, body?: object) => auth(request(app).post(url)).send(body ?? {}),
    patch: (url: string, body?: object) => auth(request(app).patch(url)).send(body ?? {}),
    put: (url: string, body?: object) => auth(request(app).put(url)).send(body ?? {}),
    del: (url: string, body?: object) => auth(request(app).delete(url)).send(body ?? {}),
    upload: (url: string, buf: Buffer, filename: string) =>
      auth(request(app).post(url)).attach('file', buf, filename),
  };
}

export type TestUser = Awaited<ReturnType<typeof createUser>>;

export async function consentCapture(u: TestUser) {
  await u
    .patch('/api/settings', { smsCaptureConsent: true, notificationCaptureConsent: true })
    .expect(200);
}
