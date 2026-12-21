import { NotificationTypeValue } from '../../infrastructure/database/models';

export interface NotificationDTO {
  id: string;
  userId: string;
  taskId: string | null;
  type: NotificationTypeValue;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: Date;
}
