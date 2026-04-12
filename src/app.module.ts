import { Module, NestModule, MiddlewareConsumer } from '@nestjs/common';
import { UserModule } from './user/user.module';
import { ArticleModule } from './article/article.module';
import { CategoryModule } from './category/category.module';
import { CommentModule } from './comment/comment.module';
import { DatabaseModule } from './database/database.module';
import { LoggingMiddleware } from './common/middleware/logging.middleware';

@Module({
  imports: [
    DatabaseModule,
    UserModule,
    ArticleModule,
    CategoryModule,
    CommentModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(LoggingMiddleware).forRoutes('*');
  }
}
