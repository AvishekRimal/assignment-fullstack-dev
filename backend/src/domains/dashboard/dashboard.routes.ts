import { Request, Response, Router } from 'express';
import { authenticate } from '../../shared/middleware/auth';
import { UnauthorizedError } from '../../shared/errors/AppError';
import { asyncHandler, sendSuccess } from '../../shared/utils/http';
import { INotificationRepository } from '../notification/notification.repository';
import { IProjectRepository } from '../project/project.repository';
import { ITaskRepository } from '../task/task.repository';

export class DashboardController {
  constructor(
    private readonly projectRepository: IProjectRepository,
    private readonly taskRepository: ITaskRepository,
    private readonly notificationRepository: INotificationRepository
  ) {}

  public getOverview = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new UnauthorizedError();
    const isAdmin = req.user.role === 'ADMIN';
    const allowedProjectIds = isAdmin
      ? null
      : await this.projectRepository.getProjectIdsForUser(req.user.id);

    const [projectCount, taskStats, recentTasks, recentProjectsResult, unreadNotifications] =
      await Promise.all([
        this.projectRepository.countForUser(req.user.id, isAdmin),
        this.taskRepository.getStats(allowedProjectIds),
        this.taskRepository.getRecentlyUpdated(allowedProjectIds, 6),
        this.projectRepository.listProjects({
          userId: req.user.id,
          isAdmin,
          page: 1,
          limit: 5,
          sortBy: 'updatedAt',
          sortOrder: 'DESC',
        }),
        this.notificationRepository.countUnread(req.user.id),
      ]);

    sendSuccess(
      res,
      {
        projectCount,
        taskStats,
        unreadNotifications,
        recentTasks,
        projects: recentProjectsResult.items,
      },
      'Dashboard overview retrieved successfully'
    );
  };
}

export function createDashboardRouter(controller: DashboardController): Router {
  const router = Router();
  router.use(authenticate);
  router.get('/', asyncHandler(controller.getOverview));
  return router;
}
