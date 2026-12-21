import {
  ProjectRoleValue,
  ProjectStatusValue,
  UserRoleValue,
} from '../../infrastructure/database/models';
import { ForbiddenError } from '../../shared/errors/AppError';
import { AuthenticatedUser } from '../../shared/types/api';

export interface ProjectMemberDTO {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: UserRoleValue;
  projectRole: ProjectRoleValue;
  joinedAt: Date;
}

export interface ProjectTaskSummaryDTO {
  total: number;
  todo: number;
  inProgress: number;
  completed: number;
}

export interface ProjectListItemDTO {
  id: string;
  name: string;
  description: string | null;
  status: ProjectStatusValue;
  createdBy: string;
  creator: { id: string; name: string; email: string } | null;
  memberCount: number;
  taskCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProjectDetailsDTO {
  id: string;
  name: string;
  description: string | null;
  status: ProjectStatusValue;
  createdBy: string;
  creator: { id: string; name: string; email: string } | null;
  members: ProjectMemberDTO[];
  taskSummary: ProjectTaskSummaryDTO;
  createdAt: Date;
  updatedAt: Date;
}

export class ProjectEntity {
  constructor(
    public readonly id: string,
    public readonly name: string,
    public readonly description: string | null,
    public readonly status: ProjectStatusValue,
    public readonly createdBy: string,
    public readonly createdAt: Date,
    public readonly updatedAt: Date
  ) {}

  public isOwner(userId: string): boolean {
    return this.createdBy === userId;
  }

  public assertCanManage(user: AuthenticatedUser): void {
    if (user.role === 'ADMIN' || this.isOwner(user.id)) {
      return;
    }
    throw new ForbiddenError('Only the project creator or an Admin can manage this project');
  }
}
