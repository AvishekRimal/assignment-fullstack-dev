import { TransactionManager } from '../../config/database';
import { NotFoundError } from '../../shared/errors/AppError';
import { UserPublicDTO, UserSummaryDTO } from './user.entity';
import { IUserRepository, UpdateProfileInput } from './user.repository';

export class UserService {
  constructor(
    private readonly userRepository: IUserRepository,
    private readonly transactionManager: TransactionManager
  ) {}

  public async getProfile(userId: string): Promise<UserPublicDTO> {
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new NotFoundError('User not found');
    }
    return user.toPublicDTO();
  }

  public async updateProfile(userId: string, input: UpdateProfileInput): Promise<UserPublicDTO> {
    const existing = await this.userRepository.findById(userId);
    if (!existing) {
      throw new NotFoundError('User not found');
    }

    const updated = await this.transactionManager.runInTransaction((transaction) =>
      this.userRepository.updateProfile(userId, input, transaction)
    );
    return updated.toPublicDTO();
  }

  public async listUsers(search?: string, limit = 50): Promise<UserSummaryDTO[]> {
    return this.userRepository.listUsers(search, limit);
  }
}
