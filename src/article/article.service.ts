import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Article } from '../common/interfaces';
import { ArticleStatus } from '../common/enums';
import { CreateArticleDto } from './dto/create-article.dto';
import { UpdateArticleDto } from './dto/update-article.dto';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class ArticleService {
  constructor(private readonly prisma: PrismaService) {}

  private readonly statusApiToDb: Record<ArticleStatus, string> = {
    [ArticleStatus.DRAFT]: 'DRAFT',
    [ArticleStatus.PUBLISHED]: 'PUBLISHED',
    [ArticleStatus.ARCHIVED]: 'ARCHIVED',
  };

  private readonly statusDbToApi: Record<string, ArticleStatus> = {
    DRAFT: ArticleStatus.DRAFT,
    PUBLISHED: ArticleStatus.PUBLISHED,
    ARCHIVED: ArticleStatus.ARCHIVED,
  };

  private toResponse(article: any): Article {
    return {
      ...article,
      status: this.statusDbToApi[article.status] ?? ArticleStatus.DRAFT,
      tags: article.tags?.map((tag: any) => tag.name) ?? [],
      createdAt: new Date(article.createdAt).getTime(),
      updatedAt: new Date(article.updatedAt).getTime(),
    };
  }

  async findAll(filters?: {
    status?: string;
    categoryId?: string;
    tag?: string;
  }): Promise<Article[]> {
    const where: any = {};
    if (filters?.status) {
      const normalized = filters.status.toLowerCase() as ArticleStatus;
      const dbStatus = this.statusApiToDb[normalized];
      if (!dbStatus) {
        return [];
      }
      where.status = dbStatus;
    }
    if (filters?.categoryId) {
      where.categoryId = filters.categoryId;
    }
    if (filters?.tag) {
      where.tags = {
        some: {
          name: filters.tag,
        },
      };
    }

    const articles = await this.prisma.client.article.findMany({
      where,
      include: {
        tags: { select: { name: true } },
      },
    });
    return articles.map((article: any) => this.toResponse(article));
  }

  async findById(id: string): Promise<Article> {
    const article = await this.prisma.client.article.findUnique({
      where: { id },
      include: {
        tags: { select: { name: true } },
      },
    });
    if (!article) {
      throw new NotFoundException(`Article with id ${id} not found`);
    }
    return this.toResponse(article);
  }

  async exists(id: string): Promise<boolean> {
    const article = await this.prisma.client.article.findUnique({
      where: { id },
      select: { id: true },
    });
    return Boolean(article);
  }

  async create(dto: CreateArticleDto): Promise<Article> {
    const status = dto.status ?? ArticleStatus.DRAFT;
    const data: any = {
      title: dto.title,
      content: dto.content,
      status: this.statusApiToDb[status],
      authorId: dto.authorId ?? null,
      categoryId: dto.categoryId ?? null,
      tags: {
        connectOrCreate: (dto.tags ?? []).map((name) => ({
          where: { name },
          create: { name },
        })),
      },
    };

    if (data.authorId) {
      const authorExists = await this.prisma.client.user.findUnique({
        where: { id: data.authorId },
        select: { id: true },
      });
      if (!authorExists) {
        data.authorId = null;
      }
    }

    if (data.categoryId) {
      const categoryExists = await this.prisma.client.category.findUnique({
        where: { id: data.categoryId },
        select: { id: true },
      });
      if (!categoryExists) {
        data.categoryId = null;
      }
    }

    const created = await this.prisma.client.article.create({
      data,
      include: {
        tags: { select: { name: true } },
      },
    });
    return this.toResponse(created);
  }

  async update(id: string, dto: UpdateArticleDto): Promise<Article> {
    const existing = await this.findById(id);

    const data: any = {};
    if (dto.title !== undefined) data.title = dto.title;
    if (dto.content !== undefined) data.content = dto.content;
    if (dto.status !== undefined) {
      const validNextStatuses: Record<ArticleStatus, ArticleStatus[]> = {
        [ArticleStatus.DRAFT]: [ArticleStatus.PUBLISHED],
        [ArticleStatus.PUBLISHED]: [ArticleStatus.ARCHIVED],
        [ArticleStatus.ARCHIVED]: [],
      };

      if (dto.status !== existing.status) {
        const canTransition = validNextStatuses[existing.status].includes(
          dto.status,
        );
        if (!canTransition) {
          throw new BadRequestException(
            `Invalid article status transition: ${existing.status} -> ${dto.status}`,
          );
        }
      }

      data.status = this.statusApiToDb[dto.status];
    }
    if (dto.authorId !== undefined) {
      data.authorId = dto.authorId ?? null;
      if (data.authorId) {
        const authorExists = await this.prisma.client.user.findUnique({
          where: { id: data.authorId },
          select: { id: true },
        });
        if (!authorExists) {
          data.authorId = null;
        }
      }
    }
    if (dto.categoryId !== undefined) {
      data.categoryId = dto.categoryId ?? null;
      if (data.categoryId) {
        const categoryExists = await this.prisma.client.category.findUnique({
          where: { id: data.categoryId },
          select: { id: true },
        });
        if (!categoryExists) {
          data.categoryId = null;
        }
      }
    }
    if (dto.tags !== undefined) {
      data.tags = {
        set: [],
        connectOrCreate: dto.tags.map((name) => ({
          where: { name },
          create: { name },
        })),
      };
    }

    const updated = await this.prisma.client.article.update({
      where: { id },
      data,
      include: {
        tags: { select: { name: true } },
      },
    });
    return this.toResponse(updated);
  }

  async delete(id: string): Promise<void> {
    try {
      await this.prisma.client.article.delete({ where: { id } });
    } catch (error: any) {
      if (error?.code === 'P2025') {
        throw new NotFoundException(`Article with id ${id} not found`);
      }
      throw error;
    }
  }
}
