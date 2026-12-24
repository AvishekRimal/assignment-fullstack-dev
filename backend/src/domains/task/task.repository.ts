import { fn, col, literal, Op, Transaction, WhereOptions } from 'sequelize';
import {
  ProjectModel,
  TaskActivityModel,
  TaskModel,
  TaskPriorityValue,
  TaskStatusValue,
  UserModel,
} from '../../infrastructure/database/models';
import { PaginatedResult } from '../../shared/types/api';
import { escapeLikePattern } from '../../shared/utils/sql';
import { TaskDetailsDTO, TaskDTO, TaskEntity, TaskStatsDTO } from './task.entity';

export interface ListTasksOptions {
  allowedProjectIds: string[] | null; // null means global ADMIN (no restriction)
  projectId?: string;
  status?: TaskStatusValue;
  priority?: TaskPriorityValue;
  assigneeId?: string;
  search?: string;
  page: number;
  limit: number;
  sortBy: 'title' | 'status' | 'priority' | 'dueDate' | 'createdAt' | 'updatedAt';
  sortOrder: 'ASC' | 'DESC';
}

export interface CreateTaskData {
  projectId: string;
  title: string;
  description?: string | null;
  status?: TaskStatusValue;
  priority?: TaskPriorityValue;
  assigneeId?: string | null;
  createdBy: string;
  dueDate?: Date | null;
}

export interface UpdateTaskData {
  title?: string;
  description?: string | null;
  status?: TaskStatusValue;
  priority?: TaskPriorityValue;
  assigneeId?: string | null;
  dueDate?: Date | null;
}

export interface FindTaskOptions {
  transaction?: Transaction;
  lock?: boolean;
}

export interface ITaskRepository {
  findById(id: string, options?: FindTaskOptions): Promise<TaskEntity | null>;
  findDetailsOptimized(id: string): Promise<TaskDetailsDTO | null>;
  listTasks(options: ListTasksOptions): Promise<PaginatedResult<TaskDTO>>;
  create(data: CreateTaskData, transaction?: Transaction): Promise<TaskEntity>;
  update(id: string, data: UpdateTaskData, transaction?: Transaction): Promise<TaskEntity>;
  delete(id: string, transaction?: Transaction): Promise<void>;
  unassignByProjectAndUser(
    projectId: string,
    userId: string,
    transaction: Transaction
  ): Promise<Array<{ id: string; title: string }>>;
  getStats(allowedProjectIds: string[] | null): Promise<TaskStatsDTO>;
  getRecentlyUpdated(allowedProjectIds: string[] | null, limit?: number): Promise<TaskDTO[]>;
}

const TASK_SORT_COLUMN: Record<ListTasksOptions['sortBy'], string> = {
  title: 'title',
  status: 'status',
  priority: 'priority',
  dueDate: 'due_date',
  createdAt: 'created_at',
  updatedAt: 'updated_at',
};

function mapTaskDTO(model: TaskModel): TaskDTO {
  return {
    id: model.id,
    projectId: model.projectId,
    title: model.title,
    description: model.description ?? null,
    status: model.status,
    priority: model.priority,
    assigneeId: model.assigneeId ?? null,
    createdBy: model.createdBy,
    dueDate: model.dueDate ?? null,
    project: model.project
      ? {
          id: model.project.id,
          name: model.project.name,
          status: model.project.status,
          createdBy: model.project.createdBy,
        }
      : null,
    assignee: model.assignee
      ? {
          id: model.assignee.id,
          name: model.assignee.name,
          email: model.assignee.email,
        }
      : null,
    creator: model.creator
      ? {
          id: model.creator.id,
          name: model.creator.name,
          email: model.creator.email,
        }
      : null,
    createdAt: model.createdAt,
    updatedAt: model.updatedAt,
  };
}

export class SequelizeTaskRepository implements ITaskRepository {
  public async findById(id: string, options?: FindTaskOptions): Promise<TaskEntity | null> {
    const model = await TaskModel.findByPk(id, {
      attributes: [
        'id',
        'projectId',
        'title',
        'description',
        'status',
        'priority',
        'assigneeId',
        'createdBy',
        'dueDate',
        'createdAt',
        'updatedAt',
      ],
      transaction: options?.transaction,
      lock:
        options?.lock && options.transaction
          ? options.transaction.LOCK.UPDATE
          : undefined,
    });
    if (!model) return null;
    return new TaskEntity(
      model.id,
      model.projectId,
      model.title,
      model.description ?? null,
      model.status,
      model.priority,
      model.assigneeId ?? null,
      model.createdBy,
      model.dueDate ?? null,
      model.createdAt,
      model.updatedAt
    );
  }

