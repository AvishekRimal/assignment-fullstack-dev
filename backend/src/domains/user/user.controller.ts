import { Request, Response } from 'express';
import { sendSuccess } from '../../shared/utils/http';
import { UnauthorizedError } from '../../shared/errors/AppError';
import { UserService } from './user.service';
import { UpdateProfileDTO } from './user.schemas';

export class UserController {
  constructor(private readonly userService: UserService) {}

  public getMe = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new UnauthorizedError();
    const profile = await this.userService.getProfile(req.user.id);
    sendSuccess(res, profile, 'Profile retrieved successfully');
  };

  public updateMe = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new UnauthorizedError();
    const body = req.body as UpdateProfileDTO;
    const updated = await this.userService.updateProfile(req.user.id, body);
    sendSuccess(res, updated, 'Profile updated successfully');
  };

  public list = async (req: Request, res: Response): Promise<void> => {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const limit = typeof req.query.limit === 'number' ? req.query.limit : Number(req.query.limit ?? 50);
    const users = await this.userService.listUsers(search, Number.isFinite(limit) ? limit : 50);
    sendSuccess(res, users, 'Users retrieved successfully');
  };
}
