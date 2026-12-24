import { Channel, ConsumeMessage } from 'amqplib';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { rabbitMQ } from '../../config/rabbitmq';
import { sequelizeTransactionManager } from '../../config/database';
import {
  NotificationModel,
  NotificationTypeValue,
  ProcessedEventModel,
} from '../database/models';
import { DomainEvent } from './events';
import { EmailSender } from './email.service';
import { escapeHtml, stripHeaderNewlines } from './sanitize';
import { RABBITMQ_TOPOLOGY } from './topology';

export interface NotificationSideEffect {
  userId: string;
  taskId: string;
  type: NotificationTypeValue;
  title: string;
  message: string;
  email?: { to: string; subject: string; text: string; html: string };
}

export interface EventPersistence {
  recordEventAndNotification(
    event: DomainEvent,
    sideEffect: NotificationSideEffect | null
  ): Promise<
    | { status: 'duplicate' }
    | { status: 'processed'; notificationId: string | null; shouldSendEmail: boolean }
  >;
  markEmailSent(notificationId: string): Promise<void>;
}

class SequelizeEventPersistence implements EventPersistence {
  public async recordEventAndNotification(
    event: DomainEvent,
    sideEffect: NotificationSideEffect | null
  ): Promise<
    | { status: 'duplicate' }
    | { status: 'processed'; notificationId: string | null; shouldSendEmail: boolean }
  > {
    return sequelizeTransactionManager.runInTransaction(async (transaction) => {
      const [, created] = await ProcessedEventModel.findOrCreate({
        where: { eventId: event.eventId },
        defaults: {
          eventId: event.eventId,
          eventType: event.eventType,
          consumerName: RABBITMQ_TOPOLOGY.CONSUMER_NAME,
          processedAt: new Date(),
        },
        transaction,
      });

      if (!created) {
        // Event was already recorded; retry email ONLY if notification exists and email wasn't sent yet.
        if (!sideEffect?.email) {
          return { status: 'duplicate' as const };
        }
        const existingNotification = await NotificationModel.findOne({
          where: { eventId: event.eventId },
          attributes: ['id', 'emailSentAt'],
          transaction,
        });
        if (!existingNotification || existingNotification.emailSentAt !== null) {
          return { status: 'duplicate' as const };
        }
        return {
          status: 'processed' as const,
          notificationId: existingNotification.id,
          shouldSendEmail: true,
        };
      }

      if (!sideEffect) {
        return {
          status: 'processed' as const,
          notificationId: null,
          shouldSendEmail: false,
        };
      }

      const notification = await NotificationModel.create(
        {
          userId: sideEffect.userId,
          taskId: sideEffect.taskId,
          type: sideEffect.type,
          title: sideEffect.title,
          message: sideEffect.message,
          isRead: false,
          eventId: event.eventId,
          emailSentAt: null,
        },
        { transaction }
      );

      return {
        status: 'processed' as const,
        notificationId: notification.id,
        shouldSendEmail: Boolean(sideEffect.email),
      };
    });
  }

  public async markEmailSent(notificationId: string): Promise<void> {
    await NotificationModel.update(
      { emailSentAt: new Date() },
      { where: { id: notificationId } }
    );
  }
}

export class NotificationEventConsumer {
  private consumerTag: string | null = null;
  private unregisterReconnect: (() => void) | null = null;
  private started = false;
  private readonly persistence: EventPersistence;

  constructor(
    private readonly emailService: EmailSender,
    persistence?: EventPersistence
  ) {
    this.persistence = persistence ?? new SequelizeEventPersistence();
  }

  public isActive(): boolean {
    return this.consumerTag !== null;
  }

  public async start(): Promise<void> {
    this.started = true;
    if (!this.unregisterReconnect) {
      this.unregisterReconnect = rabbitMQ.registerReconnectHandler(async () => {
        if (!this.started) return;
        this.consumerTag = null;
        await this.subscribe();
        logger.info('RabbitMQ notification consumer re-subscribed after reconnect');
      });
    }

    await this.subscribe();
  }

