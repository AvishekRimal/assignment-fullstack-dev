import amqp, { Channel, ChannelModel, ConfirmChannel } from 'amqplib';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { assertTopology } from '../infrastructure/messaging/topology';

const RECONNECT_INITIAL_DELAY_MS = 1000;
const RECONNECT_MAX_DELAY_MS = 30000;

type ReconnectHandler = () => Promise<void>;

class RabbitMQConnection {
  private connection: ChannelModel | null = null;
  private publishChannel: ConfirmChannel | null = null;
  private consumeChannel: Channel | null = null;
  private connectingPromise: Promise<void> | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private reconnectAttempt = 0;
  private isShuttingDown = false;
  private needsResubscribe = false;
  private isRunningReconnectHandlers = false;
  private readonly reconnectHandlers = new Set<ReconnectHandler>();

  public registerReconnectHandler(handler: ReconnectHandler): () => void {
    this.reconnectHandlers.add(handler);
    return () => {
      this.reconnectHandlers.delete(handler);
    };
  }

  public async connect(): Promise<void> {
    if (this.connection && this.publishChannel) {
      if (this.needsResubscribe) {
        await this.runReconnectHandlers();
      }
      return;
    }
    if (this.connectingPromise) return this.connectingPromise;

    let shouldNotifyReconnect = false;
    this.connectingPromise = (async () => {
      try {
        logger.info('Connecting to RabbitMQ...', { url: this.maskUrl(env.RABBITMQ_URL) });
        const conn = await amqp.connect(env.RABBITMQ_URL);
        this.connection = conn;

        conn.on('error', (err) => {
          logger.error('RabbitMQ connection error', { error: err.message });
        });

        conn.on('close', () => {
          if (this.connection === conn) {
            this.connection = null;
            this.publishChannel = null;
            this.consumeChannel = null;
          }
          if (!this.isShuttingDown) {
            this.needsResubscribe = true;
            logger.warn('RabbitMQ connection closed unexpectedly; scheduling reconnect');
            this.scheduleReconnect();
          }
        });

        const pubCh = await conn.createConfirmChannel();
        pubCh.on('error', (err) => {
          logger.error('RabbitMQ publish channel error', { error: err.message });
        });
        pubCh.on('close', () => {
          if (this.publishChannel === pubCh) {
            this.publishChannel = null;
          }
        });
        await assertTopology(pubCh);
        this.publishChannel = pubCh;

        shouldNotifyReconnect = this.needsResubscribe;
        this.reconnectAttempt = 0;
        this.clearReconnectTimer();
        logger.info('RabbitMQ connected and topology asserted');
      } catch (error) {
        if (!this.isShuttingDown) {
          this.needsResubscribe = true;
          this.scheduleReconnect();
        }
        throw error;
      } finally {
        this.connectingPromise = null;
      }
    })();

    await this.connectingPromise;

    // Always re-subscribe consumers after a reconnect, even when connect() was
    // triggered lazily by a publisher/outbox relay before the reconnect timer fired.
    if (shouldNotifyReconnect && !this.isShuttingDown) {
      await this.runReconnectHandlers();
    }
  }

  public async getPublishChannel(): Promise<ConfirmChannel> {
    if (!this.publishChannel) {
      await this.connect();
    }
    if (!this.publishChannel) {
      throw new Error('RabbitMQ publish channel is unavailable');
    }
    return this.publishChannel;
  }

  public async getConsumeChannel(): Promise<Channel> {
    if (!this.connection) {
      await this.connect();
    }
    if (!this.connection) {
      throw new Error('RabbitMQ connection is unavailable');
    }
    if (!this.consumeChannel) {
      const ch = await this.connection.createChannel();
      ch.on('error', (err) => {
        logger.error('RabbitMQ consume channel error', { error: err.message });
      });
      ch.on('close', () => {
        if (this.consumeChannel === ch) {
          this.consumeChannel = null;
        }
      });
      await assertTopology(ch);
      await ch.prefetch(10);
      this.consumeChannel = ch;
    }
    return this.consumeChannel;
  }

  public isConnected(): boolean {
    return this.connection !== null && this.publishChannel !== null;
  }

  public async close(): Promise<void> {
    this.isShuttingDown = true;
    this.clearReconnectTimer();
    try {
      await this.consumeChannel?.close();
    } catch {
      // Ignore close errors during shutdown
    }
    try {
      await this.publishChannel?.close();
    } catch {
      // Ignore close errors during shutdown
    }
    try {
      await this.connection?.close();
    } catch {
      // Ignore close errors during shutdown
    }
    this.consumeChannel = null;
    this.publishChannel = null;
    this.connection = null;
    logger.info('RabbitMQ connection closed');
  }

  private scheduleReconnect(): void {
    if (this.isShuttingDown || this.reconnectTimer) return;

    const delayMs = Math.min(
      RECONNECT_INITIAL_DELAY_MS * 2 ** this.reconnectAttempt,
      RECONNECT_MAX_DELAY_MS
    );
    this.reconnectAttempt += 1;

    logger.info('Scheduling RabbitMQ reconnect attempt', {
      attempt: this.reconnectAttempt,
      delayMs,
    });

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.attemptReconnect();
    }, delayMs);
    this.reconnectTimer.unref();
  }

  private async attemptReconnect(): Promise<void> {
    if (this.isShuttingDown) return;

    try {
      await this.connect();
      if (this.needsResubscribe) {
        await this.runReconnectHandlers();
      }
    } catch (error) {
      logger.warn('RabbitMQ reconnect attempt failed; will retry', {
        attempt: this.reconnectAttempt,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private async runReconnectHandlers(): Promise<void> {
    if (this.isRunningReconnectHandlers || this.isShuttingDown) return;
    this.isRunningReconnectHandlers = true;
    this.needsResubscribe = false;

    let anyFailed = false;
    try {
      for (const handler of this.reconnectHandlers) {
        try {
          await handler();
        } catch (err) {
          anyFailed = true;
          logger.error('RabbitMQ reconnect handler failed', {
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }
    } finally {
      this.isRunningReconnectHandlers = false;
    }

    if (anyFailed && !this.isShuttingDown) {
      this.needsResubscribe = true;
      this.scheduleReconnect();
    }
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private maskUrl(url: string): string {
    return url.replace(/:\/\/([^:]+):([^@]+)@/, '://$1:***@');
  }
}

export const rabbitMQ = new RabbitMQConnection();
