import { Router } from 'express';
import { assetSchema, liabilitySchema } from '@jeollo/shared';
import { prisma } from '../db';
import { notFound } from '../lib/errors';
import { money } from '../lib/serialize';
import { computeNetWorth } from '../services/networth';

export const assetsRouter = Router();

const assetDTO = (a: any) => ({
  id: a.id,
  name: a.name,
  type: a.type,
  value: money(a.value),
  memo: a.memo,
  updatedAt: a.updatedAt,
});
const liabilityDTO = (l: any) => ({
  id: l.id,
  name: l.name,
  type: l.type,
  balance: money(l.balance),
  interestRate: l.interestRate ? l.interestRate.toString() : null,
  dueDay: l.dueDay,
  memo: l.memo,
  updatedAt: l.updatedAt,
});

assetsRouter.get('/networth', async (req, res) => res.json(await computeNetWorth(req.userId)));

assetsRouter.get('/assets', async (req, res) => {
  res.json(
    (
      await prisma.asset.findMany({ where: { userId: req.userId }, orderBy: { createdAt: 'asc' } })
    ).map(assetDTO),
  );
});
assetsRouter.post('/assets', async (req, res) => {
  const input = assetSchema.parse(req.body);
  res
    .status(201)
    .json(assetDTO(await prisma.asset.create({ data: { userId: req.userId, ...input } })));
});
assetsRouter.patch('/assets/:id', async (req, res) => {
  const input = assetSchema.partial().parse(req.body);
  const r = await prisma.asset.updateMany({
    where: { id: req.params.id, userId: req.userId },
    data: input,
  });
  if (!r.count) throw notFound('자산');
  res.json(assetDTO(await prisma.asset.findUniqueOrThrow({ where: { id: req.params.id } })));
});
assetsRouter.delete('/assets/:id', async (req, res) => {
  const r = await prisma.asset.deleteMany({ where: { id: req.params.id, userId: req.userId } });
  if (!r.count) throw notFound('자산');
  res.status(204).end();
});

assetsRouter.get('/liabilities', async (req, res) => {
  res.json(
    (
      await prisma.liability.findMany({
        where: { userId: req.userId },
        orderBy: { createdAt: 'asc' },
      })
    ).map(liabilityDTO),
  );
});
assetsRouter.post('/liabilities', async (req, res) => {
  const input = liabilitySchema.parse(req.body);
  res
    .status(201)
    .json(liabilityDTO(await prisma.liability.create({ data: { userId: req.userId, ...input } })));
});
assetsRouter.patch('/liabilities/:id', async (req, res) => {
  const input = liabilitySchema.partial().parse(req.body);
  const r = await prisma.liability.updateMany({
    where: { id: req.params.id, userId: req.userId },
    data: input,
  });
  if (!r.count) throw notFound('부채');
  res.json(
    liabilityDTO(await prisma.liability.findUniqueOrThrow({ where: { id: req.params.id } })),
  );
});
assetsRouter.delete('/liabilities/:id', async (req, res) => {
  const r = await prisma.liability.deleteMany({ where: { id: req.params.id, userId: req.userId } });
  if (!r.count) throw notFound('부채');
  res.status(204).end();
});
