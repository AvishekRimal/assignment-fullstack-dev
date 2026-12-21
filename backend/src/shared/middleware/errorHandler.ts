import { Request, Response, NextFunction } from 'express';
import {
  UniqueConstraintError,
  ForeignKeyConstraintError,
  ValidationError as SequelizeValidationError,
} from 'sequelize';
import { AppError } from '../errors/AppError';
import { logger } from '../../config/logger';
import { isProd } from '../../config/env';
import { ApiErrorResponse } from '../types/api';

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(`Route ${req.method} ${req.originalUrl} not found`, 404, 'NOT_FOUND'));
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error('Operational server error', {
        path: req.originalUrl,
        method: req.method,
        message: err.message,
        stack: err.stack,
      });
    } else {
      logger.warn('Client error', {
        path: req.originalUrl,
        method: req.method,
        code: err.code,
        message: err.message,
      });
    }

    const body: ApiErrorResponse = {
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    };
    res.status(err.statusCode).json(body);
    return;
  }

  if (err instanceof UniqueConstraintError) {
    const details = err.errors.map((e) => ({
      field: e.path ?? undefined,
      message: `${e.path ?? 'field'} must be unique`,
    }));
    res.status(409).json({
      success: false,
      error: {
        code: 'CONFLICT',
        message: 'A record with the provided unique value already exists',
        details,
      },
    } satisfies ApiErrorResponse);
    return;
  }

  if (err instanceof ForeignKeyConstraintError) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Referenced resource does not exist or violates relational constraints',
      },
    } satisfies ApiErrorResponse);
    return;
  }

  if (err instanceof SequelizeValidationError) {
    const details = err.errors.map((e) => ({
      field: e.path ?? undefined,
      message: e.message,
    }));
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Database validation failed',
        details,
      },
    } satisfies ApiErrorResponse);
    return;
  }

  logger.error('Unhandled error', {
    path: req.originalUrl,
    method: req.method,
    error: err instanceof Error ? err.message : String(err),
    stack: err instanceof Error ? err.stack : undefined,
  });

  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: isProd
        ? 'An unexpected internal error occurred'
        : err instanceof Error
          ? err.message
          : 'An unexpected internal error occurred',
    },
  } satisfies ApiErrorResponse);
}
