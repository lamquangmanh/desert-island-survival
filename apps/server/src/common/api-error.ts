import { HttpException, HttpStatus } from '@nestjs/common';
import type { ErrorCode, ErrorParams } from './error-codes';

export interface ApiErrorBody {
  statusCode: number;
  code: ErrorCode;
  /** English developer message; clients translate `code` with `params`. */
  message: string;
  params: ErrorParams;
}

export class ApiError extends HttpException {
  constructor(
    status: HttpStatus,
    readonly code: ErrorCode,
    message: string,
    readonly params: ErrorParams = {},
  ) {
    const body: ApiErrorBody = { statusCode: status, code, message, params };
    super(body, status);
  }
}

const factory =
  (status: HttpStatus) =>
  (code: ErrorCode, message: string, params?: ErrorParams): ApiError =>
    new ApiError(status, code, message, params);

export const badRequest = factory(HttpStatus.BAD_REQUEST);
export const unauthorized = factory(HttpStatus.UNAUTHORIZED);
export const forbidden = factory(HttpStatus.FORBIDDEN);
export const notFound = factory(HttpStatus.NOT_FOUND);
export const conflict = factory(HttpStatus.CONFLICT);
export const unprocessable = factory(HttpStatus.UNPROCESSABLE_ENTITY);
export const tooManyRequests = factory(HttpStatus.TOO_MANY_REQUESTS);

const STATUS_CODES: Partial<Record<number, ErrorCode>> = {
  [HttpStatus.BAD_REQUEST]: 'VALIDATION_FAILED',
  [HttpStatus.UNAUTHORIZED]: 'AUTH_REQUIRED',
  [HttpStatus.FORBIDDEN]: 'FORBIDDEN',
  [HttpStatus.NOT_FOUND]: 'NOT_FOUND',
  [HttpStatus.CONFLICT]: 'STATE_CONFLICT',
  [HttpStatus.TOO_MANY_REQUESTS]: 'RATE_LIMITED',
};

/** Normalizes any thrown error into the public `{ code, params }` shape. */
export function toApiErrorBody(error: unknown): ApiErrorBody {
  if (error instanceof ApiError) return error.getResponse() as ApiErrorBody;
  if (error instanceof HttpException) {
    const status = error.getStatus();
    const response = error.getResponse();
    const raw =
      typeof response === 'object' && response !== null
        ? (response as { message?: unknown }).message
        : response;
    const details = Array.isArray(raw)
      ? raw.filter((item): item is string => typeof item === 'string')
      : [];
    return {
      statusCode: status,
      code: STATUS_CODES[status] ?? 'INTERNAL_ERROR',
      message:
        typeof raw === 'string' ? raw : details.join(' ') || error.message,
      params: details.length > 0 ? { details } : {},
    };
  }
  return {
    statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    code: 'INTERNAL_ERROR',
    message: 'Internal server error.',
    params: {},
  };
}
