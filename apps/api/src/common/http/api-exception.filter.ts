import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Response } from 'express';
import type { CampaignProofRequest } from './request.types';

interface ErrorPayload {
  code?: string;
  message?: string | string[];
  details?: unknown;
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const context = host.switchToHttp();
    const request = context.getRequest<CampaignProofRequest>();
    const response = context.getResponse<Response>();
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;
    const exceptionResponse =
      exception instanceof HttpException ? exception.getResponse() : undefined;
    const payload: ErrorPayload =
      typeof exceptionResponse === 'object' && exceptionResponse !== null
        ? exceptionResponse
        : {};
    const rawMessage = payload.message;
    const message = Array.isArray(rawMessage)
      ? 'The request contains invalid fields.'
      : rawMessage ||
        (status === HttpStatus.INTERNAL_SERVER_ERROR
          ? 'An unexpected error occurred.'
          : 'The request could not be completed.');

    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      console.error(
        JSON.stringify({
          level: 'error',
          event: 'http.exception',
          requestId: request.requestId,
          method: request.method,
          route: request.originalUrl?.split('?')[0],
          status,
          error:
            exception instanceof Error ? exception.message : 'Unknown error',
          stack: exception instanceof Error ? exception.stack : undefined,
        }),
      );
    }

    response.status(status).json({
      error: {
        code:
          payload.code ||
          (status === HttpStatus.BAD_REQUEST
            ? 'INVALID_REQUEST'
            : `HTTP_${status}`),
        message,
        ...(Array.isArray(rawMessage)
          ? { details: { fields: rawMessage } }
          : {}),
        ...(payload.details !== undefined ? { details: payload.details } : {}),
        requestId: request.requestId,
      },
    });
  }
}
