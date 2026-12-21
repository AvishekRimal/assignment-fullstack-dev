import { Transaction } from 'sequelize';
import { TaskActivityModel, UserModel } from '../../infrastructure/database/models';
import { CreateActivityInput, TaskActivityDTO } from './activity.entity';

export interface IActivityRepository {
  record(input: CreateActivityInput, transaction?: Transaction): Promise<TaskActivityDTO>;
  recordMany(inputs: CreateActivityInput[], transaction?: Transaction): Promise<TaskActivityDTO[]>;
  findByTaskId(taskId: string, limit?: number): Promise<TaskActivityDTO[]>;
}

function mapActivity(model: TaskActivityModel): TaskActivityDTO {
  return {
    id: model.id,
    taskId: model.taskId,
    performedBy: model.performedBy,
    actor: model.actor
      ? {
          id: model.actor.id,
          name: model.actor.name,
          email: model.actor.email,
        }
      : null,
    action: model.action,
    previousValue: model.previousValue ?? null,
    newValue: model.newValue ?? null,
    description: model.description,
    createdAt: model.createdAt,
  };
}

export class SequelizeActivityRepository implements IActivityRepository {
  public async record(
    input: CreateActivityInput,
    transaction?: Transaction
  ): Promise<TaskActivityDTO> {
    const created = await TaskActivityModel.create(
      {
        taskId: input.taskId,
        performedBy: input.performedBy,
        action: input.action,
        previousValue: input.previousValue ?? null,
        newValue: input.newValue ?? null,
        description: input.description,
        createdAt: new Date(),
      },
      { transaction }
    );
    return mapActivity(created);
  }

  public async recordMany(
    inputs: CreateActivityInput[],
    transaction?: Transaction
  ): Promise<TaskActivityDTO[]> {
    if (inputs.length === 0) return [];
    const now = new Date();
    const created = await TaskActivityModel.bulkCreate(
      inputs.map((input, idx) => ({
        taskId: input.taskId,
        performedBy: input.performedBy,
        action: input.action,
        previousValue: input.previousValue ?? null,
        newValue: input.newValue ?? null,
        description: input.description,
        createdAt: new Date(now.getTime() + idx),
      })),
      { transaction }
    );
    return created.map(mapActivity);
  }

  public async findByTaskId(taskId: string, limit = 100): Promise<TaskActivityDTO[]> {
    const rows = await TaskActivityModel.findAll({
      where: { taskId },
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
      include: [
        {
          model: UserModel,
          as: 'actor',
          attributes: ['id', 'name', 'email'],
        },
      ],
      order: [['createdAt', 'DESC']],
      limit,
    });
    return rows.map(mapActivity);
  }
}
