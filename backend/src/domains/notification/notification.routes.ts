import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../shared/middleware/auth';
import { validate } from '../../shared/middleware/validate';
import { asyncHandler } from '../../shared/utils/http';
import { NotificationController } from './notification.controller';

const listNotificationsQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  unreadOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

const notificationIdParam = z.object({
  id: z.string().uuid('Notification ID must be a valid UUID'),
});

export function createNotificationRouter(controller: NotificationController): Router {
  const router = Router();
  router.use(authenticate);

  router.get('/', validate({ query: listNotificationsQuery }), asyncHandler(controller.list));
  router.patch('/read-all', asyncHandler(controller.markAllRead));
  router.patch(
    '/:id/read',
    validate({ params: notificationIdParam }),
    asyncHandler(controller.markRead)
  );

  return router;
}
