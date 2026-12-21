import { Router } from 'express';
import { authenticate } from '../../shared/middleware/auth';
import { validate } from '../../shared/middleware/validate';
import { asyncHandler } from '../../shared/utils/http';
import { UserController } from './user.controller';
import { listUsersQuerySchema, updateProfileSchema } from './user.schemas';

export function createUserRouter(controller: UserController): Router {
  const router = Router();
  router.use(authenticate);

  router.get('/me', asyncHandler(controller.getMe));
  router.patch('/me', validate({ body: updateProfileSchema }), asyncHandler(controller.updateMe));
  router.get('/', validate({ query: listUsersQuerySchema }), asyncHandler(controller.list));

  return router;
}
