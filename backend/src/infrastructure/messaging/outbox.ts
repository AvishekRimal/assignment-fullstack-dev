import { QueryTypes, Transaction } from 'sequelize';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { sequelize } from '../../config/database';
import { OutboxEventModel } from '../database/models';
import { DomainEvent, EventPublisher } from './events';

const OUTBOX_BATCH_SIZE = 50;
const OUTBOX_LEASE_SECONDS = 30;
const OUTBOX_BACKOFF_BASE_MS = 2000;
const OUTBOX_BACKOFF_MAX_MS = 300000;

export interface OutboxStore {
  enqueueMany(events: DomainEvent[], transaction: Transaction): Promise<void>;
}

export class SequelizeOutboxStore implements OutboxStore {
  public async enqueueMany(events: DomainEvent[], transaction: Transaction): Promise<void> {
    if (events.length === 0) return;

    await OutboxEventModel.bulkCreate(
      events.map((event) => ({
        eventId: event.eventId,
        eventType: event.eventType,
        payload: event as unknown as Record<string, unknown>,
        status: 'PENDING' as const,
        attempts: 0,
        lastError: null,
        nextAttemptAt: new Date(),
        sentAt: null,
      })),
      {
        transaction,
        ignoreDuplicates: true,
      }
    );
  }
}

interface ClaimedOutboxRow {
  id: string;
  event_id: string;
  event_type: string;
  payload: DomainEvent;
  attempts: number;
}

export class OutboxRelay {
  private timer: NodeJS.Timeout | null = null;
  private isFlushing = false;

  constructor(private readonly eventPublisher: EventPublisher) {}

  public start(): void {
    if (this.timer) return;
    logger.info('Starting transactional outbox relay', {
      intervalMs: env.OUTBOX_POLL_INTERVAL_MS,
      maxAttempts: env.OUTBOX_MAX_ATTEMPTS,
    });

    this.timer = setInterval(() => {
      void this.flush();
    }, env.OUTBOX_POLL_INTERVAL_MS);
    this.timer.unref();
  }

  public stop(): void {
    if (!this.timer) return;
    clearInterval(this.timer);
    this.timer = null;
    logger.info('Stopped transactional outbox relay');
  }

  /**
   * Claims a batch of due PENDING outbox events using FOR UPDATE SKIP LOCKED
   * with a short visibility lease so locks are not held during broker I/O.
   */
  public async flush(): Promise<{ claimed: number; sent: number; failed: number }> {
    if (this.isFlushing) {
      return { claimed: 0, sent: 0, failed: 0 };
    }
    this.isFlushing = true;

    let claimed = 0;
    let sent = 0;
    let failed = 0;

    try {
      const rows = await sequelize.transaction(async (transaction) => {
        return sequelize.query<ClaimedOutboxRow>(
          `
          WITH due AS (
            SELECT id
            FROM outbox_events
            WHERE status = 'PENDING'
              AND next_attempt_at <= NOW()
            ORDER BY next_attempt_at ASC, created_at ASC
            LIMIT :limit
            FOR UPDATE SKIP LOCKED
          )
          UPDATE outbox_events AS oe
          SET next_attempt_at = NOW() + (:leaseSeconds * INTERVAL '1 second'),
              updated_at = NOW()
          FROM due
          WHERE oe.id = due.id
          RETURNING oe.id, oe.event_id, oe.event_type, oe.payload, oe.attempts
          `,
          {
            replacements: {
              limit: OUTBOX_BATCH_SIZE,
              leaseSeconds: OUTBOX_LEASE_SECONDS,
            },
            type: QueryTypes.SELECT,
            transaction,
          }
        );
      });

      claimed = rows.length;

      for (const row of rows) {
        const event = row.payload;
        try {
          const published = await this.eventPublisher.publish(event);
          if (published) {
            await OutboxEventModel.update(
              {
                status: 'SENT',
                sentAt: new Date(),
                lastError: null,
              },
              { where: { id: row.id } }
            );
            sent += 1;
          } else {
            await this.recordFailure(row, 'Broker did not confirm publication');
            failed += 1;
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          await this.recordFailure(row, message);
          failed += 1;
        }
      }

      if (claimed > 0) {
        logger.debug('Outbox relay batch processed', { claimed, sent, failed });
      }
      return { claimed, sent, failed };
    } catch (error) {
      logger.error('Outbox relay flush failed', {
        error: error instanceof Error ? error.message : String(error),
      });
      return { claimed, sent, failed };
    } finally {
      this.isFlushing = false;
    }
  }

  private async recordFailure(row: ClaimedOutboxRow, errorMessage: string): Promise<void> {
    const nextAttempts = row.attempts + 1;
    const exhausted = nextAttempts >= env.OUTBOX_MAX_ATTEMPTS;
    const backoffMs = Math.min(
      OUTBOX_BACKOFF_BASE_MS * 2 ** Math.min(nextAttempts - 1, 10),
      OUTBOX_BACKOFF_MAX_MS
    );

    await OutboxEventModel.update(
      {
        status: exhausted ? 'FAILED' : 'PENDING',
        attempts: nextAttempts,
        lastError: errorMessage.slice(0, 1000),
        nextAttemptAt: new Date(Date.now() + backoffMs),
      },
      { where: { id: row.id } }
    );

    if (exhausted) {
      logger.error('Outbox event exhausted max publish attempts', {
        eventId: row.event_id,
        eventType: row.event_type,
        attempts: nextAttempts,
        error: errorMessage,
      });
    }
  }
}
