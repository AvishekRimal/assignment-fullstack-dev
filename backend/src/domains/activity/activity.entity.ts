import { ActivityActionValue } from '../../infrastructure/database/models';

export interface ActivityActorDTO {
  id: string;
  name: string;
  email: string;
}

export interface TaskActivityDTO {
  id: string;
  taskId: string;
  performedBy: string;
  actor: ActivityActorDTO | null;
  action: ActivityActionValue;
  previousValue: Record<string, unknown> | null;
  newValue: Record<string, unknown> | null;
  description: string;
  createdAt: Date;
}

export interface CreateActivityInput {
  taskId: string;
  performedBy: string;
  action: ActivityActionValue;
  previousValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
  description: string;
}
