import { AuthenticatedUser } from '../../shared/types/api';
import { INotificationRepository } from '../notification/notification.repository';
import { ProjectListItemDTO } from '../project/project.entity';
import { IProjectRepository } from '../project/project.repository';
import { TaskDTO, TaskStatsDTO } from '../task/task.entity';
import { ITaskRepository } from '../task/task.repository';

export interface DashboardOverviewDTO {
  projectCount: number;
  taskStats: TaskStatsDTO;
  unreadNotifications: number;
  recentTasks: TaskDTO[];
  projects: ProjectListItemDTO[];
}

export class DashboardService {
  constructor(
    private readonly projectRepository: IProjectRepository,
    private readonly taskRepository: ITaskRepository,
    private readonly notificationRepository: INotificationRepository
  ) {}

  public async getOverview(user: AuthenticatedUser): Promise<DashboardOverviewDTO> {
    const isAdmin = user.role === 'ADMIN';
    const allowedProjectIds = isAdmin
      ? null
      : await this.projectRepository.getProjectIdsForUser(user.id);

    const [projectCount, taskStats, recentTasks, recentProjectsResult, unreadNotifications] =
      await Promise.all([
        this.projectRepository.countForUser(user.id, isAdmin),
        this.taskRepository.getStats(allowedProjectIds),
        this.taskRepository.getRecentlyUpdated(allowedProjectIds, 6),
        this.projectRepository.listProjects({
          userId: user.id,
          isAdmin,
          page: 1,
          limit: 5,
          sortBy: 'updatedAt',
          sortOrder: 'DESC',
        }),
        this.notificationRepository.countUnread(user.id),
      ]);

    return {
      projectCount,
      taskStats,
      unreadNotifications,
      recentTasks,
      projects: recentProjectsResult.items,
    };
  }
}
