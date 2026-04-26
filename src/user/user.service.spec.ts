import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserRole } from '../common/enums';
import { UserService } from './user.service';

vi.mock('bcrypt', () => ({
  hash: vi.fn(),
  compare: vi.fn(),
}));

describe('UserService', () => {
  let service: UserService;
  const prismaMock = {
    client: {
      user: {
        findFirst: vi.fn(),
        findMany: vi.fn(),
        count: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        {
          provide: UserService,
          useFactory: () => new UserService(prismaMock as any),
        },
      ],
    }).compile();

    service = module.get<UserService>(UserService);
    vi.clearAllMocks();
    process.env.CRYPT_SALT = '10';
  });

  it('creates first user as admin and hashes password', async () => {
    vi.mocked(bcrypt.hash).mockResolvedValue('hashed-pass' as never);
    prismaMock.client.user.count.mockResolvedValue(0);
    prismaMock.client.user.create.mockResolvedValue({
      id: 'u1',
      login: 'root',
      password: 'hashed-pass',
      role: 'ADMIN',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    const result = await service.create({
      login: 'root',
      password: 'plain',
      role: UserRole.VIEWER,
    });

    expect(bcrypt.hash).toHaveBeenCalledWith('plain', 10);
    expect(prismaMock.client.user.create).toHaveBeenCalledWith({
      data: {
        login: 'root',
        password: 'hashed-pass',
        role: 'ADMIN',
      },
    });
    expect(result.role).toBe(UserRole.ADMIN);
  });

  it('assigns default viewer role for non-first user', async () => {
    vi.mocked(bcrypt.hash).mockResolvedValue('hashed-pass' as never);
    prismaMock.client.user.count.mockResolvedValue(1);
    prismaMock.client.user.create.mockResolvedValue({
      id: 'u2',
      login: 'viewer',
      password: 'hashed-pass',
      role: 'VIEWER',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    const result = await service.create({
      login: 'viewer',
      password: 'plain',
    });

    expect(prismaMock.client.user.create).toHaveBeenCalledWith({
      data: {
        login: 'viewer',
        password: 'hashed-pass',
        role: 'VIEWER',
      },
    });
    expect(result.role).toBe(UserRole.VIEWER);
  });

  it('throws NotFoundException when user id does not exist', async () => {
    prismaMock.client.user.findFirst.mockResolvedValue(null);

    await expect(service.findById('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('throws ForbiddenException when old password is invalid', async () => {
    prismaMock.client.user.findFirst.mockResolvedValue({
      id: 'u3',
      login: 'editor',
      password: 'stored',
      role: 'EDITOR',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    vi.mocked(bcrypt.compare).mockResolvedValue(false as never);

    await expect(
      service.updatePassword('u3', {
        oldPassword: 'wrong',
        newPassword: 'new-pass',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('strips password from response payload', () => {
    const result = service.toResponse({
      id: 'u6',
      login: 'safe-user',
      password: 'should-not-leak',
      role: 'VIEWER',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    expect(result).not.toHaveProperty('password');
    expect(result.role).toBe(UserRole.VIEWER);
  });
});
