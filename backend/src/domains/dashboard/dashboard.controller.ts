import { Request, Response } from 'express';
import { UnauthorizedError } from '../../shared/errors/AppError';
import { sendSuccess } from '../../shared/utils/http';
import { DashboardService } from './dashboard.service';

export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  public getOverview = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new UnauthorizedError();
    const overview = await this.dashboardService.getOverview(req.user);
    sendSuccess(res, overview, 'Dashboard overview retrieved successfully');
  };
}