  /**
   * Optimized Task Details query:
   *  - Query 1: Fetches the task joined with project, assignee, and creator using explicit
   *    column projections (`attributes`) so no sensitive/unused columns (like passwordHash)
   *    are transferred.
   *  - Query 2 (`separate: true`): Fetches ordered task_activities joined with actor
   *    (id, name, email). Separating the 1-to-N activity history prevents Cartesian product
   *    row explosion and keeps query count constant (2 queries) regardless of activity count.
   */
  public async findDetailsOptimized(id: string): Promise<TaskDetailsDTO | null> {
    const model = await TaskModel.findByPk(id, {
      attributes: [
        'id',
        'projectId',
        'title',
        'description',
        'status',
        'priority',
        'assigneeId',
        'createdBy',
        'dueDate',
        'createdAt',
        'updatedAt',
      ],
      include: [
        {
          model: ProjectModel,
          as: 'project',
          attributes: ['id', 'name', 'status', 'createdBy'],
        },
        {
          model: UserModel,
          as: 'assignee',
          attributes: ['id', 'name', 'email'],
        },
        {
          model: UserModel,
          as: 'creator',
          attributes: ['id', 'name', 'email'],
        },
        {
          model: TaskActivityModel,
          as: 'activities',
          separate: true,
          attributes: [
            'id',
            'taskId',
            'performedBy',
            'action',
            'previousValue',
            'newValue',
            'description',
            'createdAt',
          ],
          order: [['createdAt', 'DESC']],
          limit: 100,
          include: [
            {
              model: UserModel,
              as: 'actor',
              attributes: ['id', 'name', 'email'],
            },
          ],
        },
      ],
    });

    if (!model) return null;

    const base = mapTaskDTO(model);
    return {
      ...base,
      activities: (model.activities ?? []).map((act) => ({
        id: act.id,
        taskId: act.taskId,
        performedBy: act.performedBy,
        actor: act.actor
          ? { id: act.actor.id, name: act.actor.name, email: act.actor.email }
          : null,
        action: act.action,
        previousValue: act.previousValue ?? null,
        newValue: act.newValue ?? null,
        description: act.description,
        createdAt: act.createdAt,
      })),
    };
  }

  public async listTasks(options: ListTasksOptions): Promise<PaginatedResult<TaskDTO>> {
    const where: WhereOptions = {};

    if (options.allowedProjectIds !== null) {
      if (options.allowedProjectIds.length === 0) {
        return {
          items: [],
          totalItems: 0,
          page: options.page,
          limit: options.limit,
        };
      }
      if (options.projectId) {
        if (!options.allowedProjectIds.includes(options.projectId)) {
          return {
            items: [],
            totalItems: 0,
            page: options.page,
            limit: options.limit,
          };
        }
        Object.assign(where, { projectId: options.projectId });
      } else {
        Object.assign(where, { projectId: { [Op.in]: options.allowedProjectIds } });
      }
    } else if (options.projectId) {
      Object.assign(where, { projectId: options.projectId });
    }

    if (options.status) {
      Object.assign(where, { status: options.status });
    }
    if (options.priority) {
      Object.assign(where, { priority: options.priority });
    }
    if (options.assigneeId) {
      Object.assign(where, { assigneeId: options.assigneeId });
    }
    if (options.search) {
      const pattern = `%${escapeLikePattern(options.search.trim())}%`;
      Object.assign(where, {
        [Op.or]: [
          { title: { [Op.iLike]: pattern } },
          { description: { [Op.iLike]: pattern } },
        ],
      });
    }

    const sortColumn = TASK_SORT_COLUMN[options.sortBy];

    const { rows, count } = await TaskModel.findAndCountAll({
      where,
      attributes: [
        'id',
        'projectId',
        'title',
        'description',
        'status',
        'priority',
        'assigneeId',
        'createdBy',
        'dueDate',
        'createdAt',
        'updatedAt',
      ],
      include: [
        {
          model: ProjectModel,
          as: 'project',
          attributes: ['id', 'name', 'status', 'createdBy'],
        },
        {
          model: UserModel,
          as: 'assignee',
          attributes: ['id', 'name', 'email'],
        },
        {
          model: UserModel,
          as: 'creator',
          attributes: ['id', 'name', 'email'],
        },
      ],
      order: [[literal(`"Task"."${sortColumn}"`), options.sortOrder]],
      limit: options.limit,
      offset: (options.page - 1) * options.limit,
      distinct: true,
    });

    return {
      items: rows.map(mapTaskDTO),
      totalItems: count,
      page: options.page,
      limit: options.limit,
    };
  }

  public async create(data: CreateTaskData, transaction?: Transaction): Promise<TaskEntity> {
    const model = await TaskModel.create(
      {
        projectId: data.projectId,
        title: data.title.trim(),
        description: data.description ?? null,
        status: data.status ?? 'TODO',
        priority: data.priority ?? 'MEDIUM',
        assigneeId: data.assigneeId ?? null,
        createdBy: data.createdBy,
        dueDate: data.dueDate ?? null,
      },
      { transaction }
    );

    return new TaskEntity(
      model.id,
      model.projectId,
      model.title,
      model.description ?? null,
      model.status,
      model.priority,
      model.assigneeId ?? null,
      model.createdBy,
      model.dueDate ?? null,
      model.createdAt,
      model.updatedAt
    );
  }

