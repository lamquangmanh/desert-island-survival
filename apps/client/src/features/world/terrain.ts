import {
  CAMP_ANCHORS, LAKE_CENTER, LAKE_SHORE, LAKE_WATER_MARKS, LAGOON_CENTER, LAGOON_WATER_RADIUS, LANDING_POSITIONS,
  LATER_QUEST_POINTS, NATIVE_PLOTS, RESOURCE_NODES, WORLD_POINTS,
  distance, isInsideIsland, islandShape,
} from "../../shared/game-data/world-layout";

// Client-only visual terrain. The server validates positions in 2D, so this
// height field can change without affecting gameplay rules.

interface Hill {
  x: number;
  z: number;
  radius: number;
  height: number;
}

const HILLS: readonly Hill[] = [
  { x: 40, z: -37, radius: 20, height: 7 },
  { x: -58, z: -22, radius: 15, height: 8 },
  { x: -28, z: -44, radius: 30, height: 3.5 },
  { x: -46, z: -40, radius: 12, height: 2.5 },
  { x: 52, z: 30, radius: 18, height: 2.5 },
];

const FLAT_SPOTS = [
  ...Object.values(CAMP_ANCHORS),
  ...Object.values(LANDING_POSITIONS),
];

export const STREAM_POINTS = [
  { x: -18, z: -14 },
  { x: -19, z: -4 },
  { x: -17, z: 10 },
  { x: -15, z: 25 },
  LAKE_CENTER,
];

export function streamDistance(x: number, z: number): number {
  let nearest = Infinity;
  for (let index = 1; index < STREAM_POINTS.length; index += 1) {
    const a = STREAM_POINTS[index - 1];
    const b = STREAM_POINTS[index];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const fraction = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
    nearest = Math.min(nearest, Math.hypot(x - (a.x + dx * fraction), z - (a.z + dz * fraction)));
  }
  return nearest;
}

const bambooCandidates = [
  { x: -24.4, z: -5.8 }, { x: -12, z: -5 },
  { x: -25, z: 0 }, { x: -11.3, z: 1 },
  { x: -25.1, z: 4.4 }, { x: -11.6, z: 6 },
  { x: -23.7, z: 10.5 }, { x: -10.3, z: 10.8 },
  { x: -24, z: 16.3 }, { x: -10.8, z: 15.2 },
  { x: -22.4, z: 20.8 }, { x: -9, z: 20 },
  { x: -22, z: 25 }, { x: -8, z: 25 },
];
const decorationLandmarks = [
  ...Object.values(WORLD_POINTS), ...Object.values(LATER_QUEST_POINTS),
  ...Object.values(LAKE_WATER_MARKS), ...Object.values(NATIVE_PLOTS),
  ...Object.values(LANDING_POSITIONS), LAKE_SHORE,
];

export const STREAM_BAMBOO = bambooCandidates.filter((point) =>
  isInsideIsland(point.x, point.z) &&
  streamDistance(point.x, point.z) >= 3.5 &&
  streamDistance(point.x, point.z) <= 8 &&
  decorationLandmarks.every((landmark) => distance(point, landmark) >= 5) &&
  Object.values(CAMP_ANCHORS).every((camp) => distance(point, camp) >= 12) &&
  RESOURCE_NODES.every((node) => distance(point, node) >= 2.5),
);

const safeDecoration = (point: { x: number; z: number }) =>
  isInsideIsland(point.x, point.z) &&
  Math.hypot((point.x - LAKE_CENTER.x) / 8, (point.z - LAKE_CENTER.z) / 6) >= 1.15 &&
  streamDistance(point.x, point.z) >= 3.5 &&
  decorationLandmarks.every((landmark) => distance(point, landmark) >= 6) &&
  Object.values(CAMP_ANCHORS).every((camp) => distance(point, camp) >= 13) &&
  RESOURCE_NODES.every((node) => distance(point, node) >= 3.5) &&
  STREAM_BAMBOO.every((bamboo) => distance(point, bamboo) >= 3);

