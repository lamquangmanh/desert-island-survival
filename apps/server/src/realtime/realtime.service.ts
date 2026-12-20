import { Injectable } from '@nestjs/common';
import type { Server } from 'socket.io';
import type { ErrorCode } from '../common/error-codes';
import {
  HARBOR_HALF_DEPTH,
  HARBOR_HALF_WIDTH,
  HARBOR_MOVE_SPEED,
} from '../social/harbor-layout';

export function accountRoom(accountId: string): string {
  return `account:${accountId}`;
}

export const HARBOR_ROOM = 'harbor';
export const MARKET_ROOM = 'market:watchers';

interface HarborPosition {
  x: number;
  z: number;
  at: number;
  revision: number;
}

export type HarborMoveResult =
  | { accepted: true; x: number; z: number; revision: number }
  | {
      accepted: false;
      x: number;
      z: number;
      revision: number;
      reason: ErrorCode;
    };

/**
 * Process-local Socket.IO registry for the single-replica MVP. A Redis adapter
 * is required before running more than one API replica.
 */
@Injectable()
export class RealtimeService {
  private server: Server | null = null;
  private readonly connections = new Map<string, number>();
  private readonly harborPositions = new Map<string, HarborPosition>();
  private harborRevision = 0;

  attach(server: Server): void {
    this.server = server;
  }

  /** Returns true when this is the account's first open connection. */
  connected(accountId: string): boolean {
    const count = (this.connections.get(accountId) ?? 0) + 1;
    this.connections.set(accountId, count);
    return count === 1;
  }

  /** Returns true when the account has no open connections left. */
  disconnected(accountId: string): boolean {
    const count = (this.connections.get(accountId) ?? 1) - 1;
    if (count <= 0) {
      this.connections.delete(accountId);
      return true;
    }
    this.connections.set(accountId, count);
    return false;
  }

  isOnline(accountId: string): boolean {
    return this.connections.has(accountId);
  }

  emitToAccount(accountId: string, event: string, payload: unknown): void {
    this.server?.to(accountRoom(accountId)).emit(event, payload);
  }

  emitToAccounts(
    accountIds: Iterable<string>,
    event: string,
    payload: unknown,
  ): void {
    const rooms = [...new Set(accountIds)].map(accountRoom);
    if (rooms.length > 0) this.server?.to(rooms).emit(event, payload);
  }

  marketChanged(excludedAccountIds: Iterable<string> = []): void {
    if (!this.server) return;
    const excluded = [...new Set(excludedAccountIds)].map(accountRoom);
    this.server.to(MARKET_ROOM).except(excluded).emit('market:changed', {});
  }

  harborAccounts(): string[] {
    if (!this.server) return [];
    return [...this.server.sockets.sockets.values()]
      .filter((socket) => socket.rooms.has(HARBOR_ROOM))
      .map((socket) => (socket.data as { accountId: string }).accountId);
  }

  harborChanged(): void {
    this.server?.to(HARBOR_ROOM).emit('harbor:changed');
  }

  harborPosition(
    accountId: string,
  ): { x: number; z: number; revision: number } | undefined {
    const position = this.harborPositions.get(accountId);
    return (
      position && { x: position.x, z: position.z, revision: position.revision }
    );
  }

  enterHarbor(
    accountId: string,
    now: number,
  ): { x: number; z: number; revision: number } {
    let position = this.harborPositions.get(accountId);
    if (!position) {
      const hash = [...accountId].reduce(
        (value, char) => value + char.charCodeAt(0),
        0,
      );
      position = {
        x: (hash % 7) - 3,
        z: (Math.floor(hash / 7) % 5) - 2,
        at: now,
        revision: ++this.harborRevision,
      };
      this.harborPositions.set(accountId, position);
    }
    return { x: position.x, z: position.z, revision: position.revision };
  }

  leaveHarbor(accountId: string, excludedSocketId?: string): void {
    const stillPresent = [
      ...(this.server?.sockets.sockets.values() ?? []),
    ].some(
      (socket) =>
        socket.id !== excludedSocketId &&
        socket.rooms.has(HARBOR_ROOM) &&
        (socket.data as { accountId?: string }).accountId === accountId,
    );
    if (!stillPresent) this.harborPositions.delete(accountId);
  }

  moveHarbor(
    accountId: string,
    next: { x: number; z: number },
    now: number,
  ): HarborMoveResult {
    const current = this.harborPositions.get(accountId);
    if (!current) throw new Error('Harbor position is not initialized.');
    const reject = (reason: ErrorCode): HarborMoveResult => ({
      accepted: false,
      x: current.x,
      z: current.z,
      revision: current.revision,
      reason,
    });
    if (!Number.isFinite(next.x) || !Number.isFinite(next.z))
      return reject('INVALID_POSITION');
    if (
      Math.abs(next.x) > HARBOR_HALF_WIDTH ||
      Math.abs(next.z) > HARBOR_HALF_DEPTH
    ) {
      return reject('OUT_OF_BOUNDS');
    }
    const elapsed = Math.max(0, (now - current.at) / 1000);
    const allowed = HARBOR_MOVE_SPEED * 1.25 * elapsed + 0.2;
    if (Math.hypot(next.x - current.x, next.z - current.z) > allowed) {
      return reject('MOVE_TOO_FAST');
    }
    const revision = ++this.harborRevision;
    this.harborPositions.set(accountId, { ...next, at: now, revision });
    return { accepted: true, ...next, revision };
  }

  emitToHarborAccounts(
    accountIds: Iterable<string>,
    event: string,
    payload: unknown,
  ): void {
    const recipients = new Set(accountIds);
    for (const socket of this.server?.sockets.sockets.values() ?? []) {
      if (
        socket.rooms.has(HARBOR_ROOM) &&
        recipients.has((socket.data as { accountId: string }).accountId)
      ) {
        socket.emit(event, payload);
      }
    }
  }

  /** Emits to every authenticated socket except the listed accounts. */
  broadcastExcept(
    excludedAccountIds: Iterable<string>,
    event: string,
    payload: unknown,
  ): void {
    if (!this.server) return;
    const excluded = [...new Set(excludedAccountIds)].map(accountRoom);
    const target =
      excluded.length > 0 ? this.server.except(excluded) : this.server;
    target.emit(event, payload);
  }

  disconnectSession(tokenHash: string): void {
    if (!this.server) return;
    for (const socket of this.server.sockets.sockets.values()) {
      if ((socket.data as { tokenHash?: string }).tokenHash === tokenHash) {
        socket.disconnect(true);
      }
    }
  }
}