  public async update(
    id: string,
    data: UpdateTaskData,
    transaction?: Transaction
  ): Promise<TaskEntity> {
    const model = await TaskModel.findByPk(id, { transaction });
    if (!model) {
      throw new Error('Task not found during update');
    }

    await model.update(
      {
        ...(data.title !== undefined ? { title: data.title.trim() } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(data.priority !== undefined ? { priority: data.priority } : {}),
        ...(data.assigneeId !== undefined ? { assigneeId: data.assigneeId } : {}),
        ...(data.dueDate !== undefined ? { dueDate: data.dueDate } : {}),
      },
      { transaction }
    );

    return new TaskEntity(
      model.id,
      model.projectId,
      model.title,
      model.description ?? null,
      model.status,
      model.priority,
      model.assigneeId ?? null,
      model.createdBy,
      model.dueDate ?? null,
      model.createdAt,
      model.updatedAt
    );
  }

  public async delete(id: string, transaction?: Transaction): Promise<void> {
    await TaskModel.destroy({ where: { id }, transaction });
  }

  public async unassignByProjectAndUser(
    projectId: string,
    userId: string,
    transaction: Transaction
  ): Promise<Array<{ id: string; title: string }>> {
    const tasks = await TaskModel.findAll({
      where: { projectId, assigneeId: userId },
      attributes: ['id', 'title'],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (tasks.length === 0) return [];

    await TaskModel.update(
      { assigneeId: null },
      {
        where: { id: { [Op.in]: tasks.map((t) => t.id) } },
        transaction,
      }
    );

    return tasks.map((t) => ({ id: t.id, title: t.title }));
  }

  public async getStats(allowedProjectIds: string[] | null): Promise<TaskStatsDTO> {
    const empty: TaskStatsDTO = {
      total: 0,
      byStatus: { TODO: 0, IN_PROGRESS: 0, COMPLETED: 0 },
      byPriority: { LOW: 0, MEDIUM: 0, HIGH: 0 },
      overdue: 0,
    };

    if (allowedProjectIds !== null && allowedProjectIds.length === 0) {
      return empty;
    }

    const baseWhere: WhereOptions =
      allowedProjectIds !== null ? { projectId: { [Op.in]: allowedProjectIds } } : {};

    const [statusRows, priorityRows, overdue] = await Promise.all([
      TaskModel.findAll({
        where: baseWhere,
        attributes: ['status', [fn('COUNT', col('id')), 'count']],
        group: ['status'],
        raw: true,
      }) as unknown as Promise<Array<{ status: TaskStatusValue; count: string }>>,
      TaskModel.findAll({
        where: baseWhere,
        attributes: ['priority', [fn('COUNT', col('id')), 'count']],
        group: ['priority'],
        raw: true,
      }) as unknown as Promise<Array<{ priority: TaskPriorityValue; count: string }>>,
      TaskModel.count({
        where: {
          ...baseWhere,
          status: { [Op.ne]: 'COMPLETED' },
          dueDate: { [Op.lt]: new Date() },
        },
      }),
    ]);

    for (const row of statusRows) {
      const cnt = Number(row.count);
      empty.total += cnt;
      empty.byStatus[row.status] = cnt;
    }

    for (const row of priorityRows) {
      empty.byPriority[row.priority] = Number(row.count);
    }

    empty.overdue = overdue;
    return empty;
  }

  public async getRecentlyUpdated(
    allowedProjectIds: string[] | null,
    limit = 6
  ): Promise<TaskDTO[]> {
    if (allowedProjectIds !== null && allowedProjectIds.length === 0) {
      return [];
    }

    const where: WhereOptions =
      allowedProjectIds !== null ? { projectId: { [Op.in]: allowedProjectIds } } : {};

    const rows = await TaskModel.findAll({
      where,
      attributes: [
        'id',
        'projectId',
        'title',
        'description',
        'status',
        'priority',
        'assigneeId',
        'createdBy',
        'dueDate',
        'createdAt',
        'updatedAt',
      ],
      include: [
        {
          model: ProjectModel,
          as: 'project',
          attributes: ['id', 'name', 'status', 'createdBy'],
        },
        {
          model: UserModel,
          as: 'assignee',
          attributes: ['id', 'name', 'email'],
        },
        {
          model: UserModel,
          as: 'creator',
          attributes: ['id', 'name', 'email'],
        },
      ],
      order: [['updatedAt', 'DESC']],
      limit,
    });

    return rows.map(mapTaskDTO);
  }
}
