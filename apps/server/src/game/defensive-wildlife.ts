import {
  CAVE_BEAR_ATTACK_RADIUS,
  CAVE_BEAR_HOME,
  CAVE_BEAR_WARNING_RADIUS,
  CAVE_COLLIDERS,
  CAVE_WALLS,
  type Point,
} from './world-layout';

export type WildlifePhase =
  'patrol' | 'warning' | 'chase' | 'windup' | 'return' | 'defeated';

export interface WildlifeState {
  position: Point;
  health: number;
  phase: WildlifePhase;
  phaseSeconds: number;
  attackCooldown: number;
  respawnSeconds: number;
}

export interface WildlifeDefinition {
  home: Point;
  maxHealth: number;
  warningRadius: number;
  attackRadius: number;
  leashRadius: number;
  speed: number;
  damage: number;
  respawnSeconds: number;
}

export const DEFENSIVE_WILDLIFE = {
  boar: {
    home: { x: -99, z: 20 },
    maxHealth: 60,
    warningRadius: 9,
    attackRadius: 3.6,
    leashRadius: 16,
    speed: 3,
    damage: 15,
    respawnSeconds: 600,
  },
  cave_bear: {
    home: CAVE_BEAR_HOME,
    maxHealth: 90,
    warningRadius: CAVE_BEAR_WARNING_RADIUS,
    attackRadius: CAVE_BEAR_ATTACK_RADIUS,
    leashRadius: 12,
    speed: 2.5,
    damage: 22,
    respawnSeconds: 900,
  },
} as const satisfies Record<string, WildlifeDefinition>;

export type WildlifeId = keyof typeof DEFENSIVE_WILDLIFE;
export type WildlifePopulation = Record<WildlifeId, WildlifeState>;
export type WildlifeStrike =
  | {
      accepted: true;
      animal: WildlifeState;
      stamina: number;
      attackCooldown: number;
    }
  | {
      accepted: false;
      reason:
        | 'INVALID_WEAPON'
        | 'OUT_OF_RANGE'
        | 'PATH_BLOCKED'
        | 'STAMINA_EXHAUSTED'
        | 'ATTACK_COOLDOWN'
        | 'ALREADY_DEFEATED';
    };

const WEAPON_DAMAGE: Readonly<Record<string, number>> = {
  stone_axe: 20,
  stone_pickaxe: 15,
};
const ATTACK_STAMINA = 12;
const PLAYER_ATTACK_COOLDOWN = 1;
const PLAYER_ATTACK_RADIUS = 2.5;
const MAX_OBSERVATION_DISTANCE = 18;

export function canObserveWildlife(
  state: WildlifeState,
  definition: WildlifeDefinition,
  player: Point,
): boolean {
  const gap = Math.hypot(
    player.x - state.position.x,
    player.z - state.position.z,
  );
  return (
    state.phase === 'patrol' &&
    state.health > 0 &&
    gap > definition.warningRadius + 1 &&
    gap <= MAX_OBSERVATION_DISTANCE &&
    pathIsClear(player, state.position, 0)
  );
}

export function createWildlifePopulation(): WildlifePopulation {
  return {
    boar: createWildlife(DEFENSIVE_WILDLIFE.boar),
    cave_bear: createWildlife(DEFENSIVE_WILDLIFE.cave_bear),
  };
}

function createWildlife(definition: WildlifeDefinition): WildlifeState {
  return {
    position: { ...definition.home },
    health: definition.maxHealth,
    phase: 'patrol',
    phaseSeconds: 0,
    attackCooldown: 0,
    respawnSeconds: 0,
  };
}

export function dodgeWildlife(
  population: WildlifePopulation,
  stamina: number,
  choice: 'left' | 'right',
): { population: WildlifePopulation; stamina: number; accepted: boolean } {
  if (choice !== 'left' && choice !== 'right')
    throw new RangeError('Dodge direction must be left or right.');
  if (stamina < 18) return { population, stamina, accepted: false };
  const next = structuredClone(population);
  for (const target of ['boar', 'cave_bear'] as const) {
    if (next[target].phase === 'windup' || next[target].phase === 'chase') {
      next[target].phase = 'warning';
      next[target].phaseSeconds = 0;
      next[target].attackCooldown = 2;
    }
  }
  return { population: next, stamina: stamina - 18, accepted: true };
}

