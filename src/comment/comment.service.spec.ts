import {
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CommentService } from './comment.service';

describe('CommentService', () => {
  let service: CommentService;

  const prismaMock = {
    client: {
      comment: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
        create: vi.fn(),
        delete: vi.fn(),
      },
      article: {
        findUnique: vi.fn(),
      },
      user: {
        findUnique: vi.fn(),
      },
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        {
          provide: CommentService,
          useFactory: () => new CommentService(prismaMock as any),
        },
      ],
    }).compile();

    service = module.get<CommentService>(CommentService);
    vi.clearAllMocks();
  });

  it('throws UnprocessableEntityException when article does not exist', async () => {
    prismaMock.client.article.findUnique.mockResolvedValue(null);

    await expect(
      service.create({
        content: 'comment',
        articleId: 'missing-article',
        authorId: 'u1',
      }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('creates comment with null author if author not found', async () => {
    prismaMock.client.article.findUnique.mockResolvedValue({ id: 'a1' });
    prismaMock.client.user.findUnique.mockResolvedValue(null);
    prismaMock.client.comment.create.mockResolvedValue({
      id: 'cm1',
      content: 'comment',
      articleId: 'a1',
      authorId: null,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    const result = await service.create({
      content: 'comment',
      articleId: 'a1',
      authorId: 'missing-user',
    });

    expect(prismaMock.client.comment.create).toHaveBeenCalledWith({
      data: {
        content: 'comment',
        articleId: 'a1',
        authorId: null,
      },
    });
    expect(result.authorId).toBeNull();
  });

  it('throws NotFoundException when comment id does not exist', async () => {
    prismaMock.client.comment.findUnique.mockResolvedValue(null);

    await expect(service.findById('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
