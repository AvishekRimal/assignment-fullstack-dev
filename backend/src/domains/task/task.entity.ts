import {
  TaskPriorityValue,
  TaskStatusValue,
} from '../../infrastructure/database/models';
import { TaskActivityDTO } from '../activity/activity.entity';

export interface TaskUserRefDTO {
  id: string;
  name: string;
  email: string;
}

export interface TaskProjectRefDTO {
  id: string;
  name: string;
  status: string;
  createdBy: string;
}

export interface TaskDTO {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  status: TaskStatusValue;
  priority: TaskPriorityValue;
  assigneeId: string | null;
  createdBy: string;
  dueDate: Date | null;
  project: TaskProjectRefDTO | null;
  assignee: TaskUserRefDTO | null;
  creator: TaskUserRefDTO | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface TaskDetailsDTO extends TaskDTO {
  activities: TaskActivityDTO[];
}

export interface TaskStatsDTO {
  total: number;
  byStatus: {
    TODO: number;
    IN_PROGRESS: number;
    COMPLETED: number;
  };
  byPriority: {
    LOW: number;
    MEDIUM: number;
    HIGH: number;
  };
  overdue: number;
}

export class TaskEntity {
  constructor(
    public readonly id: string,
    public readonly projectId: string,
    public readonly title: string,
    public readonly description: string | null,
    public readonly status: TaskStatusValue,
    public readonly priority: TaskPriorityValue,
    public readonly assigneeId: string | null,
    public readonly createdBy: string,
    public readonly dueDate: Date | null,
    public readonly createdAt: Date,
    public readonly updatedAt: Date
  ) {}

  public isOverdue(now: Date = new Date()): boolean {
    if (!this.dueDate || this.status === 'COMPLETED') return false;
    return this.dueDate.getTime() < now.getTime();
  }
}
