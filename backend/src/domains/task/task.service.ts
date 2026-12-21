import crypto from 'crypto';
import { TransactionManager } from '../../config/database';
import { DomainEvent, EventPublisher } from '../../infrastructure/messaging/events';
import { DomainRuleError, NotFoundError } from '../../shared/errors/AppError';
import { AuthenticatedUser, PaginatedResult } from '../../shared/types/api';
import { CreateActivityInput, TaskActivityDTO } from '../activity/activity.entity';
import { IActivityRepository } from '../activity/activity.repository';
import { IProjectRepository } from '../project/project.repository';
import { ProjectService } from '../project/project.service';
import { IUserRepository } from '../user/user.repository';
import { TaskDetailsDTO, TaskDTO } from './task.entity';
import { ITaskRepository, ListTasksOptions } from './task.repository';
import { CreateTaskDTO, UpdateTaskDTO } from './task.schemas';

function parseDueDate(raw: string | null | undefined): Date | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null) return null;
  const parsed = raw.length === 10 ? new Date(`${raw}T23:59:59.000Z`) : new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    throw new DomainRuleError('Invalid dueDate value');
  }
  return parsed;
}

export class TaskService {
  constructor(
    private readonly taskRepository: ITaskRepository,
    private readonly projectRepository: IProjectRepository,
    private readonly projectService: ProjectService,
    private readonly activityRepository: IActivityRepository,
    private readonly userRepository: IUserRepository,
    private readonly transactionManager: TransactionManager,
    private readonly eventPublisher: EventPublisher
  ) {}

  public async createTask(
    projectId: string,
    input: CreateTaskDTO,
    user: AuthenticatedUser
  ): Promise<TaskDetailsDTO> {
    await this.projectService.ensureAccess(projectId, user);

    const project = await this.projectRepository.findById(projectId);
    if (!project) {
      throw new NotFoundError('Project not found');
    }

    const assigneeId = input.assigneeId ?? null;
    let assigneeName: string | null = null;
    let assigneeEmail: string | null = null;
    let assigneeEmailEnabled = true;

    if (assigneeId) {
      const isAssigneeMember = await this.projectRepository.isMember(projectId, assigneeId);
      if (!isAssigneeMember) {
        throw new DomainRuleError('Cannot assign task to a user who is not a member of this project');
      }
      const assigneeUser = await this.userRepository.findById(assigneeId);
      if (!assigneeUser) {
        throw new NotFoundError('Assigned user not found');
      }
      assigneeName = assigneeUser.name;
      assigneeEmail = assigneeUser.email.value;
      assigneeEmailEnabled = assigneeUser.profile?.emailNotificationsEnabled ?? true;
    }

    const dueDate = parseDueDate(input.dueDate) ?? null;

    // Step 1: Atomic DB write (task + initial activity logs)
    const createdTask = await this.transactionManager.runInTransaction(async (transaction) => {
      const task = await this.taskRepository.create(
        {
          projectId,
          title: input.title,
          description: input.description ?? null,
          status: input.status ?? 'TODO',
          priority: input.priority ?? 'MEDIUM',
          assigneeId,
          createdBy: user.id,
          dueDate,
        },
        transaction
      );

      const activities: CreateActivityInput[] = [
        {
          taskId: task.id,
          performedBy: user.id,
          action: 'CREATED',
          previousValue: null,
          newValue: {
            title: task.title,
            status: task.status,
            priority: task.priority,
            dueDate: task.dueDate ? task.dueDate.toISOString() : null,
          },
          description: `Task created by ${user.name}`,
        },
      ];

      if (assigneeId && assigneeName) {
        activities.push({
          taskId: task.id,
          performedBy: user.id,
          action: 'ASSIGNED',
          previousValue: { assigneeId: null },
          newValue: { assigneeId, assigneeName },
          description: `Assigned to ${assigneeName}`,
        });
      }

      await this.activityRepository.recordMany(activities, transaction);
      return task;
    });

    // Step 2: Publish events ONLY AFTER transaction commits
    const eventsToPublish: DomainEvent[] = [
      {
        eventId: crypto.randomUUID(),
        eventType: 'task.created',
        occurredAt: new Date().toISOString(),
        version: 1,
        payload: {
          taskId: createdTask.id,
          projectId: project.id,
          projectName: project.name,
          title: createdTask.title,
          createdBy: user.id,
          createdByName: user.name,
          assigneeId,
          dueDate: createdTask.dueDate ? createdTask.dueDate.toISOString() : null,
        },
      },
    ];

    if (assigneeId && assigneeEmail && assigneeName) {
      eventsToPublish.push({
        eventId: crypto.randomUUID(),
        eventType: 'task.assigned',
        occurredAt: new Date().toISOString(),
        version: 1,
        payload: {
          taskId: createdTask.id,
          projectId: project.id,
          projectName: project.name,
          title: createdTask.title,
          assigneeId,
          assigneeEmail,
          assigneeName,
          assignedBy: user.id,
          assignedByName: user.name,
          dueDate: createdTask.dueDate ? createdTask.dueDate.toISOString() : null,
          emailNotificationsEnabled: assigneeEmailEnabled,
        },
      });
    }

    for (const event of eventsToPublish) {
      void this.eventPublisher.publish(event);
    }

    const details = await this.taskRepository.findDetailsOptimized(createdTask.id);
    if (!details) {
      throw new NotFoundError('Task not found after creation');
    }
    return details;
  }

