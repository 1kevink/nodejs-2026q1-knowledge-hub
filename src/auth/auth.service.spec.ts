import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserRole } from '../common/enums';
import { AuthDto } from './dto/auth.dto';
import { AuthService } from './auth.service';

vi.mock('bcrypt', () => ({
  compare: vi.fn(),
}));

describe('AuthService', () => {
  let service: AuthService;

  const userServiceMock = {
    findByLogin: vi.fn(),
    findById: vi.fn(),
    create: vi.fn(),
    toResponse: vi.fn(),
  };

  const jwtServiceMock = {
    signAsync: vi.fn(),
    verifyAsync: vi.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        {
          provide: AuthService,
          useFactory: () =>
            new AuthService(userServiceMock as any, jwtServiceMock as any),
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    vi.clearAllMocks();
    process.env.JWT_SECRET = 'access-secret';
    process.env.JWT_REFRESH_SECRET = 'refresh-secret';
    process.env.JWT_ACCESS_TTL = '15m';
    process.env.JWT_REFRESH_TTL = '7d';
  });

  it('validates signup dto fields', async () => {
    const dto = plainToInstance(AuthDto, { login: '', password: '' });
    const errors = await validate(dto);

    expect(errors.length).toBeGreaterThan(0);
  });

  it('throws BadRequestException for duplicate signup login', async () => {
    userServiceMock.findByLogin.mockResolvedValue({ id: 'u1' });

    await expect(
      service.signup({ login: 'already', password: 'secret' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('creates user on signup when login is unique', async () => {
    userServiceMock.findByLogin.mockResolvedValue(null);
    userServiceMock.create.mockResolvedValue({ id: 'u2', login: 'new-user' });

    const result = await service.signup({ login: 'new-user', password: 'secret' });

    expect(userServiceMock.create).toHaveBeenCalledWith({
      login: 'new-user',
      password: 'secret',
    });
    expect(result).toEqual({ id: 'u2', login: 'new-user' });
  });

  it('generates access and refresh tokens on valid login with role claim', async () => {
    userServiceMock.findByLogin.mockResolvedValue({
      id: 'u3',
      login: 'editor',
      password: 'stored-hash',
      role: 'EDITOR',
    });
    vi.mocked(bcrypt.compare).mockResolvedValue(true as never);
    userServiceMock.toResponse.mockReturnValue({
      id: 'u3',
      login: 'editor',
      role: UserRole.EDITOR,
    });
    jwtServiceMock.signAsync
      .mockResolvedValueOnce('access-token')
      .mockResolvedValueOnce('refresh-token');

    const result = await service.login({ login: 'editor', password: 'valid' });

    expect(jwtServiceMock.signAsync).toHaveBeenNthCalledWith(
      1,
      { userId: 'u3', login: 'editor', role: UserRole.EDITOR },
      { secret: 'access-secret', expiresIn: '15m' },
    );
    expect(jwtServiceMock.signAsync).toHaveBeenNthCalledWith(
      2,
      { userId: 'u3', login: 'editor', role: UserRole.EDITOR },
      { secret: 'refresh-secret', expiresIn: '7d' },
    );
    expect(result).toEqual({
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
    });
  });

  it('throws ForbiddenException on login with invalid password', async () => {
    userServiceMock.findByLogin.mockResolvedValue({
      id: 'u4',
      login: 'viewer',
      password: 'stored-hash',
      role: 'VIEWER',
    });
    vi.mocked(bcrypt.compare).mockResolvedValue(false as never);

    await expect(
      service.login({ login: 'viewer', password: 'wrong' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('throws ForbiddenException when login user does not exist', async () => {
    userServiceMock.findByLogin.mockResolvedValue(null);

    await expect(
      service.login({ login: 'missing', password: 'any' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rotates refresh token and returns new token pair', async () => {
    jwtServiceMock.verifyAsync.mockResolvedValue({ userId: 'u5' });
    userServiceMock.findById.mockResolvedValue({
      id: 'u5',
      login: 'admin',
      role: UserRole.ADMIN,
    });
    jwtServiceMock.signAsync
      .mockResolvedValueOnce('new-access')
      .mockResolvedValueOnce('new-refresh');

    const result = await service.refresh({ refreshToken: 'old-refresh' });

    expect(jwtServiceMock.verifyAsync).toHaveBeenCalledWith('old-refresh', {
      secret: 'refresh-secret',
    });
    expect(result).toEqual({
      accessToken: 'new-access',
      refreshToken: 'new-refresh',
    });
  });

  it('throws ForbiddenException on invalid or expired refresh token', async () => {
    jwtServiceMock.verifyAsync.mockRejectedValue({ name: 'TokenExpiredError' });

    await expect(
      service.refresh({ refreshToken: 'expired-token' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('throws ForbiddenException on tampered refresh token', async () => {
    jwtServiceMock.verifyAsync.mockRejectedValue({ name: 'JsonWebTokenError' });

    await expect(
      service.refresh({ refreshToken: 'tampered-token' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('throws ForbiddenException for unknown refresh verification error', async () => {
    jwtServiceMock.verifyAsync.mockRejectedValue(new Error('boom'));

    await expect(
      service.refresh({ refreshToken: 'unknown-error-token' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
