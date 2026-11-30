import type { NotificationType, Prisma } from '@prisma/client';
import { DEFAULT_NOTIFICATION_PREFS } from '@jeollo/shared';
import { prisma } from '../db';

type Db = Prisma.TransactionClient | typeof prisma;

export async function getSettings(userId: string, db: Db = prisma) {
  const s = await db.userSettings.findUnique({ where: { userId } });
  if (s) return s;
  return db.userSettings.create({
    data: { userId, notificationPrefs: DEFAULT_NOTIFICATION_PREFS },
  });
}

/**
 * 알림 생성 - 사용자가 해당 알림을 꺼두었으면 만들지 않는다.
 * dedupeKey 가 같으면 한 번만 생성된다 (예: 같은 달 같은 예산 90% 알림)
 */
export async function notify(
  userId: string,
  type: NotificationType,
  title: string,
  body: string,
  opts: { dedupeKey?: string; data?: Prisma.InputJsonValue } = {},
  db: Db = prisma,
): Promise<boolean> {
  const settings = await getSettings(userId, db);
  const prefs = (settings.notificationPrefs ?? {}) as Record<string, boolean>;
  if (prefs[type] === false) return false;
  const r = await db.notification.createMany({
    data: [{ userId, type, title, body, dedupeKey: opts.dedupeKey ?? null, data: opts.data }],
    skipDuplicates: true,
  });
  return r.count > 0;
}
