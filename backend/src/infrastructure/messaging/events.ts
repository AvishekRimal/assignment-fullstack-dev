export type TaskFlowEventType =
  | 'task.created'
  | 'task.assigned'
  | 'task.status_changed'
  | 'task.due_soon'
  | 'task.overdue';

export interface BaseDomainEvent<TType extends TaskFlowEventType, TPayload> {
  eventId: string;
  eventType: TType;
  occurredAt: string;
  version: 1;
  payload: TPayload;
}

export interface TaskCreatedPayload {
  taskId: string;
  projectId: string;
  projectName: string;
  title: string;
  createdBy: string;
  createdByName: string;
  assigneeId: string | null;
  dueDate: string | null;
}

export interface TaskAssignedPayload {
  taskId: string;
  projectId: string;
  projectName: string;
  title: string;
  assigneeId: string;
  assigneeEmail: string;
  assigneeName: string;
  assignedBy: string;
  assignedByName: string;
  dueDate: string | null;
  emailNotificationsEnabled: boolean;
}

export interface TaskStatusChangedPayload {
  taskId: string;
  projectId: string;
  projectName: string;
  title: string;
  previousStatus: string;
  newStatus: string;
  changedBy: string;
  changedByName: string;
  assigneeId: string | null;
  assigneeEmail: string | null;
  assigneeName: string | null;
  emailNotificationsEnabled: boolean;
}

export interface TaskDueReminderPayload {
  taskId: string;
  projectId: string;
  projectName: string;
  title: string;
  status: string;
  priority: string;
  assigneeId: string;
  assigneeEmail: string;
  assigneeName: string;
  dueDate: string;
  isOverdue: boolean;
  emailNotificationsEnabled: boolean;
}

export type TaskCreatedEvent = BaseDomainEvent<'task.created', TaskCreatedPayload>;
export type TaskAssignedEvent = BaseDomainEvent<'task.assigned', TaskAssignedPayload>;
export type TaskStatusChangedEvent = BaseDomainEvent<'task.status_changed', TaskStatusChangedPayload>;
export type TaskDueSoonEvent = BaseDomainEvent<'task.due_soon', TaskDueReminderPayload>;
export type TaskOverdueEvent = BaseDomainEvent<'task.overdue', TaskDueReminderPayload>;

export type DomainEvent =
  | TaskCreatedEvent
  | TaskAssignedEvent
  | TaskStatusChangedEvent
  | TaskDueSoonEvent
  | TaskOverdueEvent;

export interface EventPublisher {
  publish(event: DomainEvent): Promise<boolean>;
}
