import { Router } from 'express';
import { accountSchema } from '@jeollo/shared';
import { prisma } from '../db';
import { AppError, notFound } from '../lib/errors';
import { accountDTO } from '../lib/serialize';

export const accountsRouter = Router();

accountsRouter.get('/', async (req, res) => {
  const list = await prisma.account.findMany({
    where: { userId: req.userId },
    orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }],
  });
  res.json(list.map(accountDTO));
});

accountsRouter.post('/', async (req, res) => {
  const input = accountSchema.parse(req.body);
  const a = await prisma.account.create({
    data: { userId: req.userId, ...input, balance: input.balance ?? '0' },
  });
  res.status(201).json(accountDTO(a));
});

accountsRouter.patch('/:id', async (req, res) => {
  const input = accountSchema.partial().parse(req.body);
  const a = await prisma.account.findFirst({ where: { id: req.params.id, userId: req.userId } });
  if (!a) throw notFound('계좌');
  if (a.connectionId && (input.balance !== undefined || input.type)) {
    throw new AppError(
      400,
      'CONNECTED_ACCOUNT',
      '금융 연동 계좌의 잔액·유형은 동기화로만 변경됩니다.',
    );
  }
  const u = await prisma.account.update({ where: { id: a.id }, data: input });
  res.json(accountDTO(u));
});

accountsRouter.delete('/:id', async (req, res) => {
  const a = await prisma.account.findFirst({ where: { id: req.params.id, userId: req.userId } });
  if (!a) throw notFound('계좌');
  // 거래 내역은 보존(계좌 연결만 해제)
  await prisma.account.delete({ where: { id: a.id } });
  res.status(204).end();
});
