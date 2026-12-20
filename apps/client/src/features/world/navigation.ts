import {
  distance, LAGOON_BOARDING_RADIUS, LAGOON_CENTER, LAGOON_RAFT_RADIUS,
  LATER_QUEST_POINTS, WESTERN_CLIFF_FALL_ZONE, type Point,
} from "../../shared/game-data/world-layout";

export interface Obstacle {
  id: string;
  x: number;
  z: number;
  radius: number;
}

export const PLAYER_RADIUS = 0.3;
const BUCKET = 4;

export function isSafeCliffNavigationPoint(point: Point, cliffFallRisk: boolean): boolean {
  return !cliffFallRisk ||
    distance(point, WESTERN_CLIFF_FALL_ZONE) > WESTERN_CLIFF_FALL_ZONE.radius + 1.5;
}

export function isSafeLagoonNavigationPoint(point: Point): boolean {
  return distance(point, LAGOON_CENTER) > LAGOON_RAFT_RADIUS + 0.8 ||
    distance(point, LATER_QUEST_POINTS.lagoon_board) < LAGOON_BOARDING_RADIUS - 0.8;
}

/** Circle obstacles bucketed on a coarse grid for cheap neighbourhood queries. */
export class ObstacleIndex {
  private readonly buckets = new Map<string, Obstacle[]>();
  private maxRadius = 0;

  constructor(obstacles: Iterable<Obstacle> = []) {
    for (const obstacle of obstacles) this.add(obstacle);
  }

  add(obstacle: Obstacle): void {
    const key = `${Math.floor(obstacle.x / BUCKET)}:${Math.floor(obstacle.z / BUCKET)}`;
    const list = this.buckets.get(key);
    if (list) list.push(obstacle);
    else this.buckets.set(key, [obstacle]);
    this.maxRadius = Math.max(this.maxRadius, obstacle.radius);
  }

  near(x: number, z: number, reach: number): Obstacle[] {
    const span = reach + this.maxRadius;
    const result: Obstacle[] = [];
    for (let bx = Math.floor((x - span) / BUCKET); bx <= Math.floor((x + span) / BUCKET); bx += 1) {
      for (let bz = Math.floor((z - span) / BUCKET); bz <= Math.floor((z + span) / BUCKET); bz += 1) {
        const list = this.buckets.get(`${bx}:${bz}`);
        if (list) result.push(...list);
      }
    }
    return result;
  }

  blocks(x: number, z: number, clearance = PLAYER_RADIUS): boolean {
    return this.near(x, z, clearance).some(
      (obstacle) => Math.hypot(obstacle.x - x, obstacle.z - z) < obstacle.radius + clearance,
    );
  }
}

/**
 * Moves toward `next`, pushing the player out of any obstacle it would
 * overlap. Pushing along the contact normal makes the player slide around
 * trunks and rocks instead of stopping dead when walking into them.
 */