  private async subscribe(): Promise<void> {
    const channel = await rabbitMQ.getConsumeChannel();

    const { consumerTag } = await channel.consume(
      RABBITMQ_TOPOLOGY.MAIN_QUEUE,
      (msg) => {
        if (!msg) {
          this.consumerTag = null;
          logger.warn('RabbitMQ notification consumer cancelled by broker');
          return;
        }
        void this.handleMessage(channel, msg);
      },
      { noAck: false }
    );

    this.consumerTag = consumerTag;
    logger.info('RabbitMQ notification consumer started', {
      queue: RABBITMQ_TOPOLOGY.MAIN_QUEUE,
      consumerTag,
      maxRetries: env.RABBITMQ_MAX_RETRIES,
    });
  }

  public async stop(): Promise<void> {
    this.started = false;
    if (this.unregisterReconnect) {
      this.unregisterReconnect();
      this.unregisterReconnect = null;
    }

    if (!this.consumerTag) return;
    try {
      const channel = await rabbitMQ.getConsumeChannel();
      await channel.cancel(this.consumerTag);
      this.consumerTag = null;
      logger.info('RabbitMQ notification consumer stopped');
    } catch {
      this.consumerTag = null;
      // Connection may already be closed during graceful shutdown
    }
  }

  /**
   * Public so unit tests can verify idempotency, email retries, retry headers, and DLQ routing directly.
   */
  public async handleMessage(channel: Channel, msg: ConsumeMessage): Promise<void> {
    const retryCount = Number(msg.properties.headers?.['x-retry-count'] ?? 0);
    let event: DomainEvent | null = null;

    try {
      event = JSON.parse(msg.content.toString('utf8')) as DomainEvent;
      if (!event || !event.eventId || !event.eventType) {
        throw new Error('Invalid event envelope: missing eventId or eventType');
      }

      const processed = await this.processEventIdempotently(event);
      if (processed === 'duplicate') {
        logger.info('Duplicate event skipped (idempotency check)', {
          eventId: event.eventId,
          eventType: event.eventType,
        });
      } else {
        logger.info('Domain event processed successfully', {
          eventId: event.eventId,
          eventType: event.eventType,
        });
      }

      // Manual ACK only after DB writes & email dispatch succeed
      channel.ack(msg);
    } catch (error) {
      const errMessage = error instanceof Error ? error.message : String(error);
      logger.error('Error processing RabbitMQ message', {
        eventId: event?.eventId ?? msg.properties.messageId,
        eventType: event?.eventType ?? msg.properties.type,
        retryCount,
        error: errMessage,
      });

      this.handleFailure(channel, msg, retryCount, errMessage);
    }
  }

  private async processEventIdempotently(event: DomainEvent): Promise<'processed' | 'duplicate'> {
    const sideEffect = this.mapEventToNotification(event);
    const result = await this.persistence.recordEventAndNotification(event, sideEffect);

    if (result.status === 'duplicate') {
      return 'duplicate';
    }

    if (result.shouldSendEmail && sideEffect?.email) {
      await this.emailService.send(sideEffect.email);
      if (result.notificationId) {
        await this.persistence.markEmailSent(result.notificationId);
      }
    }

    return 'processed';
  }

