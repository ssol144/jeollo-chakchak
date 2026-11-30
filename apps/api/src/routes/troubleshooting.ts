import { Router } from 'express';
import { TROUBLESHOOTING_GUIDES, guideForErrorCode } from '@jeollo/shared';
import { prisma } from '../db';
import { env } from '../env';
import { getSettings } from '../services/notifications';

export const troubleshootingRouter = Router();

troubleshootingRouter.get('/guides', (_req, res) => res.json(TROUBLESHOOTING_GUIDES));

/**
 * 서버가 '확실히 알고 있는' 상태만 반환한다.
 * 휴대폰의 실제 권한 상태(문자/알림 접근)는 서버가 알 수 없으므로 앱이 기기에서 직접 확인해 표시한다.
 */
troubleshootingRouter.get('/status', async (req, res) => {
  const [conns, settings, lastCapture, lastImportFail, lastDevice] = await Promise.all([
    prisma.financialConnection.findMany({ where: { userId: req.userId } }),
    getSettings(req.userId),
    prisma.syncLog.findFirst({
      where: { userId: req.userId, kind: 'CAPTURE' },
      orderBy: { startedAt: 'desc' },
    }),
    prisma.importJob.findFirst({
      where: { userId: req.userId, status: 'FAILED' },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.syncLog.findFirst({
      where: { userId: req.userId, kind: 'DEVICE' },
      orderBy: { startedAt: 'desc' },
    }),
  ]);
  res.json({
    bankMode: env.bank.mode,
    connections: conns.map((c) => ({
      id: c.id,
      institutionName: c.institutionName,
      status: c.status,
      errorCode: c.lastErrorCode,
      errorMessage: c.lastErrorMessage,
      lastSyncedAt: c.lastSyncedAt?.toISOString() ?? null,
      guideId: guideForErrorCode(c.lastErrorCode)?.id ?? null,
    })),
    capture: {
      smsConsentAt: settings.smsCaptureConsentAt?.toISOString() ?? null,
      notificationConsentAt: settings.notificationCaptureConsentAt?.toISOString() ?? null,
      lastCapture: lastCapture
        ? { at: lastCapture.startedAt.toISOString(), summary: lastCapture.message }
        : null,
    },
    lastImportFailure: lastImportFail
      ? {
          at: lastImportFail.createdAt.toISOString(),
          fileName: lastImportFail.fileName,
          errorCode: lastImportFail.errorMessage,
          guideId: guideForErrorCode(lastImportFail.errorMessage)?.id ?? null,
        }
      : null,
    lastDeviceSync: lastDevice
      ? { at: lastDevice.startedAt.toISOString(), status: lastDevice.status }
      : null,
  });
});
