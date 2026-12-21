import { Request, Response, NextFunction } from 'express';
import { logger } from '../../config/logger';

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const start = Date.now();
  res.on('finish', () => {
    const durationMs = Date.now() - start;
    logger.info(`${req.method} ${req.originalUrl} ${res.statusCode} - ${durationMs}ms`, {
      userId: req.user?.id,
    });
  });
  next();
}
