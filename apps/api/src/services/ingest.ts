/**
 * 자동 수집 거래 처리 파이프라인 (문자·알림·은행 API·카드 API 공통)
 *
 *  1) 자동 분류      : 사용자 학습 규칙 → 기본 키워드 규칙
 *  2) 중복 확인      : 같은 거래가 문자+알림, 문자+엑셀 등으로 두 번 들어오는 경우 차단
 *  3) 승인 취소 처리 : 원거래를 찾아 '취소' 상태로 변경
 *  4) 내 계좌 간 이체 : 출금/입금 짝을 찾으면 기본 설정상 기록하지 않음
 *  5) 저장 + 예산 알림
 *
 * 같은 사용자의 거래가 동시에 들어와도 중복 판정이 꼬이지 않도록 PostgreSQL advisory lock 으로 직렬화한다.
 */
import type { Prisma, TransactionSource } from '@prisma/client';
import {
  buildDedupeKey,
  classifySingleTransfer,
  isLikelyDuplicate,
  isSelfTransferPair,
  PAIR_WINDOW_MS,
  type IngestResultStatus,
} from '@jeollo/shared';
import { prisma } from '../db';
import { encryptNullable } from '../lib/crypto';
import { loadClassifier } from './categories';
import { getSettings } from './notifications';
import { checkBudgetAlerts } from './budgetAlerts';

export interface AutoTxDraft {
  source: TransactionSource;
  type: 'INCOME' | 'EXPENSE';
  amount: string;
  occurredAt: Date;
  dateOnly?: boolean;
  merchant?: string | null;
  institution?: string | null;
  paymentMethod?: string | null;
  accountId?: string | null;
  accountMasked?: string | null;
  cardLast4?: string | null;
  memo?: string | null;
  externalId?: string | null;
  rawText?: string | null;
  isCancel?: boolean;
  categoryId?: string | null;
}

export interface AutoTxResult {
  status: IngestResultStatus;
  transactionId?: string;
}

type Tx = Prisma.TransactionClient;

const DAY = 24 * 3600 * 1000;

function candidateFrom(row: {
  type: string;
  amount: Prisma.Decimal;
  occurredAt: Date;
  source: string;
  institution: string | null;
  accountId: string | null;
  merchant: string | null;
  paymentMethod: string | null;
  memo: string | null;
}) {
  // 저장된 거래에서는 카드끝자리·계좌 마스킹값을 memo 태그로 보관한다 ([card:1234] [acct:110-***-1234])
  const card = row.memo?.match(/\[card:(\d{4})\]/)?.[1] ?? null;
  const acct = row.memo?.match(/\[acct:([^\]]+)\]/)?.[1] ?? null;
  return {
    type: row.type as 'INCOME' | 'EXPENSE',
    amount: row.amount.toString(),
    occurredAt: row.occurredAt,
    source: row.source,
    institution: row.institution,
    accountId: row.accountId,
    accountMasked: acct,
    cardLast4: card,
    merchant: row.merchant,
    paymentMethod: row.paymentMethod,
  };
}

export function buildMemo(
  d: Pick<AutoTxDraft, 'memo' | 'cardLast4' | 'accountMasked'>,
): string | null {
  const tags = [
    d.cardLast4 ? `[card:${d.cardLast4}]` : '',
    d.accountMasked ? `[acct:${d.accountMasked}]` : '',
  ]
    .filter(Boolean)
    .join(' ');
  const memo = [d.memo, tags].filter(Boolean).join(' ').trim();
  return memo || null;
}

