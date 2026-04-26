import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { CreateArticleDto } from './article/dto/create-article.dto';
import { UpdateArticleDto } from './article/dto/update-article.dto';
import { AuthDto } from './auth/dto/auth.dto';
import { RefreshTokenDto } from './auth/dto/refresh-token.dto';
import { CreateCategoryDto } from './category/dto/create-category.dto';
import { UpdateCategoryDto } from './category/dto/update-category.dto';
import { CreateCommentDto } from './comment/dto/create-comment.dto';
import { ArticleStatus, UserRole } from './common/enums';
import { CreateUserDto } from './user/dto/create-user.dto';
import { UpdatePasswordDto } from './user/dto/update-password.dto';
import { UpdateUserDto } from './user/dto/update-user.dto';

describe('DTO Validation', () => {
  it('fails when required CreateUserDto fields are missing', async () => {
    const dto = plainToInstance(CreateUserDto, {});
    const errors = await validate(dto);

    expect(errors.length).toBeGreaterThan(0);
  });

  it('fails when CreateUserDto role enum is invalid', async () => {
    const dto = plainToInstance(CreateUserDto, {
      login: 'user',
      password: 'pass',
      role: 'super-admin',
    });
    const errors = await validate(dto);

    expect(errors.length).toBeGreaterThan(0);
  });

  it('passes for a valid CreateUserDto payload', async () => {
    const dto = plainToInstance(CreateUserDto, {
      login: 'user',
      password: 'pass',
      role: UserRole.VIEWER,
    });
    const errors = await validate(dto);

    expect(errors).toHaveLength(0);
  });

  it('fails when required CreateArticleDto fields are missing', async () => {
    const dto = plainToInstance(CreateArticleDto, {});
    const errors = await validate(dto);

    expect(errors.length).toBeGreaterThan(0);
  });

  it('fails when CreateArticleDto status enum is invalid', async () => {
    const dto = plainToInstance(CreateArticleDto, {
      title: 'Title',
      content: 'Body',
      status: 'live',
    });
    const errors = await validate(dto);

    expect(errors.length).toBeGreaterThan(0);
  });

  it('passes for a valid CreateArticleDto payload', async () => {
    const dto = plainToInstance(CreateArticleDto, {
      title: 'Title',
      content: 'Body',
      status: ArticleStatus.DRAFT,
      tags: ['node'],
    });
    const errors = await validate(dto);

    expect(errors).toHaveLength(0);
  });

  it('fails when UpdateArticleDto status enum is invalid', async () => {
    const dto = plainToInstance(UpdateArticleDto, {
      status: 'invalid',
    });
    const errors = await validate(dto);

    expect(errors.length).toBeGreaterThan(0);
  });

  it('passes for a valid UpdateArticleDto payload', async () => {
    const dto = plainToInstance(UpdateArticleDto, {
      title: 'Updated title',
      status: ArticleStatus.PUBLISHED,
      tags: ['nestjs', 'vitest'],
    });
    const errors = await validate(dto);

    expect(errors).toHaveLength(0);
  });

  it('fails when required CreateCategoryDto fields are missing', async () => {
    const dto = plainToInstance(CreateCategoryDto, {});
    const errors = await validate(dto);

    expect(errors.length).toBeGreaterThan(0);
  });

  it('passes for valid category dto payloads', async () => {
    const createDto = plainToInstance(CreateCategoryDto, {
      name: 'Backend',
      description: 'Category',
    });
    const updateDto = plainToInstance(UpdateCategoryDto, {
      name: 'Backend Updated',
    });

    const [createErrors, updateErrors] = await Promise.all([
      validate(createDto),
      validate(updateDto),
    ]);

    expect(createErrors).toHaveLength(0);
    expect(updateErrors).toHaveLength(0);
  });

  it('fails for invalid CreateCommentDto articleId and passes for valid payload', async () => {
    const invalidDto = plainToInstance(CreateCommentDto, {
      content: 'Comment',
      articleId: 'not-uuid',
    });
    const validDto = plainToInstance(CreateCommentDto, {
      content: 'Comment',
      articleId: '550e8400-e29b-41d4-a716-446655440000',
      authorId: '123e4567-e89b-12d3-a456-426614174000',
    });

    const [invalidErrors, validErrors] = await Promise.all([
      validate(invalidDto),
      validate(validDto),
    ]);

    expect(invalidErrors.length).toBeGreaterThan(0);
    expect(validErrors).toHaveLength(0);
  });

  it('fails when required UpdatePasswordDto fields are missing and passes when valid', async () => {
    const invalidDto = plainToInstance(UpdatePasswordDto, {});
    const validDto = plainToInstance(UpdatePasswordDto, {
      oldPassword: 'old',
      newPassword: 'new',
    });

    const [invalidErrors, validErrors] = await Promise.all([
      validate(invalidDto),
      validate(validDto),
    ]);

    expect(invalidErrors.length).toBeGreaterThan(0);
    expect(validErrors).toHaveLength(0);
  });

  it('passes for valid optional-field DTOs (Auth, RefreshToken, UpdateUser)', async () => {
    const authDto = plainToInstance(AuthDto, {
      login: 'login',
      password: 'password',
    });
    const refreshDto = plainToInstance(RefreshTokenDto, {
      refreshToken: 'token-value',
    });
    const updateUserDto = plainToInstance(UpdateUserDto, {
      role: UserRole.EDITOR,
      oldPassword: 'old',
      newPassword: 'new',
    });

    const [authErrors, refreshErrors, updateUserErrors] = await Promise.all([
      validate(authDto),
      validate(refreshDto),
      validate(updateUserDto),
    ]);

    expect(authErrors).toHaveLength(0);
    expect(refreshErrors).toHaveLength(0);
    expect(updateUserErrors).toHaveLength(0);
  });
});
