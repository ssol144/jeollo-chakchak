import { Router } from 'express';
import { settingsUpdateSchema, type SettingsDTO, DEFAULT_NOTIFICATION_PREFS } from '@jeollo/shared';
import type { UserSettings } from '@prisma/client';
import { prisma } from '../db';
import { getSettings } from '../services/notifications';

export const settingsRouter = Router();

export function settingsDTO(s: UserSettings): SettingsDTO {
  return {
    notificationPrefs: {
      ...DEFAULT_NOTIFICATION_PREFS,
      ...((s.notificationPrefs as Record<string, boolean>) ?? {}),
    },
    smsCaptureConsentAt: s.smsCaptureConsentAt?.toISOString() ?? null,
    notificationCaptureConsentAt: s.notificationCaptureConsentAt?.toISOString() ?? null,
    storeRawMessages: s.storeRawMessages,
    selfTransferMode: s.selfTransferMode,
    ownerAliases: s.ownerAliases,
  };
}

settingsRouter.get('/', async (req, res) => res.json(settingsDTO(await getSettings(req.userId))));

settingsRouter.patch('/', async (req, res) => {
  const input = settingsUpdateSchema.parse(req.body);
  const cur = await getSettings(req.userId);
  const s = await prisma.userSettings.update({
    where: { userId: req.userId },
    data: {
      ...(input.notificationPrefs
        ? {
            notificationPrefs: { ...(cur.notificationPrefs as object), ...input.notificationPrefs },
          }
        : {}),
      // 수집 동의/철회 시각 기록 (동의 기반 수집)
      ...(input.smsCaptureConsent !== undefined
        ? { smsCaptureConsentAt: input.smsCaptureConsent ? new Date() : null }
        : {}),
      ...(input.notificationCaptureConsent !== undefined
        ? { notificationCaptureConsentAt: input.notificationCaptureConsent ? new Date() : null }
        : {}),
      ...(input.storeRawMessages !== undefined ? { storeRawMessages: input.storeRawMessages } : {}),
      ...(input.selfTransferMode ? { selfTransferMode: input.selfTransferMode } : {}),
      ...(input.ownerAliases ? { ownerAliases: input.ownerAliases } : {}),
    },
  });
  // 원문 보관을 끄면 이미 저장된 원문도 즉시 삭제
  if (input.storeRawMessages === false) {
    await prisma.transaction.updateMany({
      where: { userId: req.userId, rawTextEnc: { not: null } },
      data: { rawTextEnc: null },
    });
  }
  res.json(settingsDTO(s));
});
