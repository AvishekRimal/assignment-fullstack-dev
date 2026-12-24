import { z } from 'zod';

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  jobTitle: z.string().trim().max(120).nullable().optional(),
  bio: z.string().trim().max(1000).nullable().optional(),
  avatarUrl: z
    .string()
    .trim()
    .url('avatarUrl must be a valid URL')
    .max(500)
    .refine(
      (value) => {
        try {
          return new URL(value).protocol === 'https:';
        } catch {
          return false;
        }
      },
      { message: 'avatarUrl must use https://' }
    )
    .nullable()
    .optional(),
  emailNotificationsEnabled: z.boolean().optional(),
});

export const listUsersQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export type UpdateProfileDTO = z.infer<typeof updateProfileSchema>;
