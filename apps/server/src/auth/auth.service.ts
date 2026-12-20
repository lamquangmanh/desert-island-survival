import { Injectable } from '@nestjs/common';
import { conflict, unauthorized } from '../common/api-error';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import * as argon2 from 'argon2';
import { createHash, randomBytes } from 'node:crypto';
import type { DataSource, EntityManager, Repository } from 'typeorm';
import { AccountEntity } from '../database/entities/account.entity';
import { IslandStateEntity } from '../database/entities/island-state.entity';
import { SessionEntity } from '../database/entities/session.entity';
import { createInitialIslandState } from '../game/island-state';
import { SESSION_TTL_MS } from './auth.constants';

export interface AuthSession {
  account: PublicAccount;
  token: string;
  expiresAt: Date;
}

export type PublicAccount = Pick<
  AccountEntity,
  'id' | 'username' | 'characterName'
>;

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(AccountEntity)
    private readonly accounts: Repository<AccountEntity>,
    @InjectRepository(SessionEntity)
    private readonly sessions: Repository<SessionEntity>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  async register(
    username: string,
    password: string,
    characterName: string,
  ): Promise<AuthSession> {
    const normalizedUsername = username.toLowerCase();
    const normalizedCharacterName = characterName.trim().normalize('NFC');
    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
    });

    try {
      return await this.dataSource.transaction(async (manager) => {
        const account = await manager.getRepository(AccountEntity).save(
          manager.getRepository(AccountEntity).create({
            username: normalizedUsername,
            characterName: normalizedCharacterName,
            passwordHash,
          }),
        );
        await manager.getRepository(IslandStateEntity).save({
          accountId: account.id,
          stateVersion: 0,
          islandLevel: 1,
          state: createInitialIslandState(),
        });
        return this.createSession(account, manager);
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw conflict('USERNAME_TAKEN', 'That username is already in use.');
      }
      throw error;
    }
  }

  async login(username: string, password: string): Promise<AuthSession> {
    const account = await this.accounts.findOneBy({
      username: username.toLowerCase(),
    });
    if (!account || !(await argon2.verify(account.passwordHash, password))) {
      throw unauthorized(
        'INVALID_CREDENTIALS',
        'Invalid username or password.',
      );
    }

    return this.createSession(account);
  }

  async logout(token: string | undefined): Promise<void> {
    if (!token) return;
    await this.sessions.delete({ tokenHash: hashToken(token) });
  }

  async getAccount(accountId: string): Promise<PublicAccount> {
    const account = await this.accounts.findOne({
      where: { id: accountId },
      select: { id: true, username: true, characterName: true },
    });
    if (!account)
      throw unauthorized('SESSION_EXPIRED', 'Session is no longer valid.');
    return account;
  }

  private async createSession(
    account: PublicAccount,
    manager?: EntityManager,
  ): Promise<AuthSession> {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
    const sessionRepository = manager
      ? manager.getRepository(SessionEntity)
      : this.sessions;
    await sessionRepository.save(
      sessionRepository.create({
        accountId: account.id,
        tokenHash: hashToken(token),
        expiresAt,
      }),
    );
    return {
      account: {
        id: account.id,
        username: account.username,
        characterName: account.characterName,
      },
      token,
      expiresAt,
    };
  }
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === '23505'
  );
}
