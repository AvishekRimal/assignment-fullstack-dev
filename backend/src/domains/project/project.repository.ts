import { fn, col, literal, Op, Transaction, WhereOptions } from 'sequelize';
import {
  ProjectMemberModel,
  ProjectModel,
  ProjectStatusValue,
  TaskModel,
  UserModel,
} from '../../infrastructure/database/models';
import { PaginatedResult } from '../../shared/types/api';
import { escapeLikePattern } from '../../shared/utils/sql';
import {
  ProjectDetailsDTO,
  ProjectEntity,
  ProjectListItemDTO,
  ProjectMemberDTO,
  ProjectTaskSummaryDTO,
} from './project.entity';

export interface ListProjectsOptions {
  userId: string;
  isAdmin: boolean;
  page: number;
  limit: number;
  search?: string;
  status?: ProjectStatusValue;
  sortBy: 'name' | 'status' | 'createdAt' | 'updatedAt';
  sortOrder: 'ASC' | 'DESC';
}

export interface CreateProjectInput {
  name: string;
  description?: string | null;
  status?: ProjectStatusValue;
  createdBy: string;
}

export interface UpdateProjectInput {
  name?: string;
  description?: string | null;
  status?: ProjectStatusValue;
}

export interface IProjectRepository {
  findById(id: string): Promise<ProjectEntity | null>;
  findDetailsById(id: string): Promise<ProjectDetailsDTO | null>;
  listProjects(options: ListProjectsOptions): Promise<PaginatedResult<ProjectListItemDTO>>;
  create(input: CreateProjectInput, transaction?: Transaction): Promise<ProjectEntity>;
  update(
    id: string,
    input: UpdateProjectInput,
    transaction?: Transaction
  ): Promise<ProjectEntity>;
  delete(id: string, transaction?: Transaction): Promise<void>;
  isMember(projectId: string, userId: string): Promise<boolean>;
  addMembers(
    projectId: string,
    userIds: string[],
    transaction?: Transaction
  ): Promise<ProjectMemberDTO[]>;
  removeMember(projectId: string, userId: string, transaction?: Transaction): Promise<boolean>;
  getProjectIdsForUser(userId: string): Promise<string[]>;
  countForUser(userId: string, isAdmin: boolean): Promise<number>;
}

const SORT_COLUMN_MAP: Record<ListProjectsOptions['sortBy'], string> = {
  name: 'name',
  status: 'status',
  createdAt: 'created_at',
  updatedAt: 'updated_at',
};

export class SequelizeProjectRepository implements IProjectRepository {
  public async findById(id: string): Promise<ProjectEntity | null> {
    const model = await ProjectModel.findByPk(id, {
      attributes: ['id', 'name', 'description', 'status', 'createdBy', 'createdAt', 'updatedAt'],
    });
    if (!model) return null;
    return new ProjectEntity(
      model.id,
      model.name,
      model.description ?? null,
      model.status,
      model.createdBy,
      model.createdAt,
      model.updatedAt
    );
  }

  public async findDetailsById(id: string): Promise<ProjectDetailsDTO | null> {
    const model = await ProjectModel.findByPk(id, {
      attributes: ['id', 'name', 'description', 'status', 'createdBy', 'createdAt', 'updatedAt'],
      include: [
        {
          model: UserModel,
          as: 'creator',
          attributes: ['id', 'name', 'email'],
        },
        {
          model: ProjectMemberModel,
          as: 'memberships',
          attributes: ['id', 'userId', 'projectRole', 'joinedAt'],
          include: [
            {
              model: UserModel,
              as: 'user',
              attributes: ['id', 'name', 'email', 'role'],
            },
          ],
        },
      ],
    });

    if (!model) return null;

    const statusRows = (await TaskModel.findAll({
      where: { projectId: id },
      attributes: ['status', [fn('COUNT', col('id')), 'count']],
      group: ['status'],
      raw: true,
    })) as unknown as Array<{ status: string; count: string }>;

    const taskSummary: ProjectTaskSummaryDTO = {
      total: 0,
      todo: 0,
      inProgress: 0,
      completed: 0,
    };

    for (const row of statusRows) {
      const cnt = Number(row.count);
      taskSummary.total += cnt;
      if (row.status === 'TODO') taskSummary.todo = cnt;
      if (row.status === 'IN_PROGRESS') taskSummary.inProgress = cnt;
      if (row.status === 'COMPLETED') taskSummary.completed = cnt;
    }

    const members: ProjectMemberDTO[] = (model.memberships ?? [])
      .filter((m) => Boolean(m.user))
      .map((m) => ({
        id: m.id,
        userId: m.userId,
        name: m.user!.name,
        email: m.user!.email,
        role: m.user!.role,
        projectRole: m.projectRole,
        joinedAt: m.joinedAt,
      }))
      .sort((a, b) => {
        if (a.projectRole !== b.projectRole) return a.projectRole === 'OWNER' ? -1 : 1;
        return a.name.localeCompare(b.name);
      });

    return {
      id: model.id,
      name: model.name,
      description: model.description ?? null,
      status: model.status,
      createdBy: model.createdBy,
      creator: model.creator
        ? { id: model.creator.id, name: model.creator.name, email: model.creator.email }
        : null,
      members,
      taskSummary,
      createdAt: model.createdAt,
      updatedAt: model.updatedAt,
    };
  }

