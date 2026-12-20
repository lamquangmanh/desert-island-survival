// Shared world layout. apps/client/src/shared/game-data/world-layout.ts must stay an exact
// copy; a client test compares both files.

import { chapterStep } from './chapter-quests';

export type Region = 'north' | 'south' | 'east' | 'west' | 'center';

export interface Point {
  x: number;
  z: number;
}

export interface InteractionPoint extends Point {
  id: string;
  label: string;
  radius: number;
}

export interface LayoutState {
  profile: { landingRegion: Region } | null;
  flags: Record<string, unknown>;
  incapacitation?: { bag: { position: Point } | null };
  wildlife?: {
    boar: { position: Point };
    cave_bear: { position: Point };
  };
}

export const INTERACTION_RADIUS = 3;
export const CAMP_RADIUS = 6;
export const MAX_MOVE_SPEED = 8;
export const WALK_SPEED = 5;
export const ISLAND_RADIUS_X = 90;
export const ISLAND_RADIUS_Z = 65;
export const ISLAND_BOUND_X = 220;
export const ISLAND_BOUND_Z = 160;
export const WALKABLE_ISLAND_FACTOR = 0.94;

export const REGIONS: readonly Region[] = [
  'north',
  'south',
  'east',
  'west',
  'center',
];

export const LANDING_POSITIONS: Record<Region, Point> = {
  north: { x: 0, z: -58 },
  south: { x: 0, z: 58 },
  east: { x: 80, z: 0 },
  west: { x: -80, z: 0 },
  center: { x: 0, z: 4 },
};

export const CAMP_ANCHORS: Record<Region, Point> = {
  north: { x: 6, z: -47 },
  south: { x: 0, z: 47 },
  east: { x: 67, z: 4 },
  west: { x: -67, z: 0 },
  center: { x: 6, z: 12 },
};

export const CAMP_OFFSETS = {
  campfire: { x: 0, z: 0 },
  shelter: { x: -4.7, z: 2 },
  planning_board: { x: 4, z: 2 },
  storage: { x: -4, z: -3 },
  command_post: { x: 5, z: -4 },
  linh: { x: -1.5, z: 3.5 },
  supply: { x: 1.5, z: -4 },
  garden: { x: -7, z: 5 },
  house: { x: 0, z: 8 },
  duy: { x: 2, z: 5 },
  water_filter: { x: -2, z: -6 },
  medical_station: { x: 8, z: 5 },
} as const satisfies Record<string, Point>;

export type CampSite = keyof typeof CAMP_OFFSETS;

export const CAMP_SITE_LABELS: Record<CampSite, string> = {
  campfire: 'Bếp lửa trại',
  shelter: 'Nơi trú',
  planning_board: 'Bàn kế hoạch',
  storage: 'Kho cơ bản',
  command_post: 'Nền Trạm Chỉ Huy',
  linh: 'Linh ở trại',
  supply: 'Thùng tiếp tế',
  garden: 'Vườn trại',
  house: 'Nền nhà kiên cố',
  duy: 'Duy ở trại',
  water_filter: 'Bộ lọc nước',
  medical_station: 'Trạm y tế',
};

export const WORLD_POINTS = {
  water_source: { x: -18, z: -14, label: 'Suối nước ngọt bìa rừng' },
  signal_north: { x: 10, z: -60, label: 'Tín hiệu bờ Bắc' },
  signal_east: { x: 84, z: -10, label: 'Tín hiệu mũi Đông' },
  signal_west: { x: -84, z: 8, label: 'Tín hiệu mũi Tây' },
  rescue_line: { x: 56, z: -32, label: 'Cuộn dây dù' },
  rescue_scrap: { x: 60, z: -27.5, label: 'Mảnh kim loại cứu hộ' },
  crash_site: { x: 58, z: -30, label: 'Điểm rơi dù' },
  linh_debris: { x: 56, z: -22, label: 'Cây đổ chắn lối' },
  linh_crash: { x: 63, z: -19, label: 'Linh bị thương' },
  radio_tower: { x: -58, z: -22, label: 'Điểm cao vô tuyến' },
  level4_scrap_a: { x: -54, z: -27, label: 'Linh kiện phế liệu 1' },
  level4_scrap_b: { x: -63, z: -17, label: 'Linh kiện phế liệu 2' },
  level4_scrap_c: { x: -61, z: -28, label: 'Linh kiện phế liệu 3' },
} as const satisfies Record<string, Point & { label: string }>;

export type WorldPointId = keyof typeof WORLD_POINTS;

