import { z } from 'zod';

export const projectIdParamSchema = z.object({
  id: z.string().uuid('Project ID must be a valid UUID'),
});

export const projectMemberParamSchema = z.object({
  id: z.string().uuid('Project ID must be a valid UUID'),
  userId: z.string().uuid('User ID must be a valid UUID'),
});

export const createProjectSchema = z.object({
  name: z.string().trim().min(2, 'Project name must be at least 2 characters').max(160),
  description: z.string().trim().max(2000).nullable().optional(),
  status: z.enum(['ACTIVE', 'ARCHIVED', 'COMPLETED']).optional(),
  memberIds: z.array(z.string().uuid('Each memberId must be a valid UUID')).optional(),
});

export const updateProjectSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  status: z.enum(['ACTIVE', 'ARCHIVED', 'COMPLETED']).optional(),
});

export const addProjectMembersSchema = z.object({
  userIds: z.array(z.string().uuid('Each userId must be a valid UUID')).min(1, 'Provide at least one user ID'),
});

export const listProjectsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().trim().max(120).optional(),
  status: z.enum(['ACTIVE', 'ARCHIVED', 'COMPLETED']).optional(),
  sortBy: z.enum(['name', 'status', 'createdAt', 'updatedAt']).default('createdAt'),
  sortOrder: z
    .enum(['ASC', 'DESC', 'asc', 'desc'])
    .default('DESC')
    .transform((v) => v.toUpperCase() as 'ASC' | 'DESC'),
});

export type CreateProjectDTO = z.infer<typeof createProjectSchema>;
export type UpdateProjectDTO = z.infer<typeof updateProjectSchema>;
export type AddProjectMembersDTO = z.infer<typeof addProjectMembersSchema>;
export type ListProjectsQueryDTO = z.infer<typeof listProjectsQuerySchema>;
