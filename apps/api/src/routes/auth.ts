import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import {
  DEFAULT_NOTIFICATION_PREFS,
  loginSchema,
  passwordResetConfirmSchema,
  passwordResetRequestSchema,
  signupSchema,
  type AuthResponse,
} from '@jeollo/shared';
import { prisma } from '../db';
import { env } from '../env';
import {
  ACCESS_TTL_SEC,
  REFRESH_COOKIE,
  clearAuthCookies,
  createSession,
  rotateRefreshToken,
  setAuthCookies,
} from '../lib/auth';
import { randomToken, sha256 } from '../lib/crypto';
import { AppError } from '../lib/errors';
import { sendMail } from '../lib/mailer';
import { createDefaultCategories } from '../services/categories';

export const authRouter = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => env.nodeEnv === 'test',
  message: {
    error: { code: 'RATE_LIMITED', message: '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.' },
  },
});
authRouter.use(authLimiter);

const BCRYPT_ROUNDS = 12;
// 존재하지 않는 계정도 같은 시간이 걸리도록 비교용 더미 해시 (계정 존재 여부 노출 방지)
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', BCRYPT_ROUNDS);

function respond(
  res: import('express').Response,
  user: { id: string; email: string; name: string; createdAt: Date },
  tokens: { accessToken: string; refreshToken: string },
  platform: string,
  status = 200,
) {
  const body: AuthResponse = {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      createdAt: user.createdAt.toISOString(),
    },
    accessTokenExpiresIn: ACCESS_TTL_SEC,
  };
  if (platform === 'web') {
    setAuthCookies(res, tokens.accessToken, tokens.refreshToken);
  } else {
    body.accessToken = tokens.accessToken;
    body.refreshToken = tokens.refreshToken;
  }
  res.status(status).json(body);
}

authRouter.post('/signup', async (req, res) => {
  const input = signupSchema.parse(req.body);
  const exists = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });
  if (exists) throw new AppError(409, 'EMAIL_TAKEN', '이미 가입된 이메일입니다.');
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const user = await prisma.$transaction(async (tx) => {
    const u = await tx.user.create({
      data: { email: input.email, name: input.name, passwordHash },
    });
    await createDefaultCategories(u.id, tx);
    await tx.userSettings.create({
      data: { userId: u.id, notificationPrefs: DEFAULT_NOTIFICATION_PREFS },
    });
    await tx.account.create({ data: { userId: u.id, name: '현금', type: 'CASH', balance: 0 } });
    return u;
  });
  const platform = input.platform ?? 'web';
  const s = await createSession(user.id, { userAgent: req.headers['user-agent'], platform });
  respond(res, user, s, platform, 201);
});

authRouter.post('/login', async (req, res) => {
  const input = loginSchema.parse(req.body);
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  const ok = await bcrypt.compare(input.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !user.passwordHash || !ok) {
    throw new AppError(401, 'INVALID_CREDENTIALS', '이메일 또는 비밀번호가 올바르지 않습니다.');
  }
  const platform = input.platform ?? 'web';
  const s = await createSession(user.id, { userAgent: req.headers['user-agent'], platform });
  respond(res, user, s, platform);
});

authRouter.post('/refresh', async (req, res) => {
  const token: string | undefined = req.body?.refreshToken ?? req.cookies?.[REFRESH_COOKIE];
  const viaCookie = !req.body?.refreshToken;
  if (!token) throw new AppError(401, 'NO_REFRESH_TOKEN', '다시 로그인해 주세요.');
  const s = await rotateRefreshToken(token, { userAgent: req.headers['user-agent'] });
  if (!s) {
    if (viaCookie) clearAuthCookies(res);
    throw new AppError(401, 'REFRESH_INVALID', '로그인이 만료되었습니다. 다시 로그인해 주세요.');
  }
  const user = await prisma.user.findUniqueOrThrow({ where: { id: s.session.userId } });
  respond(res, user, s, viaCookie ? 'web' : (s.session.platform ?? 'android'));
});

authRouter.post('/logout', async (req, res) => {
  const token: string | undefined = req.body?.refreshToken ?? req.cookies?.[REFRESH_COOKIE];
  if (token) {
    await prisma.session.updateMany({
      where: { tokenHash: sha256(token), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
  clearAuthCookies(res);
  res.status(204).end();
});

authRouter.post('/password-reset/request', async (req, res) => {
  const { email } = passwordResetRequestSchema.parse(req.body);
  const user = await prisma.user.findUnique({ where: { email } });
  let devResetUrl: string | undefined;
  if (user) {
    const token = randomToken(32);
    await prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: sha256(token),
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      },
    });
    const url = `${env.appUrl}/reset-password?token=${token}`;
    await sendMail(
      email,
      '[절로착착] 비밀번호 재설정 안내',
      `아래 링크에서 30분 안에 비밀번호를 재설정해 주세요.\n${url}\n\n본인이 요청하지 않았다면 이 메일을 무시하세요.`,
    );
    // 개발 모드 + 메일 서버 미설정일 때만 화면에 링크 표시 (운영에서는 절대 노출되지 않음)
    if (!env.isProd && env.mail.mode === 'CONSOLE') devResetUrl = url;
  }
  // 계정 존재 여부와 관계없이 같은 응답 (이메일 수집 공격 방지)
  res.json({ ok: true, message: '가입된 이메일이라면 재설정 링크를 보냈습니다.', devResetUrl });
});

authRouter.post('/password-reset/confirm', async (req, res) => {
  const { token, password } = passwordResetConfirmSchema.parse(req.body);
  const rec = await prisma.passwordResetToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (!rec || rec.usedAt || rec.expiresAt < new Date()) {
    throw new AppError(
      400,
      'RESET_TOKEN_INVALID',
      '재설정 링크가 만료되었거나 올바르지 않습니다. 다시 요청해 주세요.',
    );
  }
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  await prisma.$transaction([
    prisma.user.update({ where: { id: rec.userId }, data: { passwordHash } }),
    prisma.passwordResetToken.update({ where: { id: rec.id }, data: { usedAt: new Date() } }),
    // 비밀번호가 바뀌면 모든 기기에서 로그아웃
    prisma.session.updateMany({
      where: { userId: rec.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);
  res.json({ ok: true });
});