// Kept separate from WORLD_POINTS so existing resource-node seeds remain stable.
export const LATER_QUEST_POINTS = {
  stream_near: { x: -23, z: -11, label: 'Bờ suối gần' },
  stream_far: { x: -14, z: -9, label: 'Bờ suối bên kia' },
  garden: { x: -35, z: 24, label: 'Vườn bỏ hoang' },
  track_first: { x: 18, z: -18, label: 'Dấu vết Duy 1' },
  track_second: { x: 28, z: -24, label: 'Dấu vết Duy 2' },
  track_third: { x: 38, z: -20, label: 'Dấu vết Duy 3' },
  duy_rescue: { x: 46, z: -17, label: 'Điểm cứu Duy' },
  western_cliff: { x: -45, z: -36, label: 'Lối lên Vách Đá' },
  ravine: { x: -32, z: -37, label: 'Khe núi' },
  observation: { x: -24, z: -38, label: 'Trạm quan sát' },
  lagoon: { x: 43, z: 24, label: 'Đầm Xanh' },
  lagoon_board: { x: 40, z: 25, label: 'Bến bè Đầm Xanh' },
  lagoon_safe: { x: 37.36, z: 20.36, label: 'Bờ an toàn Đầm Xanh' },
  harbor: { x: 68, z: 34, label: 'Bến cảng phía Đông' },
  tablet: { x: 3, z: -13, label: 'Phiến đá Trung Tâm' },
  flood: { x: -7, z: 20, label: 'Tuyến nước lũ' },
  old_shelter: { x: 30, z: 37, label: 'Nơi trú ẩn cũ' },
  ridge_a: { x: 4, z: -29, label: 'Mốc cao nguyên 1' },
  ridge_b: { x: 12, z: -36, label: 'Mốc cao nguyên 2' },
  plateau: { x: 20, z: -43, label: 'Cảm biến cao nguyên' },
  center: { x: 12, z: -5, label: 'Lối vào Trung Tâm' },
  reef: { x: 48, z: 31, label: 'Bờ rạn san hô' },
  mine: { x: -40, z: -32, label: 'Lối mỏ cũ' },
  mine_support_a: { x: -44, z: -31, label: 'Thanh chống mỏ 1' },
  mine_support_b: { x: -36, z: -31, label: 'Thanh chống mỏ 2' },
  tower: { x: 22, z: -14, label: 'Trạm Khí Tượng' },
} as const satisfies Record<string, Point & { label: string }>;

type LaterQuestPoint = keyof typeof LATER_QUEST_POINTS;

export const LAGOON_CENTER = { x: 45, z: 28 };
export const LAGOON_RAFT_RADIUS = 8;
export const LAGOON_WATER_RADIUS = 10;
export const LAGOON_BOARDING_RADIUS = 4.5;
export const LAKE_CENTER = { x: -13, z: 38 };
export const STREAM_POINTS = [
  { x: -18, z: -14 },
  { x: -19, z: -4 },
  { x: -17, z: 10 },
  { x: -15, z: 25 },
  LAKE_CENTER,
] as const;
export function streamDistance(x: number, z: number): number {
  let nearest = Infinity;
  for (let index = 1; index < STREAM_POINTS.length; index += 1) {
    const a = STREAM_POINTS[index - 1];
    const b = STREAM_POINTS[index];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const fraction = Math.max(
      0,
      Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)),
    );
    nearest = Math.min(
      nearest,
      Math.hypot(x - (a.x + dx * fraction), z - (a.z + dz * fraction)),
    );
  }
  return nearest;
}
export const STREAM_CROSSINGS = [
  {
    id: 'camp_handrail',
    point: { x: -18.5, z: -10 },
    structure: 'stream_handrail',
  },
  {
    id: 'ravine_bridge',
    point: LATER_QUEST_POINTS.ravine,
    structure: 'ravine_bridge',
  },
  {
    id: 'flood_bridge',
    point: LATER_QUEST_POINTS.flood,
    structure: 'flood_bridge',
  },
] as const;
export function streamCrossingAt(
  point: Point,
  structures: ReadonlySet<string>,
): (typeof STREAM_CROSSINGS)[number] | null {
  for (const crossing of STREAM_CROSSINGS) {
    if (
      distance(point, crossing.point) <= INTERACTION_RADIUS &&
      structures.has(crossing.structure)
    )
      return crossing;
  }
  return null;
}
export const LAKE_SHORE = { x: -13, z: 30 };
export const LAKE_WATER_MARKS = {
  west: { x: -23, z: 35 },
  east: { x: -3, z: 35 },
} as const;
export const NATIVE_PLOTS = {
  west: { x: -26, z: 36 },
  east: { x: 2, z: 37 },
} as const;
export const CAVE_ENTRANCE = { x: -103, z: -39 };
export const WESTERN_CLIFF_FALL_ZONE = { x: -55, z: -45, radius: 5 };
export function isWesternCliffFallZone(point: Point): boolean {
  return (
    distance(point, WESTERN_CLIFF_FALL_ZONE) <= WESTERN_CLIFF_FALL_ZONE.radius
  );
}
export const CAVE_SHALLOW = { x: -122, z: -39 };
export const CAVE_DEEP = { x: -114, z: -20 };
export const CAVE_OBSERVATION = { x: -114, z: -30 };
export const CAVE_BEAR_HOME = { x: -118, z: -19 };
export const CAVE_BEAR_ATTACK_RADIUS = 4;
export const CAVE_BEAR_WARNING_RADIUS = 8;
export const CAVE_WATER_MARKS = {
  a: { x: -117, z: -19 },
  b: { x: -111, z: -22 },
} as const;
export const CAVE_WALLS: ReadonlyArray<readonly [Point, Point]> = [
  [
    { x: -129, z: -45 },
    { x: -107, z: -45 },
  ],
  [
    { x: -129, z: -45 },
    { x: -129, z: -33 },
  ],
  [
    { x: -129, z: -33 },
    { x: -117, z: -33 },
  ],
  [
    { x: -111, z: -33 },
    { x: -107, z: -33 },
  ],
  [
    { x: -107, z: -45 },
    { x: -107, z: -42 },
  ],
  [
    { x: -107, z: -37 },
    { x: -107, z: -33 },
  ],
  [
    { x: -117, z: -33 },
    { x: -117, z: -26 },
  ],
  [
    { x: -111, z: -33 },
    { x: -111, z: -26 },
  ],
  [
    { x: -121, z: -26 },
    { x: -117, z: -26 },
  ],
  [
    { x: -111, z: -26 },
    { x: -107, z: -26 },
  ],
  [
    { x: -121, z: -26 },
    { x: -121, z: -13 },
  ],
  [
    { x: -107, z: -26 },
    { x: -107, z: -13 },
  ],
  [
    { x: -121, z: -13 },
    { x: -107, z: -13 },
  ],
];
export const CAVE_COLLIDERS = CAVE_WALLS.flatMap(([from, to], wall) => {
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z));
  return Array.from({ length: steps + 1 }, (_, index) => ({
    id: `cave-wall:${wall}:${index}`,
    x: from.x + ((to.x - from.x) * index) / steps,
    z: from.z + ((to.z - from.z) * index) / steps,
    radius: 0.6,
  }));
});
export const MINE_COLLIDERS = [-36, -28].flatMap((z, wall) =>
  Array.from({ length: 13 }, (_, index) => ({
    id: `mine-wall:${wall}:${index}`,
    x: -46 + index,
    z,
    radius: 0.6,
  })),
);
export const HELPER_WORK_SECONDS = 90;

