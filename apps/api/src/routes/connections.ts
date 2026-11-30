import { Router } from 'express';
import { z } from 'zod';
import { guideForErrorCode, type ConnectionDTO } from '@jeollo/shared';
import type { Account, FinancialConnection } from '@prisma/client';
import { prisma } from '../db';
import { env } from '../env';
import { encrypt, decrypt, randomToken } from '../lib/crypto';
import { AppError, notFound } from '../lib/errors';
import { accountDTO } from '../lib/serialize';
import { getProvider, ProviderError, PROVIDER_ERROR_MESSAGE } from '../services/financial';
import { encryptTokens, syncConnection } from '../services/financial/sync';

export const connectionsRouter = Router();

const ERROR_CODES = [
  'INSTITUTION_MAINTENANCE',
  'AUTH_EXPIRED',
  'API_UNREACHABLE',
  'PERMISSION_DENIED',
  'ACCOUNT_NOT_FOUND',
  'INSTITUTION_UNSUPPORTED',
] as const;

function dto(c: FinancialConnection & { accounts: Account[] }): ConnectionDTO {
  return {
    id: c.id,
    provider: c.provider,
    institutionCode: c.institutionCode,
    institutionName: c.institutionName,
    institutionType: c.institutionType,
    status: c.status,
    lastSyncedAt: c.lastSyncedAt?.toISOString() ?? null,
    lastErrorCode: c.lastErrorCode,
    lastErrorMessage: c.lastErrorMessage,
    guideId: guideForErrorCode(c.lastErrorCode)?.id ?? null,
    accounts: c.accounts.map(accountDTO),
    isMock: c.provider === 'MOCK',
  };
}

function providerFail(e: unknown): never {
  if (e instanceof ProviderError) {
    throw new AppError(502, e.code, e.message, undefined, guideForErrorCode(e.code)?.id);
  }
  throw e;
}

/** 현재 모드(MOCK/LIVE)와 지원 금융기관 */
connectionsRouter.get('/institutions', (_req, res) => {
  const p = getProvider();
  res.json({
    mode: env.bank.mode,
    notice:
      env.bank.mode === 'MOCK'
        ? '현재 Mock(모의) 모드입니다. 연결 시 가상의 거래내역이 생성되며 실제 금융정보는 사용되지 않습니다.'
        : '금융결제원 오픈뱅킹을 통해 연결합니다. 은행 비밀번호는 절로착착에 저장되지 않습니다.',
    institutions: p.supportedInstitutions(),
    simulateErrors:
      env.bank.mode === 'MOCK'
        ? ERROR_CODES.map((c) => ({ code: c, label: PROVIDER_ERROR_MESSAGE[c] }))
        : [],
  });
});

connectionsRouter.get('/', async (req, res) => {
  const list = await prisma.financialConnection.findMany({
    where: { userId: req.userId },
    include: { accounts: true },
    orderBy: { createdAt: 'asc' },
  });
  res.json(list.map(dto));
});

/**
 * 연결 시작
 * - MOCK: 즉시 연결 + 첫 동기화
 * - LIVE: 금융결제원 인증 페이지 URL 반환 → 사용자가 직접 인증/동의 → callback
 */
connectionsRouter.post('/', async (req, res) => {
  const input = z
    .object({
      institutionCode: z.string().min(2).max(40),
      consent: z.literal(true, { errorMap: () => ({ message: '금융정보 조회에 동의해 주세요.' }) }),
      simulateError: z.enum(ERROR_CODES).optional(),
      simulateSyncError: z.enum(ERROR_CODES).optional(),
    })
    .parse(req.body);
  const p = getProvider();
  const inst = p.supportedInstitutions().find((i) => i.code === input.institutionCode);
  if (!inst) providerFail(new ProviderError('INSTITUTION_UNSUPPORTED'));
  const exists = await prisma.financialConnection.findFirst({
    where: { userId: req.userId, institutionCode: input.institutionCode },
  });
  if (exists)
    throw new AppError(
      409,
      'ALREADY_CONNECTED',
      `${inst.name}은(는) 이미 연결되어 있습니다. 재연결이 필요하면 '다시 연결하기'를 이용하세요.`,
    );
  const state = randomToken(16);
  let start;
  try {
    start = await p.startConnect({
      userId: req.userId,
      institutionCode: input.institutionCode,
      state,
      simulateError: env.bank.mode === 'MOCK' ? input.simulateError : undefined,
    });
  } catch (e) {
    providerFail(e);
  }
  if (start.kind === 'REDIRECT') {
    const pending = await prisma.financialConnection.create({
      data: {
        userId: req.userId,
        provider: 'OPEN_BANKING',
        institutionCode: inst.code,
        institutionName: inst.name,
        institutionType: inst.type,
        status: 'DISCONNECTED',
        // state 값은 콜백 검증용으로 암호화 보관
        lastErrorMessage: null,
        accessTokenEnc: null,
        refreshTokenEnc: encrypt(`state|${state}`),
      },
    });
    return res.json({ kind: 'REDIRECT', url: start.url, connectionId: pending.id });
  }
  const tokens = start.tokens;
  if (input.simulateSyncError && env.bank.mode === 'MOCK')
    tokens.accessToken += `:simulate:${input.simulateSyncError}`;
  const conn = await prisma.financialConnection.create({
    data: {
      userId: req.userId,
      provider: p.kind === 'MOCK' ? 'MOCK' : 'OPEN_BANKING',
      institutionCode: inst.code,
      institutionName: inst.name,
      institutionType: inst.type,
      status: 'CONNECTED',
      ...encryptTokens(tokens),
    },
  });
  const sync = await syncConnection(req.userId, conn.id);
  const full = await prisma.financialConnection.findUniqueOrThrow({
    where: { id: conn.id },
    include: { accounts: true },
  });
  res.status(201).json({ kind: 'DONE', connection: dto(full), sync });
});

