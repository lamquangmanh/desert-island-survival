import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { toApiErrorBody } from './api-error';

/** Every REST error response carries a stable `code` the client can translate. */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    if (host.getType() !== 'http') throw exception;
    if (!(exception instanceof HttpException)) {
      this.logger.error(
        'Unhandled request error.',
        exception instanceof Error ? exception.stack : String(exception),
      );
    }
    const body = toApiErrorBody(exception);
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(body.statusCode)
      .json(body);
  }
}
