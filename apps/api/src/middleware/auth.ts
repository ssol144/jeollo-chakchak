import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../db';
import { ACCESS_COOKIE, verifyAccessToken } from '../lib/auth';
import { AppError, unauthorized } from '../lib/errors';

declare module 'express-serve-static-core' {
  interface Request {
    userId: string;
    sessionId: string;
  }
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * 인증 미들웨어
 * - 모바일: Authorization: Bearer <access token>
 * - 웹: httpOnly 쿠키. 쿠키 인증으로 상태를 바꾸는 요청은 X-Requested-With 헤더를 요구해
 *   CSRF 를 차단한다 (다른 사이트는 CORS 사전요청 없이 커스텀 헤더를 붙일 수 없음).
 * - 세션이 폐기(로그아웃/전체 로그아웃/비밀번호 변경)되면 즉시 거부한다.
 */
export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  let token: string | undefined;
  let viaCookie = false;
  if (header?.startsWith('Bearer ')) token = header.slice(7);
  else if (req.cookies?.[ACCESS_COOKIE]) {
    token = req.cookies[ACCESS_COOKIE];
    viaCookie = true;
  }
  if (!token) return next(unauthorized());
  const claims = verifyAccessToken(token);
  if (!claims)
    return next(
      new AppError(401, 'TOKEN_EXPIRED', '로그인이 만료되었습니다. 다시 로그인해 주세요.'),
    );
  if (viaCookie && !SAFE_METHODS.has(req.method) && req.headers['x-requested-with'] !== 'jeollo') {
    return next(new AppError(403, 'CSRF_REJECTED', '잘못된 요청입니다. (CSRF 보호)'));
  }
  const session = await prisma.session.findUnique({
    where: { id: claims.sid },
    select: { revokedAt: true, userId: true },
  });
  if (!session || session.revokedAt || session.userId !== claims.sub) {
    return next(
      new AppError(401, 'SESSION_REVOKED', '로그아웃된 세션입니다. 다시 로그인해 주세요.'),
    );
  }
  req.userId = claims.sub;
  req.sessionId = claims.sid;
  next();
}
