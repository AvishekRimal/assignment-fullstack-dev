import { Router } from 'express';
import { validate } from '../../shared/middleware/validate';
import { asyncHandler } from '../../shared/utils/http';
import { AuthController } from './auth.controller';
import { loginSchema, registerSchema } from './auth.schemas';

export function createAuthRouter(controller: AuthController): Router {
  const router = Router();

  router.post('/register', validate({ body: registerSchema }), asyncHandler(controller.register));
  router.post('/login', validate({ body: loginSchema }), asyncHandler(controller.login));

  return router;
}
