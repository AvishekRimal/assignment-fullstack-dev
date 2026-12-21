export type UserRole = 'ADMIN' | 'MEMBER';
export type ProjectStatus = 'ACTIVE' | 'ARCHIVED' | 'COMPLETED';
export type ProjectRole = 'OWNER' | 'MEMBER';
export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'COMPLETED';
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH';
export type ActivityAction =
  | 'CREATED'
  | 'ASSIGNED'
  | 'UNASSIGNED'
  | 'STATUS_CHANGED'
  | 'PRIORITY_CHANGED'
  | 'DETAILS_UPDATED';
export type NotificationType =
  | 'TASK_ASSIGNED'
  | 'TASK_DUE_SOON'
  | 'TASK_OVERDUE'
  | 'TASK_STATUS_CHANGED';

export interface PaginationMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface ApiSuccessResponse<T> {
  success: true;
  message: string;
  data: T;
  meta?: PaginationMeta;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: Array<{ field?: string; message: string }>;
  };
}

export interface UserProfile {
  jobTitle: string | null;
  bio: string | null;
  avatarUrl: string | null;
  emailNotificationsEnabled: boolean;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  profile: UserProfile | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserSummary {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface AuthResponse {
  accessToken: string;
  user: User;
}

export interface ProjectMember {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  projectRole: ProjectRole;
  joinedAt: string;
}

export interface ProjectTaskSummary {
  total: number;
  todo: number;
  inProgress: number;
  completed: number;
}

export interface ProjectListItem {
  id: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  createdBy: string;
  creator: { id: string; name: string; email: string } | null;
  memberCount: number;
  taskCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectDetails {
  id: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  createdBy: string;
  creator: { id: string; name: string; email: string } | null;
  members: ProjectMember[];
  taskSummary: ProjectTaskSummary;
  createdAt: string;
  updatedAt: string;
}

export interface TaskUserRef {
  id: string;
  name: string;
  email: string;
}

export interface TaskProjectRef {
  id: string;
  name: string;
  status: string;
  createdBy: string;
}

export interface TaskActivity {
  id: string;
  taskId: string;
  performedBy: string;
  actor: TaskUserRef | null;
  action: ActivityAction;
  previousValue: Record<string, unknown> | null;
  newValue: Record<string, unknown> | null;
  description: string;
  createdAt: string;
}

export interface Task {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId: string | null;
  createdBy: string;
  dueDate: string | null;
  project: TaskProjectRef | null;
  assignee: TaskUserRef | null;
  creator: TaskUserRef | null;
  createdAt: string;
  updatedAt: string;
}

export interface TaskDetails extends Task {
  activities: TaskActivity[];
}

export interface TaskStats {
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

export interface DashboardData {
  projectCount: number;
  taskStats: TaskStats;
  unreadNotifications: number;
  recentTasks: Task[];
  projects: ProjectListItem[];
}

export interface NotificationItem {
  id: string;
  userId: string;
  taskId: string | null;
  type: NotificationType;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}
