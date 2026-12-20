import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { SessionEntity } from '../database/entities/session.entity';
import { SESSION_COOKIE } from './auth.constants';
import { hashToken } from './auth.service';

export interface ResolvedSession {
  accountId: string;
  tokenHash: string;
  expiresAt: Date;
}

@Injectable()
export class SessionLookupService {
  constructor(
    @InjectRepository(SessionEntity)
    private readonly sessions: Repository<SessionEntity>,
  ) {}

  /** Returns the live session for a raw token and removes it once expired. */
  async resolve(token: string | undefined): Promise<ResolvedSession | null> {
    if (!token) return null;
    const tokenHash = hashToken(token);
    const session = await this.sessions.findOneBy({ tokenHash });
    if (!session) return null;
    if (session.expiresAt.getTime() <= Date.now()) {
      await this.sessions.delete({ id: session.id });
      return null;
    }
    return {
      accountId: session.accountId,
      tokenHash,
      expiresAt: session.expiresAt,
    };
  }
}

/** Reads the session cookie from a raw `Cookie` header (Socket.IO handshake). */
export function readSessionCookie(
  header: string | undefined,
): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() !== SESSION_COOKIE) continue;
    try {
      return decodeURIComponent(part.slice(separator + 1).trim());
    } catch {
      return undefined;
    }
  }
  return undefined;
}