export function resolveMove(
  from: Point,
  next: Point,
  obstacles: ObstacleIndex,
  inside: (x: number, z: number) => boolean,
): Point {
  const stepX = next.x - from.x;
  const stepZ = next.z - from.z;
  const stepLength = Math.hypot(stepX, stepZ);
  let x = next.x;
  let z = next.z;

  // On contact, drop the part of the step that heads into the obstacle and
  // keep most of the speed along its edge, so head-on bumps still glide past.
  const contact = obstacles
    .near(x, z, PLAYER_RADIUS)
    .find((obstacle) => Math.hypot(x - obstacle.x, z - obstacle.z) < obstacle.radius + PLAYER_RADIUS);
  if (contact && stepLength > 0) {
    let nx = from.x - contact.x;
    let nz = from.z - contact.z;
    const gap = Math.hypot(nx, nz) || 1;
    nx /= gap;
    nz /= gap;
    const inward = -(stepX * nx + stepZ * nz);
    let slideX = stepX + nx * Math.max(0, inward);
    let slideZ = stepZ + nz * Math.max(0, inward);
    const slideLength = Math.hypot(slideX, slideZ);
    const minimum = stepLength * 0.7;
    if (slideLength < minimum) {
      // Pick the tangent side the step leans toward (default: right-hand).
      let tx = -nz;
      let tz = nx;
      if (tx * stepX + tz * stepZ < 0) {
        tx = -tx;
        tz = -tz;
      }
      slideX = slideLength > 1e-6 ? (slideX / slideLength) * minimum : tx * minimum;
      slideZ = slideLength > 1e-6 ? (slideZ / slideLength) * minimum : tz * minimum;
    }
    x = from.x + slideX;
    z = from.z + slideZ;
  }

  for (let pass = 0; pass < 3; pass += 1) {
    let moved = false;
    for (const obstacle of obstacles.near(x, z, PLAYER_RADIUS)) {
      const minimum = obstacle.radius + PLAYER_RADIUS;
      let dx = x - obstacle.x;
      let dz = z - obstacle.z;
      let gap = Math.hypot(dx, dz);
      if (gap >= minimum) continue;
      if (gap < 1e-6) {
        dx = -stepZ;
        dz = stepX;
        gap = Math.hypot(dx, dz) || 1;
      }
      x = obstacle.x + (dx / gap) * minimum;
      z = obstacle.z + (dz / gap) * minimum;
      moved = true;
    }
    if (!moved) break;
  }
  // Never let a push-out carry the player further than the attempted step.
  const travelled = Math.hypot(x - from.x, z - from.z);
  if (travelled > stepLength && travelled > 0) {
    x = from.x + ((x - from.x) / travelled) * stepLength;
    z = from.z + ((z - from.z) / travelled) * stepLength;
  }
  if (inside(x, z) && !obstacles.blocks(x, z, PLAYER_RADIUS - 0.02)) return { x, z };
  if (inside(next.x, from.z) && !obstacles.blocks(next.x, from.z)) return { x: next.x, z: from.z };
  if (inside(from.x, next.z) && !obstacles.blocks(from.x, next.z)) return { x: from.x, z: next.z };
  // Already overlapping (e.g. a building went up around the player): allow any
  // step that does not go deeper, so the player can always walk back out.
  const depth = penetration(from, obstacles);
  if (depth > 0) {
    for (const candidate of [{ x, z }, next]) {
      if (inside(candidate.x, candidate.z) && penetration(candidate, obstacles) <= depth + 1e-6) {
        return candidate;
      }
    }
    // Input pointing deeper still moves the player outward, so they never stay trapped.
    let outX = 0;
    let outZ = 0;
    for (const obstacle of obstacles.near(from.x, from.z, PLAYER_RADIUS)) {
      const dx = from.x - obstacle.x;
      const dz = from.z - obstacle.z;
      const gap = Math.hypot(dx, dz);
      const overlap = obstacle.radius + PLAYER_RADIUS - gap;
      if (overlap <= 0 || gap < 1e-6) continue;
      outX += (dx / gap) * overlap;
      outZ += (dz / gap) * overlap;
    }
    const outLength = Math.hypot(outX, outZ);
    if (outLength < 1e-6) {
      outX = stepX;
      outZ = stepZ;
    }
    const scale = stepLength / (Math.hypot(outX, outZ) || 1);
    const escape = { x: from.x + outX * scale, z: from.z + outZ * scale };
    if (inside(escape.x, escape.z)) return escape;
  }
  return from;
}

/** How far the player circle overlaps the deepest obstacle (0 when clear). */
export function penetration(point: Point, obstacles: ObstacleIndex): number {
  let deepest = 0;
  for (const obstacle of obstacles.near(point.x, point.z, PLAYER_RADIUS)) {
    const overlap =
      obstacle.radius + PLAYER_RADIUS - Math.hypot(point.x - obstacle.x, point.z - obstacle.z);
    if (overlap > deepest) deepest = overlap;
  }
  return deepest;
}

export interface NavGrid {
  cell: number;
  minX: number;
  minZ: number;
  width: number;
  height: number;
  /** 1 = walkable. */
  walkable: Uint8Array;
}

