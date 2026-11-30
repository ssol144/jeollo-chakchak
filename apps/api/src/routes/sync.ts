import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { accountDTO, categoryDTO, categorySelect, money, transactionDTO } from '../lib/serialize';

export const syncRouter = Router();

/**
 * 증분 동기화: since 이후 변경된 데이터만 내려준다.
 * 모바일 앱은 serverTime 을 저장해 두고 다음 요청의 since 로 사용한다. 삭제된 거래는 deletedTransactionIds 로 전달.
 */
syncRouter.get('/changes', async (req, res) => {
  const { since } = z.object({ since: z.coerce.date().optional() }).parse(req.query);
  const serverTime = new Date();
  const from = since ?? new Date(0);
  const [tx, deleted, categories, accounts, budgets] = await Promise.all([
    prisma.transaction.findMany({
      where: { userId: req.userId, deletedAt: null, updatedAt: { gt: from } },
      include: { category: categorySelect },
      orderBy: { updatedAt: 'asc' },
      take: 2000,
    }),
    prisma.transaction.findMany({
      where: { userId: req.userId, deletedAt: { not: null }, updatedAt: { gt: from } },
      select: { id: true },
    }),
    prisma.category.findMany({ where: { userId: req.userId, updatedAt: { gt: from } } }),
    prisma.account.findMany({ where: { userId: req.userId, updatedAt: { gt: from } } }),
    prisma.budget.findMany({ where: { userId: req.userId, updatedAt: { gt: from } } }),
  ]);
  res.json({
    serverTime: serverTime.toISOString(),
    hasMore: tx.length === 2000,
    transactions: tx.map(transactionDTO),
    deletedTransactionIds: deleted.map((d) => d.id),
    categories: categories.map(categoryDTO),
    accounts: accounts.map(accountDTO),
    budgets: budgets.map((b) => ({
      id: b.id,
      month: b.month,
      categoryId: b.categoryId,
      amount: money(b.amount),
    })),
  });
});

/** 앱의 오프라인 대기열 전송 결과 등 기기 동기화 기록 */
syncRouter.post('/report', async (req, res) => {
  const input = z
    .object({
      status: z.enum(['SUCCESS', 'FAILED', 'PARTIAL']),
      added: z.number().int().min(0).default(0),
      errorCode: z.string().max(40).optional(),
    })
    .parse(req.body);
  await prisma.syncLog.create({
    data: {
      userId: req.userId,
      kind: 'DEVICE',
      status: input.status,
      added: input.added,
      errorCode: input.errorCode,
      message: '앱 오프라인 데이터 전송',
      finishedAt: new Date(),
    },
  });
  if (input.status === 'FAILED') {
    const { notify } = await import('../services/notifications');
    await notify(
      req.userId,
      'DATA_SYNC_FAILED',
      '데이터 동기화에 실패했어요',
      '휴대폰에 임시 저장된 거래를 서버로 보내지 못했어요. 인터넷 연결을 확인해 주세요.',
      {
        dedupeKey: `DATA_SYNC_FAILED:${new Date().toISOString().slice(0, 13)}`,
        data: { guideId: 'device-sync-failed' },
      },
    );
  }
  res.status(204).end();
});

syncRouter.get('/logs', async (req, res) => {
  const logs = await prisma.syncLog.findMany({
    where: { userId: req.userId },
    orderBy: { startedAt: 'desc' },
    take: 30,
  });
  res.json(logs);
});
