import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Transaction } from 'sequelize';
import { Channel, ConsumeMessage } from 'amqplib';
import { TransactionManager } from '../src/config/database';
import { DomainEvent } from '../src/infrastructure/messaging/events';
import { OutboxStore } from '../src/infrastructure/messaging/outbox';
import {
  EventPersistence,
  NotificationEventConsumer,
} from '../src/infrastructure/messaging/consumer';
import { EmailMessage } from '../src/infrastructure/messaging/email.service';
import { RABBITMQ_TOPOLOGY } from '../src/infrastructure/messaging/topology';
import { TaskService } from '../src/domains/task/task.service';
import { ProjectService } from '../src/domains/project/project.service';
import { ProjectEntity } from '../src/domains/project/project.entity';
import { TaskEntity } from '../src/domains/task/task.entity';
import { Email, UserEntity } from '../src/domains/user/user.entity';
import { CreateActivityInput } from '../src/domains/activity/activity.entity';
import { DomainRuleError } from '../src/shared/errors/AppError';

describe('TaskService business rules & transactional outbox', () => {
  it('prevents assigning a task to a non-member of the project', async () => {
    const project = new ProjectEntity('p1', 'Core', null, 'ACTIVE', 'u-owner', new Date(), new Date());

    const projectRepo = {
      findById: async () => project,
      isMember: async (_pid: string, uid: string) => uid === 'u-owner',
    } as never;

    const projectService = new ProjectService(projectRepo, {} as never, {
      runInTransaction: async <T>(work: (tx: Transaction) => Promise<T>) => work({} as Transaction),
    });

    const enqueued: DomainEvent[] = [];
    const outboxStore: OutboxStore = {
      enqueueMany: async (events) => {
        enqueued.push(...events);
      },
    };

    const taskService = new TaskService(
      {} as never,
      projectRepo,
      projectService,
      {} as never,
      {} as never,
      { runInTransaction: async <T>(w: (tx: Transaction) => Promise<T>) => w({} as Transaction) },
      outboxStore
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
    assert.equal(enqueued.length, 0);
  });

  it('enqueues events inside the DB transaction and triggers relay flush ONLY AFTER commit', async () => {
    const order: string[] = [];
    const recordedActivities: CreateActivityInput[] = [];
    const enqueuedEvents: DomainEvent[] = [];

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

    const outboxStore: OutboxStore = {
      enqueueMany: async (events) => {
        order.push('db:outbox.enqueueMany');
        enqueuedEvents.push(...events);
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
      outboxStore,
      () => {
        order.push('relay:flush');
      }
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
    assert.equal(enqueuedEvents.length, 2);
    assert.deepEqual(
      enqueuedEvents.map((e) => e.eventType),
      ['task.created', 'task.assigned']
    );
    assert.ok(order.indexOf('db:outbox.enqueueMany') < order.indexOf('tx:commit'));
    assert.ok(order.indexOf('tx:commit') < order.indexOf('relay:flush'));
  });

  it('unassigns tasks and records UNASSIGNED activities when a member is removed', async () => {
    const project = new ProjectEntity('p1', 'TaskFlow', null, 'ACTIVE', 'u-owner', new Date(), new Date());
    const recorded: CreateActivityInput[] = [];
    const calls: string[] = [];

    const txManager: TransactionManager = {
      async runInTransaction<T>(work: (tx: Transaction) => Promise<T>): Promise<T> {
        return work({} as Transaction);
      },
    };

    const projectRepo = {
      findById: async () => project,
      removeMember: async () => {
        calls.push('removeMember');
        return true;
      },
    } as never;

    const taskRepo = {
      unassignByProjectAndUser: async () => {
        calls.push('unassignTasks');
        return [{ id: 't1', title: 'Task 1' }];
      },
    };

    const activityRepo = {
      recordMany: async (items: CreateActivityInput[]) => {
        calls.push('recordActivities');
        recorded.push(...items);
        return [];
      },
    };

    const service = new ProjectService(projectRepo, {} as never, txManager, taskRepo, activityRepo);
    await service.removeMember('p1', 'u-member', {
      id: 'u-owner',
      email: 'o@x.com',
      role: 'MEMBER',
      name: 'Owner',
    });

    assert.deepEqual(calls, ['removeMember', 'unassignTasks', 'recordActivities']);
    assert.equal(recorded.length, 1);
    assert.equal(recorded[0]?.action, 'UNASSIGNED');
    assert.deepEqual(recorded[0]?.previousValue, { assigneeId: 'u-member' });
    assert.deepEqual(recorded[0]?.newValue, { assigneeId: null });
  });

  it('locks the task row inside the transaction before computing update diffs', async () => {
    const initial = new TaskEntity('t1', 'p1', 'Old', null, 'TODO', 'LOW', null, 'u-owner', null, new Date(), new Date());
    const latest = new TaskEntity('t1', 'p1', 'Old', null, 'IN_PROGRESS', 'LOW', null, 'u-owner', null, new Date(), new Date());
    const project = new ProjectEntity('p1', 'TaskFlow', null, 'ACTIVE', 'u-owner', new Date(), new Date());
    const recorded: CreateActivityInput[] = [];
    let lockedReadUsed = false;

    const txManager: TransactionManager = {
      async runInTransaction<T>(work: (tx: Transaction) => Promise<T>): Promise<T> {
        return work({} as Transaction);
      },
    };

    const projectRepo = {
      findById: async () => project,
      isMember: async () => true,
    } as never;

    const taskRepo = {
      findById: async (_id: string, opts?: { transaction?: Transaction; lock?: boolean }) => {
        if (opts?.transaction && opts?.lock) {
          lockedReadUsed = true;
          return latest;
        }
        return initial;
      },
      update: async (_id: string, data: { status?: string }) =>
        new TaskEntity(
          't1',
          'p1',
          'Old',
          null,
          (data.status as 'TODO' | 'IN_PROGRESS' | 'COMPLETED') ?? latest.status,
          'LOW',
          null,
          'u-owner',
          null,
          new Date(),
          new Date()
        ),
      findDetailsOptimized: async () => ({
        ...latest,
        status: 'COMPLETED' as const,
        project: { id: 'p1', name: 'TaskFlow', status: 'ACTIVE', createdBy: 'u-owner' },
        assignee: null,
        creator: { id: 'u-owner', name: 'Owner', email: 'o@x.com' },
        activities: [],
      }),
    } as never;

    const activityRepo = {
      recordMany: async (items: CreateActivityInput[]) => {
        recorded.push(...items);
        return [];
      },
    } as never;

    const outboxStore: OutboxStore = { enqueueMany: async () => {} };
    const projectService = new ProjectService(projectRepo, {} as never, txManager);
    const taskService = new TaskService(
      taskRepo,
      projectRepo,
      projectService,
      activityRepo,
      {} as never,
      txManager,
      outboxStore
    );

    await taskService.updateTask(
      't1',
      { status: 'COMPLETED' },
      { id: 'u-owner', email: 'o@x.com', role: 'MEMBER', name: 'Owner' }
    );

    assert.equal(lockedReadUsed, true);
    assert.equal(recorded.length, 1);
    assert.deepEqual(recorded[0]?.previousValue, { status: 'IN_PROGRESS' });
    assert.deepEqual(recorded[0]?.newValue, { status: 'COMPLETED' });
  });
});

describe('NotificationEventConsumer retry, email retry & DLQ handling', () => {
  it('routes malformed messages to retry queue first, then DLQ once retries are exhausted', async () => {
    const consumer = new NotificationEventConsumer({ send: async () => {} });
    const published: Array<{ exchange: string; routingKey: string; retryCount: unknown }> = [];
    let acked = 0;

    const mockChannel = {
      publish: (
        exchange: string,
        routingKey: string,
        _content: Buffer,
        opts?: { headers?: Record<string, unknown> }
      ) => {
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

  it('retries email delivery without duplicating notifications after an SMTP failure', async () => {
    const processedEvents = new Set<string>();
    const notifications = new Map<string, { id: string; emailSentAt: Date | null }>();
    let notificationCreates = 0;
    let emailAttempts = 0;

    const persistence: EventPersistence = {
      async recordEventAndNotification(event, sideEffect) {
        if (processedEvents.has(event.eventId)) {
          const existing = notifications.get(event.eventId);
          if (!existing || existing.emailSentAt !== null || !sideEffect?.email) {
            return { status: 'duplicate' };
          }
          return { status: 'processed', notificationId: existing.id, shouldSendEmail: true };
        }
        processedEvents.add(event.eventId);
        if (!sideEffect) {
          return { status: 'processed', notificationId: null, shouldSendEmail: false };
        }
        notificationCreates += 1;
        const id = `notif-${notificationCreates}`;
        notifications.set(event.eventId, { id, emailSentAt: null });
        return {
          status: 'processed',
          notificationId: id,
          shouldSendEmail: Boolean(sideEffect.email),
        };
      },
      async markEmailSent(notificationId) {
        for (const n of notifications.values()) {
          if (n.id === notificationId) {
            n.emailSentAt = new Date();
          }
        }
      },
    };

    const consumer = new NotificationEventConsumer(
      {
        send: async () => {
          emailAttempts += 1;
          if (emailAttempts === 1) {
            throw new Error('SMTP temporary failure');
          }
        },
      },
      persistence
    );

    const routed: string[] = [];
    const mockChannel = {
      publish: (_exchange: string, routingKey: string) => {
        routed.push(routingKey);
        return true;
      },
      ack: () => {},
    } as unknown as Channel;

    const event: DomainEvent = {
      eventId: 'evt-retry-1',
      eventType: 'task.assigned',
      occurredAt: new Date().toISOString(),
      version: 1,
      payload: {
        taskId: 't1',
        projectId: 'p1',
        projectName: 'Core',
        title: 'Write tests',
        assigneeId: 'u-alice',
        assigneeEmail: 'alice@taskflow.local',
        assigneeName: 'Alice',
        assignedBy: 'u-owner',
        assignedByName: 'Owner',
        dueDate: null,
        emailNotificationsEnabled: true,
      },
    };

    const makeMsg = (retryCount: number): ConsumeMessage =>
      ({
        content: Buffer.from(JSON.stringify(event)),
        fields: {} as never,
        properties: {
          headers: { 'x-retry-count': retryCount },
          messageId: event.eventId,
          type: event.eventType,
        } as never,
      }) as ConsumeMessage;

    // Attempt 1: notification created, SMTP fails -> routed to retry queue
    await consumer.handleMessage(mockChannel, makeMsg(0));
    assert.equal(notificationCreates, 1);
    assert.equal(emailAttempts, 1);
    assert.deepEqual(routed, [RABBITMQ_TOPOLOGY.RETRY_ROUTING_KEY]);

    // Attempt 2: notification NOT duplicated, email IS retried and succeeds
    await consumer.handleMessage(mockChannel, makeMsg(1));
    assert.equal(notificationCreates, 1);
    assert.equal(emailAttempts, 2);
    assert.ok(notifications.get('evt-retry-1')?.emailSentAt instanceof Date);

    // Attempt 3: duplicate delivery after email already sent -> skipped cleanly
    await consumer.handleMessage(mockChannel, makeMsg(1));
    assert.equal(notificationCreates, 1);
    assert.equal(emailAttempts, 2);
  });

  it('escapes HTML in email bodies and strips CR/LF from email subjects', async () => {
    const sentEmails: EmailMessage[] = [];
    const persistence: EventPersistence = {
      async recordEventAndNotification() {
        return { status: 'processed', notificationId: 'n1', shouldSendEmail: true };
      },
      async markEmailSent() {},
    };

    const consumer = new NotificationEventConsumer(
      {
        send: async (msg) => {
          sentEmails.push(msg);
        },
      },
      persistence
    );

    const mockChannel = {
      publish: () => true,
      ack: () => {},
    } as unknown as Channel;

    const event: DomainEvent = {
      eventId: 'evt-xss-1',
      eventType: 'task.assigned',
      occurredAt: new Date().toISOString(),
      version: 1,
      payload: {
        taskId: 't1',
        projectId: 'p1',
        projectName: 'Core & <Ops>',
        title: 'Urgent\r\n<a href="https://evil.example">Click</a>',
        assigneeId: 'u-alice',
        assigneeEmail: 'alice@taskflow.local',
        assigneeName: 'Alice "Dev"',
        assignedBy: 'u-owner',
        assignedByName: "O'Owner",
        dueDate: null,
        emailNotificationsEnabled: true,
      },
    };

    const msg: ConsumeMessage = {
      content: Buffer.from(JSON.stringify(event)),
      fields: {} as never,
      properties: {
        headers: { 'x-retry-count': 0 },
        messageId: event.eventId,
        type: event.eventType,
      } as never,
    } as ConsumeMessage;

    await consumer.handleMessage(mockChannel, msg);
    assert.equal(sentEmails.length, 1);
    const email = sentEmails[0]!;
    assert.ok(!email.subject.includes('\r') && !email.subject.includes('\n'));
    assert.ok(!email.html?.includes('<a href='));
    assert.ok(email.html?.includes('&lt;a href=&quot;https://evil.example&quot;&gt;Click&lt;/a&gt;'));
    assert.ok(email.html?.includes('Alice &quot;Dev&quot;'));
    assert.ok(email.html?.includes('O&#39;Owner'));
    assert.ok(email.html?.includes('Core &amp; &lt;Ops&gt;'));
  });
});