export const BANANA_TREES = [
  { x: -50, z: 22 }, { x: -49, z: 15 }, { x: -40, z: 36 },
  { x: -5, z: 47 }, { x: 22, z: 49 }, { x: 39, z: 10 },
  { x: 53, z: 8 }, { x: 32, z: 13 }, { x: 10, z: 32 },
  { x: -53, z: 30 }, { x: -34, z: 4 }, { x: -7, z: 8 },
  { x: 24, z: -6 }, { x: -66, z: 22 }, { x: 62, z: -12 },
  { x: 41, z: -8 }, { x: -34, z: 50 },
].filter(safeDecoration);

export const FERNS = [
  { x: -48, z: -10 }, { x: -42, z: -18 }, { x: -37, z: -22 },
  { x: -31, z: -12 }, { x: -28, z: -27 }, { x: -16, z: -32 },
  { x: -9, z: -25 }, { x: 2, z: -22 }, { x: 15, z: -10 },
  { x: 26, z: -13 }, { x: 33, z: -3 }, { x: 18, z: 14 },
  { x: -30, z: 16 }, { x: -43, z: 8 }, { x: -54, z: 12 },
  { x: -38, z: 42 }, { x: -7, z: 51 }, { x: 27, z: 36 },
].filter((point) => safeDecoration(point) && BANANA_TREES.every((tree) => distance(point, tree) >= 3));

export const LAKE_LILYPADS = [
  { x: LAKE_CENTER.x - 5.5, z: LAKE_CENTER.z + 1.5 },
  { x: LAKE_CENTER.x + 1.5, z: LAKE_CENTER.z + 4 },
  { x: LAKE_CENTER.x + 5.5, z: LAKE_CENTER.z - 1 },
];
export const LAKE_FROG = { x: LAKE_CENTER.x - 7, z: LAKE_CENTER.z + 4 };

function smoothstep(value: number): number {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
}

export function shoreFactor(x: number, z: number): number {
  return smoothstep((1 - islandShape(x, z)) / 0.1);
}

export function beachBlend(x: number, z: number, height: number): number {
  const coast = smoothstep((islandShape(x, z) - 0.72) / 0.16);
  const lowGround = height < 0.75
    ? Math.max(0, Math.min(1, (0.95 - height) / 0.5 + 0.4))
    : 0;
  return Math.max(coast, lowGround);
}

export function terrainHeight(x: number, z: number): number {
  const shore = shoreFactor(x, z);
  if (islandShape(x, z) >= 1.08) return -2;
  const rolling =
    Math.sin(x * 0.055) * Math.cos(z * 0.07) +
    0.5 * Math.sin(x * 0.11 + 1.7) * Math.sin(z * 0.09 + 0.4);
  let hills = Math.max(0, rolling) * 1.8;
  for (const hill of HILLS) {
    const distance = Math.hypot(x - hill.x, z - hill.z);
    hills += hill.height * smoothstep(1 - distance / hill.radius);
  }
  let flatten = 1;
  for (const spot of FLAT_SPOTS) {
    const distance = Math.hypot(x - spot.x, z - spot.z);
    flatten = Math.min(flatten, smoothstep((distance - 7) / 9));
  }
  const land = -0.7 + shore * 1.5 + hills * shore * (0.35 + 0.65 * flatten);
  const lakeRadius = Math.hypot((x - LAKE_CENTER.x) / 8, (z - LAKE_CENTER.z) / 6);
  const basin = Math.max(smoothstep((1.1 - lakeRadius) / 0.3), smoothstep((2.8 - streamDistance(x, z)) / 1.2));
  const lagoonBasin = smoothstep((LAGOON_WATER_RADIUS + 0.5 - distance({ x, z }, LAGOON_CENTER)) / 0.5);
  const ground = (land * (1 - basin) + 0.6 * basin) * (1 - lagoonBasin) + 0.3 * lagoonBasin;
  const caveEdge = Math.max(Math.abs(x + 118) - 13, Math.abs(z + 29) - 20);
  const caveFlatten = smoothstep((5 - caveEdge) / 5);
  return ground * (1 - caveFlatten) + 1.1 * caveFlatten;
}

export function isForestFloor(x: number, z: number): boolean {
  return ((x + 22) / 48) ** 2 + ((z + 36) / 19) ** 2 <= 1.05;
}