  public async listTasks(
    query: Omit<ListTasksOptions, 'allowedProjectIds'>,
    user: AuthenticatedUser
  ): Promise<PaginatedResult<TaskDTO>> {
    if (query.projectId) {
      await this.projectService.ensureAccess(query.projectId, user);
    }

    const allowedProjectIds =
      user.role === 'ADMIN'
        ? null
        : await this.projectRepository.getProjectIdsForUser(user.id);

    return this.taskRepository.listTasks({
      ...query,
      allowedProjectIds,
    });
  }

  public async getTaskDetails(taskId: string, user: AuthenticatedUser): Promise<TaskDetailsDTO> {
    const task = await this.taskRepository.findById(taskId);
    if (!task) {
      throw new NotFoundError('Task not found');
    }
    await this.projectService.ensureAccess(task.projectId, user);

    const details = await this.taskRepository.findDetailsOptimized(taskId);
    if (!details) {
      throw new NotFoundError('Task not found');
    }
    return details;
  }

  public async getTaskActivities(
    taskId: string,
    user: AuthenticatedUser
  ): Promise<TaskActivityDTO[]> {
    const task = await this.taskRepository.findById(taskId);
    if (!task) {
      throw new NotFoundError('Task not found');
    }
    await this.projectService.ensureAccess(task.projectId, user);

    return this.activityRepository.findByTaskId(taskId, 100);
  }

  public async updateTask(
    taskId: string,
    input: UpdateTaskDTO,
    user: AuthenticatedUser
  ): Promise<TaskDetailsDTO> {
    const existing = await this.taskRepository.findById(taskId);
    if (!existing) {
      throw new NotFoundError('Task not found');
    }

    await this.projectService.ensureAccess(existing.projectId, user);

    const project = await this.projectRepository.findById(existing.projectId);
    if (!project) {
      throw new NotFoundError('Project not found');
    }

    const nextDueDate = parseDueDate(input.dueDate);

    // Validate assignee membership if assigneeId is changing to a non-null user
    let targetAssignee: {
      id: string;
      name: string;
      email: string;
      emailNotificationsEnabled: boolean;
    } | null = null;

    if (input.assigneeId !== undefined && input.assigneeId !== null) {
      const isMember = await this.projectRepository.isMember(existing.projectId, input.assigneeId);
      if (!isMember) {
        throw new DomainRuleError('Cannot assign task to a user who is not a member of this project');
      }
      const userEntity = await this.userRepository.findById(input.assigneeId);
      if (!userEntity) {
        throw new NotFoundError('Assignee user not found');
      }
      targetAssignee = {
        id: userEntity.id,
        name: userEntity.name,
        email: userEntity.email.value,
        emailNotificationsEnabled: userEntity.profile?.emailNotificationsEnabled ?? true,
      };
    }

    const activities: CreateActivityInput[] = [];
    const eventsToPublish: DomainEvent[] = [];

    if (input.status !== undefined && input.status !== existing.status) {
      activities.push({
        taskId,
        performedBy: user.id,
        action: 'STATUS_CHANGED',
        previousValue: { status: existing.status },
        newValue: { status: input.status },
        description: `Status changed from ${existing.status} to ${input.status}`,
      });
    }

    if (input.priority !== undefined && input.priority !== existing.priority) {
      activities.push({
        taskId,
        performedBy: user.id,
        action: 'PRIORITY_CHANGED',
        previousValue: { priority: existing.priority },
        newValue: { priority: input.priority },
        description: `Priority changed from ${existing.priority} to ${input.priority}`,
      });
    }

    const assigneeChanged =
      input.assigneeId !== undefined && input.assigneeId !== existing.assigneeId;

    if (assigneeChanged) {
      if (input.assigneeId === null) {
        activities.push({
          taskId,
          performedBy: user.id,
          action: 'UNASSIGNED',
          previousValue: { assigneeId: existing.assigneeId },
          newValue: { assigneeId: null },
          description: 'Task unassigned',
        });
      } else if (targetAssignee) {
        activities.push({
          taskId,
          performedBy: user.id,
          action: 'ASSIGNED',
          previousValue: { assigneeId: existing.assigneeId },
          newValue: { assigneeId: targetAssignee.id, assigneeName: targetAssignee.name },
          description: `Assigned to ${targetAssignee.name}`,
        });
      }
    }

    const prevDetails: Record<string, unknown> = {};
    const newDetails: Record<string, unknown> = {};

    if (input.title !== undefined && input.title.trim() !== existing.title) {
      prevDetails.title = existing.title;
      newDetails.title = input.title.trim();
    }
    if (input.description !== undefined && input.description !== existing.description) {
      prevDetails.description = existing.description;
      newDetails.description = input.description;
    }
    if (
      nextDueDate !== undefined &&
      (nextDueDate?.toISOString() ?? null) !== (existing.dueDate?.toISOString() ?? null)
    ) {
      prevDetails.dueDate = existing.dueDate?.toISOString() ?? null;
      newDetails.dueDate = nextDueDate?.toISOString() ?? null;
    }

    if (Object.keys(newDetails).length > 0) {
      activities.push({
        taskId,
        performedBy: user.id,
        action: 'DETAILS_UPDATED',
        previousValue: prevDetails,
        newValue: newDetails,
        description: `Updated task fields: ${Object.keys(newDetails).join(', ')}`,
      });
    }

    const updatedTask = await this.transactionManager.runInTransaction(async (transaction) => {
      const updated = await this.taskRepository.update(
        taskId,
        {
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.status !== undefined ? { status: input.status } : {}),
          ...(input.priority !== undefined ? { priority: input.priority } : {}),
          ...(input.assigneeId !== undefined ? { assigneeId: input.assigneeId } : {}),
          ...(nextDueDate !== undefined ? { dueDate: nextDueDate } : {}),
        },
        transaction
      );

      if (activities.length > 0) {
        await this.activityRepository.recordMany(activities, transaction);
      }
      return updated;
    });

