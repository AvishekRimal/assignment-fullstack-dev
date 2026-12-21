import { NotFoundError } from '../../shared/errors/AppError';
import { INotificationRepository } from './notification.repository';

export class NotificationService {
  constructor(private readonly notificationRepository: INotificationRepository) {}

  public async listForUser(
    userId: string,
    options: { page: number; limit: number; unreadOnly?: boolean }
  ) {
    return this.notificationRepository.listByUser(userId, options);
  }

  public async markRead(id: string, userId: string): Promise<void> {
    const updated = await this.notificationRepository.markAsRead(id, userId);
    if (!updated) {
      throw new NotFoundError('Notification not found');
    }
  }

  public async markAllRead(userId: string): Promise<{ updatedCount: number }> {
    const updatedCount = await this.notificationRepository.markAllAsRead(userId);
    return { updatedCount };
  }
}
