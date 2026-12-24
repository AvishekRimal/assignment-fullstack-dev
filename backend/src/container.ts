import { sequelizeTransactionManager } from './config/database';
import { RabbitMQEventProducer } from './infrastructure/messaging/producer';
import { NodemailerEmailService } from './infrastructure/messaging/email.service';
import { NotificationEventConsumer } from './infrastructure/messaging/consumer';
import { DueDateReminderScheduler } from './infrastructure/messaging/scheduler';
import { OutboxRelay, SequelizeOutboxStore } from './infrastructure/messaging/outbox';

import { SequelizeUserRepository } from './domains/user/user.repository';
import { UserService } from './domains/user/user.service';
import { UserController } from './domains/user/user.controller';

import { AuthService } from './domains/auth/auth.service';
import { AuthController } from './domains/auth/auth.controller';

import { SequelizeProjectRepository } from './domains/project/project.repository';
import { ProjectService } from './domains/project/project.service';
import { ProjectController } from './domains/project/project.controller';

import { SequelizeActivityRepository } from './domains/activity/activity.repository';

import { SequelizeTaskRepository } from './domains/task/task.repository';
import { TaskService } from './domains/task/task.service';
import { TaskController } from './domains/task/task.controller';

import { SequelizeNotificationRepository } from './domains/notification/notification.repository';
import { NotificationService } from './domains/notification/notification.service';
import { NotificationController } from './domains/notification/notification.controller';

import { DashboardService } from './domains/dashboard/dashboard.service';
import { DashboardController } from './domains/dashboard/dashboard.controller';

export function buildContainer() {
  // Infrastructure
  const eventPublisher = new RabbitMQEventProducer();
  const outboxStore = new SequelizeOutboxStore();
  const outboxRelay = new OutboxRelay(eventPublisher);
  const emailService = new NodemailerEmailService();
  const notificationConsumer = new NotificationEventConsumer(emailService);
  const dueReminderScheduler = new DueDateReminderScheduler(eventPublisher);

  // Repositories
  const userRepository = new SequelizeUserRepository();
  const projectRepository = new SequelizeProjectRepository();
  const activityRepository = new SequelizeActivityRepository();
  const taskRepository = new SequelizeTaskRepository();
  const notificationRepository = new SequelizeNotificationRepository();

  // Services (use-cases)
  const authService = new AuthService(userRepository, sequelizeTransactionManager);
  const userService = new UserService(userRepository, sequelizeTransactionManager);
  const projectService = new ProjectService(
    projectRepository,
    userRepository,
    sequelizeTransactionManager,
    taskRepository,
    activityRepository
  );
  const taskService = new TaskService(
    taskRepository,
    projectRepository,
    projectService,
    activityRepository,
    userRepository,
    sequelizeTransactionManager,
    outboxStore,
    () => {
      void outboxRelay.flush();
    }
  );
  const notificationService = new NotificationService(notificationRepository);
  const dashboardService = new DashboardService(
    projectRepository,
    taskRepository,
    notificationRepository
  );

  // Controllers
  const authController = new AuthController(authService);
  const userController = new UserController(userService);
  const projectController = new ProjectController(projectService);
  const taskController = new TaskController(taskService, dueReminderScheduler);
  const notificationController = new NotificationController(notificationService);
  const dashboardController = new DashboardController(dashboardService);

  return {
    infrastructure: {
      eventPublisher,
      outboxStore,
      outboxRelay,
      emailService,
      notificationConsumer,
      dueReminderScheduler,
    },
    controllers: {
      authController,
      userController,
      projectController,
      taskController,
      notificationController,
      dashboardController,
    },
  };
}

export type AppContainer = ReturnType<typeof buildContainer>;
