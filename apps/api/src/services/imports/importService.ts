/**
 * 엑셀/CSV 가져오기: 업로드 → 열 자동 인식 → 미리보기(오류·중복·이체 검증) → 최종 가져오기
 * 미리보기와 최종 가져오기는 같은 분석 함수(analyze)를 사용해 결과가 일치하도록 한다.
 */
import type { ImportJob, Prisma } from '@prisma/client';
import {
  autoDetectMapping,
  buildDedupeKey,
  classifySingleTransfer,
  detectHeaderRow,
  findTransferPairs,
  headerSignature,
  isLikelyDuplicate,
  isSelfTransferPair,
  mapRowToDraft,
  validateMapping,
  type ColumnMapping,
  type ImportDraft,
  type ImportPreviewDTO,
  type ImportPreviewRow,
  type ImportUploadDTO,
  type MappingOptions,
  type TransferCandidate,
} from '@jeollo/shared';
import { prisma } from '../../db';
import { AppError, notFound } from '../../lib/errors';
import { loadClassifier } from '../categories';
import { getSettings } from '../notifications';
import { checkBudgetAlerts } from '../budgetAlerts';
import { parseUploadedFile } from './parseFile';

const DAY = 24 * 3600 * 1000;

const PAYMENT_BY_ACCOUNT: Record<string, string> = {
  CASH: '현금',
  BANK_ACCOUNT: '계좌이체',
  SAVINGS: '계좌이체',
  CREDIT_CARD: '신용카드',
  CHECK_CARD: '체크카드',
  EASY_PAY: '간편결제',
};

function toJsonCell(v: unknown): string | number {
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'number') return v;
  return v === null || v === undefined ? '' : String(v);
}

export async function createImportJob(
  userId: string,
  buf: Buffer,
  fileName: string,
): Promise<ImportUploadDTO> {
  let parsed;
  try {
    parsed = await parseUploadedFile(buf, fileName);
  } catch (e) {
    if (e instanceof AppError) {
      await prisma.importJob.create({
        data: {
          userId,
          fileName,
          fileType: fileName.split('.').pop()?.toUpperCase() ?? '?',
          status: 'FAILED',
          headers: [],
          errorMessage: e.code,
        },
      });
    }
    throw e;
  }
  const headerRow = detectHeaderRow(parsed.rows);
  const headers = (parsed.rows[headerRow] ?? []).map((h) => String(h ?? '').trim());
  const dataRows = parsed.rows.slice(headerRow + 1).map((r) => r.map(toJsonCell));
  const signature = headerSignature(headers);
  const saved = await prisma.importMapping.findFirst({
    where: { userId, headerSignature: signature },
    orderBy: { updatedAt: 'desc' },
  });
  const suggested = (saved?.mapping as ColumnMapping | undefined) ?? autoDetectMapping(headers);

  const job = await prisma.importJob.create({
    data: {
      userId,
      fileName: fileName.slice(0, 200),
      fileType: parsed.fileType,
      headerRow,
      headers,
      rows: dataRows as Prisma.InputJsonValue,
      mapping: suggested as Prisma.InputJsonValue,
      totalRows: dataRows.length,
    },
  });
  return {
    jobId: job.id,
    fileName: job.fileName,
    fileType: job.fileType,
    headers,
    headerRow,
    sampleRows: dataRows.slice(0, 10).map((r) => r.map((c) => String(c))),
    totalRows: dataRows.length,
    suggestedMapping: suggested as Record<string, number>,
    savedMappingName: saved?.name ?? null,
  };
}

interface AnalyzedRow extends ImportPreviewRow {
  draft?: ImportDraft;
  categoryId?: string | null;
  dedupeKey?: string;
  excludedReason?: string | null;
  /** 같은 파일 안 짝(행 인덱스) */
  pairIndex?: number;
  /** DB 에 있는 짝 거래 ID */
  pairTxId?: string;
}

export interface AnalyzeOptions extends MappingOptions {
  accountId?: string | null;
}

async function loadJob(userId: string, jobId: string): Promise<ImportJob> {
  const job = await prisma.importJob.findFirst({ where: { id: jobId, userId } });
  if (!job) throw notFound('가져오기 작업');
  if (job.status === 'COMPLETED')
    throw new AppError(409, 'ALREADY_IMPORTED', '이미 가져오기가 완료된 파일입니다.');
  if (!job.rows)
    throw new AppError(410, 'EXPIRED', '업로드한 파일 데이터가 만료되었습니다. 다시 올려 주세요.');
  return job;
}

