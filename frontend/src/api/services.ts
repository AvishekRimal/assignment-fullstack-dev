import { apiClient } from './client';
import {
  ApiSuccessResponse,
  AuthResponse,
  DashboardData,
  NotificationItem,
  PaginationMeta,
  ProjectDetails,
  ProjectListItem,
  ProjectMember,
  ProjectStatus,
  Task,
  TaskDetails,
  TaskPriority,
  TaskStatus,
  User,
  UserSummary,
} from '@/types';

export const authApi = {
  async login(email: string, password: string): Promise<AuthResponse> {
    const { data } = await apiClient.post<ApiSuccessResponse<AuthResponse>>('/auth/login', {
      email,
      password,
    });
    return data.data;
  },

  async register(name: string, email: string, password: string): Promise<AuthResponse> {
    const { data } = await apiClient.post<ApiSuccessResponse<AuthResponse>>('/auth/register', {
      name,
      email,
      password,
    });
    return data.data;
  },
};

export const userApi = {
  async getMe(): Promise<User> {
    const { data } = await apiClient.get<ApiSuccessResponse<User>>('/users/me');
    return data.data;
  },

  async updateMe(payload: {
    name?: string;
    jobTitle?: string | null;
    bio?: string | null;
    emailNotificationsEnabled?: boolean;
  }): Promise<User> {
    const { data } = await apiClient.patch<ApiSuccessResponse<User>>('/users/me', payload);
    return data.data;
  },

  async listUsers(search?: string): Promise<UserSummary[]> {
    const { data } = await apiClient.get<ApiSuccessResponse<UserSummary[]>>('/users', {
      params: search ? { search } : undefined,
    });
    return data.data;
  },
};

export const dashboardApi = {
  async getOverview(): Promise<DashboardData> {
    const { data } = await apiClient.get<ApiSuccessResponse<DashboardData>>('/dashboard');
    return data.data;
  },
};

export const projectApi = {
  async list(params?: {
    page?: number;
    limit?: number;
    search?: string;
    status?: ProjectStatus | '';
    sortBy?: 'name' | 'status' | 'createdAt' | 'updatedAt';
    sortOrder?: 'ASC' | 'DESC';
  }): Promise<{ items: ProjectListItem[]; meta?: PaginationMeta }> {
    const cleanParams = Object.fromEntries(
      Object.entries(params ?? {}).filter(([, v]) => v !== '' && v !== undefined)
    );
    const { data } = await apiClient.get<ApiSuccessResponse<ProjectListItem[]>>('/projects', {
      params: cleanParams,
    });
    return { items: data.data, meta: data.meta };
  },

  async getById(id: string): Promise<ProjectDetails> {
    const { data } = await apiClient.get<ApiSuccessResponse<ProjectDetails>>(`/projects/${id}`);
    return data.data;
  },

  async create(payload: {
    name: string;
    description?: string | null;
    status?: ProjectStatus;
    memberIds?: string[];
  }): Promise<ProjectDetails> {
    const { data } = await apiClient.post<ApiSuccessResponse<ProjectDetails>>('/projects', payload);
    return data.data;
  },

  async update(
    id: string,
    payload: { name?: string; description?: string | null; status?: ProjectStatus }
  ): Promise<ProjectDetails> {
    const { data } = await apiClient.patch<ApiSuccessResponse<ProjectDetails>>(
      `/projects/${id}`,
      payload
    );
    return data.data;
  },

  async delete(id: string): Promise<void> {
    await apiClient.delete(`/projects/${id}`);
  },

  async addMembers(projectId: string, userIds: string[]): Promise<ProjectMember[]> {
    const { data } = await apiClient.post<ApiSuccessResponse<ProjectMember[]>>(
      `/projects/${projectId}/members`,
      { userIds }
    );
    return data.data;
  },

  async removeMember(projectId: string, userId: string): Promise<void> {
    await apiClient.delete(`/projects/${projectId}/members/${userId}`);
  },
};

export const taskApi = {
  async list(params?: {
    page?: number;
    limit?: number;
    projectId?: string;
    status?: TaskStatus | '';
    priority?: TaskPriority | '';
    assigneeId?: string;
    search?: string;
    sortBy?: 'title' | 'status' | 'priority' | 'dueDate' | 'createdAt' | 'updatedAt';
    sortOrder?: 'ASC' | 'DESC';
  }): Promise<{ items: Task[]; meta?: PaginationMeta }> {
    const cleanParams = Object.fromEntries(
      Object.entries(params ?? {}).filter(([, v]) => v !== '' && v !== undefined)
    );
    const { data } = await apiClient.get<ApiSuccessResponse<Task[]>>('/tasks', {
      params: cleanParams,
    });
    return { items: data.data, meta: data.meta };
  },

  async getDetails(taskId: string): Promise<TaskDetails> {
    const { data } = await apiClient.get<ApiSuccessResponse<TaskDetails>>(
      `/tasks/${taskId}/details`
    );
    return data.data;
  },

  async createUnderProject(
    projectId: string,
    payload: {
      title: string;
      description?: string | null;
      status?: TaskStatus;
      priority?: TaskPriority;
      assigneeId?: string | null;
      dueDate?: string | null;
    }
  ): Promise<TaskDetails> {
    const { data } = await apiClient.post<ApiSuccessResponse<TaskDetails>>(
      `/projects/${projectId}/tasks`,
      payload
    );
    return data.data;
  },

  async update(
    taskId: string,
    payload: {
      title?: string;
      description?: string | null;
      status?: TaskStatus;
      priority?: TaskPriority;
      assigneeId?: string | null;
      dueDate?: string | null;
    }
  ): Promise<TaskDetails> {
    const { data } = await apiClient.patch<ApiSuccessResponse<TaskDetails>>(
      `/tasks/${taskId}`,
      payload
    );
    return data.data;
  },

  async delete(taskId: string): Promise<void> {
    await apiClient.delete(`/tasks/${taskId}`);
  },

  async triggerDueReminders(): Promise<{ scanned: number; emitted: number }> {
    const { data } = await apiClient.post<ApiSuccessResponse<{ scanned: number; emitted: number }>>(
      '/tasks/trigger-due-reminders'
    );
    return data.data;
  },
};

export const notificationApi = {
  async list(params?: {
    page?: number;
    limit?: number;
    unreadOnly?: boolean;
  }): Promise<{ items: NotificationItem[]; unreadCount: number; meta?: PaginationMeta }> {
    const { data } = await apiClient.get<
      ApiSuccessResponse<{ items: NotificationItem[]; unreadCount: number }>
    >('/notifications', { params });
    return { items: data.data.items, unreadCount: data.data.unreadCount, meta: data.meta };
  },

  async markRead(id: string): Promise<void> {
    await apiClient.patch(`/notifications/${id}/read`);
  },

  async markAllRead(): Promise<void> {
    await apiClient.patch('/notifications/read-all');
  },
};
