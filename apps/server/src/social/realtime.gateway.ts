import { Logger, OnModuleDestroy } from '@nestjs/common';
import { badRequest, conflict, toApiErrorBody } from '../common/api-error';
import type { ErrorCode, ErrorParams } from '../common/error-codes';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import {
  readSessionCookie,
  SessionLookupService,
} from '../auth/session-lookup.service';
import { GameService } from '../game/game.service';
import { GameClock } from '../game/game-clock';
import {
  accountRoom,
  HARBOR_ROOM,
  MARKET_ROOM,
  RealtimeService,
} from '../realtime/realtime.service';
import { ChatRateLimiter } from './chat-rate-limiter';
import { SocialService } from './social.service';

interface SocketSession {
  accountId: string;
  tokenHash: string;
  expiresAt: number;
  harborGeneration?: number;
  harborWanted?: boolean;
  marketGeneration?: number;
  marketWanted?: boolean;
  wildlifeActiveAt?: number;
}

export type Ack<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; code: ErrorCode; params: ErrorParams };

export const SOCKET_PATH = '/api/socket.io';

@WebSocketGateway({
  path: SOCKET_PATH,
  cors: {
    origin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
    credentials: true,
  },
})
export class RealtimeGateway
  implements OnGatewayInit, OnGatewayDisconnect, OnModuleDestroy
{
  private readonly logger = new Logger(RealtimeGateway.name);
  private closing = false;
  private wildlifeTimer: ReturnType<typeof setInterval> | null = null;
  private readonly wildlifeTicks = new Set<string>();

  constructor(
    private readonly sessions: SessionLookupService,
    private readonly realtime: RealtimeService,
    private readonly social: SocialService,
    private readonly game: GameService,
    private readonly clock: GameClock,
    private readonly limiter: ChatRateLimiter,
  ) {}

  afterInit(server: Server): void {
    this.realtime.attach(server);
    this.wildlifeTimer = setInterval(() => {
      const now = Date.now();
      const accounts = new Set<string>();
      for (const socket of server.sockets.sockets.values()) {
        const session = socket.data as Partial<SocketSession>;
        if (
          socket.connected &&
          session.accountId &&
          session.expiresAt !== undefined &&
          session.expiresAt > now &&
          session.wildlifeActiveAt !== undefined &&
          now - session.wildlifeActiveAt <= 2_500 &&
          this.game.isNearCaveWildlife(session.accountId)
        )
          accounts.add(session.accountId);
      }
      for (const accountId of accounts) {
        if (this.wildlifeTicks.has(accountId)) continue;
        this.wildlifeTicks.add(accountId);
        void this.game
          .tickWildlife(accountId)
          .then((snapshot) =>
            this.realtime.emitToAccount(accountId, 'wildlife:state', snapshot),
          )
          .catch((error: unknown) =>
            this.logger.error('Wildlife tick failed.', String(error)),
          )
          .finally(() => this.wildlifeTicks.delete(accountId));
      }
    }, 1_000);
    // Authenticate during the handshake; the account ID always comes from the
    // server-side session, never from client-supplied data.
    server.use((socket, next) => {
      void this.sessions
        .resolve(readSessionCookie(socket.handshake.headers.cookie))
        .then((session) => {
          if (!session) {
            next(new Error('unauthorized'));
            return;
          }
          const data: SocketSession = {
            accountId: session.accountId,
            tokenHash: session.tokenHash,
            expiresAt: session.expiresAt.getTime(),
          };
          socket.data = data;
          void socket.join(accountRoom(session.accountId));
          next();
        })
        .catch((error: unknown) => {
          this.logger.error('Socket session lookup failed.', String(error));
          next(new Error('unavailable'));
        });
    });
    server.on('connection', (socket: Socket) => {
      const { accountId } = socket.data as SocketSession;
      socket.on('disconnecting', () => {
        const session = socket.data as SocketSession;
        session.harborWanted = false;
        session.harborGeneration = (session.harborGeneration ?? 0) + 1;
        session.marketWanted = false;
        session.marketGeneration = (session.marketGeneration ?? 0) + 1;
        if (socket.rooms.has(HARBOR_ROOM)) {
          this.realtime.leaveHarbor(session.accountId, socket.id);
          // The adapter removes rooms after this event.
          socket.to(HARBOR_ROOM).emit('harbor:changed');
        }
      });
      if (this.realtime.connected(accountId)) {
        void this.announcePresence(accountId, true);
      }
    });
  }

  @SubscribeMessage('market:subscribe')
  subscribeMarket(@ConnectedSocket() socket: Socket) {
    const session = socket.data as SocketSession;
    session.marketWanted = true;
    const generation = (session.marketGeneration ?? 0) + 1;
    session.marketGeneration = generation;
    return this.run(socket, async (accountId) => {
      this.limiter.consume(`market-subscribe:${accountId}`, 10, 1_000);
      await this.requireHarborAccess(accountId);
      if (
        !socket.connected ||
        !session.marketWanted ||
        session.marketGeneration !== generation
      ) {
        return { subscribed: false };
      }
      await socket.join(MARKET_ROOM);
      if (!socket.connected || !session.marketWanted) {
        await socket.leave(MARKET_ROOM);
        return { subscribed: false };
      }
      return { subscribed: true };
    });
  }

  @SubscribeMessage('market:unsubscribe')
  unsubscribeMarket(@ConnectedSocket() socket: Socket) {
    const session = socket.data as SocketSession;
    session.marketWanted = false;
    session.marketGeneration = (session.marketGeneration ?? 0) + 1;
    return this.run(socket, async () => {
      await socket.leave(MARKET_ROOM);
      return { unsubscribed: true };
    });
  }

  @SubscribeMessage('harbor:join')
  joinHarbor(@ConnectedSocket() socket: Socket) {
    const session = socket.data as SocketSession;
    session.harborWanted = true;
    const generation = (session.harborGeneration ?? 0) + 1;
    session.harborGeneration = generation;
    return this.run(socket, async (accountId) => {
      this.limiter.consume(`harbor-join:${accountId}`, 10, 1_000);
      await this.requireHarborAccess(accountId);
      if (
        !socket.connected ||
        !session.harborWanted ||
        session.harborGeneration !== generation
      ) {
        return { joined: false };
      }
      const alreadyJoined = socket.rooms.has(HARBOR_ROOM);
      if (!alreadyJoined) await socket.join(HARBOR_ROOM);
      if (!socket.connected || !session.harborWanted) {
        await socket.leave(HARBOR_ROOM);
        return { joined: false };
      }
      const position = this.realtime.enterHarbor(accountId, this.clock.now());
      if (!alreadyJoined) this.realtime.harborChanged();
      return { joined: true, ...position };
    });
  }

  @SubscribeMessage('harbor:leave')
  leaveHarbor(@ConnectedSocket() socket: Socket) {
    const session = socket.data as SocketSession;
    session.harborWanted = false;
    session.harborGeneration = (session.harborGeneration ?? 0) + 1;
    return this.run(socket, async (accountId) => {
      const joined = socket.rooms.has(HARBOR_ROOM);
      await socket.leave(HARBOR_ROOM);
      if (joined) {
        this.realtime.leaveHarbor(accountId);
        this.realtime.harborChanged();
      }
      return { left: true };
    });
  }

  @SubscribeMessage('harbor:move')
  moveHarbor(@ConnectedSocket() socket: Socket, @MessageBody() body: unknown) {
    const session = socket.data as SocketSession;
    const generation = session.harborGeneration;
    return this.run(socket, async (accountId) => {
      if (
        !socket.rooms.has(HARBOR_ROOM) ||
        session.harborGeneration !== generation
      ) {
        throw conflict('MARKET_UNAVAILABLE', 'Join the harbor first.');
      }
      this.limiter.consume(`harbor-move:${accountId}`, 20, 1_000);
      const point = readPoint(body);
      const recipients = await this.social.harborRecipients(accountId);
      if (
        !socket.rooms.has(HARBOR_ROOM) ||
        session.harborGeneration !== generation
      ) {
        throw conflict('MARKET_UNAVAILABLE', 'Join the harbor first.');
      }
      const result = this.realtime.moveHarbor(
        accountId,
        point,
        this.clock.now(),
      );
      if (result.accepted) {
        this.realtime.emitToHarborAccounts(recipients, 'harbor:move', {
          accountId,
          x: result.x,
          z: result.z,
          revision: result.revision,
        });
      }
      return result;
    });
  }

  @SubscribeMessage('harbor:list')
  listHarbor(@ConnectedSocket() socket: Socket) {
    return this.run(socket, async (accountId) => {
      if (!socket.rooms.has(HARBOR_ROOM)) {
        throw conflict('MARKET_UNAVAILABLE', 'Join the harbor first.');
      }
      this.limiter.consume(`harbor:${accountId}`, 30, 1_000);
      return this.social.visibleHarborPlayers(accountId);
    });
  }

  onModuleDestroy(): void {
    this.closing = true;
    if (this.wildlifeTimer) clearInterval(this.wildlifeTimer);
    this.wildlifeTimer = null;
  }

  @SubscribeMessage('wildlife:activity')
  wildlifeActivity(
    @ConnectedSocket() socket: Socket,
    @MessageBody() body: unknown,
  ) {
    return this.run(socket, (accountId) => {
      this.limiter.consume(`wildlife-activity:${accountId}`, 10, 1_000);
      const active = readField(body, 'active');
      if (typeof active !== 'boolean')
        throw badRequest(
          'INVALID_TARGET',
          'Wildlife activity must be a boolean.',
        );
      const session = socket.data as SocketSession;
      session.wildlifeActiveAt = active ? Date.now() : undefined;
      return Promise.resolve({ active });
    });
  }

  handleDisconnect(socket: Socket): void {
    if (this.closing) return;
    const session = socket.data as Partial<SocketSession>;
    if (!session.accountId) return;
    if (this.realtime.disconnected(session.accountId)) {
      void this.announcePresence(session.accountId, false);
    }
  }

  @SubscribeMessage('player:move')
  async move(
    @ConnectedSocket() socket: Socket,
    @MessageBody() body: unknown,
  ): Promise<
    Ack<{
      accepted: boolean;
      x: number;
      z: number;
      stamina: number;
      staminaRevision: number;
      reason?: ErrorCode;
      coreCart?: { x: number; z: number };
      coreCartRevision?: number;
    }>
  > {
    return this.run(socket, async (accountId) => {
      this.limiter.consume(`move:${accountId}`, 30, 1_000);
      const point = readPoint(body);
      const result = await this.game.trackMove(accountId, point);
      return {
        accepted: result.accepted,
        ...result.position,
        stamina: result.stamina,
        staminaRevision: result.staminaRevision,
        ...(result.coreCart
          ? {
              coreCart: result.coreCart,
              coreCartRevision: result.coreCartRevision,
            }
          : {}),
        ...(result.accepted ? {} : { reason: result.reason }),
      };
    });
  }

  @SubscribeMessage('chat:world')
  sendWorld(@ConnectedSocket() socket: Socket, @MessageBody() body: unknown) {
    return this.run(socket, (accountId) =>
      this.social.sendWorld(accountId, readField(body, 'body')),
    );
  }

  @SubscribeMessage('chat:direct')
  sendDirect(@ConnectedSocket() socket: Socket, @MessageBody() body: unknown) {
    return this.run(socket, (accountId) =>
      this.social.sendDirect(
        accountId,
        readField(body, 'toAccountId'),
        readField(body, 'body'),
      ),
    );
  }

  private async requireHarborAccess(accountId: string): Promise<void> {
    const snapshot = await this.game.getSnapshot(accountId);
    if (
      snapshot.islandLevel < 30 ||
      snapshot.state.islandLevel < 30 ||
      snapshot.state.flags.q30_voyage !== true
    ) {
      throw conflict(
        'MARKET_UNAVAILABLE',
        'Complete the Level 30 tutorial voyage first.',
      );
    }
  }

  private async run<T>(
    socket: Socket,
    handler: (accountId: string) => Promise<T>,
  ): Promise<Ack<T>> {
    const session = socket.data as SocketSession;
    if (session.expiresAt <= Date.now()) {
      socket.disconnect(true);
      return {
        ok: false,
        error: 'Session has expired.',
        code: 'SESSION_EXPIRED',
        params: {},
      };
    }
    try {
      return { ok: true, data: await handler(session.accountId) };
    } catch (error) {
      const body = toApiErrorBody(error);
      if (body.code === 'INTERNAL_ERROR') {
        this.logger.error('Realtime event failed.', String(error));
      }
      return {
        ok: false,
        error: body.message,
        code: body.code,
        params: body.params,
      };
    }
  }

  private async announcePresence(
    accountId: string,
    online: boolean,
  ): Promise<void> {
    try {
      const friends = await this.social.acceptedFriendIds(accountId);
      this.realtime.emitToAccounts(friends, 'presence:update', {
        accountId,
        online,
      });
    } catch (error) {
      this.logger.error('Presence update failed.', String(error));
    }
  }
}

function readField(body: unknown, key: string): unknown {
  return typeof body === 'object' && body !== null
    ? (body as Record<string, unknown>)[key]
    : undefined;
}

function readPoint(body: unknown): { x: number; z: number } {
  const x = readField(body, 'x');
  const z = readField(body, 'z');
  if (typeof x !== 'number' || typeof z !== 'number') {
    throw badRequest('INVALID_POSITION', 'Position must contain x and z.');
  }
  return { x, z };
}
