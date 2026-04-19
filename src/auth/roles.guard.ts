import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '../common/enums';
import { ROLES_KEY } from './roles.decorator';
import { IS_PUBLIC_KEY } from './public.decorator';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    private prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const request = context.switchToHttp().getRequest();
    const path = request.path;

    if (isPublic || path === '/' || path === '/doc' || path.startsWith('/doc/')) {
      return true;
    }

    const user = request.user;
    if (!user) {
      return false;
    }

    const { role, userId } = user;

    // Admin has full access
    if (role === UserRole.ADMIN) {
      return true;
    }

    const method = request.method;

    // Viewer can only perform GET requests
    if (role === UserRole.VIEWER) {
      if (method === 'GET') {
        return true;
      }
      throw new ForbiddenException('Viewer role is limited to read-only access');
    }

    // Editor logic
    if (role === UserRole.EDITOR) {
      if (method === 'GET') {
        return true;
      }

      // Cannot manage categories
      if (path.startsWith('/category')) {
        throw new ForbiddenException('Editors cannot manage categories');
      }

      // Cannot manage other users
      if (path.startsWith('/user')) {
        throw new ForbiddenException('Editors cannot manage users');
      }

      // Editor can POST/PUT their own articles and comments
      if (path.startsWith('/article') || path.startsWith('/comment')) {
        if (method === 'POST') {
          return true;
        }

        if (method === 'PUT' || method === 'PATCH') {
          const id = request.params.id;
          if (!id) return true;

          if (path.startsWith('/article')) {
            const article = await this.prisma.client.article.findUnique({
              where: { id },
              select: { authorId: true },
            });
            if (article && article.authorId !== userId) {
              throw new ForbiddenException('You can only update your own articles');
            }
          } else if (path.startsWith('/comment')) {
            const comment = await this.prisma.client.comment.findUnique({
              where: { id },
              select: { authorId: true },
            });
            if (comment && comment.authorId !== userId) {
              throw new ForbiddenException('You can only update your own comments');
            }
          }
          return true;
        }

        if (method === 'DELETE') {
          const id = request.params.id;
          if (!id) return true;

          if (path.startsWith('/article')) {
            const article = await this.prisma.client.article.findUnique({
              where: { id },
              select: { authorId: true },
            });
            if (article && article.authorId !== userId) {
              throw new ForbiddenException('You can only delete your own articles');
            }
          } else if (path.startsWith('/comment')) {
            const comment = await this.prisma.client.comment.findUnique({
              where: { id },
              select: { authorId: true },
            });
            if (comment && comment.authorId !== userId) {
              throw new ForbiddenException('You can only delete your own comments');
            }
          }
          return true;
        }
      }
    }

    // Default: check if specific roles are required via decorator
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles) {
      if (method === 'GET') return true;
      return role === UserRole.ADMIN;
    }

    return requiredRoles.some((r) => r === role);
  }
}
