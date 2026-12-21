import { UserRoleValue } from '../../infrastructure/database/models';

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

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: UserRoleValue;
  name: string;
}

export interface PaginatedResult<T> {
  items: T[];
  totalItems: number;
  page: number;
  limit: number;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}
