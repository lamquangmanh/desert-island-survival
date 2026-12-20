import type { IslandState } from './island-state';
import {
  CAVE_COLLIDERS,
  MINE_COLLIDERS,
  RESOURCE_NODES,
  isInsideIsland,
  type Point,
  type ResourceKind,
} from './world-layout';

export const CORE_CART_RADIUS = 0.8;
export const CORE_CART_ROPE = 1.8;
export const CORE_CART_MAX_ROPE = 3;

export interface CartObstacle extends Point {
  radius: number;
}

const RESOURCE_RADII: Partial<Record<ResourceKind, number>> = {
  tree: 0.42,
  palm: 0.32,
  rock: 1.15,
  iron: 0.95,
};

export function isCoreCartActive(state: IslandState): boolean {
  return (
    state.quests.Q23?.status === 'ACTIVE' &&
    state.flags.q23_recover === true &&
    state.flags.q23_deliver !== true &&
    state.flags.coreTransport === 'cart' &&
    state.questItems.power_core === 1
  );
}

export function coreCartPosition(state: IslandState, fallback: Point): Point {
  const { q23CartX: x, q23CartZ: z } = state.flags;
  return typeof x === 'number' &&
    Number.isFinite(x) &&
    typeof z === 'number' &&
    Number.isFinite(z)
    ? { x, z }
    : { ...fallback };
}

export function planCoreCart(
  state: IslandState,
  player: Point,
  next: Point,
): { position: Point; blocked: boolean } {
  const cart = coreCartPosition(state, player);
  if (
    Math.hypot(cart.x - player.x, cart.z - player.z) >
    CORE_CART_MAX_ROPE + 0.001
  ) {
    return { position: cart, blocked: true };
  }
  const obstacles: CartObstacle[] = [...CAVE_COLLIDERS];
  if (state.flags.q23_entrance === true) obstacles.push(...MINE_COLLIDERS);
  for (const node of RESOURCE_NODES) {
    const radius = RESOURCE_RADII[node.kind];
    const respawn = state.nodes[node.id]?.respawnAt;
    if (radius && (respawn == null || respawn <= state.clock.activeSeconds)) {
      obstacles.push({ x: node.x, z: node.z, radius });
    }
  }
  return moveCoreCart(cart, next, obstacles);
}

export function saveCoreCart(state: IslandState, position: Point): void {
  state.flags.q23CartX = position.x;
  state.flags.q23CartZ = position.z;
  state.flags.q23CartRevision =
    (typeof state.flags.q23CartRevision === 'number'
      ? state.flags.q23CartRevision
      : 0) + 1;
}

export function moveCoreCart(
  cart: Point,
  player: Point,
  obstacles: readonly CartObstacle[],
): { position: Point; blocked: boolean } {
  const dx = player.x - cart.x;
  const dz = player.z - cart.z;
  const distance = Math.hypot(dx, dz);
  if (distance <= CORE_CART_ROPE) return { position: cart, blocked: false };
  const fraction = (distance - CORE_CART_ROPE) / distance;
  const target = { x: cart.x + dx * fraction, z: cart.z + dz * fraction };
  const clearPath = (to: Point): boolean => {
    if (!isInsideIsland(to.x, to.z)) return false;
    const stepX = to.x - cart.x;
    const stepZ = to.z - cart.z;
    const lengthSquared = stepX * stepX + stepZ * stepZ;
    return !obstacles.some((obstacle) => {
      const radius = obstacle.radius + CORE_CART_RADIUS;
      const offsetX = cart.x - obstacle.x;
      const offsetZ = cart.z - obstacle.z;
      if (Math.hypot(offsetX, offsetZ) < radius) {
        return offsetX * stepX + offsetZ * stepZ < 0;
      }
      const projection = Math.max(
        0,
        Math.min(1, -(offsetX * stepX + offsetZ * stepZ) / lengthSquared),
      );
      return (
        Math.hypot(offsetX + projection * stepX, offsetZ + projection * stepZ) <
        radius
      );
    });
  };
  if (clearPath(target)) return { position: target, blocked: false };

  const step = Math.min(0.35, distance - CORE_CART_ROPE);
  let best = cart;
  let remaining = distance;
  for (let index = 0; index < 32; index += 1) {
    const angle = (index * Math.PI) / 16;
    const candidate = {
      x: cart.x + Math.cos(angle) * step,
      z: cart.z + Math.sin(angle) * step,
    };
    const gap = Math.hypot(player.x - candidate.x, player.z - candidate.z);
    if (gap < remaining && clearPath(candidate)) {
      best = candidate;
      remaining = gap;
    }
  }
  return { position: best, blocked: remaining > CORE_CART_MAX_ROPE };
}
