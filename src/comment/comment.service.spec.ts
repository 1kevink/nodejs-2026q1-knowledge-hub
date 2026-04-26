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

  it('finds comment by id when it exists', async () => {
    prismaMock.client.comment.findUnique.mockResolvedValue({
      id: 'cm-ok',
      content: 'Found',
      articleId: 'a-ok',
      authorId: null,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    const result = await service.findById('cm-ok');

    expect(result.id).toBe('cm-ok');
  });

  it('returns comments by article id', async () => {
    prismaMock.client.comment.findMany.mockResolvedValue([
      {
        id: 'cm2',
        content: 'Nice',
        articleId: 'a2',
        authorId: null,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      },
    ]);

    const result = await service.findByArticleId('a2');

    expect(prismaMock.client.comment.findMany).toHaveBeenCalledWith({
      where: { articleId: 'a2' },
    });
    expect(result[0].articleId).toBe('a2');
  });

  it('deletes existing comment', async () => {
    prismaMock.client.comment.delete.mockResolvedValue(undefined);

    await expect(service.delete('cm2')).resolves.toBeUndefined();
  });

  it('creates comment with existing author id', async () => {
    prismaMock.client.article.findUnique.mockResolvedValue({ id: 'a3' });
    prismaMock.client.user.findUnique.mockResolvedValue({ id: 'u3' });
    prismaMock.client.comment.create.mockResolvedValue({
      id: 'cm3',
      content: 'Hello',
      articleId: 'a3',
      authorId: 'u3',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    const result = await service.create({
      content: 'Hello',
      articleId: 'a3',
      authorId: 'u3',
    });

    expect(result.authorId).toBe('u3');
  });

  it('rethrows unknown delete error', async () => {
    const prismaError = new Error('db crash');
    prismaMock.client.comment.delete.mockRejectedValue(prismaError);

    await expect(service.delete('cm4')).rejects.toBe(prismaError);
  });

  it('maps prisma P2025 to NotFoundException on delete', async () => {
    prismaMock.client.comment.delete.mockRejectedValue({ code: 'P2025' });

    await expect(service.delete('missing-comment')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
