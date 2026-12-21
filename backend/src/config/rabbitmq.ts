import amqp, { Channel, ChannelModel, ConfirmChannel } from 'amqplib';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { assertTopology } from '../infrastructure/messaging/topology';

class RabbitMQConnection {
  private connection: ChannelModel | null = null;
  private publishChannel: ConfirmChannel | null = null;
  private consumeChannel: Channel | null = null;
  private connectingPromise: Promise<void> | null = null;
  private isShuttingDown = false;

  public async connect(): Promise<void> {
    if (this.connection && this.publishChannel) return;
    if (this.connectingPromise) return this.connectingPromise;

    this.connectingPromise = (async () => {
      try {
        logger.info('Connecting to RabbitMQ...', { url: this.maskUrl(env.RABBITMQ_URL) });
        const conn = await amqp.connect(env.RABBITMQ_URL);
        this.connection = conn;

        conn.on('error', (err) => {
          logger.error('RabbitMQ connection error', { error: err.message });
        });

        conn.on('close', () => {
          this.connection = null;
          this.publishChannel = null;
          this.consumeChannel = null;
          if (!this.isShuttingDown) {
            logger.warn('RabbitMQ connection closed unexpectedly');
          }
        });

        const pubCh = await conn.createConfirmChannel();
        await assertTopology(pubCh);
        this.publishChannel = pubCh;

        logger.info('RabbitMQ connected and topology asserted');
      } finally {
        this.connectingPromise = null;
      }
    })();

    return this.connectingPromise;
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

  private maskUrl(url: string): string {
    return url.replace(/:\/\/([^:]+):([^@]+)@/, '://$1:***@');
  }
}

export const rabbitMQ = new RabbitMQConnection();