async function analyze(
  userId: string,
  job: ImportJob,
  mapping: ColumnMapping,
  opts: AnalyzeOptions,
) {
  const rows = job.rows as unknown[][];
  const source = job.fileType === 'CSV' ? 'CSV' : 'EXCEL';
  const classifier = await loadClassifier(userId);
  const settings = await getSettings(userId);
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { name: true },
  });
  const account = opts.accountId
    ? await prisma.account.findFirst({ where: { id: opts.accountId, userId } })
    : null;
  if (opts.accountId && !account)
    throw new AppError(400, 'BAD_REQUEST', '존재하지 않는 계좌입니다.');

  const out: AnalyzedRow[] = rows
    .map((r, i): AnalyzedRow & { _skip?: boolean } => {
      const res = mapRowToDraft(r, mapping, opts);
      const rowNumber = job.headerRow + i + 2; // 엑셀에서 보이는 행 번호 (1부터)
      if (!res.ok) return { rowNumber, status: 'ERROR', errors: res.errors, _skip: res.skip };
      const d = res.draft;
      if (account) d.institution = d.institution ?? account.institution;
      let categoryId: string | null = null;
      if (d.categoryName) categoryId = classifier.findByName(d.type, d.categoryName)?.id ?? null;
      categoryId ??= classifier.classify({ type: d.type, merchant: d.merchant, memo: d.memo });
      return {
        rowNumber,
        status: 'OK',
        errors: [],
        draft: d,
        categoryId,
        occurredAt: d.occurredAt.toISOString(),
        type: d.type,
        amount: d.amount,
        merchant: d.merchant,
        categoryName: classifier.categories.find((c) => c.id === categoryId)?.name ?? '미분류',
        dedupeKey: buildDedupeKey({ ...d, institution: d.institution }),
      };
    })
    .filter((r) => !r._skip);

  const valid = out.filter((r) => r.draft);
  if (valid.length) {
    const times = valid.map((r) => r.draft!.occurredAt.getTime());
    const existing = await prisma.transaction.findMany({
      where: {
        userId,
        occurredAt: {
          gte: new Date(Math.min(...times) - DAY),
          lte: new Date(Math.max(...times) + 2 * DAY),
        },
      },
    });
    const usedExisting = new Set<string>();
    const seenRaw = new Set<string>();
    const cand = (r: AnalyzedRow): TransferCandidate => ({
      type: r.draft!.type,
      amount: r.draft!.amount,
      occurredAt: r.draft!.occurredAt,
      dateOnly: r.draft!.dateOnly,
      source,
      institution: r.draft!.institution,
      accountId: account?.id ?? null,
      merchant: r.draft!.merchant,
      paymentMethod: null,
    });

    // 1) 중복: 파일 안 완전히 같은 행, DB 의 같은 거래(1:1 매칭)
    rows.forEach((raw, i) => {
      const r = out.find((x) => x.rowNumber === job.headerRow + i + 2);
      if (!r?.draft) return;
      const sig = JSON.stringify(raw);
      if (seenRaw.has(sig)) {
        r.status = 'DUPLICATE';
        r.errors = ['파일 안에 같은 행이 있습니다.'];
        return;
      }
      seenRaw.add(sig);
      const dup = existing.find(
        (e) =>
          !usedExisting.has(e.id) &&
          e.type === r.draft!.type &&
          (e.dedupeKey === r.dedupeKey ||
            isLikelyDuplicate(
              {
                type: e.type,
                amount: e.amount.toString(),
                occurredAt: e.occurredAt,
                merchant: e.merchant,
                dateOnly: e.dedupeKey?.split('|')[2]?.length === 10,
              },
              { ...r.draft!, dateOnly: true },
            )),
      );
      if (dup) {
        usedExisting.add(dup.id);
        r.status = 'DUPLICATE';
        r.errors = ['이미 등록된 거래입니다.'];
      }
    });

    // 2) 내 계좌 간 이체: 파일 안 짝 (금융기관 정보가 서로 다를 때만 - 한 계좌 명세서 안에서는 오판 방지)
    const okRows = out.filter((r) => r.status === 'OK');
    const pairable = okRows.filter((r) => r.draft!.institution);
    for (const [a, b] of findTransferPairs(pairable.map(cand))) {
      const ra = pairable[a];
      const rb = pairable[b];
      if (ra.draft!.institution === rb.draft!.institution) continue;
      ra.status = rb.status = 'SELF_TRANSFER';
      ra.pairIndex = out.indexOf(rb);
      rb.pairIndex = out.indexOf(ra);
    }
    // DB 의 반대쪽 거래와 짝 (계좌를 지정했거나 은행명 열이 있을 때만)
    for (const r of out.filter((x) => x.status === 'OK' && (account || x.draft!.institution))) {
      const partner = existing.find(
        (e) =>
          !usedExisting.has(e.id) &&
          e.status === 'ACTIVE' &&
          (!e.deletedAt || e.excludedReason) &&
          !e.transferPairId &&
          e.source !== 'MANUAL' &&
          isSelfTransferPair(cand(r), {
            type: e.type,
            amount: e.amount.toString(),
            occurredAt: e.occurredAt,
            source: e.source,
            institution: e.institution,
            accountId: e.accountId,
            merchant: e.merchant,
            paymentMethod: e.paymentMethod,
          }),
      );
      if (partner) {
        usedExisting.add(partner.id);
        r.status = 'SELF_TRANSFER';
        r.pairTxId = partner.id;
      }
    }
    // 3) 단건 판정 (본인 이름 / 카드대금)
    for (const r of out.filter((x) => x.status === 'OK')) {
      const v = classifySingleTransfer(cand(r), [user.name, ...settings.ownerAliases]);
      if (v === 'LIKELY_BY_NAME') r.excludedReason = 'SELF_TRANSFER_LIKELY';
      if (v === 'CARD_BILL') r.excludedReason = 'CARD_BILL';
      if (r.excludedReason) {
        r.categoryId = null;
        r.categoryName =
          r.excludedReason === 'CARD_BILL' ? '카드대금(통계 제외)' : '내 계좌 이체 추정(통계 제외)';
      }
    }
    for (const r of out.filter((x) => x.status === 'SELF_TRANSFER')) {
      r.categoryName =
        settings.selfTransferMode === 'SKIP'
          ? '내 계좌 간 이체(기록 안 함)'
          : '내 계좌 간 이체(통계 제외)';
      r.errors = [];
    }
  }
  return { rows: out, source, account, mode: settings.selfTransferMode } as const;
}

