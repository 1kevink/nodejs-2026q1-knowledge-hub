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

  it('finds all users and strips password fields', async () => {
    prismaMock.client.user.findMany.mockResolvedValue([
      {
        id: 'u7',
        login: 'reader',
        password: 'secret',
        role: 'VIEWER',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      },
    ]);

    const result = await service.findAll();

    expect(result).toHaveLength(1);
    expect(result[0]).not.toHaveProperty('password');
  });

  it('finds user by id and login', async () => {
    prismaMock.client.user.findFirst.mockResolvedValueOnce({
      id: 'u12',
      login: 'lookup',
      password: 'hash',
      role: 'VIEWER',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    prismaMock.client.user.findFirst.mockResolvedValueOnce({
      id: 'u12',
      login: 'lookup',
      password: 'hash',
      role: 'VIEWER',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    const byId = await service.findById('u12');
    const byLogin = await service.findByLogin('lookup');

    expect(byId.login).toBe('lookup');
    expect(byLogin.login).toBe('lookup');
  });

  it('updates user login and role', async () => {
    prismaMock.client.user.findFirst.mockResolvedValue({
      id: 'u8',
      login: 'old',
      password: 'hash',
      role: 'VIEWER',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    prismaMock.client.user.update.mockResolvedValue({
      id: 'u8',
      login: 'new',
      password: 'hash',
      role: 'EDITOR',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    const result = await service.update('u8', {
      login: 'new',
      role: UserRole.EDITOR,
    });

    expect(prismaMock.client.user.update).toHaveBeenCalledWith({
      where: { id: 'u8' },
      data: { login: 'new', role: 'EDITOR' },
    });
    expect(result.role).toBe(UserRole.EDITOR);
  });

  it('updates user password when dto contains password', async () => {
    prismaMock.client.user.findFirst.mockResolvedValue({
      id: 'u10',
      login: 'user',
      password: 'hash',
      role: 'VIEWER',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    vi.mocked(bcrypt.hash).mockResolvedValue('hashed-new' as never);
    prismaMock.client.user.update.mockResolvedValue({
      id: 'u10',
      login: 'user',
      password: 'hashed-new',
      role: 'VIEWER',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    await service.update('u10', { password: 'new-pass' });

    expect(prismaMock.client.user.update).toHaveBeenCalledWith({
      where: { id: 'u10' },
      data: { password: 'hashed-new' },
    });
  });

  it('deletes existing user', async () => {
    prismaMock.client.user.delete.mockResolvedValue(undefined);

    await expect(service.delete('u9')).resolves.toBeUndefined();
    expect(prismaMock.client.user.delete).toHaveBeenCalledWith({
      where: { id: 'u9' },
    });
  });

  it('maps prisma not found on delete to NotFoundException', async () => {
    prismaMock.client.user.delete.mockRejectedValue({ code: 'P2025' });

    await expect(service.delete('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('rethrows unknown delete error', async () => {
    const prismaError = new Error('unknown db error');
    prismaMock.client.user.delete.mockRejectedValue(prismaError);

    await expect(service.delete('u11')).rejects.toBe(prismaError);
  });

  it('updates password when old password is valid', async () => {
    prismaMock.client.user.findFirst.mockResolvedValue({
      id: 'u13',
      login: 'user13',
      password: 'stored-hash',
      role: 'VIEWER',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    vi.mocked(bcrypt.compare).mockResolvedValue(true as never);
    vi.mocked(bcrypt.hash).mockResolvedValue('new-hash' as never);
    prismaMock.client.user.update.mockResolvedValue({
      id: 'u13',
      login: 'user13',
      password: 'new-hash',
      role: 'VIEWER',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    const result = await service.updatePassword('u13', {
      oldPassword: 'old-pass',
      newPassword: 'new-pass',
    });

    expect(result.login).toBe('user13');
    expect(prismaMock.client.user.update).toHaveBeenCalledWith({
      where: { id: 'u13' },
      data: { password: 'new-hash' },
    });
  });
});
