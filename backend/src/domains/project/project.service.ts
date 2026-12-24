import { TransactionManager } from '../../config/database';
import {
  DomainRuleError,
  ForbiddenError,
  NotFoundError,
} from '../../shared/errors/AppError';
import { AuthenticatedUser, PaginatedResult } from '../../shared/types/api';
import { IActivityRepository } from '../activity/activity.repository';
import { ITaskRepository } from '../task/task.repository';
import { IUserRepository } from '../user/user.repository';
import {
  ProjectDetailsDTO,
  ProjectEntity,
  ProjectListItemDTO,
  ProjectMemberDTO,
} from './project.entity';
import { IProjectRepository, ListProjectsOptions } from './project.repository';
import { CreateProjectDTO, UpdateProjectDTO } from './project.schemas';

export class ProjectService {
  constructor(
    private readonly projectRepository: IProjectRepository,
    private readonly userRepository: IUserRepository,
    private readonly transactionManager: TransactionManager,
    private readonly taskRepository?: Pick<ITaskRepository, 'unassignByProjectAndUser'>,
    private readonly activityRepository?: Pick<IActivityRepository, 'recordMany'>
  ) {}

  public async ensureAccess(projectId: string, user: AuthenticatedUser): Promise<ProjectEntity> {
    const project = await this.projectRepository.findById(projectId);
    if (!project) {
      throw new NotFoundError('Project not found');
    }
    if (user.role === 'ADMIN') return project;
    const isMember = await this.projectRepository.isMember(projectId, user.id);
    if (!isMember) {
      throw new ForbiddenError('You are not a member of this project');
    }
    return project;
  }

  public async createProject(
    input: CreateProjectDTO,
    user: AuthenticatedUser
  ): Promise<ProjectDetailsDTO> {
    const uniqueExtraMemberIds = Array.from(
      new Set((input.memberIds ?? []).filter((id) => id !== user.id))
    );

    if (uniqueExtraMemberIds.length > 0) {
      const foundUsers = await this.userRepository.findByIds(uniqueExtraMemberIds);
      if (foundUsers.length !== uniqueExtraMemberIds.length) {
        throw new DomainRuleError('One or more specified member IDs do not exist');
      }
    }

    const projectId = await this.transactionManager.runInTransaction(async (transaction) => {
      const created = await this.projectRepository.create(
        {
          name: input.name,
          description: input.description ?? null,
          status: input.status ?? 'ACTIVE',
          createdBy: user.id,
        },
        transaction
      );

      if (uniqueExtraMemberIds.length > 0) {
        await this.projectRepository.addMembers(created.id, uniqueExtraMemberIds, transaction);
      }
      return created.id;
    });

    const details = await this.projectRepository.findDetailsById(projectId);
    if (!details) {
      throw new NotFoundError('Project not found after creation');
    }
    return details;
  }

  public async listProjects(
    query: Omit<ListProjectsOptions, 'userId' | 'isAdmin'>,
    user: AuthenticatedUser
  ): Promise<PaginatedResult<ProjectListItemDTO>> {
    return this.projectRepository.listProjects({
      ...query,
      userId: user.id,
      isAdmin: user.role === 'ADMIN',
    });
  }

  public async getProjectDetails(
    projectId: string,
    user: AuthenticatedUser
  ): Promise<ProjectDetailsDTO> {
    await this.ensureAccess(projectId, user);
    const details = await this.projectRepository.findDetailsById(projectId);
    if (!details) {
      throw new NotFoundError('Project not found');
    }
    return details;
  }

  public async updateProject(
    projectId: string,
    input: UpdateProjectDTO,
    user: AuthenticatedUser
  ): Promise<ProjectDetailsDTO> {
    const project = await this.projectRepository.findById(projectId);
    if (!project) {
      throw new NotFoundError('Project not found');
    }
    project.assertCanManage(user);

    await this.transactionManager.runInTransaction((transaction) =>
      this.projectRepository.update(projectId, input, transaction)
    );

    const updated = await this.projectRepository.findDetailsById(projectId);
    if (!updated) {
      throw new NotFoundError('Project not found');
    }
    return updated;
  }

  public async deleteProject(projectId: string, user: AuthenticatedUser): Promise<void> {
    const project = await this.projectRepository.findById(projectId);
    if (!project) {
      throw new NotFoundError('Project not found');
    }
    project.assertCanManage(user);

    await this.transactionManager.runInTransaction((transaction) =>
      this.projectRepository.delete(projectId, transaction)
    );
  }

  public async addMembers(
    projectId: string,
    userIds: string[],
    user: AuthenticatedUser
  ): Promise<ProjectMemberDTO[]> {
    const project = await this.projectRepository.findById(projectId);
    if (!project) {
      throw new NotFoundError('Project not found');
    }
    project.assertCanManage(user);

    const uniqueIds = Array.from(new Set(userIds));
    const foundUsers = await this.userRepository.findByIds(uniqueIds);
    if (foundUsers.length !== uniqueIds.length) {
      throw new DomainRuleError('One or more specified users do not exist');
    }

    return this.transactionManager.runInTransaction((transaction) =>
      this.projectRepository.addMembers(projectId, uniqueIds, transaction)
    );
  }

  public async removeMember(
    projectId: string,
    targetUserId: string,
    user: AuthenticatedUser
  ): Promise<void> {
    const project = await this.projectRepository.findById(projectId);
    if (!project) {
      throw new NotFoundError('Project not found');
    }
    project.assertCanManage(user);

    if (project.isOwner(targetUserId)) {
      throw new DomainRuleError('The project creator cannot be removed from their own project');
    }

    const removed = await this.transactionManager.runInTransaction(async (transaction) => {
      const wasRemoved = await this.projectRepository.removeMember(
        projectId,
        targetUserId,
        transaction
      );
      if (!wasRemoved) {
        return false;
      }

      if (this.taskRepository) {
        const unassignedTasks = await this.taskRepository.unassignByProjectAndUser(
          projectId,
          targetUserId,
          transaction
        );
        if (unassignedTasks.length > 0 && this.activityRepository) {
          await this.activityRepository.recordMany(
            unassignedTasks.map((task) => ({
              taskId: task.id,
              performedBy: user.id,
              action: 'UNASSIGNED' as const,
              previousValue: { assigneeId: targetUserId },
              newValue: { assigneeId: null },
              description: 'Task unassigned because member was removed from project',
            })),
            transaction
          );
        }
      }

      return true;
    });

    if (!removed) {
      throw new NotFoundError('User is not a member of this project');
    }
  }
}
