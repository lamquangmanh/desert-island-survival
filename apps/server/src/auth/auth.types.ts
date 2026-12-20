import type { Request } from 'express';
import { SESSION_COOKIE } from './auth.constants';

export type AuthenticatedRequest = Request & {
  accountId: string;
};

export function getSessionToken(request: Request): string | undefined {
  const cookies: unknown = request.cookies;
  if (typeof cookies !== 'object' || cookies === null) return undefined;
  const token = (cookies as Record<string, unknown>)[SESSION_COOKIE];
  return typeof token === 'string' ? token : undefined;
}
