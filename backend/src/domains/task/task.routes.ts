import { Router } from 'express';
import { authenticate, authorizeRoles } from '../../shared/middleware/auth';
import { validate } from '../../shared/middleware/validate';
import { asyncHandler } from '../../shared/utils/http';
import { TaskController } from './task.controller';
import {
  createTaskSchema,
  createTaskStandaloneSchema,
  listTasksQuerySchema,
  projectTasksParamSchema,
  taskIdParamSchema,
  updateTaskSchema,
} from './task.schemas';

export function createTaskRouter(controller: TaskController): Router {
  const router = Router();
  router.use(authenticate);

  router.get('/', validate({ query: listTasksQuerySchema }), asyncHandler(controller.listAll));
  router.post('/', validate({ body: createTaskStandaloneSchema }), asyncHandler(controller.createStandalone));

  // Admin utility endpoint to trigger due-date reminder scan immediately
  router.post(
    '/trigger-due-reminders',
    authorizeRoles('ADMIN'),
    asyncHandler(controller.triggerDueReminders)
  );

  // Optimized Task Details endpoint (also available at GET /tasks/:id)
  router.get('/:id/details', validate({ params: taskIdParamSchema }), asyncHandler(controller.getDetails));
  router.get('/:id/activities', validate({ params: taskIdParamSchema }), asyncHandler(controller.getActivities));
  router.get('/:id', validate({ params: taskIdParamSchema }), asyncHandler(controller.getDetails));

  router.patch(
    '/:id',
    validate({ params: taskIdParamSchema, body: updateTaskSchema }),
    asyncHandler(controller.update)
  );
  router.delete('/:id', validate({ params: taskIdParamSchema }), asyncHandler(controller.remove));

  return router;
}

export function attachProjectTaskRoutes(projectRouter: Router, controller: TaskController): void {
  projectRouter.get(
    '/:projectId/tasks',
    validate({ params: projectTasksParamSchema, query: listTasksQuerySchema }),
    asyncHandler(controller.listByProject)
  );
  projectRouter.post(
    '/:projectId/tasks',
    validate({ params: projectTasksParamSchema, body: createTaskSchema }),
    asyncHandler(controller.createUnderProject)
  );
}
