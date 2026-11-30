import { Router } from 'express';
import {
  ingestMessageSchema,
  parseFinancialMessage,
  parseFinancialNotification,
  parsePreviewSchema,
  type IngestResult,
} from '@jeollo/shared';
import { prisma } from '../db';
import { ingestAutoTransaction } from '../services/ingest';
import { getSettings } from '../services/notifications';

export const ingestRouter = Router();

/** 문자 붙여넣기 등: 저장하지 않고 분석 결과만 반환 (iOS 대체 수단) */
ingestRouter.post('/parse', async (req, res) => {
  const { text, receivedAt } = parsePreviewSchema.parse(req.body);
  const parsed = parseFinancialMessage(text, receivedAt ?? new Date());
  res.json({ parsed: parsed ? { ...parsed, occurredAt: parsed.occurredAt.toISOString() } : null });
});

/**
 * Android 앱이 수집한 금융 문자·알림을 거래로 등록
 * - 사용자가 설정에서 수집에 동의한 경우에만 처리 (동의 철회 시 즉시 중단)
 * - 기기에서 1차로 금융 문자만 걸러 보내며, 서버에서 다시 분석해 비금융 문자는 버린다
 * - 직접 붙여넣기(manual=true)는 동의 여부와 무관하게 사용자가 명시적으로 보낸 것으로 처리
 */
ingestRouter.post('/messages', async (req, res) => {
  const { messages } = ingestMessageSchema.parse(req.body);
  const manual = req.query.manual === 'true';
  const settings = await getSettings(req.userId);
  const results: IngestResult[] = [];
  const counts: Record<string, number> = {};
  for (const m of messages) {
    const consent =
      manual ||
      (m.source === 'SMS' ? settings.smsCaptureConsentAt : settings.notificationCaptureConsentAt);
    if (!consent) {
      results.push({
        clientId: m.clientId,
        status: 'NO_CONSENT',
        message: '설정에서 수집에 동의해야 합니다.',
      });
      continue;
    }
    const parsed =
      m.source === 'NOTIFICATION' && m.packageName
        ? parseFinancialNotification({
            packageName: m.packageName,
            title: m.title,
            text: m.text,
            postedAt: m.receivedAt,
          })
        : parseFinancialMessage(m.title ? `${m.title}\n${m.text}` : m.text, m.receivedAt);
    if (!parsed) {
      results.push({
        clientId: m.clientId,
        status: 'UNRECOGNIZED',
        message: '금융 거래 형식을 인식하지 못했습니다.',
      });
      counts.UNRECOGNIZED = (counts.UNRECOGNIZED ?? 0) + 1;
      continue;
    }
    const r = await ingestAutoTransaction(req.userId, {
      source: m.source,
      type: parsed.transactionType,
      amount: parsed.amount,
      occurredAt: parsed.occurredAt,
      merchant: parsed.merchant,
      institution: parsed.institution,
      paymentMethod: parsed.paymentMethod,
      cardLast4: parsed.cardLast4,
      accountMasked: parsed.accountMasked,
      isCancel: parsed.isCancel,
      memo:
        parsed.installment && parsed.installment !== '일시불' ? `할부 ${parsed.installment}` : null,
      rawText: m.text,
    });
    counts[r.status] = (counts[r.status] ?? 0) + 1;
    results.push({ clientId: m.clientId, status: r.status, transactionId: r.transactionId });
  }
  const added =
    (counts.CREATED ?? 0) + (counts.RECORDED_AS_TRANSFER ?? 0) + (counts.CANCEL_MATCHED ?? 0);
  // 수집 로그에는 건수·처리결과만 기록 (문자 내용·금액 미기록)
  await prisma.syncLog.create({
    data: {
      userId: req.userId,
      kind: 'CAPTURE',
      status: added || !messages.length ? 'SUCCESS' : 'PARTIAL',
      message: Object.entries(counts)
        .map(([k, v]) => `${k}:${v}`)
        .join(','),
      added,
      skipped: messages.length - added,
      finishedAt: new Date(),
    },
  });
  res.json({ results });
});

/** 최근 수집 처리 결과 (문제 해결 센터 '최근 인식 결과') */
ingestRouter.get('/logs', async (req, res) => {
  const logs = await prisma.syncLog.findMany({
    where: { userId: req.userId, kind: 'CAPTURE' },
    orderBy: { startedAt: 'desc' },
    take: 20,
  });
  res.json(
    logs.map((l) => ({
      id: l.id,
      at: l.startedAt.toISOString(),
      status: l.status,
      summary: l.message,
      added: l.added,
      skipped: l.skipped,
    })),
  );
});