export function buildNavGrid(
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
  obstacles: Iterable<Obstacle>,
  inside: (x: number, z: number) => boolean,
  cell = 1,
): NavGrid {
  const width = Math.ceil((bounds.maxX - bounds.minX) / cell) + 1;
  const height = Math.ceil((bounds.maxZ - bounds.minZ) / cell) + 1;
  const walkable = new Uint8Array(width * height);
  for (let gz = 0; gz < height; gz += 1) {
    for (let gx = 0; gx < width; gx += 1) {
      const x = bounds.minX + gx * cell;
      const z = bounds.minZ + gz * cell;
      walkable[gz * width + gx] = inside(x, z) ? 1 : 0;
    }
  }
  // A little extra clearance keeps paths from grazing trunks.
  const clearance = PLAYER_RADIUS + 0.25;
  for (const obstacle of obstacles) {
    const reach = obstacle.radius + clearance;
    const x0 = Math.max(0, Math.floor((obstacle.x - reach - bounds.minX) / cell));
    const x1 = Math.min(width - 1, Math.ceil((obstacle.x + reach - bounds.minX) / cell));
    const z0 = Math.max(0, Math.floor((obstacle.z - reach - bounds.minZ) / cell));
    const z1 = Math.min(height - 1, Math.ceil((obstacle.z + reach - bounds.minZ) / cell));
    for (let gz = z0; gz <= z1; gz += 1) {
      for (let gx = x0; gx <= x1; gx += 1) {
        const x = bounds.minX + gx * cell;
        const z = bounds.minZ + gz * cell;
        if (Math.hypot(x - obstacle.x, z - obstacle.z) < reach) {
          walkable[gz * width + gx] = 0;
        }
      }
    }
  }
  return { cell, minX: bounds.minX, minZ: bounds.minZ, width, height, walkable };
}

function toCell(grid: NavGrid, point: Point): [number, number] {
  return [
    Math.round((point.x - grid.minX) / grid.cell),
    Math.round((point.z - grid.minZ) / grid.cell),
  ];
}

function isOpen(grid: NavGrid, gx: number, gz: number): boolean {
  return (
    gx >= 0 && gz >= 0 && gx < grid.width && gz < grid.height &&
    grid.walkable[gz * grid.width + gx] === 1
  );
}

/** Closest walkable cell to a point, searching outward in rings. */
function nearestOpen(grid: NavGrid, point: Point, maxRing = 6): [number, number] | null {
  const [cx, cz] = toCell(grid, point);
  if (isOpen(grid, cx, cz)) return [cx, cz];
  for (let ring = 1; ring <= maxRing; ring += 1) {
    let best: [number, number] | null = null;
    let bestGap = Infinity;
    for (let dz = -ring; dz <= ring; dz += 1) {
      for (let dx = -ring; dx <= ring; dx += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
        if (!isOpen(grid, cx + dx, cz + dz)) continue;
        const gap = Math.hypot(dx, dz);
        if (gap < bestGap) {
          bestGap = gap;
          best = [cx + dx, cz + dz];
        }
      }
    }
    if (best) return best;
  }
  return null;
}

