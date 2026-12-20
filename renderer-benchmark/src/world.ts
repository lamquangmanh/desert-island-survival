export type Workload = "standard" | "stress";

export interface WorldData {
  terrainPositions: Float32Array;
  terrainColors: Float32Array;
  terrainIndices: Uint32Array;
  trees: Array<[number, number, number, number]>;
  rocks: Array<[number, number, number, number]>;
  shrubs: Array<[number, number, number, number]>;
  collectibles: Array<[number, number, number]>;
  triangleCount: number;
}

const TERRAIN_SEGMENTS = 128;
const TERRAIN_SIZE = 144;
const SPAWN_CLEAR_RADIUS = 15;

export function terrainHeight(x: number, z: number): number {
  const radius = Math.sqrt((x / 68) ** 2 + (z / 53) ** 2);
  if (radius >= 1) return -4;
  const island = Math.max(0, 1 - radius);
  const hill = Math.max(0, 1 - Math.sqrt((x / 34) ** 2 + ((z + 4) / 30) ** 2));
  const noise = Math.sin(x * 0.19) * Math.cos(z * 0.17) * 0.42;
  return Math.max(0.18, island * 5.2 + hill * 4 + noise);
}

function randomGenerator(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function insideIsland(x: number, z: number, random: () => number): boolean {
  const radius = (x / 68) ** 2 + (z / 53) ** 2;
  return radius < 0.78 && Math.hypot(x, z - 16) > SPAWN_CLEAR_RADIUS && random() > 0.12;
}

function makeInstances(
  amount: number,
  seed: number,
  minScale: number,
  maxScale: number,
): Array<[number, number, number, number]> {
  const random = randomGenerator(seed);
  const result: Array<[number, number, number, number]> = [];
  let attempts = 0;
  while (result.length < amount && attempts < amount * 20) {
    attempts += 1;
    const x = (random() - 0.5) * 132;
    const z = (random() - 0.5) * 100;
    if (!insideIsland(x, z, random)) continue;
    const scale = minScale + random() * (maxScale - minScale);
    result.push([x, terrainHeight(x, z), z, scale]);
  }
  return result;
}

export function createWorldData(workload: Workload): WorldData {
  const side = TERRAIN_SEGMENTS + 1;
  const vertexCount = side * side;
  const terrainPositions = new Float32Array(vertexCount * 3);
  const terrainColors = new Float32Array(vertexCount * 3);
  const terrainIndices = new Uint32Array(TERRAIN_SEGMENTS * TERRAIN_SEGMENTS * 6);
  let vertex = 0;
  let index = 0;

  for (let zIndex = 0; zIndex <= TERRAIN_SEGMENTS; zIndex += 1) {
    for (let xIndex = 0; xIndex <= TERRAIN_SEGMENTS; xIndex += 1) {
      const x = (xIndex / TERRAIN_SEGMENTS - 0.5) * TERRAIN_SIZE;
      const z = (zIndex / TERRAIN_SEGMENTS - 0.5) * TERRAIN_SIZE;
      const height = terrainHeight(x, z);
      terrainPositions[vertex * 3] = x;
      terrainPositions[vertex * 3 + 1] = height;
      terrainPositions[vertex * 3 + 2] = z;

      const radius = Math.sqrt((x / 68) ** 2 + (z / 53) ** 2);
      const palette = radius > 0.86
        ? [0.76, 0.67, 0.43]
        : height > 7
          ? [0.43, 0.49, 0.38]
          : [0.28, 0.49, 0.31];
      const variation = 0.94 + ((xIndex * 13 + zIndex * 7) % 11) * 0.012;
      terrainColors.set(palette.map((channel) => channel * variation), vertex * 3);
      vertex += 1;
    }
  }

  for (let zIndex = 0; zIndex < TERRAIN_SEGMENTS; zIndex += 1) {
    for (let xIndex = 0; xIndex < TERRAIN_SEGMENTS; xIndex += 1) {
      const topLeft = zIndex * side + xIndex;
      const topRight = topLeft + 1;
      const bottomLeft = topLeft + side;
      const bottomRight = bottomLeft + 1;
      terrainIndices.set(
        [topLeft, bottomLeft, topRight, topRight, bottomLeft, bottomRight],
        index,
      );
      index += 6;
    }
  }

  const counts = workload === "standard"
    ? { trees: 600, rocks: 220, shrubs: 450 }
    : { trees: 1500, rocks: 520, shrubs: 1100 };
  const random = randomGenerator(20260611);
  const collectibles: Array<[number, number, number]> = [];
  while (collectibles.length < 20) {
    const x = (random() - 0.5) * 90;
    const z = (random() - 0.5) * 70;
    if (insideIsland(x, z, random)) collectibles.push([x, terrainHeight(x, z) + 0.8, z]);
  }

  return {
    terrainPositions,
    terrainColors,
    terrainIndices,
    trees: makeInstances(counts.trees, 2137, 0.75, 1.5),
    rocks: makeInstances(counts.rocks, 9812, 0.55, 1.6),
    shrubs: makeInstances(counts.shrubs, 7731, 0.65, 1.4),
    collectibles,
    triangleCount:
      terrainIndices.length / 3 +
      counts.trees * 48 +
      counts.rocks * 20 +
      counts.shrubs * 12 +
      collectibles.length * 12,
  };
}
