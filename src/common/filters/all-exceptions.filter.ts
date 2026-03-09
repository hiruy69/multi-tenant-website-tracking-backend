import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  constructor(private readonly httpAdapterHost: HttpAdapterHost) {}

  catch(exception: unknown, host: ArgumentsHost) {
    const { httpAdapter } = this.httpAdapterHost;
    const ctx = host.switchToHttp();

    const isHttpException = exception instanceof HttpException;
    const statusCode = isHttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    const message = isHttpException
      ? ((exception.getResponse() as any).message ?? exception.message)
      : 'Internal server error';

    const error = isHttpException
      ? ((exception.getResponse() as any).error ??
        HttpStatus[statusCode] ??
        'Error')
      : 'Internal Server Error';

    this.logger.error(
      `${statusCode} ${error}: ${JSON.stringify(message)}`,
      exception instanceof Error ? exception.stack : undefined,
    );

    const body = {
      statusCode,
      error: {
        message,
      },
      data: null,
    };

    httpAdapter.reply(ctx.getResponse(), body, statusCode);
  }
}
