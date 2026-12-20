import { Injectable } from '@nestjs/common';
import { badRequest, conflict, forbidden, notFound } from '../common/api-error';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { Brackets, DataSource, In, IsNull, Repository } from 'typeorm';
import { AccountBlockEntity } from '../database/entities/account-block.entity';
import { AccountMuteEntity } from '../database/entities/account-mute.entity';
import { AccountEntity } from '../database/entities/account.entity';
import { ChatMessageEntity } from '../database/entities/chat-message.entity';
import { FriendshipEntity } from '../database/entities/friendship.entity';
import { ReportEntity } from '../database/entities/report.entity';
import { RealtimeService } from '../realtime/realtime.service';
import { AuditService } from './audit.service';
import { ChatRateLimiter } from './chat-rate-limiter';
import type { ReportDto } from './dto/social.dto';
import { ModerationService } from './moderation.service';

const MAX_RELATIONSHIPS = 100;
const HISTORY_LIMIT = 50;
export const AUTO_HIDE_REPORT_THRESHOLD = 3;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface PublicPlayer {
  accountId: string;
  username: string;
  characterName: string;
}

export interface FriendView extends PublicPlayer {
  online: boolean;
}

export interface SocialOverview {
  friends: FriendView[];
  incoming: PublicPlayer[];
  outgoing: PublicPlayer[];
  blocked: PublicPlayer[];
  muted: PublicPlayer[];
}

export interface ChatMessageView {
  id: string;
  channel: 'world' | 'direct';
  sender: PublicPlayer;
  recipientId: string | null;
  body: string;
  createdAt: string;
}

@Injectable()
export class SocialService {
  constructor(
    @InjectRepository(AccountEntity)
    private readonly accounts: Repository<AccountEntity>,
    @InjectRepository(FriendshipEntity)
    private readonly friendships: Repository<FriendshipEntity>,
    @InjectRepository(AccountBlockEntity)
    private readonly blocks: Repository<AccountBlockEntity>,
    @InjectRepository(AccountMuteEntity)
    private readonly mutes: Repository<AccountMuteEntity>,
    @InjectRepository(ChatMessageEntity)
    private readonly messages: Repository<ChatMessageEntity>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly realtime: RealtimeService,
    private readonly moderation: ModerationService,
    private readonly limiter: ChatRateLimiter,
    private readonly audit: AuditService,
  ) {}

  async overview(accountId: string): Promise<SocialOverview> {
    const [friendships, blocks, mutes] = await Promise.all([
      this.friendships.find({
        where: [{ requesterId: accountId }, { addresseeId: accountId }],
        order: { createdAt: 'ASC' },
      }),
      this.blocks.findBy({ blockerId: accountId }),
      this.mutes.findBy({ muterId: accountId }),
    ]);
    const players = await this.players([
      ...friendships.map((friendship) => otherParty(friendship, accountId)),
      ...blocks.map((block) => block.blockedId),
      ...mutes.map((mute) => mute.mutedId),
    ]);
    const lookup = (id: string) => players.get(id);
    const present = <T>(value: T | undefined): value is T =>
      value !== undefined;

    return {
      friends: friendships
        .filter((friendship) => friendship.status === 'accepted')
        .map((friendship) => lookup(otherParty(friendship, accountId)))
        .filter(present)
        .map((player) => ({
          ...player,
          online: this.realtime.isOnline(player.accountId),
        })),
      incoming: friendships
        .filter(
          (friendship) =>
            friendship.status === 'pending' &&
            friendship.addresseeId === accountId,
        )
        .map((friendship) => lookup(friendship.requesterId))
        .filter(present),
      outgoing: friendships
        .filter(
          (friendship) =>
            friendship.status === 'pending' &&
            friendship.requesterId === accountId,
        )
        .map((friendship) => lookup(friendship.addresseeId))
        .filter(present),
      blocked: blocks.map((block) => lookup(block.blockedId)).filter(present),
      muted: mutes.map((mute) => lookup(mute.mutedId)).filter(present),
    };
  }