export async function previewImport(
  userId: string,
  jobId: string,
  mapping: ColumnMapping,
  opts: AnalyzeOptions,
): Promise<ImportPreviewDTO> {
  const job = await loadJob(userId, jobId);
  const v = validateMapping(mapping);
  if (!v.ok) {
    return {
      jobId,
      mappingErrors: v.errors,
      rows: [],
      summary: { ok: 0, duplicate: 0, error: 0, selfTransfer: 0, total: 0 },
    };
  }
  const { rows } = await analyze(userId, job, mapping, opts);
  await prisma.importJob.update({
    where: { id: job.id },
    data: { status: 'PREVIEWED', mapping: mapping as Prisma.InputJsonValue },
  });
  return {
    jobId,
    mappingErrors: [],
    rows: rows.map(
      ({ rowNumber, status, errors, occurredAt, type, amount, merchant, categoryName }) => ({
        rowNumber,
        status,
        errors,
        occurredAt,
        type,
        amount,
        merchant,
        categoryName,
      }),
    ),
    summary: {
      ok: rows.filter((r) => r.status === 'OK').length,
      duplicate: rows.filter((r) => r.status === 'DUPLICATE').length,
      error: rows.filter((r) => r.status === 'ERROR').length,
      selfTransfer: rows.filter((r) => r.status === 'SELF_TRANSFER').length,
      total: rows.length,
    },
  };
}

