import express, { Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env';
import { rabbitMQ } from './config/rabbitmq';
import { swaggerDocument } from './config/swagger';
import { buildContainer, AppContainer } from './container';
import { requestLogger } from './shared/middleware/requestLogger';
import { errorHandler, notFoundHandler } from './shared/middleware/errorHandler';
import { createAuthRouter } from './domains/auth/auth.routes';
import { createUserRouter } from './domains/user/user.routes';
import { createProjectRouter } from './domains/project/project.routes';
import { attachProjectTaskRoutes, createTaskRouter } from './domains/task/task.routes';
import { createNotificationRouter } from './domains/notification/notification.routes';
import { createDashboardRouter } from './domains/dashboard/dashboard.routes';

export function createApp(container: AppContainer = buildContainer()): Express {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',').map((o) => o.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(requestLogger);

  // Swagger / OpenAPI Documentation
  app.get('/api/docs.json', (_req, res) => {
    res.json(swaggerDocument);
  });
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

  // Health check
  app.get('/api/v1/health', (_req, res) => {
    res.json({
      success: true,
      message: 'TaskFlow API is running',
      data: {
        status: 'ok',
        environment: env.NODE_ENV,
        rabbitmqConnected: rabbitMQ.isConnected(),
        consumerActive: container.infrastructure.notificationConsumer.isActive(),
        timestamp: new Date().toISOString(),
      },
    });
  });

  // Domain Routers
  const projectRouter = createProjectRouter(container.controllers.projectController);
  attachProjectTaskRoutes(projectRouter, container.controllers.taskController);

  app.use('/api/v1/auth', createAuthRouter(container.controllers.authController));
  app.use('/api/v1/users', createUserRouter(container.controllers.userController));
  app.use('/api/v1/dashboard', createDashboardRouter(container.controllers.dashboardController));
  app.use('/api/v1/projects', projectRouter);
  app.use('/api/v1/tasks', createTaskRouter(container.controllers.taskController));
  app.use('/api/v1/notifications', createNotificationRouter(container.controllers.notificationController));

  // Error handling
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
