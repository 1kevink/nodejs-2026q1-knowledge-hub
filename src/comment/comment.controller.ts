import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Body,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiQuery } from '@nestjs/swagger';
import { CommentService } from './comment.service';
import { CreateCommentDto } from './dto/create-comment.dto';
import { UuidValidationPipe } from '../common/pipes/uuid-validation.pipe';
import { applyListQuery } from '../common/query-params';
import { GetUser } from '../auth/get-user.decorator';
import { UserRole } from '../common/enums';

@ApiTags('Comment')
@Controller('comment')
export class CommentController {
  constructor(private readonly commentService: CommentService) {}

  @Get()
  @ApiQuery({ name: 'articleId', required: true })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'sortBy', required: false })
  @ApiQuery({ name: 'order', required: false, enum: ['asc', 'desc'] })
  async findByArticleId(
    @Query('articleId') articleId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('sortBy') sortBy?: string,
    @Query('order') order?: string,
  ) {
    const items = await this.commentService.findByArticleId(articleId);
    return applyListQuery(items, { page, limit, sortBy, order });
  }

  @Get(':id')
  findById(@Param('id', UuidValidationPipe) id: string) {
    return this.commentService.findById(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateCommentDto, @GetUser() user: any) {
    if (user.role === UserRole.EDITOR) {
      dto.authorId = user.userId;
    }
    return this.commentService.create(dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  delete(@Param('id', UuidValidationPipe) id: string) {
    return this.commentService.delete(id);
  }
}
