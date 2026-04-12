import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { User } from '../common/interfaces';
import { UserRole } from '../common/enums';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdatePasswordDto } from './dto/update-password.dto';
import { PrismaService } from '../database/prisma.service';

export type UserResponse = Omit<User, 'password'>;

@Injectable()
export class UserService {
  constructor(private readonly prisma: PrismaService) {}

  private readonly roleApiToDb: Record<UserRole, string> = {
    [UserRole.ADMIN]: 'ADMIN',
    [UserRole.EDITOR]: 'EDITOR',
    [UserRole.VIEWER]: 'VIEWER',
  };

  private readonly roleDbToApi: Record<string, UserRole> = {
    ADMIN: UserRole.ADMIN,
    EDITOR: UserRole.EDITOR,
    VIEWER: UserRole.VIEWER,
  };

  private toResponse(user: any): UserResponse {
    const rest = { ...user };
    delete rest.password;
    return {
      ...rest,
      role: this.roleDbToApi[user.role] ?? UserRole.VIEWER,
      createdAt: new Date(user.createdAt).getTime(),
      updatedAt: new Date(user.updatedAt).getTime(),
    };
  }

  private async getUser(id: string): Promise<any> {
    const user = await this.prisma.client.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException(`User with id ${id} not found`);
    }
    return user;
  }

  async findAll(): Promise<UserResponse[]> {
    const users = await this.prisma.client.user.findMany();
    return users.map((u: any) => this.toResponse(u));
  }

  async findById(id: string): Promise<UserResponse> {
    const user = await this.getUser(id);
    return this.toResponse(user);
  }

  async create(dto: CreateUserDto): Promise<UserResponse> {
    const created = await this.prisma.client.user.create({
      data: {
        login: dto.login,
        password: dto.password,
        role: this.roleApiToDb[dto.role ?? UserRole.VIEWER],
      },
    });
    return this.toResponse(created);
  }

  async updatePassword(
    id: string,
    dto: UpdatePasswordDto,
  ): Promise<UserResponse> {
    const user = await this.getUser(id);

    if (user.password !== dto.oldPassword) {
      throw new ForbiddenException('Old password is wrong');
    }

    const updated = await this.prisma.client.user.update({
      where: { id },
      data: { password: dto.newPassword },
    });

    return this.toResponse(updated);
  }

  async delete(id: string): Promise<void> {
    try {
      await this.prisma.client.user.delete({ where: { id } });
    } catch (error: any) {
      if (error?.code === 'P2025') {
        throw new NotFoundException(`User with id ${id} not found`);
      }
      throw error;
    }
  }
}
