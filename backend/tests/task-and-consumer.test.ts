import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Transaction } from 'sequelize';
import { Channel, ConsumeMessage } from 'amqplib';
import { TransactionManager } from '../src/config/database';
import { DomainEvent, EventPublisher } from '../src/infrastructure/messaging/events';
import { NotificationEventConsumer } from '../src/infrastructure/messaging/consumer';
import { RABBITMQ_TOPOLOGY } from '../src/infrastructure/messaging/topology';
import { TaskService } from '../src/domains/task/task.service';
import { ProjectService } from '../src/domains/project/project.service';
import { ProjectEntity } from '../src/domains/project/project.entity';
import { TaskEntity } from '../src/domains/task/task.entity';
import { Email, UserEntity } from '../src/domains/user/user.entity';
import { CreateActivityInput } from '../src/domains/activity/activity.entity';
import { DomainRuleError } from '../src/shared/errors/AppError';

describe('TaskService business rules & async events', () => {
  it('prevents assigning a task to a non-member of the project', async () => {
    const project = new ProjectEntity('p1', 'Core', null, 'ACTIVE', 'u-owner', new Date(), new Date());

    const projectRepo = {
      findById: async () => project,
      isMember: async (_pid: string, uid: string) => uid === 'u-owner',
    } as never;

    const projectService = new ProjectService(projectRepo, {} as never, {
      runInTransaction: async <T>(work: (tx: Transaction) => Promise<T>) => work({} as Transaction),
    });

    const published: DomainEvent[] = [];
    const publisher: EventPublisher = {
      publish: async (e) => {
        published.push(e);
        return true;
      },
    };

    const taskService = new TaskService(
      {} as never,
      projectRepo,
      projectService,
      {} as never,
      {} as never,
      { runInTransaction: async <T>(w: (tx: Transaction) => Promise<T>) => w({} as Transaction) },
      publisher
    );

    await assert.rejects(
      () =>
        taskService.createTask(
          'p1',
          { title: 'Invalid assignment', status: 'TODO', priority: 'HIGH', assigneeId: 'outsider-id' },
          { id: 'u-owner', email: 'o@x.com', role: 'MEMBER', name: 'Owner' }
        ),
      DomainRuleError
    );
    assert.equal(published.length, 0);
  });

  it('commits task + activity history BEFORE publishing RabbitMQ events', async () => {
    const order: string[] = [];
    const recordedActivities: CreateActivityInput[] = [];
    const publishedEvents: DomainEvent[] = [];

    const project = new ProjectEntity('p1', 'TaskFlow', null, 'ACTIVE', 'u-owner', new Date(), new Date());
    const assignee = new UserEntity(
      'u-alice',
      'Alice',
      Email.create('alice@taskflow.local'),
      'MEMBER',
      { jobTitle: 'Dev', bio: null, avatarUrl: null, emailNotificationsEnabled: true },
      new Date(),
      new Date()
    );

    const createdTask = new TaskEntity(
      't1',
      'p1',
      'Implement queues',
      null,
      'TODO',
      'HIGH',
      'u-alice',
      'u-owner',
      null,
      new Date(),
      new Date()
    );

    const txManager: TransactionManager = {
      async runInTransaction<T>(work: (tx: Transaction) => Promise<T>): Promise<T> {
        order.push('tx:start');
        const result = await work({} as Transaction);
        order.push('tx:commit');
        return result;
      },
    };

    const projectRepo = {
      findById: async () => project,
      isMember: async () => true,
    } as never;

    const taskRepo = {
      create: async () => {
        order.push('db:task.create');
        return createdTask;
      },
      findDetailsOptimized: async () => ({
        ...createdTask,
        project: { id: 'p1', name: 'TaskFlow', status: 'ACTIVE', createdBy: 'u-owner' },
        assignee: { id: 'u-alice', name: 'Alice', email: 'alice@taskflow.local' },
        creator: { id: 'u-owner', name: 'Owner', email: 'o@x.com' },
        activities: [],
      }),
    } as never;

    const activityRepo = {
      recordMany: async (items: CreateActivityInput[]) => {
        order.push('db:activity.recordMany');
        recordedActivities.push(...items);
        return [];
      },
    } as never;

    const userRepo = {
      findById: async () => assignee,
    } as never;

    const publisher: EventPublisher = {
      publish: async (event) => {
        order.push(`mq:publish:${event.eventType}`);
        publishedEvents.push(event);
        return true;
      },
    };

    const projectService = new ProjectService(projectRepo, userRepo, txManager);
    const taskService = new TaskService(
      taskRepo,
      projectRepo,
      projectService,
      activityRepo,
      userRepo,
      txManager,
      publisher
    );

    await taskService.createTask(
      'p1',
      { title: 'Implement queues', status: 'TODO', priority: 'HIGH', assigneeId: 'u-alice' },
      { id: 'u-owner', email: 'o@x.com', role: 'MEMBER', name: 'Owner' }
    );

    assert.equal(recordedActivities.length, 2);
    assert.deepEqual(
      recordedActivities.map((a) => a.action),
      ['CREATED', 'ASSIGNED']
    );
    assert.equal(publishedEvents.length, 2);
    assert.ok(order.indexOf('tx:commit') < order.indexOf('mq:publish:task.created'));
    assert.ok(order.indexOf('tx:commit') < order.indexOf('mq:publish:task.assigned'));
  });
});

describe('NotificationEventConsumer retry & DLQ handling', () => {
  it('routes malformed messages to retry queue first, then DLQ once retries are exhausted', async () => {
    const consumer = new NotificationEventConsumer({ send: async () => {} });
    const published: Array<{ exchange: string; routingKey: string; retryCount: unknown }> = [];
    let acked = 0;

    const mockChannel = {
      publish: (exchange: string, routingKey: string, _content: Buffer, opts?: { headers?: Record<string, unknown> }) => {
        published.push({ exchange, routingKey, retryCount: opts?.headers?.['x-retry-count'] });
        return true;
      },
      ack: () => {
        acked += 1;
      },
    } as unknown as Channel;

    const makeMessage = (retryCount: number): ConsumeMessage =>
      ({
        content: Buffer.from('{bad-json'),
        fields: {} as never,
        properties: {
          headers: { 'x-retry-count': retryCount },
          messageId: 'msg-1',
          type: 'task.assigned',
        } as never,
      }) as ConsumeMessage;

    await consumer.handleMessage(mockChannel, makeMessage(0));
    assert.equal(published[0]?.exchange, RABBITMQ_TOPOLOGY.DLX_EXCHANGE);
    assert.equal(published[0]?.routingKey, RABBITMQ_TOPOLOGY.RETRY_ROUTING_KEY);
    assert.equal(published[0]?.retryCount, 1);

    await consumer.handleMessage(mockChannel, makeMessage(3));
    assert.equal(published[1]?.exchange, RABBITMQ_TOPOLOGY.DLX_EXCHANGE);
    assert.equal(published[1]?.routingKey, RABBITMQ_TOPOLOGY.DLQ_ROUTING_KEY);
    assert.equal(acked, 2);
  });
});