  async requestFriend(
    accountId: string,
    username: string,
  ): Promise<SocialOverview> {
    const target = await this.accounts.findOne({
      where: { username: username.toLowerCase() },
      select: { id: true },
    });
    if (!target) throw notFound('PLAYER_NOT_FOUND', 'Player not found.');
    if (target.id === accountId) {
      throw badRequest('CANNOT_TARGET_SELF', 'You cannot add yourself.');
    }
    if (await this.isBlockedEitherWay(accountId, target.id)) {
      throw forbidden('PLAYER_BLOCKED', 'Cannot befriend this player.');
    }

    const existing = await this.findFriendship(accountId, target.id);
    if (existing?.status === 'accepted') {
      throw conflict('ALREADY_FRIENDS', 'Already friends.');
    }
    if (existing?.requesterId === accountId) {
      throw conflict('FRIEND_REQUEST_EXISTS', 'Friend request already sent.');
    }
    if (existing) return this.acceptFriend(accountId, target.id);

    const relationshipCount = await this.friendships.count({
      where: [{ requesterId: accountId }, { addresseeId: accountId }],
    });
    if (relationshipCount >= MAX_RELATIONSHIPS) {
      throw conflict('FRIEND_LIMIT', 'Friend list is full.', {
        limit: MAX_RELATIONSHIPS,
      });
    }
    try {
      await this.friendships.insert({
        requesterId: accountId,
        addresseeId: target.id,
        status: 'pending',
        respondedAt: null,
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw conflict(
          'FRIEND_REQUEST_EXISTS',
          'Friend request already exists.',
        );
      }
      throw error;
    }
    this.notifySocialChange(accountId, target.id);
    return this.overview(accountId);
  }

  async acceptFriend(
    accountId: string,
    requesterId: string,
  ): Promise<SocialOverview> {
    const result = await this.friendships.update(
      { requesterId, addresseeId: accountId, status: 'pending' },
      { status: 'accepted', respondedAt: new Date() },
    );
    if (!result.affected) {
      throw notFound('FRIEND_REQUEST_NOT_FOUND', 'Friend request not found.');
    }
    this.notifySocialChange(accountId, requesterId);
    this.realtime.emitToAccount(accountId, 'presence:update', {
      accountId: requesterId,
      online: this.realtime.isOnline(requesterId),
    });
    this.realtime.emitToAccount(requesterId, 'presence:update', {
      accountId,
      online: this.realtime.isOnline(accountId),
    });
    return this.overview(accountId);
  }

  async removeFriend(
    accountId: string,
    otherId: string,
  ): Promise<SocialOverview> {
    const existing = await this.findFriendship(accountId, otherId);
    if (!existing) {
      throw notFound('FRIENDSHIP_NOT_FOUND', 'No friendship exists.');
    }
    await this.friendships.delete({ id: existing.id });
    this.notifySocialChange(accountId, otherId);
    return this.overview(accountId);
  }

  async block(accountId: string, otherId: string): Promise<SocialOverview> {
    await this.requireOtherAccount(accountId, otherId);
    await this.dataSource.transaction(async (manager) => {
      await manager
        .getRepository(AccountBlockEntity)
        .createQueryBuilder()
        .insert()
        .values({ blockerId: accountId, blockedId: otherId })
        .orIgnore()
        .execute();
      const friendship = await this.findFriendship(
        accountId,
        otherId,
        manager.getRepository(FriendshipEntity),
      );
      if (friendship) {
        await manager.getRepository(FriendshipEntity).delete({
          id: friendship.id,
        });
      }
      await this.audit.record(
        'social.block',
        { actorAccountId: accountId, subjectAccountId: otherId },
        manager,
      );
    });
    this.notifySocialChange(accountId, otherId);
    return this.overview(accountId);
  }

  async unblock(accountId: string, otherId: string): Promise<SocialOverview> {
    await this.blocks.delete({ blockerId: accountId, blockedId: otherId });
    this.notifySocialChange(accountId, otherId);
    return this.overview(accountId);
  }

  async mute(accountId: string, otherId: string): Promise<SocialOverview> {
    await this.requireOtherAccount(accountId, otherId);
    await this.mutes
      .createQueryBuilder()
      .insert()
      .values({ muterId: accountId, mutedId: otherId })
      .orIgnore()
      .execute();
    this.realtime.emitToAccount(accountId, 'social:update', {});
    return this.overview(accountId);
  }

  async unmute(accountId: string, otherId: string): Promise<SocialOverview> {
    await this.mutes.delete({ muterId: accountId, mutedId: otherId });
    this.realtime.emitToAccount(accountId, 'social:update', {});
    return this.overview(accountId);
  }

  async worldHistory(accountId: string): Promise<ChatMessageView[]> {
    const hidden = await this.hiddenSenders(accountId);
    const query = this.messages
      .createQueryBuilder('message')
      .where('message.channel = :channel', { channel: 'world' })
      .andWhere('message.hiddenAt IS NULL')
      .orderBy('message.createdAt', 'DESC')
      .limit(HISTORY_LIMIT);
    if (hidden.size > 0) {
      query.andWhere('message.senderId NOT IN (:...hidden)', {
        hidden: [...hidden],
      });
    }
    return this.present((await query.getMany()).reverse());
  }

  async directHistory(
    accountId: string,
    otherId: string,
  ): Promise<ChatMessageView[]> {
    const hidden = await this.hiddenSenders(accountId);
    const rows = await this.messages
      .createQueryBuilder('message')
      .where('message.channel = :channel', { channel: 'direct' })
      .andWhere('message.hiddenAt IS NULL')
      .andWhere(
        new Brackets((pair) => {
          pair
            .where('message.senderId = :me AND message.recipientId = :other', {
              me: accountId,
              other: otherId,
            })
            .orWhere(
              'message.senderId = :other AND message.recipientId = :me',
              { me: accountId, other: otherId },
            );
        }),
      )
      .orderBy('message.createdAt', 'DESC')
      .limit(HISTORY_LIMIT)
      .getMany();
    return this.present(
      rows.reverse().filter((message) => !hidden.has(message.senderId)),
    );
  }

  async sendWorld(accountId: string, raw: unknown): Promise<ChatMessageView> {
    this.limiter.consume(`world:${accountId}`, 5, 10_000);
    const { body, masked } = this.moderation.review(raw);
    this.limiter.rejectDuplicate(`world:${accountId}`, body);
    const saved = await this.messages.save(
      this.messages.create({
        channel: 'world',
        senderId: accountId,
        recipientId: null,
        body,
        hiddenAt: null,
      }),
    );
    if (masked) await this.recordMasked(accountId, saved.id);
    const [view] = await this.present([saved]);
    this.realtime.broadcastExcept(
      await this.excludedRecipients(accountId),
      'chat:world:message',
      view,
    );
    return view;
  }

  async sendDirect(
    accountId: string,
    recipientId: unknown,
    raw: unknown,
  ): Promise<ChatMessageView> {
    if (typeof recipientId !== 'string' || !UUID_PATTERN.test(recipientId)) {
      throw badRequest('INVALID_RECIPIENT', 'Invalid recipient.');
    }
    this.limiter.consume(`direct:${accountId}`, 8, 10_000);
    if (await this.isBlockedEitherWay(accountId, recipientId)) {
      throw forbidden('PLAYER_BLOCKED', 'Cannot message this player.');
    }
    const friendship = await this.findFriendship(accountId, recipientId);
    if (friendship?.status !== 'accepted') {
      throw forbidden(
        'FRIENDS_ONLY_MESSAGES',
        'Direct messages are limited to friends.',
      );
    }
    const { body, masked } = this.moderation.review(raw);
    this.limiter.rejectDuplicate(`direct:${accountId}:${recipientId}`, body);
    const saved = await this.messages.save(
      this.messages.create({
        channel: 'direct',
        senderId: accountId,
        recipientId,
        body,
        hiddenAt: null,
      }),
    );
    if (masked) await this.recordMasked(accountId, saved.id);
    const [view] = await this.present([saved]);
    this.realtime.emitToAccount(accountId, 'chat:direct:message', view);
    const muted = await this.mutes.existsBy({
      muterId: recipientId,
      mutedId: accountId,
    });
    if (!muted) {
      this.realtime.emitToAccount(recipientId, 'chat:direct:message', view);
    }
    return view;
  }

  async report(
    accountId: string,
    input: ReportDto,
  ): Promise<{ reportId: string; messageHidden: boolean }> {
    await this.requireOtherAccount(accountId, input.accountId);
    let message: ChatMessageEntity | null = null;
    if (input.messageId) {
      message = await this.messages.findOneBy({ id: input.messageId });
      const visible =
        message &&
        (message.channel === 'world' ||
          message.senderId === accountId ||
          message.recipientId === accountId);
      if (!message || !visible) {
        throw notFound('MESSAGE_NOT_FOUND', 'Message not found.');
      }
      if (message.senderId !== input.accountId) {
        throw badRequest(
          'REPORT_MESSAGE_MISMATCH',
          'The message does not belong to the reported player.',
        );
      }
    }

    let reportId = '';
    let messageHidden = false;
    try {
      await this.dataSource.transaction(async (manager) => {
        const reports = manager.getRepository(ReportEntity);
        const inserted = await reports.insert({
          reporterId: accountId,
          reportedAccountId: input.accountId,
          messageId: message?.id ?? null,
          reason: input.reason,
          details: input.details?.trim() || null,
          status: 'open',
        });
        reportId = String(inserted.identifiers[0]?.id);
        await this.audit.record(
          'report.created',
          {
            actorAccountId: accountId,
            subjectAccountId: input.accountId,
            details: {
              reportId,
              reason: input.reason,
              messageId: message?.id ?? null,
            },
          },
          manager,
        );
        if (!message) return;
        const reporters = await reports.countBy({ messageId: message.id });
        if (reporters < AUTO_HIDE_REPORT_THRESHOLD) return;
        const hidden = await manager
          .getRepository(ChatMessageEntity)
          .update(
            { id: message.id, hiddenAt: IsNull() },
            { hiddenAt: new Date() },
          );
        if (!hidden.affected) return;
        messageHidden = true;
        await this.audit.record(
          'chat.auto_hidden',
          {
            subjectAccountId: message.senderId,
            details: { messageId: message.id, reports: reporters },
          },
          manager,
        );
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw conflict('ALREADY_REPORTED', 'Message already reported.');
      }
      throw error;
    }

    if (message && messageHidden) {
      const payload = { messageId: message.id };
      if (message.channel === 'world') {
        this.realtime.broadcastExcept([], 'chat:hidden', payload);
      } else if (message.recipientId) {
        this.realtime.emitToAccounts(
          [message.senderId, message.recipientId],
          'chat:hidden',
          payload,
        );
      }
    }
    return { reportId, messageHidden };
  }

  async acceptedFriendIds(accountId: string): Promise<string[]> {
    const friendships = await this.friendships.find({
      where: [
        { requesterId: accountId, status: 'accepted' },
        { addresseeId: accountId, status: 'accepted' },
      ],
    });
    return friendships.map((friendship) => otherParty(friendship, accountId));
  }

  async visibleHarborPlayers(
    accountId: string,
  ): Promise<Array<PublicPlayer & { x: number; z: number; revision: number }>> {
    const hidden = await this.hiddenSenders(accountId);
    const ids = this.realtime
      .harborAccounts()
      .filter((id) => id !== accountId && !hidden.has(id));
    const players = await this.players(ids);
    return [...players.values()].flatMap((player) => {
      const position = this.realtime.harborPosition(player.accountId);
      return position ? [{ ...player, ...position }] : [];
    });
  }

  async harborRecipients(senderId: string): Promise<string[]> {
    const excluded = new Set(await this.excludedRecipients(senderId));
    return this.realtime.harborAccounts().filter((id) => !excluded.has(id));
  }

  /** Senders whose messages this account must not receive. */
  private async hiddenSenders(accountId: string): Promise<Set<string>> {
    const [mutes, blocks] = await Promise.all([
      this.mutes.findBy({ muterId: accountId }),
      this.blocks.find({
        where: [{ blockerId: accountId }, { blockedId: accountId }],
      }),
    ]);
    return new Set([
      ...mutes.map((mute) => mute.mutedId),
      ...blocks.map((block) =>
        block.blockerId === accountId ? block.blockedId : block.blockerId,
      ),
    ]);
  }

  /** Accounts that must not receive this sender's world messages. */
  private async excludedRecipients(senderId: string): Promise<string[]> {
    const [mutes, blocks] = await Promise.all([
      this.mutes.findBy({ mutedId: senderId }),
      this.blocks.find({
        where: [{ blockerId: senderId }, { blockedId: senderId }],
      }),
    ]);
    return [
      ...mutes.map((mute) => mute.muterId),
      ...blocks.map((block) =>
        block.blockerId === senderId ? block.blockedId : block.blockerId,
      ),
    ];
  }

  private async isBlockedEitherWay(a: string, b: string): Promise<boolean> {
    return this.blocks.exists({
      where: [
        { blockerId: a, blockedId: b },
        { blockerId: b, blockedId: a },
      ],
    });
  }

  private findFriendship(
    a: string,
    b: string,
    repository = this.friendships,
  ): Promise<FriendshipEntity | null> {
    return repository.findOne({
      where: [
        { requesterId: a, addresseeId: b },
        { requesterId: b, addresseeId: a },
      ],
    });
  }

  private async requireOtherAccount(
    accountId: string,
    otherId: string,
  ): Promise<void> {
    if (accountId === otherId) {
      throw badRequest('CANNOT_TARGET_SELF', 'You cannot target yourself.');
    }
    if (!(await this.accounts.existsBy({ id: otherId }))) {
      throw notFound('PLAYER_NOT_FOUND', 'Player not found.');
    }
  }

  private async players(ids: string[]): Promise<Map<string, PublicPlayer>> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return new Map();
    const rows = await this.accounts.find({
      where: { id: In(unique) },
      select: { id: true, username: true, characterName: true },
    });
    return new Map(
      rows.map((row) => [
        row.id,
        {
          accountId: row.id,
          username: row.username,
          characterName: row.characterName,
        },
      ]),
    );
  }

  private async present(
    messages: ChatMessageEntity[],
  ): Promise<ChatMessageView[]> {
    const senders = await this.players(
      messages.map((message) => message.senderId),
    );
    return messages.flatMap((message) => {
      const sender = senders.get(message.senderId);
      if (!sender) return [];
      return [
        {
          id: message.id,
          channel: message.channel,
          sender,
          recipientId: message.recipientId,
          body: message.body,
          createdAt: message.createdAt.toISOString(),
        },
      ];
    });
  }

  private notifySocialChange(a: string, b: string): void {
    this.realtime.emitToAccounts([a, b], 'social:update', {});
  }

  private recordMasked(accountId: string, messageId: string): Promise<void> {
    return this.audit.record('chat.masked', {
      actorAccountId: accountId,
      details: { messageId },
    });
  }
}

function otherParty(friendship: FriendshipEntity, accountId: string): string {
  return friendship.requesterId === accountId
    ? friendship.addresseeId
    : friendship.requesterId;
}

function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const candidate = error as {
    code?: unknown;
    driverError?: { code?: unknown };
  };
  return candidate.code === '23505' || candidate.driverError?.code === '23505';
}