export function strikeWildlife(
  state: WildlifeState,
  definition: WildlifeDefinition,
  player: Point,
  weapon: string | null,
  stamina: number,
  attackCooldown: number,
): WildlifeStrike {
  if (!Number.isFinite(attackCooldown) || attackCooldown < 0)
    throw new RangeError('Attack cooldown must be a non-negative number.');
  if (attackCooldown > 0) return { accepted: false, reason: 'ATTACK_COOLDOWN' };
  if (state.phase === 'defeated')
    return { accepted: false, reason: 'ALREADY_DEFEATED' };
  const damage =
    weapon && Object.hasOwn(WEAPON_DAMAGE, weapon)
      ? WEAPON_DAMAGE[weapon]
      : undefined;
  if (!damage) return { accepted: false, reason: 'INVALID_WEAPON' };
  if (
    Math.hypot(player.x - state.position.x, player.z - state.position.z) >
    PLAYER_ATTACK_RADIUS
  )
    return { accepted: false, reason: 'OUT_OF_RANGE' };
  if (!pathIsClear(player, state.position, 0))
    return { accepted: false, reason: 'PATH_BLOCKED' };
  if (stamina < ATTACK_STAMINA)
    return { accepted: false, reason: 'STAMINA_EXHAUSTED' };
  const animal = structuredClone(state);
  animal.health = Math.max(0, animal.health - damage);
  if (animal.health === 0) {
    animal.phase = 'defeated';
    animal.phaseSeconds = 0;
    animal.respawnSeconds = definition.respawnSeconds;
  } else if (animal.phase === 'patrol' || animal.phase === 'return') {
    animal.phase = 'warning';
    animal.phaseSeconds = 0;
  }
  return {
    accepted: true,
    animal,
    stamina: stamina - ATTACK_STAMINA,
    attackCooldown: PLAYER_ATTACK_COOLDOWN,
  };
}

/**
 * Advances one animal using bounded active time supplied by the server.
 * The caller persists both the returned state and damage atomically.
 */
export function advanceWildlife(
  state: WildlifeState,
  definition: WildlifeDefinition,
  player: Point,
  elapsed: number,
): { state: WildlifeState; damage: number } {
  if (!Number.isFinite(elapsed) || elapsed < 0 || elapsed > 1)
    throw new RangeError(
      'Wildlife updates must use at most one active second.',
    );
  const next = structuredClone(state);
  let damage = 0;
  next.phaseSeconds += elapsed;
  next.attackCooldown = Math.max(0, next.attackCooldown - elapsed);

  if (next.phase === 'defeated') {
    next.respawnSeconds = Math.max(0, next.respawnSeconds - elapsed);
    return {
      state: next.respawnSeconds === 0 ? createWildlife(definition) : next,
      damage,
    };
  }

  const gap = Math.hypot(
    player.x - next.position.x,
    player.z - next.position.z,
  );
  const playerFromHome = Math.hypot(
    player.x - definition.home.x,
    player.z - definition.home.z,
  );
  const setPhase = (phase: WildlifePhase) => {
    next.phase = phase;
    next.phaseSeconds = 0;
  };
  if (
    next.phase !== 'patrol' &&
    next.phase !== 'return' &&
    playerFromHome > definition.leashRadius
  ) {
    setPhase('return');
  }

  if (next.phase === 'patrol') {
    if (gap <= definition.warningRadius) setPhase('warning');
    else {
      const angle = next.phaseSeconds * 0.25;
      next.position = moveWithinWalls(
        next.position,
        {
          x: definition.home.x + Math.cos(angle) * 2,
          z: definition.home.z + Math.sin(angle) * 2,
        },
        definition.speed * 0.35 * elapsed,
      );
    }
  } else if (next.phase === 'warning') {
    if (gap > definition.warningRadius + 2) setPhase('return');
    else if (next.phaseSeconds >= 2) setPhase('chase');
  } else if (next.phase === 'chase') {
    if (
      gap <= definition.attackRadius &&
      next.attackCooldown === 0 &&
      pathIsClear(next.position, player, 0)
    ) {
      setPhase('windup');
    } else if (
      gap > definition.attackRadius ||
      !pathIsClear(next.position, player, 0)
    ) {
      next.position = moveAroundWalls(
        next.position,
        player,
        definition.speed * elapsed,
        definition.attackRadius,
        definition,
      );
    }
  } else if (next.phase === 'windup') {
    if (next.phaseSeconds >= 1) {
      if (
        gap <= definition.attackRadius &&
        pathIsClear(next.position, player, 0)
      )
        damage = definition.damage;
      next.attackCooldown = 2;
      setPhase('chase');
    }
  } else if (next.phase === 'return') {
    next.position = moveAroundWalls(
      next.position,
      definition.home,
      definition.speed * elapsed,
      0,
    );
    if (
      Math.hypot(
        next.position.x - definition.home.x,
        next.position.z - definition.home.z,
      ) < 0.1
    )
      setPhase('patrol');
  }
  return { state: next, damage };
}

const WILDLIFE_CLEARANCE = 0.4;
const WAYPOINT_DISTANCE = 1.5;
type Edge = { index: number; distance: number };
let caveGraph: { points: Point[]; edges: Edge[][] } | undefined;

function isClearPosition(point: Point): boolean {
  return !CAVE_COLLIDERS.some(
    (wall) =>
      Math.hypot(point.x - wall.x, point.z - wall.z) <
      wall.radius + WILDLIFE_CLEARANCE,
  );
}

