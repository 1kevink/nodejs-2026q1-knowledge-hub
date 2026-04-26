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

  it('denies access when required role metadata does not match', async () => {
    reflectorMock.getAllAndOverride.mockImplementation((key: string) => {
      if (key === IS_PUBLIC_KEY) return false;
      if (key === ROLES_KEY) return [UserRole.ADMIN];
      return undefined;
    });
    const request = {
      path: '/custom',
      method: 'POST',
      user: { role: UserRole.EDITOR, userId: 'u1' },
      params: {},
    };

    await expect(guard.canActivate(createContext(request))).resolves.toBe(false);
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

  it('throws ForbiddenException when viewer tries to delete', async () => {
    const request = {
      path: '/comment/123',
      method: 'DELETE',
      user: { role: UserRole.VIEWER, userId: 'u2' },
      params: { id: '123' },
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

  it('returns false when request has no user', async () => {
    const request = {
      path: '/article',
      method: 'GET',
      params: {},
    };

    await expect(guard.canActivate(createContext(request))).resolves.toBe(false);
  });

  it('allows full access for admin role', async () => {
    const request = {
      path: '/user',
      method: 'DELETE',
      user: { role: UserRole.ADMIN, userId: 'admin-id' },
      params: { id: 'u1' },
    };

    await expect(guard.canActivate(createContext(request))).resolves.toBe(true);
  });

  it('allows viewer GET requests', async () => {
    const request = {
      path: '/article',
      method: 'GET',
      user: { role: UserRole.VIEWER, userId: 'u2' },
      params: {},
    };

    await expect(guard.canActivate(createContext(request))).resolves.toBe(true);
  });

  it('throws for editor category management', async () => {
    const request = {
      path: '/category',
      method: 'POST',
      user: { role: UserRole.EDITOR, userId: 'ed1' },
      params: {},
    };

    await expect(guard.canActivate(createContext(request))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('throws for editor user management', async () => {
    const request = {
      path: '/user',
      method: 'PATCH',
      user: { role: UserRole.EDITOR, userId: 'ed1' },
      params: { id: 'u9' },
    };

    await expect(guard.canActivate(createContext(request))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('allows editor to create article/comment', async () => {
    const articleRequest = {
      path: '/article',
      method: 'POST',
      user: { role: UserRole.EDITOR, userId: 'ed1' },
      params: {},
    };
    const commentRequest = {
      path: '/comment',
      method: 'POST',
      user: { role: UserRole.EDITOR, userId: 'ed1' },
      params: {},
    };

    await expect(guard.canActivate(createContext(articleRequest))).resolves.toBe(
      true,
    );
    await expect(guard.canActivate(createContext(commentRequest))).resolves.toBe(
      true,
    );
  });

  it('allows editor update when no id in params', async () => {
    const request = {
      path: '/article',
      method: 'PATCH',
      user: { role: UserRole.EDITOR, userId: 'ed1' },
      params: {},
    };

    await expect(guard.canActivate(createContext(request))).resolves.toBe(true);
  });

  it('throws when editor updates article owned by another user', async () => {
    prismaMock.client.article.findUnique.mockResolvedValue({ authorId: 'another' });
    const request = {
      path: '/article',
      method: 'PATCH',
      user: { role: UserRole.EDITOR, userId: 'ed1' },
      params: { id: 'a1' },
    };

    await expect(guard.canActivate(createContext(request))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('allows editor update when article owner matches', async () => {
    prismaMock.client.article.findUnique.mockResolvedValue({ authorId: 'ed1' });
    const request = {
      path: '/article',
      method: 'PATCH',
      user: { role: UserRole.EDITOR, userId: 'ed1' },
      params: { id: 'a1' },
    };

    await expect(guard.canActivate(createContext(request))).resolves.toBe(true);
  });

  it('allows editor update when article is not found', async () => {
    prismaMock.client.article.findUnique.mockResolvedValue(null);
    const request = {
      path: '/article',
      method: 'PATCH',
      user: { role: UserRole.EDITOR, userId: 'ed1' },
      params: { id: 'a404' },
    };

    await expect(guard.canActivate(createContext(request))).resolves.toBe(true);
  });

  it('throws when editor deletes another users comment', async () => {
    prismaMock.client.comment.findUnique.mockResolvedValue({ authorId: 'another' });
    const request = {
      path: '/comment',
      method: 'DELETE',
      user: { role: UserRole.EDITOR, userId: 'ed1' },
      params: { id: 'c1' },
    };

    await expect(guard.canActivate(createContext(request))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('allows editor delete when comment owner matches', async () => {
    prismaMock.client.comment.findUnique.mockResolvedValue({ authorId: 'ed1' });
    const request = {
      path: '/comment',
      method: 'DELETE',
      user: { role: UserRole.EDITOR, userId: 'ed1' },
      params: { id: 'c1' },
    };

    await expect(guard.canActivate(createContext(request))).resolves.toBe(true);
  });

  it('allows editor delete when comment is not found', async () => {
    prismaMock.client.comment.findUnique.mockResolvedValue(null);
    const request = {
      path: '/comment',
      method: 'DELETE',
      user: { role: UserRole.EDITOR, userId: 'ed1' },
      params: { id: 'c404' },
    };

    await expect(guard.canActivate(createContext(request))).resolves.toBe(true);
  });
});
