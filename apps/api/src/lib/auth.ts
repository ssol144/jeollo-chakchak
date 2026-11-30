import jwt from 'jsonwebtoken';
import type { Response } from 'express';
import { env } from '../env';
import { prisma } from '../db';
import { randomToken, sha256 } from './crypto';

export const ACCESS_TTL_SEC = 15 * 60; // 15분
export const REFRESH_TTL_SEC = 30 * 24 * 60 * 60; // 30일
export const ACCESS_COOKIE = 'jc_at';
export const REFRESH_COOKIE = 'jc_rt';

export interface AccessClaims {
  sub: string;
  sid: string;
}

export function signAccessToken(userId: string, sessionId: string): string {
  return jwt.sign({ sid: sessionId } satisfies Omit<AccessClaims, 'sub'>, env.authSecret, {
    subject: userId,
    expiresIn: ACCESS_TTL_SEC,
    issuer: 'jeollo-chakchak',
    algorithm: 'HS256',
  });
}

export function verifyAccessToken(token: string): AccessClaims | null {
  try {
    const p = jwt.verify(token, env.authSecret, {
      issuer: 'jeollo-chakchak',
      algorithms: ['HS256'],
    }) as jwt.JwtPayload;
    if (typeof p.sub !== 'string' || typeof p.sid !== 'string') return null;
    return { sub: p.sub, sid: p.sid };
  } catch {
    return null;
  }
}

/** 새 세션 생성 (리프레시 토큰 원문은 반환만 하고 DB에는 해시만 저장) */
export async function createSession(
  userId: string,
  meta: { userAgent?: string; platform?: string },
) {
  const refreshToken = randomToken(48);
  const session = await prisma.session.create({
    data: {
      userId,
      tokenHash: sha256(refreshToken),
      userAgent: meta.userAgent?.slice(0, 200),
      platform: meta.platform ?? 'web',
      expiresAt: new Date(Date.now() + REFRESH_TTL_SEC * 1000),
    },
  });
  return { session, refreshToken, accessToken: signAccessToken(userId, session.id) };
}

/**
 * 리프레시 토큰 회전: 사용된 토큰은 즉시 폐기하고 새 토큰 발급.
 * 이미 폐기된 토큰이 재사용되면(탈취 의심) 해당 사용자의 모든 세션을 종료한다.
 */
export async function rotateRefreshToken(refreshToken: string, meta: { userAgent?: string }) {
  const found = await prisma.session.findUnique({ where: { tokenHash: sha256(refreshToken) } });
  if (!found) return null;
  if (found.revokedAt) {
    await prisma.session.updateMany({
      where: { userId: found.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return null;
  }
  if (found.expiresAt < new Date()) return null;
  await prisma.session.update({ where: { id: found.id }, data: { revokedAt: new Date() } });
  return createSession(found.userId, {
    userAgent: meta.userAgent,
    platform: found.platform ?? undefined,
  });
}

const cookieBase = () => ({
  httpOnly: true,
  secure: env.isProd,
  sameSite: 'lax' as const,
});

export function setAuthCookies(res: Response, accessToken: string, refreshToken: string) {
  res.cookie(ACCESS_COOKIE, accessToken, {
    ...cookieBase(),
    path: '/',
    maxAge: ACCESS_TTL_SEC * 1000,
  });
  res.cookie(REFRESH_COOKIE, refreshToken, {
    ...cookieBase(),
    path: '/api/auth',
    maxAge: REFRESH_TTL_SEC * 1000,
  });
}

export function clearAuthCookies(res: Response) {
  res.clearCookie(ACCESS_COOKIE, { ...cookieBase(), path: '/' });
  res.clearCookie(REFRESH_COOKIE, { ...cookieBase(), path: '/api/auth' });
}
