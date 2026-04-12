import {
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Comment } from '../common/interfaces';
import { CreateCommentDto } from './dto/create-comment.dto';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class CommentService {
  constructor(private readonly prisma: PrismaService) {}

  private toResponse(comment: any): Comment {
    return {
      ...comment,
      authorId: comment.authorId ?? null,
      createdAt: new Date(comment.createdAt).getTime(),
    };
  }

  async findByArticleId(articleId: string): Promise<Comment[]> {
    const comments = await this.prisma.client.comment.findMany({
      where: { articleId },
    });
    return comments.map((comment: any) => this.toResponse(comment));
  }

  async findById(id: string): Promise<Comment> {
    const comment = await this.prisma.client.comment.findUnique({
      where: { id },
    });
    if (!comment) {
      throw new NotFoundException(`Comment with id ${id} not found`);
    }
    return this.toResponse(comment);
  }

  async create(dto: CreateCommentDto): Promise<Comment> {
    const articleExists = await this.prisma.client.article.findUnique({
      where: { id: dto.articleId },
      select: { id: true },
    });
    if (!articleExists) {
      throw new UnprocessableEntityException(
        `Article with id ${dto.articleId} does not exist`,
      );
    }

    let authorId: string | null = dto.authorId ?? null;
    if (authorId) {
      const authorExists = await this.prisma.client.user.findUnique({
        where: { id: authorId },
        select: { id: true },
      });
      if (!authorExists) {
        authorId = null;
      }
    }

    const created = await this.prisma.client.comment.create({
      data: {
        content: dto.content,
        articleId: dto.articleId,
        authorId,
      },
    });
    return this.toResponse(created);
  }

  async delete(id: string): Promise<void> {
    try {
      await this.prisma.client.comment.delete({ where: { id } });
    } catch (error: any) {
      if (error?.code === 'P2025') {
        throw new NotFoundException(`Comment with id ${id} not found`);
      }
      throw error;
    }
  }
}
