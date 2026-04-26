import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { AppLoggerService } from './common/logger/app-logger.service';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const logger = app.get(AppLoggerService);
  app.useLogger(logger);
  app.useGlobalFilters(new GlobalExceptionFilter(logger));

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Knowledge Hub')
    .setDescription('REST API for the Knowledge Hub platform')
    .setVersion('1.0')
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('doc', app, document);

  registerProcessErrorHandlers(app, logger);

  const port = Number(process.env.PORT) || 4000;
  await app.listen(port, '0.0.0.0');
  logger.log(`Knowledge Hub API is running on port ${port}`, 'Bootstrap');
}

function registerProcessErrorHandlers(
  app: INestApplication,
  logger: AppLoggerService,
): void {
  let isShuttingDown = false;

  const shutdown = async (
    trigger: 'uncaughtException' | 'unhandledRejection',
    reason: unknown,
  ): Promise<void> => {
    if (isShuttingDown) {
      return;
    }
    isShuttingDown = true;

    const stack =
      reason instanceof Error ? reason.stack : JSON.stringify(reason);
    const message =
      reason instanceof Error ? reason.message : 'Unhandled process-level error';

    logger.error(
      {
        event: 'process_error',
        trigger,
        message,
      },
      stack,
      'Process',
    );

    try {
      await app.close();
      logger.warn('Application closed after fatal process error', 'Process');
    } catch (closeError) {
      const closeStack =
        closeError instanceof Error
          ? closeError.stack
          : JSON.stringify(closeError);

      logger.error(
        {
          event: 'shutdown_failure',
          message: 'Failed to close app gracefully',
        },
        closeStack,
        'Process',
      );
    } finally {
      process.exit(1);
    }
  };

  process.on('uncaughtException', (error) => {
    void shutdown('uncaughtException', error);
  });

  process.on('unhandledRejection', (reason) => {
    void shutdown('unhandledRejection', reason);
  });
}

void bootstrap();
