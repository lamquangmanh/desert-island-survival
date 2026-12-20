// Mirrored in the client. Coordinates are authoritative voyage positions.
export const VOYAGE_WIDTH = 7;
export const VOYAGE_HEIGHT = 5;
export const VOYAGE_HARBOR = { x: 0, y: 2 };
export const VOYAGE_DESTINATION = { x: 6, y: 2 };
export const VOYAGE_REEFS = ['2:1', '4:3'] as const;
export const VOYAGE_PIRATE = { x: 3, y: 2 };
export const VOYAGE_MOVES = {
  north: { x: 0, y: -1 },
  south: { x: 0, y: 1 },
  west: { x: -1, y: 0 },
  east: { x: 1, y: 0 },
} as const;

export type VoyageMove = keyof typeof VOYAGE_MOVES;
export const VOYAGE_STEERING = {
  ...VOYAGE_MOVES,
  northeast: { x: 1, y: -1 },
  northwest: { x: -1, y: -1 },
  southeast: { x: 1, y: 1 },
  southwest: { x: -1, y: 1 },
} as const;
export type VoyageSteering = keyof typeof VOYAGE_STEERING;
export const VOYAGE_STEP = 0.25;
export const VOYAGE_MOVE_INTERVAL_MS = 200;
export const VOYAGE_PHYSICS_SECONDS = VOYAGE_MOVE_INTERVAL_MS / 1_000;
export const VOYAGE_MAX_SPEED = 1.25;
export const CARGO_SLOTS = 12;
export const VOYAGE_WORLD_ORIGIN = { x: 82, z: 40 };
export const VOYAGE_WORLD_TILE = 8;

export function voyageWorldPosition(point: { x: number; y: number }): {
  x: number;
  z: number;
} {
  const across = point.y - VOYAGE_HARBOR.y;
  return {
    x:
      VOYAGE_WORLD_ORIGIN.x +
      VOYAGE_WORLD_TILE * (0.9 * point.x - 0.44 * across),
    z:
      VOYAGE_WORLD_ORIGIN.z +
      VOYAGE_WORLD_TILE * (0.44 * point.x + 0.9 * across),
  };
}

export function isVoyageMove(value: string): value is VoyageMove {
  return Object.hasOwn(VOYAGE_MOVES, value);
}

export function isVoyageSteering(value: string): value is VoyageSteering {
  return Object.hasOwn(VOYAGE_STEERING, value);
}

export interface VoyagePhysicsInput {
  throttle: -1 | 0 | 1;
  rudder: -1 | 0 | 1;
  boost: boolean;
  brake: boolean;
}

export function parseVoyagePhysicsInput(
  value: string,
): VoyagePhysicsInput | undefined {
  const match = /^(-1|0|1),(-1|0|1),([01]),([01])$/.exec(value);
  if (!match) return undefined;
  const axis = (text: string): -1 | 0 | 1 =>
    text === '-1' ? -1 : text === '1' ? 1 : 0;
  return {
    throttle: axis(match[1]),
    rudder: axis(match[2]),
    boost: match[3] === '1',
    brake: match[4] === '1',
  };
}

export function voyagePhysicsStep(
  current: {
    x: number;
    y: number;
    heading: number;
    speed: number;
    lateral?: number;
  },
  input: VoyagePhysicsInput,
): {
  x: number;
  y: number;
  heading: number;
  speed: number;
  lateral: number;
  hazard: 'reef' | 'pirate' | 'boundary' | null;
} {
  const heading = Math.atan2(
    Math.sin(current.heading + input.rudder * 1.25 * VOYAGE_PHYSICS_SECONDS),
    Math.cos(current.heading + input.rudder * 1.25 * VOYAGE_PHYSICS_SECONDS),
  );
  const wind = 0.9 + 0.1 * Math.cos(heading);
  const limit = VOYAGE_MAX_SPEED * wind * (input.boost ? 1 : 0.8);
  const drag = (input.brake ? 2 : 0.3) * VOYAGE_PHYSICS_SECONDS;
  const speed =
    input.brake || input.throttle === 0
      ? Math.abs(current.speed) <= drag
        ? 0
        : current.speed - Math.sign(current.speed) * drag
      : Math.max(
          -0.5,
          Math.min(
            limit,
            current.speed +
              (input.throttle === 1 ? 0.9 : -1.2) * VOYAGE_PHYSICS_SECONDS,
          ),
        );
  const distance = ((current.speed + speed) / 2) * VOYAGE_PHYSICS_SECONDS;
  const yaw = input.rudder * 1.25 * VOYAGE_PHYSICS_SECONDS;
  const oldLateral = current.lateral ?? 0;
  const drifting =
    (oldLateral * Math.cos(yaw) - current.speed * Math.sin(yaw)) *
    (input.brake ? 0.35 : 0.8);
  const lateral = Math.abs(drifting) < 0.003 ? 0 : drifting;
  const sideDistance = ((oldLateral + lateral) / 2) * VOYAGE_PHYSICS_SECONDS;
  const direction =
    current.heading + (input.rudder * 1.25 * VOYAGE_PHYSICS_SECONDS) / 2;
  const x =
    Math.round(
      (current.x +
        Math.cos(direction) * distance -
        Math.sin(direction) * sideDistance) *
        1_000_000,
    ) / 1_000_000;
  const y =
    Math.round(
      (current.y +
        Math.sin(direction) * distance +
        Math.cos(direction) * sideDistance) *
        1_000_000,
    ) / 1_000_000;
  const hazard =
    x < 0 || x > VOYAGE_WIDTH - 1 || y < 0 || y > VOYAGE_HEIGHT - 1
      ? 'boundary'
      : voyagePathHazard(current, { x, y });
  return hazard
    ? { x: current.x, y: current.y, heading, speed: 0, lateral: 0, hazard }
    : { x, y, heading, speed, lateral, hazard: null };
}

export function voyagePathHazard(
  from: { x: number; y: number },
  to: { x: number; y: number },
): 'reef' | 'pirate' | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lengthSquared = dx * dx + dy * dy;
  const intersects = (x: number, y: number, radius: number) => {
    const projection =
      lengthSquared === 0
        ? 0
        : Math.max(
            0,
            Math.min(
              1,
              ((x - from.x) * dx + (y - from.y) * dy) / lengthSquared,
            ),
          );
    return (
      Math.hypot(from.x + projection * dx - x, from.y + projection * dy - y) <
      radius
    );
  };
  if (
    VOYAGE_REEFS.some((reef) => {
      const [x, y] = reef.split(':').map(Number);
      return intersects(x, y, 0.45);
    })
  )
    return 'reef';
  return intersects(VOYAGE_PIRATE.x, VOYAGE_PIRATE.y, 0.55) ? 'pirate' : null;
}

export function voyageHazard(x: number, y: number): 'reef' | 'pirate' | null {
  if (VOYAGE_REEFS.some((reef) => reef === `${x}:${y}`)) return 'reef';
  return x === VOYAGE_PIRATE.x && y === VOYAGE_PIRATE.y ? 'pirate' : null;
}