export function isInsideRaftArea(point: Point): boolean {
  return distance(point, LAGOON_CENTER) <= LAGOON_RAFT_RADIUS;
}

export function isLagoonWalkable(point: Point): boolean {
  return (
    !isInsideRaftArea(point) ||
    distance(point, LATER_QUEST_POINTS.lagoon_board) <= LAGOON_BOARDING_RADIUS
  );
}

export function canWalkLagoonStep(from: Point, to: Point): boolean {
  return (
    isLagoonWalkable(to) ||
    (!isLagoonWalkable(from) &&
      distance(to, LAGOON_CENTER) > distance(from, LAGOON_CENTER))
  );
}

export const LATER_QUEST_NODES: Readonly<Record<string, LaterQuestPoint>> = {
  q06_wood_cache: 'stream_near',
  q06_stone_cache: 'stream_near',
  q06_fiber_a: 'stream_near',
  q06_fiber_b: 'stream_far',
  q06_branch_cache: 'stream_far',
  q07_seed_a: 'garden',
  q07_seed_b: 'garden',
  q07_seed_c: 'garden',
  q07_wood_cache: 'garden',
  q07_rope_cache: 'garden',
  q07_water_cache: 'garden',
  q07_food_cache: 'garden',
  q08_medical_cache: 'duy_rescue',
  q09_marker_wood: 'stream_near',
  q09_marker_rope: 'stream_near',
  q10_project_wood: 'garden',
  q10_project_stone: 'garden',
  q10_project_rope: 'garden',
  q10_food_cache: 'garden',
  q10_fuel_cache: 'garden',
  q10_seed_cache: 'garden',
  q11_rock_a: 'western_cliff',
  q11_rock_b: 'western_cliff',
  q11_rock_c: 'western_cliff',
  q11_rope_cache: 'western_cliff',
};

export type ResourceKind =
  | 'tree'
  | 'palm'
  | 'bush'
  | 'branches'
  | 'pebbles'
  | 'rock'
  | 'iron'
  | 'driftwood';

export interface ResourceKindDefinition {
  label: string;
  verb: string;
  tool: 'stone_axe' | 'stone_pickaxe' | null;
  yields: Record<string, number>;
  charges: number;
  /** Active play seconds before a depleted node regrows. */
  respawnSeconds: number;
  gatherMs: number;
  radius: number;
}

export const RESOURCE_KINDS: Record<ResourceKind, ResourceKindDefinition> = {
  tree: {
    label: 'Cây rừng',
    verb: 'Chặt cây',
    tool: 'stone_axe',
    yields: { wood: 3 },
    charges: 3,
    respawnSeconds: 1200,
    gatherMs: 1500,
    radius: 2.6,
  },
  palm: {
    label: 'Cây dừa',
    verb: 'Hái lá dừa',
    tool: null,
    yields: { leaf: 3 },
    charges: 2,
    respawnSeconds: 900,
    gatherMs: 1200,
    radius: 2.6,
  },
  bush: {
    label: 'Bụi sợi',
    verb: 'Thu sợi thực vật',
    tool: null,
    yields: { fiber: 3 },
    charges: 3,
    respawnSeconds: 900,
    gatherMs: 1000,
    radius: 2.4,
  },
  branches: {
    label: 'Cành khô',
    verb: 'Nhặt cành khô',
    tool: null,
    yields: { branch: 3 },
    charges: 2,
    respawnSeconds: 900,
    gatherMs: 1000,
    radius: 2.4,
  },
  pebbles: {
    label: 'Sỏi đá',
    verb: 'Nhặt sỏi',
    tool: null,
    yields: { stone: 2 },
    charges: 2,
    respawnSeconds: 900,
    gatherMs: 1000,
    radius: 2.4,
  },
  rock: {
    label: 'Tảng đá',
    verb: 'Khai thác đá',
    tool: 'stone_pickaxe',
    yields: { stone: 3 },
    charges: 3,
    respawnSeconds: 1500,
    gatherMs: 1800,
    radius: 3,
  },
  iron: {
    label: 'Mạch quặng sắt',
    verb: 'Khai thác quặng sắt',
    tool: 'stone_pickaxe',
    yields: { iron_ore: 2 },
    charges: 2,
    respawnSeconds: 2700,
    gatherMs: 2500,
    radius: 2.8,
  },
  driftwood: {
    label: 'Gỗ trôi dạt',
    verb: 'Nhặt gỗ trôi dạt',
    tool: null,
    yields: { wood: 2 },
    charges: 1,
    respawnSeconds: 1500,
    gatherMs: 1200,
    radius: 2.4,
  },
};

export interface ResourceNode extends Point {
  id: string;
  kind: ResourceKind;
}

interface Zone {
  kind: ResourceKind;
  count: number;
  x: number;
  z: number;
  rx: number;
  rz: number;
  /** Optional island-ellipse band, e.g. beaches. */
  band?: [number, number];
  spacing: number;
}

