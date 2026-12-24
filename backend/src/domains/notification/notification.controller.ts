import { Request, Response } from 'express';
import { UnauthorizedError } from '../../shared/errors/AppError';
import { buildPaginationMeta, sendSuccess } from '../../shared/utils/http';
import { NotificationService } from './notification.service';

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