/** LIVE 모드 OAuth 콜백 (웹 /settings/connections/callback 페이지가 code/state 를 전달) */
connectionsRouter.post('/callback', async (req, res) => {
  const { code, state, connectionId } = z
    .object({
      code: z.string().min(1).max(200),
      state: z.string().min(1).max(100),
      connectionId: z.string(),
    })
    .parse(req.body);
  const conn = await prisma.financialConnection.findFirst({
    where: { id: connectionId, userId: req.userId },
  });
  if (!conn?.refreshTokenEnc) throw notFound('연결 요청');
  const saved = decrypt(conn.refreshTokenEnc).split('|');
  if (saved[0] !== 'state' || !saved[1] || !state.startsWith(saved[1].slice(0, 32))) {
    throw new AppError(400, 'STATE_MISMATCH', '연결 요청이 올바르지 않습니다. 다시 시도해 주세요.');
  }
  let tokens;
  try {
    tokens = await getProvider().completeConnect({ code, state });
  } catch (e) {
    providerFail(e);
  }
  await prisma.financialConnection.update({
    where: { id: conn.id },
    data: { status: 'CONNECTED', ...encryptTokens(tokens) },
  });
  const sync = await syncConnection(req.userId, conn.id);
  const full = await prisma.financialConnection.findUniqueOrThrow({
    where: { id: conn.id },
    include: { accounts: true },
  });
  res.json({ connection: dto(full), sync });
});

connectionsRouter.post('/:id/sync', async (req, res) => {
  const conn = await prisma.financialConnection.findFirst({
    where: { id: req.params.id, userId: req.userId },
  });
  if (!conn) throw notFound('연결');
  const sync = await syncConnection(req.userId, conn.id);
  const full = await prisma.financialConnection.findUniqueOrThrow({
    where: { id: conn.id },
    include: { accounts: true },
  });
  res.json({ connection: dto(full), sync });
});

/** 재연결: 기존 토큰 폐기 후 새로 인증 (Mock 은 즉시 재발급) */
connectionsRouter.post('/:id/reconnect', async (req, res) => {
  const conn = await prisma.financialConnection.findFirst({
    where: { id: req.params.id, userId: req.userId },
  });
  if (!conn) throw notFound('연결');
  const p = getProvider();
  const state = randomToken(16);
  let start;
  try {
    start = await p.startConnect({
      userId: req.userId,
      institutionCode: conn.institutionCode,
      state,
    });
  } catch (e) {
    providerFail(e);
  }
  if (start.kind === 'REDIRECT') {
    await prisma.financialConnection.update({
      where: { id: conn.id },
      data: { refreshTokenEnc: encrypt(`state|${state}`), accessTokenEnc: null },
    });
    return res.json({ kind: 'REDIRECT', url: start.url, connectionId: conn.id });
  }
  await prisma.financialConnection.update({
    where: { id: conn.id },
    data: {
      ...encryptTokens(start.tokens),
      status: 'CONNECTED',
      lastErrorCode: null,
      lastErrorMessage: null,
      consentedAt: new Date(),
    },
  });
  const sync = await syncConnection(req.userId, conn.id);
  const full = await prisma.financialConnection.findUniqueOrThrow({
    where: { id: conn.id },
    include: { accounts: true },
  });
  res.json({ kind: 'DONE', connection: dto(full), sync });
});

/** 연동 해제: 토큰 즉시 삭제. deleteData=true 면 해당 연동으로 가져온 거래도 삭제 */
connectionsRouter.delete('/:id', async (req, res) => {
  const deleteData = req.query.deleteData === 'true';
  const conn = await prisma.financialConnection.findFirst({
    where: { id: req.params.id, userId: req.userId },
    include: { accounts: true },
  });
  if (!conn) throw notFound('연결');
  await prisma.$transaction(async (tx) => {
    const accountIds = conn.accounts.map((a) => a.id);
    if (deleteData && accountIds.length) {
      await tx.transaction.updateMany({
        where: { userId: req.userId, accountId: { in: accountIds } },
        data: { deletedAt: new Date() },
      });
      await tx.account.deleteMany({ where: { id: { in: accountIds } } });
    } else {
      await tx.account.updateMany({
        where: { id: { in: accountIds } },
        data: { connectionId: null, externalIdEnc: null },
      });
    }
    await tx.financialConnection.delete({ where: { id: conn.id } });
  });
  res.status(204).end();
});