function lineOfSight(grid: NavGrid, a: Point, b: Point): boolean {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (grid.cell * 0.5));
  for (let index = 1; index < steps; index += 1) {
    const t = index / steps;
    const [gx, gz] = toCell(grid, { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
    if (!isOpen(grid, gx, gz)) return false;
  }
  return true;
}

/**
 * A* over the walkable grid with 8-way moves (no corner cutting), followed by
 * line-of-sight smoothing. With a stop radius, routes to any reachable grid
 * point in range; otherwise ends as close to `to` as the grid allows.
 */
export function findPath(grid: NavGrid, from: Point, to: Point, stopRadius = 0): Point[] | null {
  if (stopRadius > 0 && Math.hypot(from.x - to.x, from.z - to.z) <= stopRadius) {
    return [{ ...from }];
  }
  const start = nearestOpen(grid, from);
  const goal = stopRadius > 0 ? null : nearestOpen(grid, to);
  if (!start || (stopRadius <= 0 && !goal)) return null;
  if (stopRadius > 0) {
    const minX = Math.max(0, Math.ceil((to.x - stopRadius - grid.minX) / grid.cell));
    const maxX = Math.min(grid.width - 1, Math.floor((to.x + stopRadius - grid.minX) / grid.cell));
    const minZ = Math.max(0, Math.ceil((to.z - stopRadius - grid.minZ) / grid.cell));
    const maxZ = Math.min(grid.height - 1, Math.floor((to.z + stopRadius - grid.minZ) / grid.cell));
    let hasGoal = false;
    for (let z = minZ; z <= maxZ && !hasGoal; z += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        if (isOpen(grid, x, z) &&
          Math.hypot(grid.minX + x * grid.cell - to.x, grid.minZ + z * grid.cell - to.z) <= stopRadius) {
          hasGoal = true;
          break;
        }
      }
    }
    if (!hasGoal) return null;
  }
  const { width } = grid;
  const startIndex = start[1] * width + start[0];
  const goalIndex = goal ? goal[1] * width + goal[0] : -1;
  const cost = new Float32Array(grid.width * grid.height).fill(Infinity);
  const parent = new Int32Array(grid.width * grid.height).fill(-1);
  const closed = new Uint8Array(grid.width * grid.height);
  const heap: Array<[number, number]> = [];
  const push = (index: number, priority: number) => {
    heap.push([priority, index]);
    let child = heap.length - 1;
    while (child > 0) {
      const up = (child - 1) >> 1;
      if (heap[up][0] <= heap[child][0]) break;
      [heap[up], heap[child]] = [heap[child], heap[up]];
      child = up;
    }
  };
  const pop = (): number => {
    const top = heap[0][1];
    const last = heap.pop()!;
    if (heap.length > 0) {
      heap[0] = last;
      let node = 0;
      for (;;) {
        const left = node * 2 + 1;
        const right = left + 1;
        let smallest = node;
        if (left < heap.length && heap[left][0] < heap[smallest][0]) smallest = left;
        if (right < heap.length && heap[right][0] < heap[smallest][0]) smallest = right;
        if (smallest === node) break;
        [heap[node], heap[smallest]] = [heap[smallest], heap[node]];
        node = smallest;
      }
    }
    return top;
  };
  const heuristic = (gx: number, gz: number) => {
    if (!goal) {
      const x = grid.minX + gx * grid.cell;
      const z = grid.minZ + gz * grid.cell;
      return Math.max(0, Math.hypot(x - to.x, z - to.z) - stopRadius) / grid.cell;
    }
    const dx = Math.abs(gx - goal[0]);
    const dz = Math.abs(gz - goal[1]);
    return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
  };

  cost[startIndex] = 0;
  push(startIndex, heuristic(start[0], start[1]));
  let reached = -1;
  while (heap.length > 0) {
    const current = pop();
    if (closed[current]) continue;
    const cx = current % width;
    const cz = (current - cx) / width;
    const x = grid.minX + cx * grid.cell;
    const z = grid.minZ + cz * grid.cell;
    if (current === goalIndex || (!goal && Math.hypot(x - to.x, z - to.z) <= stopRadius)) {
      reached = current;
      break;
    }
    closed[current] = 1;
    for (let dz = -1; dz <= 1; dz += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (dx === 0 && dz === 0) continue;
        const nx = cx + dx;
        const nz = cz + dz;
        if (!isOpen(grid, nx, nz)) continue;
        if (dx !== 0 && dz !== 0 && (!isOpen(grid, cx + dx, cz) || !isOpen(grid, cx, cz + dz))) {
          continue;
        }
        const next = nz * width + nx;
        if (closed[next]) continue;
        const step = dx !== 0 && dz !== 0 ? Math.SQRT2 : 1;
        const candidate = cost[current] + step;
        if (candidate >= cost[next]) continue;
        cost[next] = candidate;
        parent[next] = current;
        push(next, candidate + heuristic(nx, nz));
      }
    }
  }
  if (reached === -1) return null;

  const cells: Point[] = [];
  for (let index = reached; index !== -1; index = parent[index]) {
    const gx = index % width;
    const gz = (index - gx) / width;
    cells.push({ x: grid.minX + gx * grid.cell, z: grid.minZ + gz * grid.cell });
  }
  cells.reverse();
  // Finish on the requested point when it is itself walkable.
  const [tx, tz] = toCell(grid, to);
  if (goal && isOpen(grid, tx, tz)) cells[cells.length - 1] = { ...to };

  const smoothed: Point[] = [];
  let anchor: Point = from;
  let index = 0;
  while (index < cells.length) {
    let furthest = index;
    for (let probe = cells.length - 1; probe > index; probe -= 1) {
      if (lineOfSight(grid, anchor, cells[probe])) {
        furthest = probe;
        break;
      }
    }
    smoothed.push(cells[furthest]);
    anchor = cells[furthest];
    index = furthest + 1;
  }
  return smoothed;
}

export function pathLength(from: Point, path: Point[]): number {
  let total = 0;
  let previous = from;
  for (const point of path) {
    total += Math.hypot(point.x - previous.x, point.z - previous.z);
    previous = point;
  }
  return total;
}