  public async listProjects(
    options: ListProjectsOptions
  ): Promise<PaginatedResult<ProjectListItemDTO>> {
    const where: WhereOptions = {};

    if (options.status) {
      Object.assign(where, { status: options.status });
    }

    if (options.search) {
      const pattern = `%${escapeLikePattern(options.search.trim())}%`;
      Object.assign(where, {
        [Op.or]: [
          { name: { [Op.iLike]: pattern } },
          { description: { [Op.iLike]: pattern } },
        ],
      });
    }

    if (!options.isAdmin) {
      const memberProjectIds = await this.getProjectIdsForUser(options.userId);
      if (memberProjectIds.length === 0) {
        return {
          items: [],
          totalItems: 0,
          page: options.page,
          limit: options.limit,
        };
      }
      Object.assign(where, { id: { [Op.in]: memberProjectIds } });
    }

    const orderCol = SORT_COLUMN_MAP[options.sortBy];

    const { rows, count } = await ProjectModel.findAndCountAll({
      where,
      attributes: [
        'id',
        'name',
        'description',
        'status',
        'createdBy',
        'createdAt',
        'updatedAt',
        [
          literal(
            '(SELECT COUNT(*)::int FROM project_members pm WHERE pm.project_id = "Project"."id")'
          ),
          'memberCount',
        ],
        [
          literal('(SELECT COUNT(*)::int FROM tasks t WHERE t.project_id = "Project"."id")'),
          'taskCount',
        ],
      ],
      include: [
        {
          model: UserModel,
          as: 'creator',
          attributes: ['id', 'name', 'email'],
        },
      ],
      order: [[literal(`"Project"."${orderCol}"`), options.sortOrder]],
      limit: options.limit,
      offset: (options.page - 1) * options.limit,
      distinct: true,
    });

    const items: ProjectListItemDTO[] = rows.map((row) => {
      const plain = row.get({ plain: true }) as unknown as ProjectListItemDTO & {
        memberCount: number | string;
        taskCount: number | string;
      };
      return {
        id: row.id,
        name: row.name,
        description: row.description ?? null,
        status: row.status,
        createdBy: row.createdBy,
        creator: row.creator
          ? { id: row.creator.id, name: row.creator.name, email: row.creator.email }
          : null,
        memberCount: Number(plain.memberCount ?? 0),
        taskCount: Number(plain.taskCount ?? 0),
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      };
    });

    return {
      items,
      totalItems: count,
      page: options.page,
      limit: options.limit,
    };
  }

  public async create(
    input: CreateProjectInput,
    transaction?: Transaction
  ): Promise<ProjectEntity> {
    const created = await ProjectModel.create(
      {
        name: input.name.trim(),
        description: input.description ?? null,
        status: input.status ?? 'ACTIVE',
        createdBy: input.createdBy,
      },
      { transaction }
    );

    // Creator automatically becomes OWNER member of the project
    await ProjectMemberModel.create(
      {
        projectId: created.id,
        userId: input.createdBy,
        projectRole: 'OWNER',
        joinedAt: new Date(),
      },
      { transaction }
    );

    return new ProjectEntity(
      created.id,
      created.name,
      created.description ?? null,
      created.status,
      created.createdBy,
      created.createdAt,
      created.updatedAt
    );
  }

  public async update(
    id: string,
    input: UpdateProjectInput,
    transaction?: Transaction
  ): Promise<ProjectEntity> {
    const model = await ProjectModel.findByPk(id, { transaction });
    if (!model) {
      throw new Error('Project not found during update');
    }

    await model.update(
      {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
      { transaction }
    );

    return new ProjectEntity(
      model.id,
      model.name,
      model.description ?? null,
      model.status,
      model.createdBy,
      model.createdAt,
      model.updatedAt
    );
  }

  public async delete(id: string, transaction?: Transaction): Promise<void> {
    await ProjectModel.destroy({ where: { id }, transaction });
  }

  public async isMember(projectId: string, userId: string): Promise<boolean> {
    const record = await ProjectMemberModel.findOne({
      where: { projectId, userId },
      attributes: ['id'],
    });
    return record !== null;
  }

  public async addMembers(
    projectId: string,
    userIds: string[],
    transaction?: Transaction
  ): Promise<ProjectMemberDTO[]> {
    const existing = await ProjectMemberModel.findAll({
      where: { projectId, userId: { [Op.in]: userIds } },
      attributes: ['userId'],
      transaction,
    });
    const existingSet = new Set(existing.map((e) => e.userId));
    const toCreate = userIds.filter((uid) => !existingSet.has(uid));

    if (toCreate.length > 0) {
      await ProjectMemberModel.bulkCreate(
        toCreate.map((userId) => ({
          projectId,
          userId,
          projectRole: 'MEMBER' as const,
          joinedAt: new Date(),
        })),
        { transaction }
      );
    }

    const memberships = await ProjectMemberModel.findAll({
      where: { projectId },
      attributes: ['id', 'userId', 'projectRole', 'joinedAt'],
      include: [
        {
          model: UserModel,
          as: 'user',
          attributes: ['id', 'name', 'email', 'role'],
        },
      ],
      transaction,
    });

    return memberships
      .filter((m) => Boolean(m.user))
      .map((m) => ({
        id: m.id,
        userId: m.userId,
        name: m.user!.name,
        email: m.user!.email,
        role: m.user!.role,
        projectRole: m.projectRole,
        joinedAt: m.joinedAt,
      }));
  }

  public async removeMember(
    projectId: string,
    userId: string,
    transaction?: Transaction
  ): Promise<boolean> {
    const deleted = await ProjectMemberModel.destroy({
      where: { projectId, userId },
      transaction,
    });
    return deleted > 0;
  }

  public async getProjectIdsForUser(userId: string): Promise<string[]> {
    const rows = await ProjectMemberModel.findAll({
      where: { userId },
      attributes: ['projectId'],
      raw: true,
    });
    return rows.map((r) => r.projectId);
  }

  public async countForUser(userId: string, isAdmin: boolean): Promise<number> {
    if (isAdmin) {
      return ProjectModel.count();
    }
    return ProjectMemberModel.count({ where: { userId } });
  }
}
