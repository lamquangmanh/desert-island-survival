import { Injectable } from '@nestjs/common';
import type { ErrorCode } from '../common/error-codes';
import { GameClock } from './game-clock';
import {
  CAVE_COLLIDERS,
  isInsideIsland,
  MAX_MOVE_SPEED,
  WALK_SPEED,
  type Point,
} from './world-layout';

// Allow network jitter and frame-time spikes without permitting teleports.
const SPEED_TOLERANCE = 1.25;
const DISTANCE_SLACK = 1.5;
const WALK_CREDIT = 0.75;
const SPRINT_COST_PER_METER = 4;
const STAMINA_RECOVERY_PER_SECOND = 5;
const MAX_ACTIVE_GAP_SECONDS = 20;

interface TrackedPosition extends Point {
  at: number;
  recoveryAt: number;
  walkCredit: number;
}

export type MoveResult =
  | { accepted: true; position: Point; stamina: number }
  | { accepted: false; position: Point; reason: ErrorCode; stamina: number };

/**
 * Authoritative player positions for the single-instance MVP. Positions are
 * kept in memory between commands and persisted into the island snapshot with
 * each accepted game command.
 */
@Injectable()
export class PlayerPositionService {
  private readonly positions = new Map<string, TrackedPosition>();

  constructor(private readonly clock: GameClock) {}

  current(accountId: string): Point | undefined {
    const tracked = this.positions.get(accountId);
    return tracked ? { x: tracked.x, z: tracked.z } : undefined;
  }

  /** Seeds the tracker from persisted state when the server has no entry. */
  ensure(accountId: string, fallback: Point, since: number): Point {
    const tracked = this.positions.get(accountId);
    if (tracked) return { x: tracked.x, z: tracked.z };
    this.positions.set(accountId, {
      ...fallback,
      at: since,
      recoveryAt: this.clock.now(),
      walkCredit: WALK_CREDIT,
    });
    return { ...fallback };
  }

  move(
    accountId: string,
    next: Point,
    stamina: number,
    additionalWalls: ReadonlyArray<Point & { radius: number }> = [],
  ): MoveResult {
    const tracked = this.positions.get(accountId);
    const now = this.clock.now();
    if (!Number.isFinite(next.x) || !Number.isFinite(next.z)) {
      return this.reject(tracked, 'INVALID_POSITION', stamina);
    }
    if (!isInsideIsland(next.x, next.z, 1)) {
      return this.reject(tracked, 'OUT_OF_BOUNDS', stamina);
    }
    if (tracked) {
      const elapsedSeconds = Math.max(0, (now - tracked.at) / 1000);
      const allowed =
        MAX_MOVE_SPEED * SPEED_TOLERANCE * elapsedSeconds + DISTANCE_SLACK;
      const travelled = Math.hypot(next.x - tracked.x, next.z - tracked.z);
      if (travelled > allowed) {
        return this.reject(tracked, 'MOVE_TOO_FAST', stamina);
      }
      if (
        cavePathBlocked(tracked, next, [...CAVE_COLLIDERS, ...additionalWalls])
      ) {
        return this.reject(tracked, 'PATH_BLOCKED', stamina);
      }
      const walkCapacity = tracked.walkCredit + WALK_SPEED * elapsedSeconds;
      const sprintDistance = Math.max(0, travelled - walkCapacity);
      const cost = sprintDistance * SPRINT_COST_PER_METER;
      if (cost > stamina + 0.001)
        return this.reject(tracked, 'STAMINA_EXHAUSTED', stamina);
      const recoveryElapsed = Math.max(0, (now - tracked.recoveryAt) / 1000);
      const recovery =
        sprintDistance === 0 && recoveryElapsed <= MAX_ACTIVE_GAP_SECONDS
          ? recoveryElapsed * STAMINA_RECOVERY_PER_SECOND
          : 0;
      stamina = Math.max(0, Math.min(100, stamina - cost + recovery));
      this.positions.set(accountId, {
        ...next,
        at: now,
        recoveryAt: now,
        walkCredit: Math.min(
          WALK_CREDIT,
          Math.max(0, walkCapacity - travelled),
        ),
      });
      return { accepted: true, position: { ...next }, stamina };
    }

    function cavePathBlocked(
      from: Point,
      to: Point,
      walls: ReadonlyArray<Point & { radius: number }>,
    ): boolean {
      const dx = to.x - from.x;
      const dz = to.z - from.z;
      const lengthSquared = dx * dx + dz * dz;
      if (lengthSquared < 1e-10) return false;
      const penetration = (point: Point) =>
        walls.reduce(
          (deepest, wall) =>
            Math.max(
              deepest,
              wall.radius +
                0.25 -
                Math.hypot(point.x - wall.x, point.z - wall.z),
            ),
          0,
        );
      const startDepth = penetration(from);
      if (startDepth > 0 && penetration(to) > startDepth + 1e-6) return true;
      return walls.some((wall) => {
        const radius = wall.radius + 0.25;
        const startDistance = Math.hypot(from.x - wall.x, from.z - wall.z);
        if (startDepth > 0 && startDistance < radius * 2) return false;
        const t = Math.max(
          0,
          Math.min(
            1,
            ((wall.x - from.x) * dx + (wall.z - from.z) * dz) / lengthSquared,
          ),
        );
        return (
          Math.hypot(from.x + t * dx - wall.x, from.z + t * dz - wall.z) <
          radius
        );
      });
    }
    this.reset(accountId, next);
    return { accepted: true, position: { ...next }, stamina };
  }

  recover(accountId: string, stamina: number): number {
    const tracked = this.positions.get(accountId);
    if (!tracked) return stamina;
    const now = this.clock.now();
    const elapsed = Math.max(0, (now - tracked.recoveryAt) / 1000);
    tracked.recoveryAt = now;
    if (elapsed > MAX_ACTIVE_GAP_SECONDS) return stamina;
    return Math.min(100, stamina + elapsed * STAMINA_RECOVERY_PER_SECOND);
  }

  pause(accountId: string): void {
    const tracked = this.positions.get(accountId);
    if (tracked) tracked.recoveryAt = this.clock.now();
  }

  reset(accountId: string, position: Point): void {
    const now = this.clock.now();
    this.positions.set(accountId, {
      ...position,
      at: now,
      recoveryAt: now,
      walkCredit: WALK_CREDIT,
    });
  }

  private reject(
    tracked: TrackedPosition | undefined,
    reason: ErrorCode,
    stamina: number,
  ): MoveResult {
    return {
      accepted: false,
      position: tracked ? { x: tracked.x, z: tracked.z } : { x: 0, z: 0 },
      reason,
      stamina,
    };
  }
}
