import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { unauthorized } from '../common/api-error';
import type { Request } from 'express';
import { getSessionToken, type AuthenticatedRequest } from './auth.types';
import { SessionLookupService } from './session-lookup.service';

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly sessions: SessionLookupService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const token = getSessionToken(request);
    if (!token) throw unauthorized('AUTH_REQUIRED', 'Sign in to continue.');

    const session = await this.sessions.resolve(token);
    if (!session) {
      throw unauthorized('SESSION_EXPIRED', 'Session has expired.');
    }

    (request as AuthenticatedRequest).accountId = session.accountId;
    return true;
  }
}
