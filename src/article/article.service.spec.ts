import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ArticleStatus } from '../common/enums';
import { ArticleService } from './article.service';

describe('ArticleService', () => {
  let service: ArticleService;

  const prismaMock = {
    client: {
      article: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      user: {
        findUnique: vi.fn(),
      },
      category: {
        findUnique: vi.fn(),
      },
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        {
          provide: ArticleService,
          useFactory: () => new ArticleService(prismaMock as any),
        },
      ],
    }).compile();

    service = module.get<ArticleService>(ArticleService);
    vi.clearAllMocks();
  });

  it('builds filtering query by status, category and tag', async () => {
    prismaMock.client.article.findMany.mockResolvedValue([
      {
        id: 'a1',
        title: 'T1',
        content: 'C1',
        status: 'PUBLISHED',
        authorId: null,
        categoryId: 'cat-1',
        tags: [{ name: 'nestjs' }],
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      },
    ]);

    const result = await service.findAll({
      status: 'published',
      categoryId: 'cat-1',
      tag: 'nestjs',
    });

    expect(prismaMock.client.article.findMany).toHaveBeenCalledWith({
      where: {
        status: 'PUBLISHED',
        categoryId: 'cat-1',
        tags: {
          some: { name: 'nestjs' },
        },
      },
      include: {
        tags: { select: { name: true } },
      },
    });
    expect(result[0].status).toBe(ArticleStatus.PUBLISHED);
    expect(result[0].tags).toEqual(['nestjs']);
  });

  it('returns empty array for invalid status filter', async () => {
    const result = await service.findAll({ status: 'invalid-status' });

    expect(result).toEqual([]);
    expect(prismaMock.client.article.findMany).not.toHaveBeenCalled();
  });

  it('throws when trying to access non-existent article', async () => {
    prismaMock.client.article.findUnique.mockResolvedValue(null);

    await expect(service.findById('missing-article')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('returns article by id when it exists', async () => {
    prismaMock.client.article.findUnique.mockResolvedValue({
      id: 'a-existing',
      title: 'Existing',
      content: 'Body',
      status: 'DRAFT',
      authorId: null,
      categoryId: null,
      tags: [],
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    const result = await service.findById('a-existing');

    expect(result.id).toBe('a-existing');
    expect(result.status).toBe(ArticleStatus.DRAFT);
  });

  it('normalizes invalid author/category and maps tags on create', async () => {
    prismaMock.client.user.findUnique.mockResolvedValue(null);
    prismaMock.client.category.findUnique.mockResolvedValue(null);
    prismaMock.client.article.create.mockResolvedValue({
      id: 'a2',
      title: 'Title',
      content: 'Body',
      status: 'DRAFT',
      authorId: null,
      categoryId: null,
      tags: [{ name: 'node' }, { name: 'testing' }],
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    const result = await service.create({
      title: 'Title',
      content: 'Body',
      status: ArticleStatus.DRAFT,
      authorId: 'missing-user',
      categoryId: 'missing-category',
      tags: ['node', 'testing'],
    });

    expect(prismaMock.client.article.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        authorId: null,
        categoryId: null,
        tags: {
          connectOrCreate: [
            { where: { name: 'node' }, create: { name: 'node' } },
            { where: { name: 'testing' }, create: { name: 'testing' } },
          ],
        },
      }),
      include: { tags: { select: { name: true } } },
    });
    expect(result.tags).toEqual(['node', 'testing']);
  });

  it('keeps existing author/category on create when they exist', async () => {
    prismaMock.client.user.findUnique.mockResolvedValue({ id: 'user-1' });
    prismaMock.client.category.findUnique.mockResolvedValue({ id: 'cat-1' });
    prismaMock.client.article.create.mockResolvedValue({
      id: 'a-ok',
      title: 'Title',
      content: 'Body',
      status: 'DRAFT',
      authorId: 'user-1',
      categoryId: 'cat-1',
      tags: [],
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    await service.create({
      title: 'Title',
      content: 'Body',
      authorId: 'user-1',
      categoryId: 'cat-1',
    });

    expect(prismaMock.client.article.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        authorId: 'user-1',
        categoryId: 'cat-1',
      }),
      include: { tags: { select: { name: true } } },
    });
  });

  it('allows draft to published status transition', async () => {
    vi.spyOn(service, 'findById').mockResolvedValue({
      id: 'a3',
      title: 'Old',
      content: 'Old content',
      status: ArticleStatus.DRAFT,
      authorId: null,
      categoryId: null,
      tags: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    prismaMock.client.article.update.mockResolvedValue({
      id: 'a3',
      title: 'Old',
      content: 'Old content',
      status: 'PUBLISHED',
      authorId: null,
      categoryId: null,
      tags: [],
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    const result = await service.update('a3', { status: ArticleStatus.PUBLISHED });

    expect(prismaMock.client.article.update).toHaveBeenCalledWith({
      where: { id: 'a3' },
      data: { status: 'PUBLISHED' },
      include: { tags: { select: { name: true } } },
    });
    expect(result.status).toBe(ArticleStatus.PUBLISHED);
  });

  it('rejects invalid draft to archived transition', async () => {
    vi.spyOn(service, 'findById').mockResolvedValue({
      id: 'a4',
      title: 'Draft',
      content: 'Content',
      status: ArticleStatus.DRAFT,
      authorId: null,
      categoryId: null,
      tags: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    await expect(
      service.update('a4', { status: ArticleStatus.ARCHIVED }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('throws when trying to modify non-existent article', async () => {
    vi.spyOn(service, 'findById').mockRejectedValue(
      new NotFoundException('Article with id missing not found'),
    );

    await expect(
      service.update('missing', { title: 'Updated' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('resets and reassigns tags on update', async () => {
    vi.spyOn(service, 'findById').mockResolvedValue({
      id: 'a5',
      title: 'Article',
      content: 'Content',
      status: ArticleStatus.PUBLISHED,
      authorId: null,
      categoryId: null,
      tags: ['old'],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    prismaMock.client.article.update.mockResolvedValue({
      id: 'a5',
      title: 'Article',
      content: 'Content',
      status: 'PUBLISHED',
      authorId: null,
      categoryId: null,
      tags: [{ name: 'new' }],
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    await service.update('a5', { tags: ['new'] });

    expect(prismaMock.client.article.update).toHaveBeenCalledWith({
      where: { id: 'a5' },
      data: {
        tags: {
          set: [],
          connectOrCreate: [{ where: { name: 'new' }, create: { name: 'new' } }],
        },
      },
      include: { tags: { select: { name: true } } },
    });
  });

  it('updates article relations while normalizing invalid ids', async () => {
    vi.spyOn(service, 'findById').mockResolvedValue({
      id: 'a6',
      title: 'Article',
      content: 'Content',
      status: ArticleStatus.PUBLISHED,
      authorId: 'u1',
      categoryId: 'c1',
      tags: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    prismaMock.client.user.findUnique.mockResolvedValue(null);
    prismaMock.client.category.findUnique.mockResolvedValue(null);
    prismaMock.client.article.update.mockResolvedValue({
      id: 'a6',
      title: 'Renamed',
      content: 'Body',
      status: 'PUBLISHED',
      authorId: null,
      categoryId: null,
      tags: [],
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    await service.update('a6', {
      title: 'Renamed',
      content: 'Body',
      authorId: 'missing-user',
      categoryId: 'missing-cat',
    });

    expect(prismaMock.client.article.update).toHaveBeenCalledWith({
      where: { id: 'a6' },
      data: {
        title: 'Renamed',
        content: 'Body',
        authorId: null,
        categoryId: null,
      },
      include: { tags: { select: { name: true } } },
    });
  });

  it('returns article existence status', async () => {
    prismaMock.client.article.findUnique.mockResolvedValueOnce({ id: 'a1' });
    prismaMock.client.article.findUnique.mockResolvedValueOnce(null);

    await expect(service.exists('a1')).resolves.toBe(true);
    await expect(service.exists('missing')).resolves.toBe(false);
  });

  it('deletes existing article and maps prisma not found', async () => {
    prismaMock.client.article.delete.mockResolvedValueOnce(undefined);
    prismaMock.client.article.delete.mockRejectedValueOnce({ code: 'P2025' });

    await expect(service.delete('a9')).resolves.toBeUndefined();
    await expect(service.delete('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('rethrows unknown delete error', async () => {
    const prismaError = new Error('db down');
    prismaMock.client.article.delete.mockRejectedValue(prismaError);

    await expect(service.delete('a10')).rejects.toBe(prismaError);
  });
});
