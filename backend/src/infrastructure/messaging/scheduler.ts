import { Op } from 'sequelize';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import {
  ProjectModel,
  TaskModel,
  UserModel,
  UserProfileModel,
} from '../database/models';
import { EventPublisher } from './events';

export class DueDateReminderScheduler {
  private timer: NodeJS.Timeout | null = null;
  private isRunning = false;

  constructor(private readonly eventPublisher: EventPublisher) {}

  public start(): void {
    if (this.timer) return;
    logger.info('Starting due-date reminder scheduler', {
      intervalMs: env.DUE_REMINDER_INTERVAL_MS,
      windowHours: env.DUE_REMINDER_WINDOW_HOURS,
    });

    this.timer = setInterval(() => {
      void this.scanAndEmitReminders();
    }, env.DUE_REMINDER_INTERVAL_MS);
    this.timer.unref();
  }

  public stop(): void {
    if (!this.timer) return;
    clearInterval(this.timer);
    this.timer = null;
    logger.info('Stopped due-date reminder scheduler');
  }

  /**
   * Scans incomplete assigned tasks that are overdue or due within the configured window.
   * Uses a deterministic eventId per (taskId, dueDateDay, type) so RabbitMQ consumer
   * idempotency guarantees each reminder is delivered at most once per day.
   */
  public async scanAndEmitReminders(): Promise<{ scanned: number; emitted: number }> {
    if (this.isRunning) {
      return { scanned: 0, emitted: 0 };
    }
    this.isRunning = true;

    try {
      const now = new Date();
      const windowEnd = new Date(now.getTime() + env.DUE_REMINDER_WINDOW_HOURS * 60 * 60 * 1000);
      const dayBucket = now.toISOString().slice(0, 10);

      const tasks = await TaskModel.findAll({
        where: {
          status: { [Op.ne]: 'COMPLETED' },
          assigneeId: { [Op.ne]: null },
          dueDate: {
            [Op.ne]: null,
            [Op.lte]: windowEnd,
          },
        },
        attributes: ['id', 'projectId', 'title', 'status', 'priority', 'assigneeId', 'dueDate'],
        include: [
          {
            model: ProjectModel,
            as: 'project',
            attributes: ['id', 'name'],
          },
          {
            model: UserModel,
            as: 'assignee',
            attributes: ['id', 'name', 'email'],
            include: [
              {
                model: UserProfileModel,
                as: 'profile',
                attributes: ['emailNotificationsEnabled'],
              },
            ],
          },
        ],
      });

      let emitted = 0;
      for (const task of tasks) {
        if (!task.dueDate || !task.assignee || !task.project) continue;
        const isOverdue = task.dueDate.getTime() < now.getTime();
        const eventType = isOverdue ? 'task.overdue' : 'task.due_soon';
        const eventId = `due-reminder:${task.id}:${eventType}:${dayBucket}`;

        const published = await this.eventPublisher.publish({
          eventId,
          eventType,
          occurredAt: now.toISOString(),
          version: 1,
          payload: {
            taskId: task.id,
            projectId: task.projectId,
            projectName: task.project.name,
            title: task.title,
            status: task.status,
            priority: task.priority,
            assigneeId: task.assignee.id,
            assigneeEmail: task.assignee.email,
            assigneeName: task.assignee.name,
            dueDate: task.dueDate.toISOString(),
            isOverdue,
            emailNotificationsEnabled: task.assignee.profile?.emailNotificationsEnabled ?? true,
          },
        });

        if (published) emitted += 1;
      }

      logger.info('Due-date reminder scan complete', { scanned: tasks.length, emitted });
      return { scanned: tasks.length, emitted };
    } catch (error) {
      logger.error('Due-date reminder scan failed', {
        error: error instanceof Error ? error.message : String(error),
      });
      return { scanned: 0, emitted: 0 };
    } finally {
      this.isRunning = false;
    }
  }
}
