import { Router } from 'express';
import { authenticate } from '../../shared/middleware/auth';
import { asyncHandler } from '../../shared/utils/http';
import { DashboardController } from './dashboard.controller';

export function createDashboardRouter(controller: DashboardController): Router {
  const router = Router();
  router.use(authenticate);
  router.get('/', asyncHandler(controller.getOverview));
  return router;
}
