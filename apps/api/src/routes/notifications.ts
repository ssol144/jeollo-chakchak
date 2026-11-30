import { Router } from 'express';
import type { NotificationDTO } from '@jeollo/shared';
import { prisma } from '../db';

export const notificationsRouter = Router();

notificationsRouter.get('/', async (req, res) => {
  const list = await prisma.notification.findMany({
    where: { userId: req.userId },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  const body: NotificationDTO[] = list.map((n) => ({
    id: n.id,
    type: n.type,
    title: n.title,
    body: n.body,
    readAt: n.readAt?.toISOString() ?? null,
    createdAt: n.createdAt.toISOString(),
    data: (n.data as Record<string, unknown>) ?? null,
  }));
  res.json(body);
});

notificationsRouter.post('/read-all', async (req, res) => {
  await prisma.notification.updateMany({
    where: { userId: req.userId, readAt: null },
    data: { readAt: new Date() },
  });
  res.status(204).end();
});

notificationsRouter.post('/:id/read', async (req, res) => {
  await prisma.notification.updateMany({
    where: { id: req.params.id, userId: req.userId },
    data: { readAt: new Date() },
  });
  res.status(204).end();
});

notificationsRouter.delete('/:id', async (req, res) => {
  await prisma.notification.deleteMany({ where: { id: req.params.id, userId: req.userId } });
  res.status(204).end();
});
