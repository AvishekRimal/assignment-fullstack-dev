import { TransactionManager } from '../../config/database';
import { ConflictError, UnauthorizedError } from '../../shared/errors/AppError';
import { comparePassword, hashPassword, signAccessToken } from '../../shared/utils/security';
import { Email, UserPublicDTO } from '../user/user.entity';
import { IUserRepository } from '../user/user.repository';
import { LoginDTO, RegisterDTO } from './auth.schemas';

// Precomputed dummy bcrypt hash (10 rounds) so unknown emails take similar CPU time to real ones
const DUMMY_PASSWORD_HASH = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

export interface AuthResponseDTO {
  accessToken: string;
  user: UserPublicDTO;
}

export class AuthService {
  constructor(
    private readonly userRepository: IUserRepository,
    private readonly transactionManager: TransactionManager
  ) {}

  public async register(input: RegisterDTO): Promise<AuthResponseDTO> {
    const email = Email.create(input.email);
    const existing = await this.userRepository.findByEmailWithAuth(email.value);
    if (existing) {
      throw new ConflictError('An account with this email address already exists');
    }

    const passwordHash = await hashPassword(input.password);

    const user = await this.transactionManager.runInTransaction((transaction) =>
      this.userRepository.create(
        {
          name: input.name,
          email: email.value,
          passwordHash,
          role: 'MEMBER', // Self-registered users always receive least-privilege MEMBER role
        },
        transaction
      )
    );

    const dto = user.toPublicDTO();
    const accessToken = signAccessToken({
      sub: dto.id,
      email: dto.email,
      role: dto.role,
      name: dto.name,
    });

    return { accessToken, user: dto };
  }

  public async login(input: LoginDTO): Promise<AuthResponseDTO> {
    const email = Email.create(input.email);
    const user = await this.userRepository.findByEmailWithAuth(email.value);
    if (!user) {
      await comparePassword(input.password, DUMMY_PASSWORD_HASH);
      throw new UnauthorizedError('Invalid email or password');
    }

    const isPasswordValid = await comparePassword(input.password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const { passwordHash: _passwordHash, ...publicUser } = user;
    const accessToken = signAccessToken({
      sub: publicUser.id,
      email: publicUser.email,
      role: publicUser.role,
      name: publicUser.name,
    });

    return { accessToken, user: publicUser };
  }
}
