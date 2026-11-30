import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { resolve, sep } from 'node:path';
import { rm } from 'node:fs/promises';
import {
  buildDedupeKey,
  nextOccurrence,
  toKstParts,
  transactionCreateSchema,
  transactionQuerySchema,
  transactionUpdateSchema,
  type Paginated,
  type TransactionDTO,
} from '@jeollo/shared';
import { prisma } from '../db';
import { notFound, AppError } from '../lib/errors';
import { assertOwnedRefs } from '../lib/ownership';
import { categorySelect, transactionDTO } from '../lib/serialize';
import { learnCategoryRule, loadClassifier } from '../services/categories';
import { checkBudgetAlerts } from '../services/budgetAlerts';
import { receiptRoot, receiptUpload } from './receipts';

export const transactionsRouter = Router();

transactionsRouter.get('/', async (req, res) => {
  const q = transactionQuerySchema.parse(req.query);
  const where: Prisma.TransactionWhereInput = {
    userId: req.userId,
    deletedAt: null,
    ...(q.from || q.to
      ? { occurredAt: { ...(q.from ? { gte: q.from } : {}), ...(q.to ? { lt: q.to } : {}) } }
      : {}),
    ...(q.type ? { type: q.type } : {}),
    ...(q.categoryId ? { categoryId: q.categoryId === 'none' ? null : q.categoryId } : {}),
    ...(q.accountId ? { accountId: q.accountId } : {}),
    ...(q.source ? { source: q.source } : {}),
    ...(q.minAmount !== undefined || q.maxAmount !== undefined
      ? {
          amount: {
            ...(q.minAmount !== undefined ? { gte: q.minAmount } : {}),
            ...(q.maxAmount !== undefined ? { lte: q.maxAmount } : {}),
          },
        }
      : {}),
    ...(q.q
      ? {
          OR: [
            { merchant: { contains: q.q, mode: 'insensitive' } },
            { memo: { contains: q.q, mode: 'insensitive' } },
            { institution: { contains: q.q, mode: 'insensitive' } },
            { category: { name: { contains: q.q, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };
  const [items, total] = await Promise.all([
    prisma.transaction.findMany({
      where,
      include: { category: categorySelect },
      orderBy: [{ occurredAt: 'desc' }, { createdAt: 'desc' }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
    prisma.transaction.count({ where }),
  ]);
  const body: Paginated<TransactionDTO> = {
    items: items.map(transactionDTO),
    page: q.page,
    pageSize: q.pageSize,
    total,
  };
  res.json(body);
});

transactionsRouter.get('/:id', async (req, res) => {
  const t = await prisma.transaction.findFirst({
    where: { id: req.params.id, userId: req.userId, deletedAt: null },
    include: { category: categorySelect },
  });
  if (!t) throw notFound('거래');
  res.json(transactionDTO(t));
});

transactionsRouter.post('/', async (req, res) => {
  const input = transactionCreateSchema.parse(req.body);
  await assertOwnedRefs(req.userId, input);
  // 오프라인 재전송 등으로 같은 요청이 다시 오면 기존 거래 반환 (멱등)
  if (input.clientRequestId) {
    const prev = await prisma.transaction.findUnique({
      where: {
        userId_clientRequestId: { userId: req.userId, clientRequestId: input.clientRequestId },
      },
      include: { category: categorySelect },
    });
    if (prev) return res.status(200).json(transactionDTO(prev));
  }
  let categoryId = input.categoryId ?? null;
  if (!categoryId && input.type !== 'TRANSFER') {
    const c = await loadClassifier(req.userId);
    categoryId = c.classify({ type: input.type, merchant: input.merchant, memo: input.memo });
  }
  const created = await prisma.$transaction(async (tx) => {
    let recurringId: string | null = null;
    if (input.repeat && input.type !== 'TRANSFER') {
      const p = toKstParts(input.occurredAt);
      const dayOfPeriod = input.repeat.frequency === 'WEEKLY' ? p.weekday : p.day;
      const rec = await tx.recurringTransaction.create({
        data: {
          userId: req.userId,
          name: input.merchant || '반복 거래',
          amount: input.amount,
          type: input.type,
          categoryId,
          merchant: input.merchant,
          paymentMethod: input.paymentMethod,
          frequency: input.repeat.frequency,
          dayOfPeriod,
          monthOfYear: input.repeat.frequency === 'YEARLY' ? p.month : null,
          isSubscription: input.repeat.isSubscription,
          nextDate: nextOccurrence(input.repeat.frequency, dayOfPeriod, input.occurredAt, {
            monthOfYear: p.month,
            inclusive: false,
          }),
        },
      });
      recurringId = rec.id;
    }
    return tx.transaction.create({
      data: {
        userId: req.userId,
        occurredAt: input.occurredAt,
        amount: input.amount,
        type: input.type,
        categoryId: input.type === 'TRANSFER' ? null : categoryId,
        merchant: input.merchant,
        institution: input.institution,
        paymentMethod: input.paymentMethod,
        accountId: input.accountId,
        memo: input.memo,
        source: 'MANUAL',
        clientRequestId: input.clientRequestId,
        recurringId,
        dedupeKey: buildDedupeKey({
          type: input.type,
          amount: input.amount,
          occurredAt: input.occurredAt,
          institution: input.institution,
        }),
      },
      include: { category: categorySelect },
    });
  });
  if (created.type === 'EXPENSE')
    await checkBudgetAlerts(req.userId, created.occurredAt).catch(() => undefined);
  res.status(201).json(transactionDTO(created));
});

transactionsRouter.patch('/:id', async (req, res) => {
  const input = transactionUpdateSchema
    .extend({ includeInStats: z.boolean().optional() })
    .parse(req.body);
  const existing = await prisma.transaction.findFirst({
    where: { id: req.params.id, userId: req.userId, deletedAt: null },
  });
  if (!existing) throw notFound('거래');
  await assertOwnedRefs(req.userId, input);
  const includeInStats = input.includeInStats;
  const updated = await prisma.transaction.update({
    where: { id: existing.id },
    data: {
      occurredAt: input.occurredAt,
      amount: input.amount,
      type: input.type,
      categoryId: input.categoryId,
      merchant: input.merchant,
      institution: input.institution,
      paymentMethod: input.paymentMethod,
      accountId: input.accountId,
      memo: input.memo,
      status: input.status,
      // '이체로 자동 제외'된 거래를 사용자가 통계에 포함시키는 경우
      ...(includeInStats === true
        ? { excludedReason: null }
        : includeInStats === false
          ? { excludedReason: 'USER_EXCLUDED' }
          : {}),
    },
    include: { category: categorySelect },
  });
  // 사용자가 카테고리를 바꾸면 다음부터 같은 거래처는 그 카테고리로 자동 분류
  if (input.categoryId && input.categoryId !== existing.categoryId) {
    await learnCategoryRule(req.userId, updated.merchant, input.categoryId);
  }
  if (updated.type === 'EXPENSE')
    await checkBudgetAlerts(req.userId, updated.occurredAt).catch(() => undefined);
  res.json(transactionDTO(updated));
});

/** 삭제는 동기화를 위해 삭제 표시(soft delete) 후 앱·웹에 전파 */
transactionsRouter.delete('/:id', async (req, res) => {
  const r = await prisma.transaction.updateMany({
    where: { id: req.params.id, userId: req.userId, deletedAt: null },
    data: { deletedAt: new Date() },
  });
  if (!r.count) throw notFound('거래');
  res.status(204).end();
});

transactionsRouter.post('/:id/receipt', async (req, res, next) => {
  const t = await prisma.transaction.findFirst({
    where: { id: req.params.id, userId: req.userId, deletedAt: null },
  });
  if (!t) throw notFound('거래');
  receiptUpload.single('file')(req, res, async (err) => {
    if (err) return next(err);
    if (!req.file) return next(new AppError(400, 'NO_FILE', '파일을 선택해 주세요.'));
    try {
      if (t.receiptPath) await rm(resolve(receiptRoot, t.receiptPath), { force: true });
      const rel = req.file.path.slice(receiptRoot.length + 1);
      const u = await prisma.transaction.update({
        where: { id: t.id },
        data: { receiptPath: rel },
        include: { category: categorySelect },
      });
      res.json(transactionDTO(u));
    } catch (e) {
      next(e);
    }
  });
});

transactionsRouter.get('/:id/receipt', async (req, res) => {
  const t = await prisma.transaction.findFirst({
    where: { id: req.params.id, userId: req.userId },
  });
  if (!t?.receiptPath) throw notFound('영수증');
  const abs = resolve(receiptRoot, t.receiptPath);
  if (!abs.startsWith(receiptRoot + sep)) throw notFound('영수증');
  res.setHeader('Cache-Control', 'private, no-store');
  res.sendFile(abs, { dotfiles: 'allow' });
});

transactionsRouter.delete('/:id/receipt', async (req, res) => {
  const t = await prisma.transaction.findFirst({
    where: { id: req.params.id, userId: req.userId },
  });
  if (!t?.receiptPath) throw notFound('영수증');
  await rm(resolve(receiptRoot, t.receiptPath), { force: true });
  await prisma.transaction.update({ where: { id: t.id }, data: { receiptPath: null } });
  res.status(204).end();
});