    // Publish domain events ONLY AFTER DB commit
    if (assigneeChanged && targetAssignee) {
      eventsToPublish.push({
        eventId: crypto.randomUUID(),
        eventType: 'task.assigned',
        occurredAt: new Date().toISOString(),
        version: 1,
        payload: {
          taskId: updatedTask.id,
          projectId: project.id,
          projectName: project.name,
          title: updatedTask.title,
          assigneeId: targetAssignee.id,
          assigneeEmail: targetAssignee.email,
          assigneeName: targetAssignee.name,
          assignedBy: user.id,
          assignedByName: user.name,
          dueDate: updatedTask.dueDate ? updatedTask.dueDate.toISOString() : null,
          emailNotificationsEnabled: targetAssignee.emailNotificationsEnabled,
        },
      });
    }

    if (input.status !== undefined && input.status !== existing.status) {
      const notifyUser =
        updatedTask.assigneeId && !assigneeChanged
          ? await this.userRepository.findById(updatedTask.assigneeId)
          : null;

      eventsToPublish.push({
        eventId: crypto.randomUUID(),
        eventType: 'task.status_changed',
        occurredAt: new Date().toISOString(),
        version: 1,
        payload: {
          taskId: updatedTask.id,
          projectId: project.id,
          projectName: project.name,
          title: updatedTask.title,
          previousStatus: existing.status,
          newStatus: input.status,
          changedBy: user.id,
          changedByName: user.name,
          assigneeId: notifyUser?.id ?? targetAssignee?.id ?? null,
          assigneeEmail: notifyUser?.email.value ?? targetAssignee?.email ?? null,
          assigneeName: notifyUser?.name ?? targetAssignee?.name ?? null,
          emailNotificationsEnabled:
            notifyUser?.profile?.emailNotificationsEnabled ??
            targetAssignee?.emailNotificationsEnabled ??
            false,
        },
      });
    }

    for (const event of eventsToPublish) {
      void this.eventPublisher.publish(event);
    }

    const details = await this.taskRepository.findDetailsOptimized(taskId);
    if (!details) {
      throw new NotFoundError('Task not found');
    }
    return details;
  }

  public async deleteTask(taskId: string, user: AuthenticatedUser): Promise<void> {
    const task = await this.taskRepository.findById(taskId);
    if (!task) {
      throw new NotFoundError('Task not found');
    }
    await this.projectService.ensureAccess(task.projectId, user);

    await this.transactionManager.runInTransaction((transaction) =>
      this.taskRepository.delete(taskId, transaction)
    );
  }
}
