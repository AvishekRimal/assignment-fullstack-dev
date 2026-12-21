import { UserRoleValue } from '../../infrastructure/database/models';
import { ValidationError } from '../../shared/errors/AppError';

export class Email {
  public readonly value: string;

  private constructor(value: string) {
    this.value = value;
  }

  public static create(raw: string): Email {
    const normalized = raw.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(normalized)) {
      throw new ValidationError('Invalid email address format', [
        { field: 'email', message: 'Must be a valid email address' },
      ]);
    }
    return new Email(normalized);
  }
}

export interface UserProfileDTO {
  jobTitle: string | null;
  bio: string | null;
  avatarUrl: string | null;
  emailNotificationsEnabled: boolean;
}

export interface UserPublicDTO {
  id: string;
  name: string;
  email: string;
  role: UserRoleValue;
  profile: UserProfileDTO | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserSummaryDTO {
  id: string;
  name: string;
  email: string;
  role: UserRoleValue;
}

export interface UserWithAuth extends UserPublicDTO {
  passwordHash: string;
}

export class UserEntity {
  constructor(
    public readonly id: string,
    public readonly name: string,
    public readonly email: Email,
    public readonly role: UserRoleValue,
    public readonly profile: UserProfileDTO | null,
    public readonly createdAt: Date,
    public readonly updatedAt: Date
  ) {}

  public isAdmin(): boolean {
    return this.role === 'ADMIN';
  }

  public toPublicDTO(): UserPublicDTO {
    return {
      id: this.id,
      name: this.name,
      email: this.email.value,
      role: this.role,
      profile: this.profile,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }
}
