import { NotificationModel } from '../../infrastructure/database/models';
import { PaginatedResult } from '../../shared/types/api';
import { NotificationDTO } from './notification.entity';

export interface INotificationRepository {
  listByUser(
    userId: string,
    options: { page: number; limit: number; unreadOnly?: boolean }
  ): Promise<PaginatedResult<NotificationDTO> & { unreadCount: number }>;
  countUnread(userId: string): Promise<number>;
  markAsRead(id: string, userId: string): Promise<boolean>;
  markAllAsRead(userId: string): Promise<number>;
}

function mapNotification(model: NotificationModel): NotificationDTO {
  return {
    id: model.id,
    userId: model.userId,
    taskId: model.taskId ?? null,
    type: model.type,
    title: model.title,
    message: model.message,
    isRead: model.isRead,
    createdAt: model.createdAt,
  };
}

export class SequelizeNotificationRepository implements INotificationRepository {
  public async listByUser(
    userId: string,
    options: { page: number; limit: number; unreadOnly?: boolean }
  ): Promise<PaginatedResult<NotificationDTO> & { unreadCount: number }> {
    const where: Record<string, unknown> = { userId };
    if (options.unreadOnly) {
      where.isRead = false;
    }

    const [{ rows, count }, unreadCount] = await Promise.all([
      NotificationModel.findAndCountAll({
        where,
        attributes: ['id', 'userId', 'taskId', 'type', 'title', 'message', 'isRead', 'createdAt'],
        order: [['createdAt', 'DESC']],
        limit: options.limit,
        offset: (options.page - 1) * options.limit,
      }),
      NotificationModel.count({ where: { userId, isRead: false } }),
    ]);

    return {
      items: rows.map(mapNotification),
      totalItems: count,
      page: options.page,
      limit: options.limit,
      unreadCount,
    };
  }

  public async countUnread(userId: string): Promise<number> {
    return NotificationModel.count({ where: { userId, isRead: false } });
  }

  public async markAsRead(id: string, userId: string): Promise<boolean> {
    const [affected] = await NotificationModel.update(
      { isRead: true },
      { where: { id, userId } }
    );
    return affected > 0;
  }

  public async markAllAsRead(userId: string): Promise<number> {
    const [affected] = await NotificationModel.update(
      { isRead: true },
      { where: { userId, isRead: false } }
    );
    return affected;
  }
}