export async function commitImport(
  userId: string,
  jobId: string,
  mapping: ColumnMapping,
  opts: AnalyzeOptions & {
    skipDuplicates: boolean;
    saveMappingName?: string | null;
    excludeRows: number[];
  },
) {
  const job = await loadJob(userId, jobId);
  const v = validateMapping(mapping);
  if (!v.ok)
    throw new AppError(400, 'REQUIRED_MISSING', v.errors.join(' '), v.errors, 'excel-required');
  const { rows, source, account, mode } = await analyze(userId, job, mapping, opts);
  const exclude = new Set(opts.excludeRows);
  const now = new Date();

  const base = (r: AnalyzedRow) => ({
    userId,
    occurredAt: r.draft!.occurredAt,
    amount: r.draft!.amount,
    type: r.draft!.type,
    merchant: r.draft!.merchant,
    institution: r.draft!.institution,
    memo: r.draft!.memo,
    accountId: account?.id ?? null,
    paymentMethod: account ? (PAYMENT_BY_ACCOUNT[account.type] ?? null) : null,
    source: source as 'EXCEL' | 'CSV',
    dedupeKey: r.dedupeKey,
  });

  let imported = 0;
  let skippedTransfers = 0;
  const result = await prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))`;
      const createdIds = new Map<number, string>();
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        if (!r.draft || exclude.has(r.rowNumber)) continue;
        if (r.status === 'ERROR') continue;
        if (r.status === 'DUPLICATE' && opts.skipDuplicates) continue;
        if (r.status === 'SELF_TRANSFER') {
          const tomb = mode === 'SKIP';
          const created = await tx.transaction.create({
            data: {
              ...base(r),
              categoryId: null,
              excludedReason: 'SELF_TRANSFER',
              deletedAt: tomb ? now : null,
            },
          });
          createdIds.set(i, created.id);
          if (r.pairTxId) {
            await tx.transaction.update({
              where: { id: r.pairTxId },
              data: {
                excludedReason: 'SELF_TRANSFER',
                transferPairId: created.id,
                categoryId: null,
                ...(tomb ? { deletedAt: now } : {}),
              },
            });
            await tx.transaction.update({
              where: { id: created.id },
              data: { transferPairId: r.pairTxId },
            });
          }
          if (tomb) skippedTransfers++;
          else imported++;
          continue;
        }
        const created = await tx.transaction.create({
          data: {
            ...base(r),
            categoryId: r.categoryId ?? null,
            excludedReason: r.excludedReason ?? null,
          },
        });
        createdIds.set(i, created.id);
        imported++;
      }
      // 파일 안 이체 짝 연결
      for (const [i, id] of createdIds) {
        const p = rows[i].pairIndex;
        if (p !== undefined && createdIds.has(p)) {
          await tx.transaction.update({
            where: { id },
            data: { transferPairId: createdIds.get(p) },
          });
        }
      }
      const summary = {
        importedRows: imported,
        duplicateRows: rows.filter((r) => r.status === 'DUPLICATE').length,
        errorRows: rows.filter((r) => r.status === 'ERROR').length,
      };
      await tx.importJob.update({
        where: { id: job.id },
        data: {
          ...summary,
          status: 'COMPLETED',
          completedAt: now,
          rows: undefined,
          mapping: mapping as Prisma.InputJsonValue,
        },
      });
      // 개인정보 최소 보관: 완료 후 원본 행 데이터 삭제
      await tx.$executeRaw`UPDATE import_jobs SET rows = NULL WHERE id = ${job.id}`;
      if (opts.saveMappingName) {
        await tx.importMapping.upsert({
          where: { userId_name: { userId, name: opts.saveMappingName } },
          create: {
            userId,
            name: opts.saveMappingName,
            headerSignature: headerSignature(job.headers as unknown[]),
            mapping: mapping as Prisma.InputJsonValue,
          },
          update: {
            headerSignature: headerSignature(job.headers as unknown[]),
            mapping: mapping as Prisma.InputJsonValue,
          },
        });
      }
      return summary;
    },
    { timeout: 120000, maxWait: 10000 },
  );
  await prisma.syncLog.create({
    data: {
      userId,
      kind: 'DEVICE',
      status: 'SUCCESS',
      message: `파일 가져오기 (${source})`,
      added: imported,
      skipped: result.duplicateRows + skippedTransfers,
      finishedAt: new Date(),
    },
  });
  const months = new Set(
    rows
      .filter((r) => r.draft && r.draft.type === 'EXPENSE')
      .map((r) => r.draft!.occurredAt.toISOString().slice(0, 7)),
  );
  for (const m of months)
    await checkBudgetAlerts(userId, new Date(`${m}-15T00:00:00Z`)).catch(() => undefined);
  return { ...result, skippedSelfTransfers: skippedTransfers };
}
