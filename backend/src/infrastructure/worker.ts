import { logger } from '../config/logger';
import { connectDatabase, disconnectDatabase } from '../config/database';
import { rabbitMQ } from '../config/rabbitmq';
import { NodemailerEmailService } from './messaging/email.service';
import { NotificationEventConsumer } from './messaging/consumer';
import { RabbitMQEventProducer } from './messaging/producer';
import { DueDateReminderScheduler } from './messaging/scheduler';
import './database/models';

/**
 * Standalone RabbitMQ consumer + due-date scheduler worker process.
 * Run with `npm run dev:worker` or `npm run start:worker` when scaling consumers
 * independently from the HTTP API server (with RABBITMQ_RUN_CONSUMER_IN_PROCESS=false on API).
 */
async function startWorker(): Promise<void> {
  await connectDatabase();
  await rabbitMQ.connect();

  const emailService = new NodemailerEmailService();
  const consumer = new NotificationEventConsumer(emailService);
  const scheduler = new DueDateReminderScheduler(new RabbitMQEventProducer());

  await consumer.start();
  scheduler.start();

  logger.info('TaskFlow standalone RabbitMQ worker is running');

  const shutdown = async (signal: string) => {
    logger.info(`Worker received ${signal}, shutting down...`);
    scheduler.stop();
    await consumer.stop();
    await rabbitMQ.close();
    await disconnectDatabase();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

startWorker().catch((error) => {
  logger.error('Fatal worker startup error', {
    error: error instanceof Error ? error.message : String(error),
    stack: error instanceof Error ? error.stack : undefined,
  });
  process.exit(1);
});