/** Biomes: northern forest, eastern grove, hill quarry, deep-forest iron, fiber field, beaches. */
export const RESOURCE_ZONES: readonly Zone[] = [
  { kind: 'iron', count: 3, x: 40, z: -38, rx: 6, rz: 5, spacing: 3 },
  { kind: 'iron', count: 3, x: -46, z: -40, rx: 8, rz: 6, spacing: 3 },
  { kind: 'rock', count: 12, x: 40, z: -36, rx: 13, rz: 12, spacing: 3.2 },
  { kind: 'rock', count: 5, x: -46, z: -40, rx: 10, rz: 8, spacing: 3.2 },
  { kind: 'tree', count: 120, x: -22, z: -36, rx: 48, rz: 19, spacing: 3.4 },
  { kind: 'tree', count: 40, x: 52, z: 30, rx: 22, rz: 15, spacing: 3.4 },
  { kind: 'tree', count: 12, x: 0, z: 10, rx: 50, rz: 30, spacing: 6 },
  { kind: 'bush', count: 16, x: -42, z: 30, rx: 16, rz: 12, spacing: 2.8 },
  { kind: 'bush', count: 14, x: -22, z: -36, rx: 46, rz: 18, spacing: 2.6 },
  { kind: 'bush', count: 6, x: 0, z: 10, rx: 45, rz: 28, spacing: 5 },
  { kind: 'branches', count: 18, x: -22, z: -36, rx: 46, rz: 18, spacing: 2.6 },
  { kind: 'branches', count: 8, x: 0, z: 10, rx: 50, rz: 30, spacing: 5 },
  { kind: 'pebbles', count: 8, x: -22, z: -36, rx: 46, rz: 18, spacing: 2.6 },
  { kind: 'pebbles', count: 10, x: 0, z: 10, rx: 55, rz: 34, spacing: 5 },
  {
    kind: 'palm',
    count: 26,
    x: 0,
    z: 0,
    rx: ISLAND_RADIUS_X,
    rz: ISLAND_RADIUS_Z,
    band: [0.7, 0.86],
    spacing: 5,
  },
  {
    kind: 'driftwood',
    count: 12,
    x: 0,
    z: 0,
    rx: ISLAND_RADIUS_X,
    rz: ISLAND_RADIUS_Z,
    band: [0.84, 0.92],
    spacing: 6,
  },
  {
    kind: 'pebbles',
    count: 8,
    x: 0,
    z: 0,
    rx: ISLAND_RADIUS_X,
    rz: ISLAND_RADIUS_Z,
    band: [0.8, 0.9],
    spacing: 6,
  },
];

