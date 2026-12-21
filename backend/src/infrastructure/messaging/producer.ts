import { rabbitMQ } from '../../config/rabbitmq';
import { logger } from '../../config/logger';
import { DomainEvent, EventPublisher } from './events';
import { RABBITMQ_TOPOLOGY } from './topology';

export class RabbitMQEventProducer implements EventPublisher {
  /**
   * Publishes a domain event AFTER the database transaction has committed.
   * Uses durable exchange + persistent messages + publisher confirms.
   * Failures are logged cleanly and do not roll back or crash the HTTP request.
   */
  public async publish(event: DomainEvent): Promise<boolean> {
    try {
      const channel = await rabbitMQ.getPublishChannel();
      const payload = Buffer.from(JSON.stringify(event));

      return await new Promise<boolean>((resolve) => {
        channel.publish(
          RABBITMQ_TOPOLOGY.EXCHANGE,
          event.eventType,
          payload,
          {
            persistent: true,
            contentType: 'application/json',
            messageId: event.eventId,
            type: event.eventType,
            timestamp: Math.floor(Date.now() / 1000),
            headers: {
              'x-retry-count': 0,
            },
          },
          (err) => {
            if (err) {
              logger.error('Failed to confirm RabbitMQ event publication', {
                eventId: event.eventId,
                eventType: event.eventType,
                error: err.message,
              });
              resolve(false);
              return;
            }
            logger.info('Published domain event to RabbitMQ', {
              eventId: event.eventId,
              eventType: event.eventType,
            });
            resolve(true);
          }
        );
      });
    } catch (error) {
      logger.error('RabbitMQ unavailable while publishing event (API response unaffected)', {
        eventId: event.eventId,
        eventType: event.eventType,
        error: error instanceof Error ? error.message : String(error),
      });
      return false;
    }
  }
}
