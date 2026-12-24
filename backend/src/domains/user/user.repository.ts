import { Op, Transaction } from 'sequelize';
import { escapeLikePattern } from '../../shared/utils/sql';
import {
  UserModel,
  UserProfileModel,
  UserRoleValue,
} from '../../infrastructure/database/models';
import {
  Email,
  UserEntity,
  UserPublicDTO,
  UserSummaryDTO,
  UserWithAuth,
} from './user.entity';

export interface CreateUserInput {
  name: string;
  email: string;
  passwordHash: string;
  role?: UserRoleValue;
}

export interface UpdateProfileInput {
  name?: string;
  jobTitle?: string | null;
  bio?: string | null;
  avatarUrl?: string | null;
  emailNotificationsEnabled?: boolean;
}

export interface IUserRepository {
  findByEmailWithAuth(email: string): Promise<UserWithAuth | null>;
  findById(id: string): Promise<UserEntity | null>;
  findByIds(ids: string[]): Promise<UserSummaryDTO[]>;
  listUsers(search?: string, limit?: number): Promise<UserSummaryDTO[]>;
  create(input: CreateUserInput, transaction?: Transaction): Promise<UserEntity>;
  updateProfile(
    userId: string,
    input: UpdateProfileInput,
    transaction?: Transaction
  ): Promise<UserEntity>;
}

function mapModelToEntity(model: UserModel): UserEntity {
  const profile = model.profile
    ? {
        jobTitle: model.profile.jobTitle ?? null,
        bio: model.profile.bio ?? null,
        avatarUrl: model.profile.avatarUrl ?? null,
        emailNotificationsEnabled: model.profile.emailNotificationsEnabled,
      }
    : null;

  return new UserEntity(
    model.id,
    model.name,
    Email.create(model.email),
    model.role,
    profile,
    model.createdAt,
    model.updatedAt
  );
}

export class SequelizeUserRepository implements IUserRepository {
  public async findByEmailWithAuth(email: string): Promise<UserWithAuth | null> {
    const model = await UserModel.findOne({
      where: { email: email.trim().toLowerCase() },
      attributes: ['id', 'name', 'email', 'passwordHash', 'role', 'createdAt', 'updatedAt'],
      include: [
        {
          model: UserProfileModel,
          as: 'profile',
          attributes: ['jobTitle', 'bio', 'avatarUrl', 'emailNotificationsEnabled'],
        },
      ],
    });

    if (!model) return null;
    const entity = mapModelToEntity(model);
    const dto: UserPublicDTO = entity.toPublicDTO();
    return {
      ...dto,
      passwordHash: model.passwordHash,
    };
  }

  public async findById(id: string): Promise<UserEntity | null> {
    const model = await UserModel.findByPk(id, {
      attributes: ['id', 'name', 'email', 'role', 'createdAt', 'updatedAt'],
      include: [
        {
          model: UserProfileModel,
          as: 'profile',
          attributes: ['jobTitle', 'bio', 'avatarUrl', 'emailNotificationsEnabled'],
        },
      ],
    });
    return model ? mapModelToEntity(model) : null;
  }

  public async findByIds(ids: string[]): Promise<UserSummaryDTO[]> {
    if (ids.length === 0) return [];
    const models = await UserModel.findAll({
      where: { id: { [Op.in]: ids } },
      attributes: ['id', 'name', 'email', 'role'],
    });
    return models.map((m) => ({
      id: m.id,
      name: m.name,
      email: m.email,
      role: m.role,
    }));
  }

  public async listUsers(search?: string, limit = 50): Promise<UserSummaryDTO[]> {
    const where = search
      ? {
          [Op.or]: [
            { name: { [Op.iLike]: `%${escapeLikePattern(search.trim())}%` } },
            { email: { [Op.iLike]: `%${escapeLikePattern(search.trim())}%` } },
          ],
        }
      : undefined;

    const models = await UserModel.findAll({
      where,
      attributes: ['id', 'name', 'email', 'role'],
      order: [['name', 'ASC']],
      limit,
    });

    return models.map((m) => ({
      id: m.id,
      name: m.name,
      email: m.email,
      role: m.role,
    }));
  }

  public async create(input: CreateUserInput, transaction?: Transaction): Promise<UserEntity> {
    const user = await UserModel.create(
      {
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        passwordHash: input.passwordHash,
        role: input.role ?? 'MEMBER',
      },
      { transaction }
    );

    const profile = await UserProfileModel.create(
      {
        userId: user.id,
        emailNotificationsEnabled: true,
      },
      { transaction }
    );

    user.profile = profile;
    return mapModelToEntity(user);
  }

  public async updateProfile(
    userId: string,
    input: UpdateProfileInput,
    transaction?: Transaction
  ): Promise<UserEntity> {
    if (input.name !== undefined) {
      await UserModel.update(
        { name: input.name.trim() },
        { where: { id: userId }, transaction }
      );
    }

    const hasProfileChanges =
      input.jobTitle !== undefined ||
      input.bio !== undefined ||
      input.avatarUrl !== undefined ||
      input.emailNotificationsEnabled !== undefined;

    if (hasProfileChanges) {
      const [profile] = await UserProfileModel.findOrCreate({
        where: { userId },
        defaults: { userId, emailNotificationsEnabled: true },
        transaction,
      });

      await profile.update(
        {
          ...(input.jobTitle !== undefined ? { jobTitle: input.jobTitle } : {}),
          ...(input.bio !== undefined ? { bio: input.bio } : {}),
          ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl } : {}),
          ...(input.emailNotificationsEnabled !== undefined
            ? { emailNotificationsEnabled: input.emailNotificationsEnabled }
            : {}),
        },
        { transaction }
      );
    }

    const updated = await UserModel.findByPk(userId, {
      attributes: ['id', 'name', 'email', 'role', 'createdAt', 'updatedAt'],
      include: [
        {
          model: UserProfileModel,
          as: 'profile',
          attributes: ['jobTitle', 'bio', 'avatarUrl', 'emailNotificationsEnabled'],
        },
      ],
      transaction,
    });

    if (!updated) {
      throw new Error('User disappeared during profile update');
    }

    return mapModelToEntity(updated);
  }
}