export async function ingestAutoTransaction(userId: string, d: AutoTxDraft): Promise<AutoTxResult> {
  const settings = await getSettings(userId);
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { name: true },
  });
  const classifier = await loadClassifier(userId);
  const ownerAliases = [user.name, ...settings.ownerAliases];

  const result = await prisma.$transaction(
    async (tx) => {
      // 같은 사용자 요청 직렬화 (트랜잭션 종료 시 자동 해제)
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))`;
      return runPipeline(tx, userId, d, {
        classify: classifier.classify,
        ownerAliases,
        mode: settings.selfTransferMode,
        storeRaw: settings.storeRawMessages,
        fallbackIncomeCategoryId: classifier.findByName('INCOME', '기타수입')?.id ?? null,
      });
    },
    { timeout: 15000 },
  );
  if (result.status === 'CREATED' && d.type === 'EXPENSE') {
    await checkBudgetAlerts(userId, d.occurredAt).catch(() => undefined);
  }
  return result;
}

interface PipelineCtx {
  classify: (i: {
    type: 'INCOME' | 'EXPENSE';
    merchant?: string | null;
    memo?: string | null;
  }) => string | null;
  ownerAliases: string[];
  mode: 'SKIP' | 'RECORD_AS_TRANSFER';
  storeRaw: boolean;
  fallbackIncomeCategoryId: string | null;
}

async function runPipeline(
  tx: Tx,
  userId: string,
  d: AutoTxDraft,
  ctx: PipelineCtx,
): Promise<AutoTxResult> {
  const dedupeKey = buildDedupeKey({
    type: d.type,
    amount: d.amount,
    occurredAt: d.occurredAt,
    dateOnly: d.dateOnly,
    cardLast4: d.cardLast4,
    institution: d.institution,
  });
  const memo = buildMemo(d);
  const rawTextEnc = ctx.storeRaw ? encryptNullable(d.rawText) : null;

  // ---------- 3) 승인 취소 ----------
  if (d.isCancel) {
    const original = await tx.transaction.findFirst({
      where: {
        userId,
        type: 'EXPENSE',
        status: 'ACTIVE',
        deletedAt: null,
        amount: d.amount,
        occurredAt: {
          gte: new Date(d.occurredAt.getTime() - 60 * DAY),
          lte: new Date(d.occurredAt.getTime() + DAY),
        },
        ...(d.cardLast4
          ? { memo: { contains: `[card:${d.cardLast4}]` } }
          : d.institution
            ? { institution: d.institution }
            : {}),
      },
      orderBy: { occurredAt: 'desc' },
    });
    if (original) {
      await tx.transaction.update({ where: { id: original.id }, data: { status: 'CANCELLED' } });
      return { status: 'CANCEL_MATCHED', transactionId: original.id };
    }
    // 원거래가 없으면(가계부 사용 전 결제 등) 환불 수입으로 기록
    const cancelKey = `CANCEL|${dedupeKey}`;
    const dup = await tx.transaction.findFirst({
      where: { userId, dedupeKey: cancelKey },
      select: { id: true },
    });
    if (dup) return { status: 'DUPLICATE', transactionId: dup.id };
    const created = await tx.transaction.create({
      data: {
        userId,
        occurredAt: d.occurredAt,
        amount: d.amount,
        type: 'INCOME',
        categoryId: ctx.fallbackIncomeCategoryId,
        merchant: d.merchant,
        institution: d.institution,
        paymentMethod: d.paymentMethod,
        accountId: d.accountId,
        memo: ['승인취소(원거래 미확인)', memo].filter(Boolean).join(' '),
        source: d.source,
        dedupeKey: cancelKey,
        externalId: d.externalId,
        rawTextEnc,
      },
    });
    return { status: 'CREATED', transactionId: created.id };
  }

  // ---------- 2) 중복 확인 ----------
  // 사용자가 삭제한 거래와 '이체로 기록 안 함' 처리된 거래(삭제 표시)도 비교 대상에 포함해 되살아나지 않게 한다.
  if (d.externalId) {
    const byExt = await tx.transaction.findFirst({
      where: { userId, externalId: d.externalId },
      select: { id: true },
    });
    if (byExt) return { status: 'DUPLICATE', transactionId: byExt.id };
  }
  const exact = await tx.transaction.findFirst({
    where: { userId, dedupeKey },
    select: { id: true },
  });
  if (exact) return { status: 'DUPLICATE', transactionId: exact.id };

  const near = await tx.transaction.findMany({
    where: {
      userId,
      amount: d.amount,
      occurredAt: {
        gte: new Date(d.occurredAt.getTime() - DAY),
        lte: new Date(d.occurredAt.getTime() + DAY),
      },
    },
  });
  const draftCandidate = {
    type: d.type,
    amount: d.amount,
    occurredAt: d.occurredAt,
    dateOnly: d.dateOnly,
    cardLast4: d.cardLast4,
    merchant: d.merchant,
    source: d.source,
    institution: d.institution,
    accountId: d.accountId,
    accountMasked: d.accountMasked,
    paymentMethod: d.paymentMethod,
  };
  for (const row of near) {
    const c = candidateFrom(row);
    if (row.type !== d.type) continue;
    const rowDateOnly =
      row.source === 'EXCEL' || row.source === 'CSV'
        ? row.dedupeKey?.split('|')[2]?.length === 10
        : false;
    if (isLikelyDuplicate({ ...c, dateOnly: rowDateOnly }, draftCandidate)) {
      return { status: 'DUPLICATE', transactionId: row.id };
    }
  }

  // ---------- 4) 내 계좌 간 이체 ----------
  const partner = near
    .filter((row) => row.status === 'ACTIVE')
    // 사용자가 직접 삭제한 거래는 짝 후보에서 제외 (이체 처리로 삭제 표시된 건은 excludedReason 이 있음)
    .filter((row) => !row.deletedAt || row.excludedReason)
    .filter((row) => !row.transferPairId)
    .filter(
      (row) =>
        Math.abs(row.occurredAt.getTime() - d.occurredAt.getTime()) <=
        (d.dateOnly ? DAY : PAIR_WINDOW_MS + 60_000),
    )
    .find((row) => {
      const c = candidateFrom(row);
      const rowDateOnly = row.dedupeKey?.split('|')[2]?.length === 10;
      return isSelfTransferPair({ ...c, dateOnly: rowDateOnly }, draftCandidate);
    });

  if (partner) {
    if (ctx.mode === 'SKIP') {
      // 기존 거래는 삭제 표시, 새 거래는 '기록하지 않음' 표시(삭제 상태로 남겨 재수신 시 중복 판정용으로만 사용)
      const tomb = await tx.transaction.create({
        data: {
          userId,
          occurredAt: d.occurredAt,
          amount: d.amount,
          type: d.type,
          merchant: d.merchant,
          institution: d.institution,
          paymentMethod: d.paymentMethod,
          accountId: d.accountId,
          memo,
          source: d.source,
          dedupeKey,
          externalId: d.externalId,
          excludedReason: 'SELF_TRANSFER',
          transferPairId: partner.id,
          deletedAt: new Date(),
        },
      });
      await tx.transaction.update({
        where: { id: partner.id },
        data: {
          excludedReason: 'SELF_TRANSFER',
          transferPairId: tomb.id,
          deletedAt: partner.deletedAt ?? new Date(),
        },
      });
      return { status: 'SELF_TRANSFER_SKIPPED', transactionId: tomb.id };
    }
    const created = await tx.transaction.create({
      data: {
        userId,
        occurredAt: d.occurredAt,
        amount: d.amount,
        type: d.type,
        merchant: d.merchant,
        institution: d.institution,
        paymentMethod: d.paymentMethod,
        accountId: d.accountId,
        memo,
        source: d.source,
        dedupeKey,
        externalId: d.externalId,
        rawTextEnc,
        excludedReason: 'SELF_TRANSFER',
        transferPairId: partner.id,
      },
    });
    await tx.transaction.update({
      where: { id: partner.id },
      data: { excludedReason: 'SELF_TRANSFER', transferPairId: created.id, categoryId: null },
    });
    return { status: 'RECORDED_AS_TRANSFER', transactionId: created.id };
  }

  const single = classifySingleTransfer(draftCandidate, ctx.ownerAliases);
  const excludedReason =
    single === 'LIKELY_BY_NAME'
      ? 'SELF_TRANSFER_LIKELY'
      : single === 'CARD_BILL'
        ? 'CARD_BILL'
        : null;

  // ---------- 1) 자동 분류 + 5) 저장 ----------
  const categoryId = excludedReason
    ? null
    : (d.categoryId ?? ctx.classify({ type: d.type, merchant: d.merchant, memo: d.memo }));
  const created = await tx.transaction.create({
    data: {
      userId,
      occurredAt: d.occurredAt,
      amount: d.amount,
      type: d.type,
      categoryId,
      merchant: d.merchant,
      institution: d.institution,
      paymentMethod: d.paymentMethod,
      accountId: d.accountId,
      memo,
      source: d.source,
      dedupeKey,
      externalId: d.externalId,
      rawTextEnc,
      excludedReason,
    },
  });
  return { status: excludedReason ? 'RECORDED_AS_TRANSFER' : 'CREATED', transactionId: created.id };
}
