import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { HttpError } from '../errors/http.errors';
import { AppLoggerService } from '../logger/app-logger.service';
import { sanitizeLoggingData } from '../utils/sanitize-logging-data';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  constructor(private readonly logger: AppLoggerService) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const request = context.getRequest<Request>();
    const response = context.getResponse<Response>();

    const statusCode = this.resolveStatusCode(exception);
    const errorLabel = this.resolveErrorLabel(exception, statusCode);
    const message = this.resolveClientMessage(exception, statusCode);

    const errorStack =
      exception instanceof Error ? exception.stack : JSON.stringify(exception);

    this.logger.error(
      {
        event: 'request_error',
        method: request.method,
        url: request.originalUrl,
        statusCode,
        error: errorLabel,
        message,
        query: sanitizeLoggingData(request.query),
        body: sanitizeLoggingData(request.body),
      },
      errorStack,
      'Exceptions',
    );

    response.status(statusCode).json({
      statusCode,
      error: errorLabel,
      message,
    });
  }

  private resolveStatusCode(exception: unknown): number {
    if (exception instanceof HttpError) {
      return exception.statusCode;
    }

    if (exception instanceof HttpException) {
      return exception.getStatus();
    }

    return HttpStatus.INTERNAL_SERVER_ERROR;
  }

  private resolveErrorLabel(exception: unknown, statusCode: number): string {
    if (exception instanceof HttpError) {
      return exception.name;
    }

    if (exception instanceof HttpException) {
      const response = exception.getResponse();
      if (typeof response === 'object' && response && 'error' in response) {
        return String(response.error);
      }

      return exception.name;
    }

    if (statusCode === HttpStatus.INTERNAL_SERVER_ERROR) {
      return 'Internal Server Error';
    }

    return 'Error';
  }

  private resolveClientMessage(exception: unknown, statusCode: number): string {
    if (exception instanceof HttpError) {
      return exception.message;
    }

    if (exception instanceof HttpException) {
      const response = exception.getResponse();
      if (typeof response === 'string') {
        return response;
      }

      if (typeof response === 'object' && response && 'message' in response) {
        const responseMessage = response.message;
        if (Array.isArray(responseMessage)) {
          return responseMessage.join(', ');
        }
        return String(responseMessage);
      }

      return exception.message;
    }

    if (statusCode === HttpStatus.INTERNAL_SERVER_ERROR) {
      return 'An unexpected error occurred';
    }

    return 'Request failed';
  }
}
