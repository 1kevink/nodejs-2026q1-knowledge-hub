import { ForbiddenException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserRole } from '../common/enums';
import { IS_PUBLIC_KEY } from './public.decorator';
import { ROLES_KEY } from './roles.decorator';
import { RolesGuard } from './roles.guard';

describe('RolesGuard', () => {
  let guard: RolesGuard;

  const reflectorMock = {
    getAllAndOverride: vi.fn(),
  };

  const prismaMock = {
    client: {
      article: { findUnique: vi.fn() },
      comment: { findUnique: vi.fn() },
    },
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
          provide: RolesGuard,
          useFactory: () =>
            new RolesGuard(reflectorMock as any, prismaMock as any),
        },
      ],
    }).compile();

    guard = module.get<RolesGuard>(RolesGuard);
    vi.clearAllMocks();
    reflectorMock.getAllAndOverride.mockImplementation((key: string) => {
      if (key === IS_PUBLIC_KEY) return false;
      if (key === ROLES_KEY) return undefined;
      return undefined;
    });
  });

  it('grants access when user has required role metadata', async () => {
    reflectorMock.getAllAndOverride.mockImplementation((key: string) => {
      if (key === IS_PUBLIC_KEY) return false;
      if (key === ROLES_KEY) return [UserRole.EDITOR];
      return undefined;
    });
    const request = {
      path: '/custom',
      method: 'POST',
      user: { role: UserRole.EDITOR, userId: 'u1' },
      params: {},
    };

    const result = await guard.canActivate(createContext(request));

    expect(result).toBe(true);
  });

  it('throws ForbiddenException when viewer tries to write', async () => {
    const request = {
      path: '/article',
      method: 'POST',
      user: { role: UserRole.VIEWER, userId: 'u2' },
      params: {},
    };

    await expect(guard.canActivate(createContext(request))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('applies default policy when @Roles metadata is missing', async () => {
    const editorRequest = {
      path: '/custom',
      method: 'POST',
      user: { role: UserRole.EDITOR, userId: 'u3' },
      params: {},
    };
    const adminRequest = {
      path: '/custom',
      method: 'POST',
      user: { role: UserRole.ADMIN, userId: 'u4' },
      params: {},
    };

    await expect(guard.canActivate(createContext(editorRequest))).resolves.toBe(
      false,
    );
    await expect(guard.canActivate(createContext(adminRequest))).resolves.toBe(
      true,
    );
  });
});
