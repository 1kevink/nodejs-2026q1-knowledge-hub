import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { AppLoggerService } from '../logger/app-logger.service';
import { sanitizeLoggingData } from '../utils/sanitize-logging-data';

@Injectable()
export class LoggingMiddleware implements NestMiddleware {
  constructor(private readonly logger: AppLoggerService) {}

  use(req: Request, res: Response, next: NextFunction): void {
    const { method, originalUrl } = req;
    const start = Date.now();

    this.logger.log(
      {
        event: 'incoming_request',
        method,
        url: originalUrl,
        query: sanitizeLoggingData(req.query),
        body: sanitizeLoggingData(req.body),
      },
      'HTTP',
    );

    res.on('finish', () => {
      const { statusCode } = res;
      const duration = Date.now() - start;
      this.logger.log(
        {
          event: 'outgoing_response',
          method,
          url: originalUrl,
          statusCode,
          responseTimeMs: duration,
        },
        'HTTP',
      );
    });

    next();
  }
}
