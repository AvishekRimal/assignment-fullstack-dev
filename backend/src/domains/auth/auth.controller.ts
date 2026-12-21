import { Request, Response } from 'express';
import { sendSuccess } from '../../shared/utils/http';
import { AuthService } from './auth.service';
import { LoginDTO, RegisterDTO } from './auth.schemas';

export class AuthController {
  constructor(private readonly authService: AuthService) {}

  public register = async (req: Request, res: Response): Promise<void> => {
    const result = await this.authService.register(req.body as RegisterDTO);
    sendSuccess(res, result, 'User registered successfully', 201);
  };

  public login = async (req: Request, res: Response): Promise<void> => {
    const result = await this.authService.login(req.body as LoginDTO);
    sendSuccess(res, result, 'Login successful', 200);
  };
}