/** Integer-only PRNG so server and browser generate identical layouts. */
function seededRandom(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function islandEllipse(x: number, z: number): number {
  return (x / ISLAND_RADIUS_X) ** 2 + (z / ISLAND_RADIUS_Z) ** 2;
}

export function islandCoastScale(angle: number): number {
  const outer =
    2.32 +
    0.18 * Math.sin(3 * angle + 1) +
    0.12 * Math.sin(5 * angle - 1.6) +
    0.12 * Math.cos(2 * angle + 0.5);
  let scale = outer;
  for (const [center, flat, fade] of [
    [0.31, 0.5, 0.1],
    [Math.PI / 2, 0.035, 0.23],
    [Math.PI, 0.04, 0.16],
    [-Math.PI / 2, 0.045, 0.27],
  ]) {
    const delta = Math.abs(
      Math.atan2(Math.sin(angle - center), Math.cos(angle - center)),
    );
    const t = Math.max(0, Math.min(1, (delta - flat) / fade));
    const blend = t * t * (3 - 2 * t);
    scale = Math.min(scale, 1.04 + (outer - 1.04) * blend);
  }
  return scale;
}

export function islandShape(x: number, z: number): number {
  const angle = Math.atan2(z / ISLAND_RADIUS_Z, x / ISLAND_RADIUS_X);
  return islandEllipse(x, z) / islandCoastScale(angle) ** 2;
}

function generateResourceNodes(): ResourceNode[] {
  const random = seededRandom(20261211);
  const nodes: ResourceNode[] = [];
  const keepClear: Array<[Point, number]> = [
    ...Object.values(CAMP_ANCHORS).map((point): [Point, number] => [point, 11]),
    ...Object.values(LANDING_POSITIONS).map((point): [Point, number] => [
      point,
      7,
    ]),
    ...Object.values(WORLD_POINTS).map((point): [Point, number] => [point, 5]),
  ];
  for (const zone of RESOURCE_ZONES) {
    let placed = 0;
    for (
      let attempt = 0;
      attempt < zone.count * 60 && placed < zone.count;
      attempt += 1
    ) {
      const x = zone.x + (random() * 2 - 1) * zone.rx;
      const z = zone.z + (random() * 2 - 1) * zone.rz;
      const inZone =
        ((x - zone.x) / zone.rx) ** 2 + ((z - zone.z) / zone.rz) ** 2 <= 1;
      const ellipse = islandEllipse(x, z);
      const inBand = zone.band
        ? ellipse >= zone.band[0] && ellipse <= zone.band[1]
        : ellipse <= 0.8;
      if (!inZone || !inBand) continue;
      if (
        keepClear.some(
          ([point, radius]) => Math.hypot(x - point.x, z - point.z) < radius,
        ) ||
        nodes.some((node) => Math.hypot(x - node.x, z - node.z) < zone.spacing)
      ) {
        continue;
      }
      nodes.push({
        id: `${zone.kind}-${nodes.length}`,
        kind: zone.kind,
        x: Math.round(x * 100) / 100,
        z: Math.round(z * 100) / 100,
      });
      placed += 1;
    }
  }
  return nodes;
}

function generateExpansionNodes(): ResourceNode[] {
  const random = seededRandom(20261212);
  const nodes: ResourceNode[] = [];
  const counts: Array<[ResourceKind, number]> = [
    ['tree', 150],
    ['rock', 45],
    ['iron', 20],
    ['bush', 35],
    ['palm', 20],
    ['pebbles', 30],
  ];
  for (const [kind, count] of counts) {
    let placed = 0;
    for (
      let attempt = 0;
      attempt < count * 100 && placed < count;
      attempt += 1
    ) {
      const x = Math.round((random() * 2 - 1) * ISLAND_BOUND_X * 100) / 100;
      const z = Math.round((random() * 2 - 1) * ISLAND_BOUND_Z * 100) / 100;
      if (islandEllipse(x, z) < 1.12 || islandShape(x, z) > 0.8) continue;
      if (nodes.some((node) => Math.hypot(x - node.x, z - node.z) < 5))
        continue;
      nodes.push({ id: `exp-${kind}-${placed}`, kind, x, z });
      placed += 1;
    }
    if (placed !== count)
      throw new Error(`Could not place expanded ${kind} resources`);
  }
  return nodes;
}

const LAGOON_SHORE_RESOURCES: Readonly<Record<string, Point>> = {
  'tree-144': { x: 34.3, z: 22.57 },
  'tree-145': { x: 42.78, z: 16.21 },
  'tree-146': { x: 44.48, z: 12.01 },
  'tree-150': { x: 29.03, z: 26.98 },
  'tree-155': { x: 39.68, z: 12.91 },
  'tree-156': { x: 34.68, z: 15.77 },
  'tree-165': { x: 52.14, z: 12.57 },
  'tree-167': { x: 29.28, z: 21.53 },
  'tree-168': { x: 45.07, z: 47 },
  'tree-171': { x: 48.14, z: 9.26 },
  'tree-174': { x: 30.18, z: 16.11 },
  'tree-176': { x: 25.15, z: 30.44 },
  'tree-178': { x: 31.25, z: 42.52 },
};

export const RESOURCE_NODES: readonly ResourceNode[] = [
  ...generateResourceNodes(),
  ...generateExpansionNodes(),
].map((node) => ({ ...node, ...LAGOON_SHORE_RESOURCES[node.id] }));

export const RESOURCE_NODE_BY_ID: ReadonlyMap<string, ResourceNode> = new Map(
  RESOURCE_NODES.map((node) => [node.id, node]),
);

const SIGNAL_TARGETS = new Set(['north', 'east', 'west']);
const REINFORCE_TARGETS = new Set(['shelter', 'campfire', 'storage']);
const QUEST_NODES = new Set([
  'rescue_line',
  'rescue_scrap',
  'level4_scrap_a',
  'level4_scrap_b',
  'level4_scrap_c',
]);
const PLANNING_BOARD_RECIPES = new Set(['plank', 'cloth']);

export function isInsideIsland(
  x: number,
  z: number,
  factor = WALKABLE_ISLAND_FACTOR,
): boolean {
  return islandShape(x, z) <= factor;
}

export function coastalFishingPosition(region: Region): Point {
  const directions: Record<Region, Point> = {
    north: { x: 0, z: -1 },
    south: { x: 0, z: 1 },
    east: { x: 1, z: 0 },
    west: { x: -1, z: 0 },
    center: { x: 0, z: 1 },
  };
  const direction = directions[region];
  const scale = Math.sqrt(0.89 / islandShape(direction.x, direction.z));
  return { x: direction.x * scale, z: direction.z * scale };
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function hasFloodLeadMarker(value: unknown): boolean {
  if (!Array.isArray(value)) return false;
  return value.some((entry: unknown) => {
    if (typeof entry !== 'string') return false;
    const match = /^(-?\d{1,3}):(-?\d{1,3})$/.exec(entry);
    if (!match) return false;
    const point = { x: Number(match[1]), z: Number(match[2]) };
    return (
      isInsideIsland(point.x, point.z) &&
      distance(point, LATER_QUEST_POINTS.flood) <= 5
    );
  });
}

export function isRegion(value: unknown): value is Region {
  return typeof value === 'string' && REGIONS.includes(value as Region);
}

export function campRegionOf(state: LayoutState): Region | null {
  const chosen = state.flags.campRegion;
  if (isRegion(chosen)) return chosen;
  return state.profile?.landingRegion ?? null;
}

export function campSitePosition(region: Region, site: CampSite): Point {
  const anchor = CAMP_ANCHORS[region];
  const offset = CAMP_OFFSETS[site];
  return { x: anchor.x + offset.x, z: anchor.z + offset.z };
}

export function starterCachePosition(region: Region): Point {
  const landing = LANDING_POSITIONS[region];
  return { x: landing.x + 2, z: landing.z };
}

export function explorationTrackPosition(
  region: Region,
  track: 'a' | 'b',
): Point {
  const cache = starterCachePosition(region);
  const camp = CAMP_ANCHORS[region];
  const dx = camp.x - cache.x;
  const dz = camp.z - cache.z;
  const length = Math.hypot(dx, dz);
  const side = track === 'a' ? 1 : -1;
  return {
    x: cache.x + (dx * 3 - dz * 3 * side) / length,
    z: cache.z + (dz * 3 + dx * 3 * side) / length,
  };
}

/**
 * Where an action must be performed. `null` means the action is not bound to
 * a place in the world (for example hand crafting or a later-slice action).
 */
export function getInteractionPoint(
  state: LayoutState,
  action: string,
  target?: string,
  choice?: string,
): InteractionPoint | null {
  const landingRegion = state.profile?.landingRegion;
  if (!landingRegion) return null;
  const camp = campRegionOf(state) ?? landingRegion;
  const atCamp = (site: CampSite, radius = INTERACTION_RADIUS) => ({
    ...campSitePosition(camp, site),
    id: `camp:${site}`,
    label: CAMP_SITE_LABELS[site],
    radius,
  });
  const atWorld = (id: WorldPointId) => {
    const { x, z, label } = WORLD_POINTS[id];
    return { x, z, id, label, radius: INTERACTION_RADIUS };
  };
  const atLaterPoint = (id: LaterQuestPoint, radius = INTERACTION_RADIUS) => {
    const { x, z, label } = LATER_QUEST_POINTS[id];
    return { x, z, id, label, radius };
  };
  const atFurnace = () => {
    const point = atCamp('planning_board');
    return {
      ...point,
      x: point.x - 3,
      z: point.z + 1,
      id: 'camp:furnace',
      label: 'Lò nung',
    };
  };

  switch (action) {
    case 'treat_at_medical_station':
      return atCamp('medical_station');
    case 'attack_wildlife':
      if (target === 'boar' && state.wildlife?.boar)
        return {
          ...state.wildlife.boar.position,
          id: 'wild_boar',
          label: 'Lợn rừng',
          radius: 2,
        };
      if (target === 'cave_bear' && state.wildlife?.cave_bear)
        return {
          ...state.wildlife.cave_bear.position,
          id: 'cave_bear',
          label: 'Gấu hang',
          radius: 2,
        };
      return null;
    case 'recover_dropped_items':
      if (target === 'bag' && state.incapacitation?.bag)
        return {
          ...state.incapacitation.bag.position,
          id: 'dropped_bag',
          label: 'Túi đồ bị rơi',
          radius: INTERACTION_RADIUS,
        };
      if (target === 'lost') return atCamp('storage');
      return null;
    case 'advance_exploration':
      if (target === 'ex07_discuss') return atCamp('linh');
      if (target === 'ex07_discuss_an') {
        const point = atCamp('duy');
        return { ...point, x: point.x + 1, id: 'camp:an', label: 'An ở trại' };
      }
      if (target === 'ex07_reward') return atCamp('storage');
      if (target === 'ex08_start' || target === 'ex08_report')
        return atCamp('duy');
      if (target === 'ex08_avoid')
        return {
          ...CAVE_SHALLOW,
          id: 'cave_shallow',
          label: 'Nhánh nông hang Tây',
          radius: INTERACTION_RADIUS,
        };
      if (
        target === 'ex08_loot' &&
        typeof state.flags.ex08_loot_x === 'number' &&
        Number.isFinite(state.flags.ex08_loot_x) &&
        typeof state.flags.ex08_loot_z === 'number' &&
        Number.isFinite(state.flags.ex08_loot_z)
      )
        return {
          x: state.flags.ex08_loot_x,
          z: state.flags.ex08_loot_z,
          id: 'ex08_loot',
          label: 'Nguyên liệu thú',
          radius: INTERACTION_RADIUS,
        };
      if (target === 'ex06_warning' || target === 'ex06_retreat')
        return {
          ...CAVE_ENTRANCE,
          id: 'cave_entrance',
          label: 'Cửa hang Tây',
          radius: INTERACTION_RADIUS,
        };
      if (target === 'ex06_survey')
        return {
          ...CAVE_SHALLOW,
          id: 'cave_shallow',
          label: 'Nhánh nông hang Tây',
          radius: INTERACTION_RADIUS,
        };
      if (target === 'ex06_observe')
        return {
          ...CAVE_OBSERVATION,
          id: 'cave_observation',
          label: 'Điểm quan sát hang Tây',
          radius: 1,
        };
      if (target === 'ex06_report') return atCamp('duy');
      if (target === 'ex07_mark_a' || target === 'ex07_mark_b') {
        const mark = target === 'ex07_mark_a' ? 'a' : 'b';
        return {
          ...CAVE_WATER_MARKS[mark],
          id: target,
          label:
            mark === 'a'
              ? 'Mốc đo thứ nhất trong hang'
              : 'Mốc đo thứ hai trong hang',
          radius: INTERACTION_RADIUS,
        };
      }
      if (target === 'ex07_copy')
        return {
          ...CAVE_DEEP,
          id: 'cave_deep',
          label: 'Nhánh sâu hang Tây',
          radius: INTERACTION_RADIUS,
        };
      if (target === 'ex07_prepare' || target === 'ex07_exit')
        return {
          ...CAVE_ENTRANCE,
          id: 'cave_entrance',
          label: 'Cửa hang Tây',
          radius: INTERACTION_RADIUS,
        };
      if (target === 'ex10_mark_west' || target === 'ex10_mark_east') {
        const side = target === 'ex10_mark_west' ? 'west' : 'east';
        return {
          ...LAKE_WATER_MARKS[side],
          id: target,
          label: side === 'west' ? 'Mốc nước phía tây' : 'Mốc nước phía đông',
          radius: INTERACTION_RADIUS,
        };
      }
      if (
        target === 'ex10_start' ||
        target === 'ex10_join' ||
        target === 'ex10_record' ||
        target === 'ex10_share'
      )
        return atCamp('planning_board');
      if (target === 'ex01_start' || target === 'ex01_complete')
        return atCamp('linh');
      if (target === 'ex01_mark') return atCamp('planning_board');
      if (target === 'ex02_start') return atCamp('planning_board');
      if (target === 'ex04_start') return atCamp('duy');
      if (target === 'ex05_start') return atCamp('planning_board');
      if (target === 'ex09_start') {
        const point = atCamp('duy');
        return { ...point, x: point.x + 1, id: 'camp:an', label: 'An ở trại' };
      }
      if (target === 'ex09_sample')
        return {
          ...LAKE_SHORE,
          id: 'lake_shore',
          label: 'Bờ hồ nước ngọt',
          radius: INTERACTION_RADIUS,
        };
      if (target === 'ex09_plot' && (choice === 'west' || choice === 'east'))
        return {
          ...NATIVE_PLOTS[choice],
          id: `native_plot:${choice}`,
          label: 'Ô vườn bản địa',
          radius: CAMP_RADIUS,
        };
      if (target === 'ex09_complete') return atCamp('planning_board');
      if (target === 'ex03_start' || target === 'ex03_complete')
        return atCamp('planning_board');
      if (
        target === 'ex02_lake' ||
        target === 'ex02_mark' ||
        target === 'ex02_sample'
      )
        return {
          ...LAKE_SHORE,
          id: 'lake_shore',
          label: 'Bờ hồ nước ngọt',
          radius: INTERACTION_RADIUS,
        };
      if (target === 'ex01_track_a' || target === 'ex01_track_b') {
        const track = target === 'ex01_track_a' ? 'a' : 'b';
        return {
          ...explorationTrackPosition(landingRegion, track),
          id: target,
          label: track === 'a' ? 'Dấu chân thứ nhất' : 'Dấu chân thứ hai',
          radius: INTERACTION_RADIUS,
        };
      }
      return null;
    case 'fish':
      if (target === 'sea')
        return {
          ...coastalFishingPosition(landingRegion),
          id: 'sea_shore',
          label: 'Bờ biển câu cá',
          radius: INTERACTION_RADIUS,
        };
      return {
        ...LAKE_SHORE,
        id: 'lake_shore',
        label: 'Bờ hồ nước ngọt',
        radius: INTERACTION_RADIUS,
      };
    case 'assign_helper':
    case 'set_helper_paused':
    case 'stop_helper':
      return atCamp('planning_board');
    case 'collect_helper_output':
      return atCamp('storage');
    case 'assign_gardener':
    case 'set_gardener_paused':
    case 'stop_gardener':
      return atCamp('planning_board');
    case 'collect_gardener_output':
      if (
        target === 'native' &&
        (state.flags.ex09_plot_choice === 'west' ||
          state.flags.ex09_plot_choice === 'east')
      )
        return {
          ...NATIVE_PLOTS[state.flags.ex09_plot_choice],
          id: 'native_plot',
          label: 'Ô vườn bản địa',
          radius: CAMP_RADIUS,
        };
      return atCamp('garden', CAMP_RADIUS);
    case 'board_raft':
    case 'leave_raft':
      return atLaterPoint('lagoon_board', 1);
    case 'open_cache':
      return {
        ...starterCachePosition(landingRegion),
        id: 'starter_cache',
        label: 'Túi cứu hộ',
        radius: INTERACTION_RADIUS,
      };
    case 'choose_camp': {
      const region = isRegion(target) ? target : landingRegion;
      return {
        ...CAMP_ANCHORS[region],
        id: `camp_site:${region}`,
        label: 'Nền trại an toàn',
        radius: CAMP_RADIUS,
      };
    }
    case 'gather_resource': {
      const node = target ? RESOURCE_NODE_BY_ID.get(target) : undefined;
      if (!node) return null;
      const kind = RESOURCE_KINDS[node.kind];
      return {
        x: node.x,
        z: node.z,
        id: node.id,
        label: kind.label,
        radius: kind.radius,
      };
    }
    case 'gather_node':
      if (target && QUEST_NODES.has(target))
        return atWorld(target as WorldPointId);
      return target && LATER_QUEST_NODES[target]
        ? atLaterPoint(LATER_QUEST_NODES[target])
        : null;
    case 'craft_item':
      if (
        target === 'charcoal' ||
        target === 'meal' ||
        target === 'cooked_fish'
      )
        return atCamp('campfire');
      if (target === 'warm_coat' || target === 'warm_coat_hide') {
        const point = atCamp('planning_board');
        return {
          ...point,
          x: point.x + 2,
          z: point.z - 1,
          id: 'camp:workshop',
          label: 'Xưởng chế tạo',
        };
      }
      if (target === 'iron_bar' || target === 'refined_metal')
        return atFurnace();
      if (target === 'bandage') return atCamp('medical_station');
      return target && PLANNING_BOARD_RECIPES.has(target)
        ? atCamp('planning_board')
        : null;
    case 'build_shelter':
    case 'rest_at_camp':
    case 'start_storm':
      return atCamp('shelter');
    case 'light_campfire':
    case 'boil_water':
      return atCamp('campfire');
    case 'repair_storm_damage':
      return atCamp('campfire', CAMP_RADIUS);
    case 'mark_water_source':
    case 'collect_raw_water':
      return atWorld('water_source');
    case 'mark_map':
    case 'start_level5_project':
    case 'fund_level5_project':
    case 'craft_receiver':
      return atCamp('planning_board');
    case 'turn_in_level': {
      const level = Number(target);
      return Number.isInteger(level) && level >= 2 && level <= 30
        ? atCamp('planning_board')
        : null;
    }
    case 'scan_signal':
      return target && SIGNAL_TARGETS.has(target)
        ? atWorld(`signal_${target}` as WorldPointId)
        : null;
    case 'collect_rescue_gear':
      return atWorld('crash_site');
    case 'clear_linh_path':
      return atWorld('linh_debris');
    case 'rescue_linh':
      return atWorld('linh_crash');
    case 'choose_linh_priority':
    case 'warn_storm':
      return atCamp('linh');
    case 'calibrate_signal':
    case 'record_warning':
      return atWorld('radio_tower');
    case 'build_storage':
    case 'store_supplies':
      return atCamp('storage');
    case 'reinforce_structure':
      return target && REINFORCE_TARGETS.has(target)
        ? atCamp(target as CampSite)
        : null;
    case 'build_command_post':
      return atCamp('command_post');
    case 'start_stream_route':
    case 'build_handrail':
    case 'travel_safe_route':
    case 'build_trail_marker':
      return atLaterPoint(
        'stream_near',
        action === 'build_trail_marker' ? CAMP_RADIUS : INTERACTION_RADIUS,
      );
    case 'mark_stream_bank':
      return target === 'near'
        ? atLaterPoint('stream_near')
        : target === 'far'
          ? atLaterPoint('stream_far')
          : null;
    case 'collect_far_water':
      return atLaterPoint('stream_far');
    case 'boil_far_water':
    case 'cook_community_meal':
      return atCamp('campfire');
    case 'survey_garden':
      return atLaterPoint('garden');
    case 'record_field_notes':
    case 'fund_level10_project':
    case 'start_level10_project':
    case 'mark_region_point':
      return atCamp('planning_board');
    case 'build_garden_bed':
    case 'sow_garden_seeds':
    case 'water_garden':
    case 'expand_garden':
    case 'plant_crop':
    case 'water_crop':
    case 'harvest_crop':
      return atCamp('garden', CAMP_RADIUS);
    case 'store_garden_food':
    case 'store_community_meal':
    case 'resolve_animal_threat':
    case 'collect_villager_output':
      return atCamp('storage');
    case 'scan_duy_track':
      return target === 'first'
        ? atLaterPoint('track_first')
        : target === 'second'
          ? atLaterPoint('track_second')
          : target === 'third'
            ? atLaterPoint('track_third')
            : null;
    case 'choose_duy_route':
      return atLaterPoint('track_third');
    case 'rescue_duy':
      return atLaterPoint('duy_rescue');
    case 'escort_duy':
      return atCamp('duy');
    case 'report_duy_route':
    case 'report_trail':
      return atCamp('duy');
    case 'assign_villager':
      return atCamp('command_post');
    case 'build_water_filter':
    case 'filter_water':
      return atCamp('water_filter');
    case 'build_fortified_house':
      return atCamp('house', CAMP_RADIUS);
    case 'clear_cliff_rock':
    case 'secure_cliff_route':
      return atLaterPoint('western_cliff');
    case 'return_from_cliff':
      return atCamp('planning_board');
    case 'waystation_deposit':
    case 'waystation_withdraw':
      return atLaterPoint('flood');
    case 'cargo_deposit':
    case 'cargo_withdraw':
      return atLaterPoint('harbor');
    case 'plant_greenhouse':
    case 'water_greenhouse':
    case 'harvest_greenhouse':
      return atLaterPoint('center');
    case 'set_power':
      return target === 'camp'
        ? atCamp('planning_board')
        : target === 'outpost'
          ? atLaterPoint('center')
          : target === 'tower'
            ? atLaterPoint('tower')
            : null;
    case 'set_tower_policy':
    case 'set_drill_assignment':
      return atCamp('planning_board');
    case 'advance_chapter': {
      const step = chapterStep(target)?.step;
      if (!step) return null;
      if (step.id === 'q28_repair') {
        if (choice === 'shelter') return atCamp('shelter');
        if (choice === 'storage') return atCamp('storage');
        if (choice === 'garden') return atCamp('garden');
        if (choice === 'medical') return atCamp('medical_station');
      }
      if (step.id === 'q14_talk') {
        const point = atCamp('duy');
        return { ...point, x: point.x + 1, id: 'camp:an', label: 'An ở trại' };
      }
      if (step.id === 'q23_deliver' && state.flags.coreTransport === 'cart') {
        return atLaterPoint('center', 1);
      }
      switch (step.place) {
        case 'cliff':
          return atLaterPoint('western_cliff');
        case 'ravine':
          return atLaterPoint('ravine');
        case 'station':
          return atLaterPoint('observation');
        case 'lagoon':
          return atLaterPoint('lagoon');
        case 'lagoon_board':
          return atLaterPoint('lagoon_board', 1);
        case 'lagoon_safe':
          return atLaterPoint('lagoon_safe', 4);
        case 'harbor':
          return atLaterPoint('harbor');
        case 'camp':
          return atCamp('planning_board');
        case 'fire':
          return atCamp('campfire');
        case 'furnace':
          return atFurnace();
        case 'camp_shelter':
          return atCamp('shelter');
        case 'camp_storage':
          return atCamp('storage');
        case 'camp_garden':
          return atCamp('garden');
        case 'camp_medical':
          return atCamp('medical_station');
        case 'linh':
          return atCamp('linh');
        case 'duy':
          return atCamp('duy');
        case 'an': {
          const point = atCamp('duy');
          return {
            ...point,
            x: point.x + 1,
            id: 'camp:an',
            label: 'An ở trại',
          };
        }
        case 'mai': {
          const point = atCamp('duy');
          return {
            ...point,
            x: point.x - 1,
            id: 'camp:mai',
            label: 'Mai ở trại',
          };
        }
        case 'tablet':
          return atLaterPoint('tablet');
        case 'flood':
          return atLaterPoint('flood');
        case 'shelter':
          return atLaterPoint('old_shelter');
        case 'ridge_a':
          return atLaterPoint('ridge_a');
        case 'ridge_b':
          return atLaterPoint('ridge_b');
        case 'plateau':
          return atLaterPoint('plateau');
        case 'center':
          return atLaterPoint('center');
        case 'reef':
          return atLaterPoint('reef');
        case 'mine':
          return atLaterPoint('mine');
        case 'mine_support_a':
          return atLaterPoint('mine_support_a');
        case 'mine_support_b':
          return atLaterPoint('mine_support_b');
        case 'tower':
          return atLaterPoint('tower');
      }
      return null;
    }
    default:
      return null;
  }
}
