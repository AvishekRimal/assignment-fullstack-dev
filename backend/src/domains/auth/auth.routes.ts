import { Router } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { isTest } from '../../config/env';
import { validate } from '../../shared/middleware/validate';
import { asyncHandler } from '../../shared/utils/http';
import { AuthController } from './auth.controller';
import { loginSchema, registerSchema } from './auth.schemas';

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

function rateLimitResponse(message: string) {
  return {
    success: false,
    error: {
      code: 'TOO_MANY_REQUESTS',
      message,
    },
  };
}

const authIpLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES_MS,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isTest,
  message: rateLimitResponse('Too many authentication requests from this IP. Please try again later.'),
});

const authAccountLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES_MS,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isTest,
  keyGenerator: (req) => {
    const ipKey = ipKeyGenerator(req.ip ?? req.socket.remoteAddress ?? 'unknown');
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    return rawEmail ? `${ipKey}:${rawEmail}` : ipKey;
  },
  message: rateLimitResponse('Too many attempts for this account. Please try again later.'),
});

export function createAuthRouter(controller: AuthController): Router {
  const router = Router();

  router.post(
    '/register',
    authIpLimiter,
    authAccountLimiter,
    validate({ body: registerSchema }),
    asyncHandler(controller.register)
  );
  router.post(
    '/login',
    authIpLimiter,
    authAccountLimiter,
    validate({ body: loginSchema }),
    asyncHandler(controller.login)
  );

  return router;
}
