import type { FinancialConnection } from '@prisma/client';
import { dayKey, guideForErrorCode } from '@jeollo/shared';
import { prisma } from '../../db';
import { decrypt, encrypt, sha256 } from '../../lib/crypto';
import { logger } from '../../lib/logger';
import { ingestAutoTransaction } from '../ingest';
import { notify } from '../notifications';
import { getProvider } from './index';
import { PROVIDER_ERROR_MESSAGE, ProviderError, type ProviderTokens } from './types';

const DAY = 24 * 3600 * 1000;

export function tokensOf(c: FinancialConnection): ProviderTokens {
  if (!c.accessTokenEnc) throw new ProviderError('AUTH_EXPIRED');
  const userRef = c.refreshTokenEnc ? decrypt(c.refreshTokenEnc).split('|')[1] : undefined;
  return {
    accessToken: decrypt(c.accessTokenEnc),
    refreshToken: c.refreshTokenEnc ? decrypt(c.refreshTokenEnc).split('|')[0] : undefined,
    expiresAt: c.tokenExpiresAt ?? undefined,
    userRef: userRef || undefined,
  };
}

export function encryptTokens(t: ProviderTokens) {
  return {
    accessTokenEnc: encrypt(t.accessToken),
    // 리프레시 토큰과 제공자 사용자 식별값을 함께 암호화 저장
    refreshTokenEnc: encrypt(`${t.refreshToken ?? ''}|${t.userRef ?? ''}`),
    tokenExpiresAt: t.expiresAt ?? null,
  };
}

export interface SyncResult {
  ok: boolean;
  added: number;
  skipped: number;
  errorCode?: string;
  message?: string;
}

export async function syncConnection(userId: string, connectionId: string): Promise<SyncResult> {
  const conn = await prisma.financialConnection.findFirst({ where: { id: connectionId, userId } });
  if (!conn) throw new ProviderError('ACCOUNT_NOT_FOUND');
  const log = await prisma.syncLog.create({
    data: { userId, connectionId, kind: 'FINANCIAL', status: 'PARTIAL' },
  });
  await prisma.financialConnection.update({ where: { id: conn.id }, data: { status: 'SYNCING' } });
  const provider = getProvider();
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { name: true },
  });
  let added = 0;
  let skipped = 0;
  try {
    if (conn.tokenExpiresAt && conn.tokenExpiresAt < new Date())
      throw new ProviderError('AUTH_EXPIRED');
    const tokens = tokensOf(conn);
    const remoteAccounts = await provider.listAccounts(tokens, conn.institutionCode);
    const existing = await prisma.account.findMany({ where: { userId, connectionId: conn.id } });
    const byExt = new Map(
      existing.map((a) => [a.externalIdEnc ? decrypt(a.externalIdEnc) : '', a]),
    );

    for (const ra of remoteAccounts) {
      let account = byExt.get(ra.externalId);
      if (!account) {
        account = await prisma.account.create({
          data: {
            userId,
            connectionId: conn.id,
            name: ra.name,
            type: ra.type,
            institution: conn.institutionName,
            maskedNumber: ra.maskedNumber,
            externalIdEnc: encrypt(ra.externalId),
            balance: ra.balance,
          },
        });
      } else {
        await prisma.account.update({
          where: { id: account.id },
          data: { balance: ra.balance, name: ra.name },
        });
      }
      const from = conn.lastSyncedAt
        ? new Date(conn.lastSyncedAt.getTime() - 3 * DAY)
        : new Date(Date.now() - 60 * DAY);
      const txs = await provider.listTransactions(tokens, ra, from, new Date(), {
        institutionCode: conn.institutionCode,
        ownerName: user.name,
      });
      const isCard = ra.type === 'CREDIT_CARD' || ra.type === 'CHECK_CARD';
      for (const t of txs.sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime())) {
        const r = await ingestAutoTransaction(userId, {
          source: isCard ? 'CARD_API' : 'BANK_API',
          type: t.direction === 'IN' ? 'INCOME' : 'EXPENSE',
          amount: Number(t.amount).toFixed(2),
          occurredAt: t.occurredAt,
          merchant: t.counterpart ?? t.description,
          institution: conn.institutionName,
          paymentMethod: isCard
            ? ra.type === 'CHECK_CARD'
              ? '체크카드'
              : '신용카드'
            : ra.type === 'EASY_PAY'
              ? '간편결제'
              : '계좌이체',
          accountId: account.id,
          accountMasked: ra.maskedNumber,
          externalId: sha256(`${conn.provider}:${t.externalId}`),
          isCancel: t.isCancel,
        });
        if (
          r.status === 'CREATED' ||
          r.status === 'RECORDED_AS_TRANSFER' ||
          r.status === 'CANCEL_MATCHED'
        )
          added++;
        else skipped++;
      }
    }
    await prisma.financialConnection.update({
      where: { id: conn.id },
      data: {
        status: 'CONNECTED',
        lastSyncedAt: new Date(),
        lastErrorCode: null,
        lastErrorMessage: null,
      },
    });
    await prisma.syncLog.update({
      where: { id: log.id },
      data: { status: 'SUCCESS', added, skipped, finishedAt: new Date() },
    });
    return { ok: true, added, skipped };
  } catch (e) {
    const pe = e instanceof ProviderError ? e : new ProviderError('API_UNREACHABLE');
    if (!(e instanceof ProviderError)) logger.error('금융 동기화 예외', e);
    await prisma.financialConnection.update({
      where: { id: conn.id },
      data: {
        status: pe.code === 'AUTH_EXPIRED' ? 'EXPIRED' : 'ERROR',
        lastErrorCode: pe.code,
        lastErrorMessage: PROVIDER_ERROR_MESSAGE[pe.code],
      },
    });
    await prisma.syncLog.update({
      where: { id: log.id },
      data: {
        status: 'FAILED',
        errorCode: pe.code,
        message: PROVIDER_ERROR_MESSAGE[pe.code],
        added,
        skipped,
        finishedAt: new Date(),
      },
    });
    const guide = guideForErrorCode(pe.code);
    await notify(
      userId,
      'SYNC_FAILED',
      `${conn.institutionName} 연동에 실패했어요`,
      `${pe.message} ${guide ? `해결 방법: ${guide.title}` : ''}`.trim(),
      {
        dedupeKey: `SYNC_FAILED:${conn.id}:${pe.code}:${dayKey(new Date())}`,
        data: { connectionId: conn.id, errorCode: pe.code, guideId: guide?.id ?? null },
      },
    );
    return { ok: false, added, skipped, errorCode: pe.code, message: pe.message };
  }
}