  private mapEventToNotification(event: DomainEvent): NotificationSideEffect | null {
    switch (event.eventType) {
      case 'task.assigned': {
        const p = event.payload;
        const message = `${p.assignedByName} assigned you "${p.title}" in project "${p.projectName}".`;
        const safeAssigneeName = escapeHtml(p.assigneeName);
        const safeMessage = escapeHtml(message);
        const safeDueDate = p.dueDate ? escapeHtml(p.dueDate) : null;
        return {
          userId: p.assigneeId,
          taskId: p.taskId,
          type: 'TASK_ASSIGNED',
          title: 'New task assigned',
          message,
          email: p.emailNotificationsEnabled
            ? {
                to: p.assigneeEmail,
                subject: stripHeaderNewlines(`[TaskFlow] Task assigned: ${p.title}`),
                text: `Hi ${p.assigneeName},\n\n${message}${p.dueDate ? `\nDue date: ${p.dueDate}` : ''}\n\n— TaskFlow`,
                html: `<p>Hi <strong>${safeAssigneeName}</strong>,</p><p>${safeMessage}</p>${
                  safeDueDate ? `<p><strong>Due date:</strong> ${safeDueDate}</p>` : ''
                }<p>— TaskFlow</p>`,
              }
            : undefined,
        };
      }

      case 'task.due_soon':
      case 'task.overdue': {
        const p = event.payload;
        const isOverdue = p.isOverdue || event.eventType === 'task.overdue';
        const title = isOverdue ? 'Task overdue reminder' : 'Task due soon reminder';
        const dueDateText = new Date(p.dueDate).toDateString();
        const message = isOverdue
          ? `Task "${p.title}" in "${p.projectName}" was due on ${dueDateText} and is still ${p.status}.`
          : `Task "${p.title}" in "${p.projectName}" is due on ${dueDateText}.`;
        return {
          userId: p.assigneeId,
          taskId: p.taskId,
          type: isOverdue ? 'TASK_OVERDUE' : 'TASK_DUE_SOON',
          title,
          message,
          email: p.emailNotificationsEnabled
            ? {
                to: p.assigneeEmail,
                subject: stripHeaderNewlines(`[TaskFlow] ${title}: ${p.title}`),
                text: `Hi ${p.assigneeName},\n\n${message}\nPriority: ${p.priority}\n\n— TaskFlow`,
                html: `<p>Hi <strong>${escapeHtml(p.assigneeName)}</strong>,</p><p>${escapeHtml(
                  message
                )}</p><p><strong>Priority:</strong> ${escapeHtml(p.priority)}</p><p>— TaskFlow</p>`,
              }
            : undefined,
        };
      }

      case 'task.status_changed': {
        const p = event.payload;
        if (!p.assigneeId || p.assigneeId === p.changedBy) {
          return null;
        }
        const message = `${p.changedByName} moved "${p.title}" from ${p.previousStatus} to ${p.newStatus}.`;
        const assigneeName = p.assigneeName ?? 'there';
        return {
          userId: p.assigneeId,
          taskId: p.taskId,
          type: 'TASK_STATUS_CHANGED',
          title: 'Task status updated',
          message,
          email:
            p.emailNotificationsEnabled && p.assigneeEmail
              ? {
                  to: p.assigneeEmail,
                  subject: stripHeaderNewlines(`[TaskFlow] Status updated: ${p.title}`),
                  text: `Hi ${assigneeName},\n\n${message}\n\n— TaskFlow`,
                  html: `<p>Hi <strong>${escapeHtml(assigneeName)}</strong>,</p><p>${escapeHtml(
                    message
                  )}</p><p>— TaskFlow</p>`,
                }
              : undefined,
        };
      }

      case 'task.created':
        // Logged/audited; assignment events handle assignee notification separately.
        return null;
    }
  }

  private handleFailure(
    channel: Channel,
    msg: ConsumeMessage,
    retryCount: number,
    errorReason: string
  ): void {
    const headers = { ...(msg.properties.headers ?? {}) };

    if (retryCount < env.RABBITMQ_MAX_RETRIES) {
      headers['x-retry-count'] = retryCount + 1;
      headers['x-last-error'] = errorReason;

      channel.publish(
        RABBITMQ_TOPOLOGY.DLX_EXCHANGE,
        RABBITMQ_TOPOLOGY.RETRY_ROUTING_KEY,
        msg.content,
        {
          ...msg.properties,
          persistent: true,
          headers,
        }
      );

      logger.warn('Message scheduled for retry via retry queue', {
        messageId: msg.properties.messageId,
        attempt: retryCount + 1,
        maxRetries: env.RABBITMQ_MAX_RETRIES,
        delayMs: env.RABBITMQ_RETRY_DELAY_MS,
      });
    } else {
      headers['x-final-error'] = errorReason;
      headers['x-failed-at'] = new Date().toISOString();

      channel.publish(
        RABBITMQ_TOPOLOGY.DLX_EXCHANGE,
        RABBITMQ_TOPOLOGY.DLQ_ROUTING_KEY,
        msg.content,
        {
          ...msg.properties,
          persistent: true,
          headers,
        }
      );

      logger.error('Message exhausted retries and routed to DLQ', {
        messageId: msg.properties.messageId,
        dlq: RABBITMQ_TOPOLOGY.DLQ,
        errorReason,
      });
    }

    // ACK original message now that it has been forwarded to retry queue or DLQ
    channel.ack(msg);
  }
}
