import { Request, Response, Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../shared/middleware/auth';
import { validate } from '../../shared/middleware/validate';
import { UnauthorizedError } from '../../shared/errors/AppError';
import { asyncHandler, buildPaginationMeta, sendSuccess } from '../../shared/utils/http';
import { NotificationService } from './notification.service';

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

export class NotificationController {
  constructor(private readonly notificationService: NotificationService) {}

  public list = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new UnauthorizedError();
    const page = Number(req.query.page ?? 1);
    const limit = Number(req.query.limit ?? 20);
    const unreadOnly = Boolean(req.query.unreadOnly);

    const result = await this.notificationService.listForUser(req.user.id, {
      page,
      limit,
      unreadOnly,
    });

    sendSuccess(
      res,
      { items: result.items, unreadCount: result.unreadCount },
      'Notifications retrieved successfully',
      200,
      buildPaginationMeta(result.totalItems, result.page, result.limit)
    );
  };

  public markRead = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new UnauthorizedError();
    await this.notificationService.markRead(String(req.params.id), req.user.id);
    sendSuccess(res, { id: req.params.id, isRead: true }, 'Notification marked as read');
  };

  public markAllRead = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new UnauthorizedError();
    const result = await this.notificationService.markAllRead(req.user.id);
    sendSuccess(res, result, 'All notifications marked as read');
  };
}

export function createNotificationRouter(controller: NotificationController): Router {
  const router = Router();
  router.use(authenticate);

  router.get('/', validate({ query: listNotificationsQuery }), asyncHandler(controller.list));
  router.patch('/read-all', asyncHandler(controller.markAllRead));
  router.patch('/:id/read', validate({ params: notificationIdParam }), asyncHandler(controller.markRead));

  return router;
}
