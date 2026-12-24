import { env } from './config/env';
import { logger } from './config/logger';
import { connectDatabase, disconnectDatabase } from './config/database';
import { rabbitMQ } from './config/rabbitmq';
import { buildContainer } from './container';
import { createApp } from './app';
import './infrastructure/database/models';

async function bootstrap(): Promise<void> {
  await connectDatabase();

  const container = buildContainer();

  // Connect RabbitMQ gracefully so transient broker outages do not prevent API startup
  try {
    await rabbitMQ.connect();
  } catch (error) {
    logger.warn('RabbitMQ not ready during startup; API will still serve requests and reconnect automatically', {
      error: error instanceof Error ? error.message : String(error),
    });
  }
  if (env.RABBITMQ_RUN_CONSUMER_IN_PROCESS) {
    try {
      await container.infrastructure.notificationConsumer.start();
    } catch (error) {
      logger.warn('RabbitMQ consumer initial subscribe failed; reconnect handler registered', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  // Start transactional outbox relay and periodic due-date reminder scheduler
  container.infrastructure.outboxRelay.start();
  container.infrastructure.dueReminderScheduler.start();

  const app = createApp(container);
  const server = app.listen(env.PORT, () => {
    logger.info(`TaskFlow API listening on http://localhost:${env.PORT}`);
    logger.info(`Swagger docs available at http://localhost:${env.PORT}/api/docs`);
  });

  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}, shutting down gracefully...`);
    container.infrastructure.dueReminderScheduler.stop();
    container.infrastructure.outboxRelay.stop();
    await container.infrastructure.notificationConsumer.stop();

    server.close(async () => {
      await rabbitMQ.close();
      await disconnectDatabase();
      process.exit(0);
    });

    setTimeout(() => {
      logger.error('Graceful shutdown timed out; forcing exit');
      process.exit(1);
    }, 10000).unref();
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((error) => {
  logger.error('Fatal startup error', {
    error: error instanceof Error ? error.message : String(error),
    stack: error instanceof Error ? error.stack : undefined,
  });
  process.exit(1);
});
