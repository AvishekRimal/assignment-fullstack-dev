import { Request, Response } from 'express';
import { UnauthorizedError } from '../../shared/errors/AppError';
import { buildPaginationMeta, sendSuccess } from '../../shared/utils/http';
import { DueDateReminderScheduler } from '../../infrastructure/messaging/scheduler';
import { TaskService } from './task.service';
import {
  CreateTaskDTO,
  CreateTaskStandaloneDTO,
  ListTasksQueryDTO,
  UpdateTaskDTO,
} from './task.schemas';

export class TaskController {
  constructor(
    private readonly taskService: TaskService,
    private readonly dueReminderScheduler: DueDateReminderScheduler
  ) {}

  public createUnderProject = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new UnauthorizedError();
    const task = await this.taskService.createTask(
      String(req.params.projectId),
      req.body as CreateTaskDTO,
      req.user
    );
    sendSuccess(res, task, 'Task created successfully', 201);
  };

  public createStandalone = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new UnauthorizedError();
    const { projectId, ...rest } = req.body as CreateTaskStandaloneDTO;
    const task = await this.taskService.createTask(projectId, rest, req.user);
    sendSuccess(res, task, 'Task created successfully', 201);
  };

  public listAll = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new UnauthorizedError();
    const query = req.query as unknown as ListTasksQueryDTO;
    const result = await this.taskService.listTasks(query, req.user);
    sendSuccess(
      res,
      result.items,
      'Tasks retrieved successfully',
      200,
      buildPaginationMeta(result.totalItems, result.page, result.limit)
    );
  };

  public listByProject = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new UnauthorizedError();
    const query = req.query as unknown as ListTasksQueryDTO;
    const result = await this.taskService.listTasks(
      { ...query, projectId: String(req.params.projectId) },
      req.user
    );
    sendSuccess(
      res,
      result.items,
      'Project tasks retrieved successfully',
      200,
      buildPaginationMeta(result.totalItems, result.page, result.limit)
    );
  };

  public getDetails = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new UnauthorizedError();
    const details = await this.taskService.getTaskDetails(String(req.params.id), req.user);
    sendSuccess(res, details, 'Task details retrieved successfully');
  };

  public getActivities = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new UnauthorizedError();
    const activities = await this.taskService.getTaskActivities(String(req.params.id), req.user);
    sendSuccess(res, activities, 'Task activities retrieved successfully');
  };

  public update = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new UnauthorizedError();
    const updated = await this.taskService.updateTask(
      String(req.params.id),
      req.body as UpdateTaskDTO,
      req.user
    );
    sendSuccess(res, updated, 'Task updated successfully');
  };

  public remove = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new UnauthorizedError();
    await this.taskService.deleteTask(String(req.params.id), req.user);
    sendSuccess(res, { id: req.params.id }, 'Task deleted successfully');
  };

  public triggerDueReminders = async (_req: Request, res: Response): Promise<void> => {
    const result = await this.dueReminderScheduler.scanAndEmitReminders();
    sendSuccess(res, result, 'Due-date reminder scan executed');
  };
}
