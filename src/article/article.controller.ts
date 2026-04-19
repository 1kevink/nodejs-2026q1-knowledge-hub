import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiQuery } from '@nestjs/swagger';
import { ArticleService } from './article.service';
import { CreateArticleDto } from './dto/create-article.dto';
import { UpdateArticleDto } from './dto/update-article.dto';
import { UuidValidationPipe } from '../common/pipes/uuid-validation.pipe';
import { applyListQuery } from '../common/query-params';
import { GetUser } from '../auth/get-user.decorator';
import { UserRole } from '../common/enums';

@ApiTags('Article')
@Controller('article')
export class ArticleController {
  constructor(private readonly articleService: ArticleService) {}

  @Get()
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['draft', 'published', 'archived'],
  })
  @ApiQuery({ name: 'categoryId', required: false })
  @ApiQuery({ name: 'tag', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'sortBy', required: false })
  @ApiQuery({ name: 'order', required: false, enum: ['asc', 'desc'] })
  async findAll(
    @Query('status') status?: string,
    @Query('categoryId') categoryId?: string,
    @Query('tag') tag?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('sortBy') sortBy?: string,
    @Query('order') order?: string,
  ) {
    const items = await this.articleService.findAll({
      status,
      categoryId,
      tag,
    });
    return applyListQuery(items, { page, limit, sortBy, order });
  }

  @Get(':id')
  findById(@Param('id', UuidValidationPipe) id: string) {
    return this.articleService.findById(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateArticleDto, @GetUser() user: any) {
    if (user.role === UserRole.EDITOR) {
      dto.authorId = user.userId;
    }
    return this.articleService.create(dto);
  }

  @Put(':id')
  update(
    @Param('id', UuidValidationPipe) id: string,
    @Body() dto: UpdateArticleDto,
    @GetUser() user: any,
  ) {
    if (user.role === UserRole.EDITOR) {
      dto.authorId = user.userId;
    }
    return this.articleService.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  delete(@Param('id', UuidValidationPipe) id: string) {
    return this.articleService.delete(id);
  }
}
