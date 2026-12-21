import type { ConfirmChannel, Channel } from 'amqplib';
import { env } from '../../config/env';

export const RABBITMQ_TOPOLOGY = {
  EXCHANGE: 'taskflow.events',
  EXCHANGE_TYPE: 'topic' as const,
  DLX_EXCHANGE: 'taskflow.events.dlx',
  MAIN_QUEUE: 'taskflow.notifications',
  RETRY_QUEUE: 'taskflow.notifications.retry',
  DLQ: 'taskflow.notifications.dlq',
  BINDING_KEYS: ['task.*'],
  RETRY_ROUTING_KEY: 'task.retry',
  DLQ_ROUTING_KEY: 'task.dead_letter',
  CONSUMER_NAME: 'notification-worker',
} as const;

export async function assertTopology(channel: Channel | ConfirmChannel): Promise<void> {
  // Primary durable topic exchange for domain events
  await channel.assertExchange(RABBITMQ_TOPOLOGY.EXCHANGE, RABBITMQ_TOPOLOGY.EXCHANGE_TYPE, {
    durable: true,
  });

  // Dead-letter / retry direct exchange
  await channel.assertExchange(RABBITMQ_TOPOLOGY.DLX_EXCHANGE, 'direct', {
    durable: true,
  });

  // Dead-letter queue for messages that exhausted all retries
  await channel.assertQueue(RABBITMQ_TOPOLOGY.DLQ, {
    durable: true,
  });
  await channel.bindQueue(
    RABBITMQ_TOPOLOGY.DLQ,
    RABBITMQ_TOPOLOGY.DLX_EXCHANGE,
    RABBITMQ_TOPOLOGY.DLQ_ROUTING_KEY
  );

  // Main notification queue
  await channel.assertQueue(RABBITMQ_TOPOLOGY.MAIN_QUEUE, {
    durable: true,
    arguments: {
      'x-dead-letter-exchange': RABBITMQ_TOPOLOGY.DLX_EXCHANGE,
      'x-dead-letter-routing-key': RABBITMQ_TOPOLOGY.DLQ_ROUTING_KEY,
    },
  });

  for (const key of RABBITMQ_TOPOLOGY.BINDING_KEYS) {
    await channel.bindQueue(RABBITMQ_TOPOLOGY.MAIN_QUEUE, RABBITMQ_TOPOLOGY.EXCHANGE, key);
  }

  // Delayed retry queue: messages expire after TTL and route back to main queue
  await channel.assertQueue(RABBITMQ_TOPOLOGY.RETRY_QUEUE, {
    durable: true,
    arguments: {
      'x-message-ttl': env.RABBITMQ_RETRY_DELAY_MS,
      'x-dead-letter-exchange': '',
      'x-dead-letter-routing-key': RABBITMQ_TOPOLOGY.MAIN_QUEUE,
    },
  });
  await channel.bindQueue(
    RABBITMQ_TOPOLOGY.RETRY_QUEUE,
    RABBITMQ_TOPOLOGY.DLX_EXCHANGE,
    RABBITMQ_TOPOLOGY.RETRY_ROUTING_KEY
  );
}
