import { z } from 'zod';

export const taskIdParamSchema = z.object({
  id: z.string().uuid('Task ID must be a valid UUID'),
});

export const projectTasksParamSchema = z.object({
  projectId: z.string().uuid('Project ID must be a valid UUID'),
});

export const createTaskSchema = z.object({
  title: z.string().trim().min(2, 'Task title must be at least 2 characters').max(200),
  description: z.string().trim().max(4000).nullable().optional(),
  status: z.enum(['TODO', 'IN_PROGRESS', 'COMPLETED']).default('TODO'),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).default('MEDIUM'),
  assigneeId: z.string().uuid('assigneeId must be a valid UUID').nullable().optional(),
  dueDate: z
    .string()
    .datetime({ offset: true, message: 'dueDate must be a valid ISO-8601 date string' })
    .or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'dueDate must be ISO-8601 or YYYY-MM-DD'))
    .nullable()
    .optional(),
});

export const createTaskStandaloneSchema = createTaskSchema.extend({
  projectId: z.string().uuid('projectId must be a valid UUID'),
});

export const updateTaskSchema = z.object({
  title: z.string().trim().min(2).max(200).optional(),
  description: z.string().trim().max(4000).nullable().optional(),
  status: z.enum(['TODO', 'IN_PROGRESS', 'COMPLETED']).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
  assigneeId: z.string().uuid('assigneeId must be a valid UUID').nullable().optional(),
  dueDate: z
    .string()
    .datetime({ offset: true, message: 'dueDate must be a valid ISO-8601 date string' })
    .or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'dueDate must be ISO-8601 or YYYY-MM-DD'))
    .nullable()
    .optional(),
});

export const listTasksQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  projectId: z.string().uuid('projectId must be a valid UUID').optional(),
  status: z.enum(['TODO', 'IN_PROGRESS', 'COMPLETED']).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
  assigneeId: z.string().uuid('assigneeId must be a valid UUID').optional(),
  search: z.string().trim().max(120).optional(),
  sortBy: z
    .enum(['title', 'status', 'priority', 'dueDate', 'createdAt', 'updatedAt'])
    .default('updatedAt'),
  sortOrder: z
    .enum(['ASC', 'DESC', 'asc', 'desc'])
    .default('DESC')
    .transform((v) => v.toUpperCase() as 'ASC' | 'DESC'),
});

export type CreateTaskDTO = z.infer<typeof createTaskSchema>;
export type CreateTaskStandaloneDTO = z.infer<typeof createTaskStandaloneSchema>;
export type UpdateTaskDTO = z.infer<typeof updateTaskSchema>;
export type ListTasksQueryDTO = z.infer<typeof listTasksQuerySchema>;
