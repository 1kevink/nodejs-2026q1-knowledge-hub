import { UnauthorizedException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthGuard } from './auth.guard';

describe('AuthGuard', () => {
  let guard: AuthGuard;
  const jwtServiceMock = {
    verifyAsync: vi.fn(),
  };
  const reflectorMock = {
    getAllAndOverride: vi.fn(),
  };

  const createContext = (request: any) =>
    ({
      getHandler: vi.fn(),
      getClass: vi.fn(),
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    }) as any;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        {
          provide: AuthGuard,
          useFactory: () =>
            new AuthGuard(jwtServiceMock as any, reflectorMock as any),
        },
      ],
    }).compile();

    guard = module.get<AuthGuard>(AuthGuard);
    vi.clearAllMocks();
    reflectorMock.getAllAndOverride.mockReturnValue(false);
    process.env.JWT_SECRET = 'access-secret';
  });

  it('passes with a valid bearer token', async () => {
    const request = {
      path: '/article',
      headers: { authorization: 'Bearer valid-token' },
    };
    jwtServiceMock.verifyAsync.mockResolvedValue({
      userId: 'u1',
      login: 'editor',
      role: 'editor',
    });

    const result = await guard.canActivate(createContext(request));

    expect(result).toBe(true);
    expect(request.user).toEqual({
      userId: 'u1',
      login: 'editor',
      role: 'editor',
    });
  });

  it('throws UnauthorizedException when token is missing', async () => {
    const request = {
      path: '/article',
      headers: {},
    };

    await expect(guard.canActivate(createContext(request))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('throws UnauthorizedException for malformed auth header', async () => {
    const request = {
      path: '/article',
      headers: { authorization: 'Token invalid' },
    };

    await expect(guard.canActivate(createContext(request))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('throws UnauthorizedException when access token is expired', async () => {
    const request = {
      path: '/article',
      headers: { authorization: 'Bearer expired-token' },
    };
    jwtServiceMock.verifyAsync.mockRejectedValue({ name: 'TokenExpiredError' });

    await expect(guard.canActivate(createContext(request))).rejects.toMatchObject({
      message: 'Access token has expired',
    });
  });

  it('throws UnauthorizedException when token is tampered', async () => {
    const request = {
      path: '/article',
      headers: { authorization: 'Bearer tampered-token' },
    };
    jwtServiceMock.verifyAsync.mockRejectedValue({ name: 'JsonWebTokenError' });

    await expect(guard.canActivate(createContext(request))).rejects.toMatchObject({
      message: 'Access token is invalid',
    });
  });
});
