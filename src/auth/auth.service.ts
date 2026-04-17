import {
  Injectable,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { UserService } from '../user/user.service';
import { AuthDto } from './dto/auth.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly userService: UserService,
    private readonly jwtService: JwtService,
  ) {}

  async signup(dto: AuthDto) {
    const existingUser = await this.userService.findByLogin(dto.login);
    if (existingUser) {
      throw new BadRequestException('Login already taken');
    }

    await this.userService.create({
      login: dto.login,
      password: dto.password,
    });

    return { message: 'User created successfully' };
  }

  async login(dto: AuthDto) {
    const user = await this.userService.findByLogin(dto.login);
    if (!user) {
      throw new ForbiddenException('Authentication failed');
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.password);
    if (!isPasswordValid) {
      throw new ForbiddenException('Authentication failed');
    }

    const roleApi = this.userService.toResponse(user).role;

    return this.generateTokens(user.id, user.login, roleApi);
  }

  async refresh(dto: RefreshTokenDto) {
    try {
      const payload = await this.jwtService.verifyAsync(dto.refreshToken, {
        secret: process.env.JWT_SECRET_REFRESH_KEY,
      });

      const user = await this.userService.findById(payload.userId);

      return this.generateTokens(user.id, user.login, user.role);
    } catch (e) {
      if (e.name === 'JsonWebTokenError' || e.name === 'TokenExpiredError') {
        throw new ForbiddenException('Invalid or expired refresh token');
      }
      throw new ForbiddenException('Invalid or expired refresh token');
    }
  }

  private async generateTokens(userId: string, login: string, role: string) {
    const payload = { userId, login, role };

    const accessToken = await this.jwtService.signAsync(payload, {
      secret: process.env.JWT_SECRET_KEY,
      expiresIn: (process.env.TOKEN_EXPIRE_TIME ?? '1h') as any,
    });

    const refreshToken = await this.jwtService.signAsync(payload, {
      secret: process.env.JWT_SECRET_REFRESH_KEY,
      expiresIn: (process.env.TOKEN_REFRESH_EXPIRE_TIME ?? '24h') as any,
    });

    return { accessToken, refreshToken };
  }
}