function getCaveGraph(): { points: Point[]; edges: Edge[][] } {
  if (caveGraph) return caveGraph;
  const points: Point[] = [];
  const seen = new Set<string>();
  for (const [a, b] of CAVE_WALLS) {
    for (const endpoint of [a, b]) {
      for (let i = 0; i < 8; i += 1) {
        const angle = (i * Math.PI) / 4;
        const point = {
          x: endpoint.x + Math.cos(angle) * WAYPOINT_DISTANCE,
          z: endpoint.z + Math.sin(angle) * WAYPOINT_DISTANCE,
        };
        const key = `${point.x.toFixed(5)},${point.z.toFixed(5)}`;
        if (!seen.has(key) && isClearPosition(point)) {
          seen.add(key);
          points.push(point);
        }
      }
    }
  }
  const edges: Edge[][] = points.map(() => []);
  points.forEach((point, index) => {
    for (let other = 0; other < index; other += 1) {
      if (!pathIsClear(point, points[other], WILDLIFE_CLEARANCE)) continue;
      const distance = Math.hypot(
        point.x - points[other].x,
        point.z - points[other].z,
      );
      edges[index].push({ index: other, distance });
      edges[other].push({ index, distance });
    }
  });
  caveGraph = { points, edges };
  return caveGraph;
}

function moveAroundWalls(
  from: Point,
  target: Point,
  maximum: number,
  attackRadius: number,
  territory?: WildlifeDefinition,
): Point {
  if (maximum === 0) return { ...from };
  const allowed = (point: Point) =>
    !territory ||
    Math.hypot(point.x - territory.home.x, point.z - territory.home.z) <=
      territory.leashRadius;
  if (
    allowed(target) &&
    isClearPosition(target) &&
    pathIsClear(from, target, WILDLIFE_CLEARANCE)
  )
    return moveWithinWalls(from, target, maximum);

  const goals = allowed(target) && isClearPosition(target) ? [target] : [];
  if (attackRadius > 0) {
    for (let i = 0; i < 8; i += 1) {
      const angle = (i * Math.PI) / 4;
      const point = {
        x: target.x + Math.cos(angle) * attackRadius * 0.75,
        z: target.z + Math.sin(angle) * attackRadius * 0.75,
      };
      if (
        allowed(point) &&
        isClearPosition(point) &&
        pathIsClear(point, target, 0)
      )
        goals.push(point);
    }
  }
  if (!goals.length) return { ...from };
  const { points, edges } = getCaveGraph();
  const distance = points.map((point) =>
    allowed(point) && pathIsClear(from, point, WILDLIFE_CLEARANCE)
      ? Math.hypot(from.x - point.x, from.z - point.z)
      : Infinity,
  );
  const first = points.map((_, index) => index);
  const visited = new Set<number>();
  let bestDistance = Infinity;
  let bestWaypoint: Point | null = null;
  for (const goal of goals) {
    if (pathIsClear(from, goal, WILDLIFE_CLEARANCE)) {
      const direct = Math.hypot(from.x - goal.x, from.z - goal.z);
      if (direct < bestDistance) {
        bestDistance = direct;
        bestWaypoint = goal;
      }
    }
  }
  for (let count = 0; count < points.length; count += 1) {
    let current = -1;
    for (let i = 0; i < points.length; i += 1)
      if (!visited.has(i) && (current < 0 || distance[i] < distance[current]))
        current = i;
    if (current < 0 || distance[current] >= bestDistance) break;
    visited.add(current);
    for (const goal of goals) {
      const total =
        distance[current] +
        Math.hypot(points[current].x - goal.x, points[current].z - goal.z);
      if (
        total < bestDistance &&
        pathIsClear(points[current], goal, WILDLIFE_CLEARANCE)
      ) {
        bestDistance = total;
        bestWaypoint = points[first[current]];
      }
    }
    for (const edge of edges[current]) {
      if (!allowed(points[edge.index])) continue;
      const total = distance[current] + edge.distance;
      if (total < distance[edge.index]) {
        distance[edge.index] = total;
        first[edge.index] = first[current];
      }
    }
  }
  return bestWaypoint
    ? moveWithinWalls(from, bestWaypoint, maximum)
    : { ...from };
}

function moveWithinWalls(from: Point, to: Point, maximum: number): Point {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const length = Math.hypot(dx, dz);
  if (length === 0 || maximum === 0) return { ...from };
  const step = Math.min(maximum, length);
  const candidate = {
    x: from.x + (dx / length) * step,
    z: from.z + (dz / length) * step,
  };
  return pathIsClear(from, candidate, 0.4) ? candidate : { ...from };
}

function pathIsClear(from: Point, to: Point, clearance: number): boolean {
  const vx = to.x - from.x;
  const vz = to.z - from.z;
  const lengthSquared = vx * vx + vz * vz;
  if (lengthSquared === 0) return true;
  return !CAVE_COLLIDERS.some((wall) => {
    const radius = wall.radius + clearance;
    const t = Math.max(
      0,
      Math.min(
        1,
        ((wall.x - from.x) * vx + (wall.z - from.z) * vz) / lengthSquared,
      ),
    );
    return (
      Math.hypot(from.x + t * vx - wall.x, from.z + t * vz - wall.z) < radius
    );
  });
}
