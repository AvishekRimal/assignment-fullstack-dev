import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Email } from '../src/domains/user/user.entity';
import { ProjectEntity } from '../src/domains/project/project.entity';
import { TaskEntity } from '../src/domains/task/task.entity';
import { ForbiddenError, ValidationError } from '../src/shared/errors/AppError';
import { AuthService } from '../src/domains/auth/auth.service';
import { IUserRepository } from '../src/domains/user/user.repository';
import { updateProfileSchema } from '../src/domains/user/user.schemas';
import { escapeLikePattern } from '../src/shared/utils/sql';
import { TransactionManager } from '../src/config/database';
import { Transaction } from 'sequelize';

const noopTxManager: TransactionManager = {
  async runInTransaction<T>(work: (tx: Transaction) => Promise<T>): Promise<T> {
    return work({} as Transaction);
  },
};

describe('Domain Value Objects & Entities', () => {
  it('normalizes valid email addresses and rejects invalid ones', () => {
    const email = Email.create('  Alice@Example.COM  ');
    assert.equal(email.value, 'alice@example.com');
    assert.throws(() => Email.create('not-an-email'), ValidationError);
  });

  it('enforces project ownership and admin permissions', () => {
    const project = new ProjectEntity(
      'p-1',
      'Core',
      null,
      'ACTIVE',
      'owner-id',
      new Date(),
      new Date()
    );

    assert.doesNotThrow(() =>
      project.assertCanManage({ id: 'owner-id', email: 'o@x.com', role: 'MEMBER', name: 'Owner' })
    );
    assert.doesNotThrow(() =>
      project.assertCanManage({ id: 'admin-id', email: 'a@x.com', role: 'ADMIN', name: 'Admin' })
    );
    assert.throws(
      () =>
        project.assertCanManage({
          id: 'other-id',
          email: 'm@x.com',
          role: 'MEMBER',
          name: 'Member',
        }),
      ForbiddenError
    );
  });

  it('detects overdue tasks only when incomplete and past due date', () => {
    const past = new Date(Date.now() - 86_400_000);
    const future = new Date(Date.now() + 86_400_000);

    const overdueTask = new TaskEntity('t1', 'p1', 'A', null, 'IN_PROGRESS', 'HIGH', null, 'u1', past, past, past);
    const completedTask = new TaskEntity('t2', 'p1', 'B', null, 'COMPLETED', 'HIGH', null, 'u1', past, past, past);
    const upcomingTask = new TaskEntity('t3', 'p1', 'C', null, 'TODO', 'LOW', null, 'u1', future, past, past);

    assert.equal(overdueTask.isOverdue(), true);
    assert.equal(completedTask.isOverdue(), false);
    assert.equal(upcomingTask.isOverdue(), false);
  });
});

describe('AuthService', () => {
  it('registers new user with MEMBER role and hashed password, rejects duplicates', async () => {
    const stored = new Map<string, { id: string; name: string; email: string; passwordHash: string; role: 'MEMBER' | 'ADMIN' }>();

    const repo: IUserRepository = {
      async findByEmailWithAuth(email) {
        const u = stored.get(email);
        if (!u) return null;
        return {
          ...u,
          profile: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
      },
      async findById() {
        return null;
      },
      async findByIds() {
        return [];
      },
      async listUsers() {
        return [];
      },
      async create(input) {
        const entry = {
          id: 'u-new',
          name: input.name,
          email: input.email,
          passwordHash: input.passwordHash,
          role: input.role ?? 'MEMBER',
        };
        stored.set(input.email, entry);
        return {
          id: entry.id,
          name: entry.name,
          email: Email.create(entry.email),
          role: entry.role,
          profile: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          isAdmin: () => false,
          toPublicDTO: () => ({
            id: entry.id,
            name: entry.name,
            email: entry.email,
            role: entry.role,
            profile: null,
            createdAt: new Date(),
            updatedAt: new Date(),
          }),
        } as ReturnType<IUserRepository['create']> extends Promise<infer R> ? R : never;
      },
      async updateProfile() {
        throw new Error('unused');
      },
    };

    const service = new AuthService(repo, noopTxManager);
    const result = await service.register({
      name: 'Alice Dev',
      email: 'alice@example.com',
      password: 'Password123!',
    });

    assert.equal(result.user.role, 'MEMBER');
    assert.ok(result.accessToken.length > 20);
    assert.notEqual(stored.get('alice@example.com')?.passwordHash, 'Password123!');

    const loginResult = await service.login({
      email: 'alice@example.com',
      password: 'Password123!',
    });
    assert.equal(loginResult.user.email, 'alice@example.com');

    await assert.rejects(
      () =>
        service.register({
          name: 'Alice Dup',
          email: 'alice@example.com',
          password: 'Password123!',
        }),
      /already exists/
    );

    await assert.rejects(
      () =>
        service.login({
          email: 'alice@example.com',
          password: 'WrongPassword1',
        }),
      /Invalid email or password/
    );
  });
});

describe('Security & query helpers', () => {
  it('escapes LIKE/ILIKE wildcard characters literally', () => {
    assert.equal(escapeLikePattern('100%_done\\now'), '100\\%\\_done\\\\now');
  });

  it('restricts avatarUrl to https URLs only', () => {
    assert.equal(updateProfileSchema.safeParse({ avatarUrl: 'https://cdn.example.com/a.png' }).success, true);
    assert.equal(updateProfileSchema.safeParse({ avatarUrl: null }).success, true);
    assert.equal(updateProfileSchema.safeParse({ avatarUrl: 'javascript:alert(1)' }).success, false);
    assert.equal(updateProfileSchema.safeParse({ avatarUrl: 'http://cdn.example.com/a.png' }).success, false);
  });
});
