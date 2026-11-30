import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { changePasswordSchema } from '@jeollo/shared';
import { prisma } from '../db';
import { AppError } from '../lib/errors';
import { clearAuthCookies } from '../lib/auth';
import { rm } from 'node:fs/promises';
import { receiptDir } from './receipts';

export const meRouter = Router();

meRouter.get('/', async (req, res) => {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: req.userId } });
  res.json({ id: u.id, email: u.email, name: u.name, createdAt: u.createdAt.toISOString() });
});

meRouter.patch('/', async (req, res) => {
  const { name } = z.object({ name: z.string().trim().min(1).max(50) }).parse(req.body);
  const u = await prisma.user.update({ where: { id: req.userId }, data: { name } });
  res.json({ id: u.id, email: u.email, name: u.name, createdAt: u.createdAt.toISOString() });
});

meRouter.post('/password', async (req, res) => {
  const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
  const u = await prisma.user.findUniqueOrThrow({ where: { id: req.userId } });
  if (!u.passwordHash || !(await bcrypt.compare(currentPassword, u.passwordHash))) {
    throw new AppError(400, 'WRONG_PASSWORD', '현재 비밀번호가 올바르지 않습니다.');
  }
  await prisma.$transaction([
    prisma.user.update({
      where: { id: u.id },
      data: { passwordHash: await bcrypt.hash(newPassword, 12) },
    }),
    // 현재 세션을 제외한 다른 기기 로그아웃
    prisma.session.updateMany({
      where: { userId: u.id, revokedAt: null, id: { not: req.sessionId } },
      data: { revokedAt: new Date() },
    }),
  ]);
  res.json({ ok: true });
});

meRouter.get('/sessions', async (req, res) => {
  const list = await prisma.session.findMany({
    where: { userId: req.userId, revokedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { lastUsedAt: 'desc' },
    select: { id: true, platform: true, userAgent: true, createdAt: true, lastUsedAt: true },
  });
  res.json(list.map((s) => ({ ...s, current: s.id === req.sessionId })));
});

meRouter.post('/logout-all', async (req, res) => {
  await prisma.session.updateMany({
    where: { userId: req.userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  clearAuthCookies(res);
  res.status(204).end();
});

/** 계정 탈퇴: 비밀번호 확인 후 모든 데이터 즉시 삭제 (DB cascade + 영수증 파일) */
meRouter.delete('/', async (req, res) => {
  const { password } = z
    .object({ password: z.string().min(1), confirm: z.literal('탈퇴합니다') })
    .parse(req.body);
  const u = await prisma.user.findUniqueOrThrow({ where: { id: req.userId } });
  if (!u.passwordHash || !(await bcrypt.compare(password, u.passwordHash))) {
    throw new AppError(400, 'WRONG_PASSWORD', '비밀번호가 올바르지 않습니다.');
  }
  await prisma.user.delete({ where: { id: u.id } });
  await rm(receiptDir(u.id), { recursive: true, force: true });
  clearAuthCookies(res);
  res.status(204).end();
});
