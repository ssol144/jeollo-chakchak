import { Router } from 'express';
import express from 'express';
import { buildDedupeKey, restoreSchema } from '@jeollo/shared';
import { prisma } from '../db';
import { badRequest } from '../lib/errors';

export const backupRouter = Router();

const BACKUP_VERSION = 1;

/**
 * 백업: 사용자 데이터를 JSON 으로 내려받는다.
 * 금융 연동 토큰, 문자 원문, 비밀번호 해시, 세션은 보안상 포함하지 않는다.
 */
backupRouter.get('/', async (req, res) => {
  const userId = req.userId;
  const [
    categories,
    accounts,
    transactions,
    budgets,
    assets,
    liabilities,
    recurring,
    settings,
    rules,
  ] = await Promise.all([
    prisma.category.findMany({ where: { userId } }),
    prisma.account.findMany({ where: { userId } }),
    prisma.transaction.findMany({ where: { userId, deletedAt: null } }),
    prisma.budget.findMany({ where: { userId } }),
    prisma.asset.findMany({ where: { userId } }),
    prisma.liability.findMany({ where: { userId } }),
    prisma.recurringTransaction.findMany({ where: { userId } }),
    prisma.userSettings.findUnique({ where: { userId } }),
    prisma.categoryRule.findMany({ where: { userId } }),
  ]);
  const strip = <T extends Record<string, any>>(o: T, keys: string[]) =>
    Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k) && k !== 'userId'));
  const body = {
    format: 'jeollo-backup',
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    categories,
    accounts: accounts.map((a) => strip(a, ['externalIdEnc', 'connectionId'])),
    transactions: transactions.map((t) =>
      strip(t, ['rawTextEnc', 'receiptPath', 'clientRequestId']),
    ),
    budgets,
    assets,
    liabilities,
    recurring,
    settings: settings ? strip(settings, ['createdAt', 'updatedAt']) : null,
    categoryRules: rules,
  };
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="jeollo-backup-${new Date().toISOString().slice(0, 10)}.json"`,
  );
  // userId 는 복원 시 새로 부여하므로 제외 (Decimal 은 toJSON 으로 문자열 직렬화됨)
  res.json(JSON.parse(JSON.stringify(body, (k, v) => (k === 'userId' ? undefined : v))));
});

/**
 * 복원
 * - replace: 기존 데이터(거래·카테고리·예산·자산 등)를 모두 지우고 백업으로 교체
 * - merge  : 기존 데이터 유지 + 백업에만 있는 데이터 추가 (거래는 중복 식별값으로 중복 제외)
 * 모든 ID 는 새로 발급해 다른 계정의 백업을 올려도 충돌하지 않게 한다.
 */
backupRouter.post('/restore', express.json({ limit: '30mb' }), async (req, res) => {
  const { mode, data } = restoreSchema.parse(req.body);
  if (data.version > BACKUP_VERSION)
    throw badRequest('더 최신 버전 앱에서 만든 백업입니다. 앱을 업데이트해 주세요.');
  const d = data as any;
  const arr = (v: unknown) => (Array.isArray(v) ? v : []);
  const userId = req.userId;
  const stats = {
    categories: 0,
    accounts: 0,
    transactions: 0,
    budgets: 0,
    assets: 0,
    liabilities: 0,
    recurring: 0,
  };

  await prisma.$transaction(
    async (tx) => {
      if (mode === 'replace') {
        await tx.transaction.deleteMany({ where: { userId } });
        await tx.budget.deleteMany({ where: { userId } });
        await tx.recurringTransaction.deleteMany({ where: { userId } });
        await tx.categoryRule.deleteMany({ where: { userId } });
        await tx.category.deleteMany({ where: { userId } });
        await tx.account.deleteMany({ where: { userId, connectionId: null } });
        await tx.asset.deleteMany({ where: { userId } });
        await tx.liability.deleteMany({ where: { userId } });
      }
      // 카테고리: (종류, 이름) 이 같으면 기존 것 재사용
      const catMap = new Map<string, string>();
      const existingCats = await tx.category.findMany({ where: { userId } });
      for (const c of arr(d.categories)) {
        const found = existingCats.find((e) => e.kind === c.kind && e.name === c.name);
        if (found) {
          catMap.set(c.id, found.id);
          continue;
        }
        const n = await tx.category.create({
          data: {
            userId,
            name: String(c.name).slice(0, 20),
            kind: c.kind,
            icon: c.icon,
            color: c.color,
            sortOrder: c.sortOrder ?? 0,
            isDefault: Boolean(c.isDefault),
            isArchived: Boolean(c.isArchived),
          },
        });
        catMap.set(c.id, n.id);
        stats.categories++;
      }
      const accMap = new Map<string, string>();
      const existingAcc = await tx.account.findMany({ where: { userId } });
      for (const a of arr(d.accounts)) {
        const found = existingAcc.find((e) => e.name === a.name && e.type === a.type);
        if (found) {
          accMap.set(a.id, found.id);
          continue;
        }
        const n = await tx.account.create({
          data: {
            userId,
            name: a.name,
            type: a.type,
            institution: a.institution,
            maskedNumber: a.maskedNumber,
            balance: a.balance ?? '0',
            isActive: a.isActive ?? true,
            includeInAssets: a.includeInAssets ?? true,
          },
        });
        accMap.set(a.id, n.id);
        stats.accounts++;
      }
      const recMap = new Map<string, string>();
      for (const r of arr(d.recurring)) {
        const n = await tx.recurringTransaction.create({
          data: {
            userId,
            name: r.name,
            amount: r.amount,
            type: r.type,
            categoryId: catMap.get(r.categoryId) ?? null,
            merchant: r.merchant,
            paymentMethod: r.paymentMethod,
            frequency: r.frequency,
            dayOfPeriod: r.dayOfPeriod,
            monthOfYear: r.monthOfYear,
            nextDate: new Date(r.nextDate),
            isSubscription: Boolean(r.isSubscription),
            autoCreate: r.autoCreate ?? true,
            isActive: r.isActive ?? true,
          },
        });
        recMap.set(r.id, n.id);
        stats.recurring++;
      }
      const existingKeys = new Set(
        mode === 'merge'
          ? (await tx.transaction.findMany({ where: { userId }, select: { dedupeKey: true } })).map(
              (t) => t.dedupeKey,
            )
          : [],
      );
      const txRows = arr(d.transactions).map((t: any) => {
        const occurredAt = new Date(t.occurredAt);
        const key =
          t.dedupeKey ??
          buildDedupeKey({
            type: t.type,
            amount: t.amount,
            occurredAt,
            institution: t.institution,
          });
        return { t, occurredAt, key };
      });
      const toInsert = txRows.filter((r) => !existingKeys.has(r.key));
      for (let i = 0; i < toInsert.length; i += 1000) {
        const chunk = toInsert.slice(i, i + 1000);
        const r = await tx.transaction.createMany({
          data: chunk.map(({ t, occurredAt, key }) => ({
            userId,
            occurredAt,
            amount: t.amount,
            type: t.type,
            status: t.status ?? 'ACTIVE',
            categoryId: catMap.get(t.categoryId) ?? null,
            merchant: t.merchant,
            institution: t.institution,
            paymentMethod: t.paymentMethod,
            accountId: accMap.get(t.accountId) ?? null,
            memo: t.memo,
            source: t.source ?? 'MANUAL',
            dedupeKey: key,
            externalId: t.externalId,
            excludedReason: t.excludedReason ?? null,
            recurringId: recMap.get(t.recurringId) ?? null,
          })),
        });
        stats.transactions += r.count;
      }
      for (const b of arr(d.budgets)) {
        const categoryId = b.categoryId ? (catMap.get(b.categoryId) ?? null) : null;
        if (b.categoryId && !categoryId) continue;
        const ex = await tx.budget.findFirst({ where: { userId, month: b.month, categoryId } });
        if (ex) continue;
        await tx.budget.create({ data: { userId, month: b.month, categoryId, amount: b.amount } });
        stats.budgets++;
      }
      for (const a of arr(d.assets)) {
        await tx.asset.create({
          data: { userId, name: a.name, type: a.type, value: a.value, memo: a.memo },
        });
        stats.assets++;
      }
      for (const l of arr(d.liabilities)) {
        await tx.liability.create({
          data: {
            userId,
            name: l.name,
            type: l.type,
            balance: l.balance,
            interestRate: l.interestRate,
            dueDay: l.dueDay,
            memo: l.memo,
          },
        });
        stats.liabilities++;
      }
    },
    { timeout: 120000 },
  );
  res.json({ ok: true, mode, restored: stats });
});
