import { Router } from 'express';
import { categorySchema } from '@jeollo/shared';
import { prisma } from '../db';
import { AppError, notFound } from '../lib/errors';
import { categoryDTO } from '../lib/serialize';

export const categoriesRouter = Router();

categoriesRouter.get('/', async (req, res) => {
  const list = await prisma.category.findMany({
    where: {
      userId: req.userId,
      ...(req.query.includeArchived === 'true' ? {} : { isArchived: false }),
    },
    orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
  });
  res.json(list.map(categoryDTO));
});

categoriesRouter.post('/', async (req, res) => {
  const input = categorySchema.parse(req.body);
  const dup = await prisma.category.findFirst({
    where: { userId: req.userId, kind: input.kind, name: input.name },
  });
  if (dup && !dup.isArchived)
    throw new AppError(409, 'CATEGORY_EXISTS', '같은 이름의 카테고리가 이미 있습니다.');
  if (dup) {
    const restored = await prisma.category.update({
      where: { id: dup.id },
      data: { isArchived: false, icon: input.icon, color: input.color },
    });
    return res.status(201).json(categoryDTO(restored));
  }
  const max = await prisma.category.aggregate({
    where: { userId: req.userId },
    _max: { sortOrder: true },
  });
  const c = await prisma.category.create({
    data: {
      userId: req.userId,
      ...input,
      sortOrder: input.sortOrder ?? (max._max.sortOrder ?? 0) + 1,
    },
  });
  res.status(201).json(categoryDTO(c));
});

categoriesRouter.patch('/:id', async (req, res) => {
  const input = categorySchema.partial().omit({ kind: true }).parse(req.body);
  const c = await prisma.category.findFirst({ where: { id: req.params.id, userId: req.userId } });
  if (!c) throw notFound('카테고리');
  if (input.name && input.name !== c.name) {
    const dup = await prisma.category.findFirst({
      where: { userId: req.userId, kind: c.kind, name: input.name },
    });
    if (dup) throw new AppError(409, 'CATEGORY_EXISTS', '같은 이름의 카테고리가 이미 있습니다.');
  }
  const u = await prisma.category.update({ where: { id: c.id }, data: input });
  res.json(categoryDTO(u));
});

/** 거래가 있는 카테고리는 숨김(보관) 처리해 과거 통계를 보존, 없으면 완전 삭제 */
categoriesRouter.delete('/:id', async (req, res) => {
  const c = await prisma.category.findFirst({ where: { id: req.params.id, userId: req.userId } });
  if (!c) throw notFound('카테고리');
  const used = await prisma.transaction.count({ where: { categoryId: c.id } });
  if (used > 0) {
    await prisma.category.update({ where: { id: c.id }, data: { isArchived: true } });
    return res.json({
      archived: true,
      message: `거래 ${used}건이 있어 숨김 처리했습니다. 기존 거래의 분류는 유지됩니다.`,
    });
  }
  await prisma.category.delete({ where: { id: c.id } });
  res.json({ archived: false });
});
