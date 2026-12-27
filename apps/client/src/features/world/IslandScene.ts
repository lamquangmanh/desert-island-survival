import {
  AbstractMesh,
  AnimationGroup,
  ArcRotateCamera,
  Color3,
  Color4,
  DirectionalLight,
  DynamicTexture,
  Engine,
  HemisphericLight,
  InstancedMesh,
  LinesMesh,
  Material,
  Matrix,
  Mesh,
  MeshBuilder,
  Node,
  PointLight,
  Scene,
  SceneInstrumentation,
  StandardMaterial,
  TransformNode,
  Vector3,
  VertexBuffer,
  VertexData,
} from "@babylonjs/core";
import { SceneLoader } from "@babylonjs/core/Loading/sceneLoader.js";
import "@babylonjs/loaders/glTF";
import { modelUrl } from "../../shared/api/base-path";
import type { CharacterGender } from "../../shared/api/http";
import { t } from "../../i18n";
import { placeLabel, resourceLabel, structureName } from "../../i18n/game-text";
import { BANANA_TREES, FERNS, LAKE_FROG, LAKE_LILYPADS, STREAM_BAMBOO, STREAM_POINTS, beachBlend, isForestFloor, streamDistance, terrainHeight } from "./terrain";
import { createOcean } from "./ocean";
import { createCave } from "./cave";
import { caveBatOffset, deerMovement, type DeerBehavior } from "./ambient-wildlife";
import { rendererProfile } from "./renderer-profile";
import { updateRaftVelocity } from "./raft-motion";
import { markerIsNearby } from "./scene-world";
import { selectWorldLabels, WORLD_LABEL_RETAIN_DISTANCE, type ProjectedWorldLabel } from "./world-labels";
import {
  buildNavGrid,
  findPath,
  isSafeCliffNavigationPoint,
  isSafeLagoonNavigationPoint,
  ObstacleIndex,
  pathLength,
  resolveMove,
  type NavGrid,
  type Obstacle,
} from "./navigation";
import {
  CAMP_ANCHORS,
  CAVE_BEAR_ATTACK_RADIUS,
  CAVE_COLLIDERS,
  CAVE_ENTRANCE,
  CAVE_WATER_MARKS,
  LAKE_CENTER,
  LAKE_WATER_MARKS,
  NATIVE_PLOTS,
  LAGOON_CENTER,
  LAGOON_RAFT_RADIUS,
  LAGOON_WATER_RADIUS,
  LATER_QUEST_POINTS,
  LATER_QUEST_NODES,
  ISLAND_BOUND_X,
  ISLAND_BOUND_Z,
  MAX_MOVE_SPEED,
  MINE_COLLIDERS,
  RESOURCE_NODES,
  WALK_SPEED,
  WORLD_POINTS,
  canWalkLagoonStep,
  campSitePosition,
  distance,
  explorationTrackPosition,
  isInsideIsland,
  isInsideRaftArea,
  islandEllipse,
  starterCachePosition,
  type CampSite,
  type Point,
  type Region,
  type ResourceKind,
} from "../../shared/game-data/world-layout";
import { DRILL_ROLES, DRILL_VILLAGERS } from "../../shared/game-data/chapter-quests";
import {
  VOYAGE_DESTINATION,
  VOYAGE_HARBOR,
  VOYAGE_PIRATE,
  VOYAGE_REEFS,
  voyageWorldPosition,
  type VoyageSteering,
} from "../../shared/game-data/voyage";

export type MarkerTone = "objective" | "talk" | "build";
export type SceneActivity = "chop" | "gather" | null;

export interface SceneMarker {
  id: string;
  x: number;
  z: number;
  tone: MarkerTone;
}

export interface SceneWorld {
  landingRegion: Region;
  campRegion: Region | null;
  structures: string[];
  voyage: { phase: "idle" | "outbound" | "returning" | "completed"; x: number; y: number };
  raftOnBoard: boolean;
  q22Diving: boolean;
  lagoonWalkRestricted: boolean;
  cliffFallRisk: boolean;
  damaged: string[];
  starterCacheOpened: boolean;
  explorationTracksVisible: boolean;
  lakeFishAvailable: boolean;
  waterMarkersVisible: boolean;
  caveMarkersVisible: boolean;
  incapacitated: boolean;
  boar: { position: Point; phase: "patrol" | "warning" | "chase" | "windup" | "return" | "defeated"; visible: boolean };
  caveBear: { position: Point; phase: "patrol" | "warning" | "chase" | "windup" | "return" | "defeated"; visible: boolean };
  /** Generated resource nodes that are currently depleted. */
  depletedNodes: string[];
  /** Quest pickup points (scrap, parachute line) that are still present. */
  questNodes: string[];
  linh: "crash" | "camp" | "survey" | "hidden";
  duy: "rescue" | "escort" | "patrol" | "camp" | "work" | "return" | "garden" | "hidden";
  helper: { job: "wood" | "stone" | "fiber"; tool: "stone_axe" | "stone_pickaxe"; nodeId: string; target: Point } | null;
  gardener: { person: "duy" | "an"; plot: "camp" | "native"; status: "traveling" | "preparing" | "growing" | "blocked" | "finished" } | null;
  nativePlot: "west" | "east" | null;
  nativeGardenStage: number;
  nativeGardenReady: boolean;
  greenhouseReady: boolean;
  an: "lagoon" | "escort" | "safe" | "camp" | "garden" | "survey" | "hidden";
  mai: "shelter" | "escort" | "camp" | "hidden";
  drillAssignments: Partial<Record<keyof typeof DRILL_VILLAGERS, (typeof DRILL_ROLES)[number]>>;
  van: boolean;
  westernStation: boolean;
  mineOpen: boolean;
  mineSupports: [boolean, boolean];
  ridgeMarkers: [boolean, boolean, boolean];
  plateauMist: boolean;
  powerPoles: [boolean, boolean, boolean];
  bridgeNeedsRepair: boolean;
  coreTransport: "carry" | "cart" | null;
  coreCart: { position: Point; revision: number } | null;
  gardenStage: number;
  gardenReady: boolean;
  linhDebris: boolean;
  cliffRock: boolean;
  stormWarning: boolean;
  handItem: string | null;
}

export interface PerfStats {
  fps: number;
  frameTimeP95Ms: number;
  drawCalls: number;
  activeTriangles: number;
  activeMeshes: number;
  jsHeapMB: number | null;
  coldLoadMs: number;
  sceneSetupMs: number;
}

export interface GuideTarget extends Point {
  /** Auto-travel stops once the player is this close to the target. */
  stop: number;
}

export interface GuideInfo {
  /** Walking distance along the route, or null when there is no route. */
  distance: number | null;
  traveling: boolean;
  /** Set once when auto-travel ends. */
  ended?: "arrived" | "cancelled" | "blocked";
}

export interface IslandSceneCallbacks {
  onMove: (position: Point) => void;
  onInteract: () => void;
  onSail?: (direction: VoyageSteering) => Promise<void>;
  onGuide?: (info: GuideInfo) => void;
  onSurveyReady?: (ready: boolean) => void;
}

export interface IslandSceneController {
  dispose: () => void;
  setWorld: (world: SceneWorld) => void;
  setMarkers: (markers: SceneMarker[]) => void;
  setNamesVisible: (visible: boolean) => void;
  setPosition: (position: Point) => void;
  setCoreCart: (position: Point, revision: number) => void;
  setStamina: (stamina: number, exhausted?: boolean) => void;
  getPosition: () => Point;
  isSurveyReady: () => boolean;
  setActivity: (activity: SceneActivity) => void;
  /** Target to route to; the trail and arrow follow obstacle-free paths. */
  setGuide: (target: GuideTarget | null) => void;
  setTrailVisible: (visible: boolean) => void;
  /** Starts or stops walking along the guide route; false if no route. */
  setTravel: (active: boolean) => boolean;
  getPerfStats: () => PerfStats;
}

interface ImportedModel {
  root: TransformNode;
  roots: Node[];
  meshes: AbstractMesh[];
  minimum: Vector3;
  maximum: Vector3;
  animations: AnimationGroup[];
}

type PropModel =
  | "chest"
  | "rescueBackpack"
  | "rescueRope"
  | "firstAidKit"
  | "plateauSensor"
  | "dataLogger"
  | "leafShelter"
  | "commandHut"
  | "campfire"
  | "workbench"
  | "bedroll"
  | "bush"
  | "antenna"
  | "barrel"
  | "bucket"
  | "logLarge"
  | "bridge"
  | "dirt"
  | "cropA"
  | "cropB"
  | "cropC"
  | "cropD"
  | "trailSign"
  | "ridgeMarker"
  | "mineSupport"
  | "powerPole"
  | "cliffRock"
  | "caveBear"
  | "canoe";

const CHARACTER_MODEL_FILES: Record<CharacterGender, string> = {
  female: "character-female-a.glb",
  male: "character-male-a.glb",
};

/** Trunk/rock footprints; foliage overhead does not block movement. */
const COLLISION_RADII: Partial<Record<ResourceKind, number>> = {
  tree: 0.42,
  palm: 0.32,
  rock: 1.15,
  iron: 0.95,
};

interface StructureExtra {
  model: PropModel;
  /** Offset in the structure's local space (before its rotation). */
  dx: number;
  dz: number;
  extent: number;
  rotation?: number;
}

interface CampStructure {
  id: string;
  site: CampSite;
  model: PropModel;
  extent: number;
  /** Yaw so the opening faces the campfire. */
  rotation: number;
  extras?: StructureExtra[];
}

const CAMP_STRUCTURES: CampStructure[] = [
  {
    id: "shelter",
    site: "shelter",
    model: "leafShelter",
    extent: 4.2,
    rotation: -Math.PI / 2,
    extras: [
      { model: "bedroll", dx: 0, dz: 0.15, extent: 2.15, rotation: Math.PI / 2 },
      { model: "bush", dx: 2.2, dz: -0.4, extent: 1.1 },
      { model: "bush", dx: -2.25, dz: 0.3, extent: 0.9 },
    ],
  },
  { id: "campfire", site: "campfire", model: "campfire", extent: 1.2, rotation: 0 },
  { id: "storage", site: "storage", model: "chest", extent: 1.4, rotation: Math.PI / 4 },
  { id: "water_filter", site: "water_filter", model: "barrel", extent: 1.5, rotation: 0,
    extras: [{ model: "bucket", dx: 0.9, dz: 0, extent: 0.7 }] },
  { id: "medical_station", site: "medical_station", model: "workbench", extent: 1.3, rotation: Math.PI },
  {
    id: "command_post",
    site: "command_post",
    model: "commandHut",
    extent: 4.4,
    rotation: Math.PI,
    extras: [{ model: "antenna", dx: 2.1, dz: 1.4, extent: 4.2 }],
  },
  { id: "fortified_house", site: "house", model: "commandHut", extent: 5, rotation: Math.PI },
];

const PLANNING_BOARD_COLLIDER = 0.75;
const GREENHOUSE_POINT = { x: LATER_QUEST_POINTS.center.x + 4, z: LATER_QUEST_POINTS.center.z };
const GREENHOUSE_EXTENT = 4.2;
/** Building colliders stay inside this distance so interactions remain reachable. */
const MAX_STRUCTURE_REACH = 2.5;
const NAV_BOUNDS = {
  minX: -ISLAND_BOUND_X,
  maxX: ISLAND_BOUND_X,
  minZ: -ISLAND_BOUND_Z,
  maxZ: ISLAND_BOUND_Z,
};
const TRAIL_DOTS = 32;
const TRAIL_SPACING = 1.6;

const QUEST_PICKUPS: Array<[string, PropModel | "scrap", number]> = [
  ["rescue_line", "rescueRope", 0.5],
  ["rescue_scrap", "scrap", 0],
  ["level4_scrap_a", "scrap", 0],
  ["level4_scrap_b", "scrap", 0],
  ["level4_scrap_c", "scrap", 0],
];

const MARKER_COLORS: Record<MarkerTone, string> = {
  objective: "#f4d06f",
  talk: "#8fd3ff",
  build: "#9be38a",
};

const MOVE_REPORT_INTERVAL_MS = 100;
const TERRAIN_WIDTH = 460;
const TERRAIN_DEPTH = 340;

function createMaterial(
  scene: Scene,
  name: string,
  color: string,
): StandardMaterial {
  const material = new StandardMaterial(name, scene);
  material.diffuseColor = Color3.FromHexString(color);
  material.specularColor = new Color3(0.06, 0.06, 0.06);
  return material;
}

async function importModel(
  scene: Scene,
  folder: string,
  file: string,
): Promise<ImportedModel> {
  const result = await SceneLoader.ImportMeshAsync(
    "",
    modelUrl(folder),
    file,
    scene,
  );
  const nodes = [
    ...new Set<Node>([...result.meshes, ...result.transformNodes]),
  ];
  const importedNodes = new Set(nodes);
  const roots = nodes.filter(
    (node) => !node.parent || !importedNodes.has(node.parent),
  );
  const root = new TransformNode(`${file}-source`, scene);
  roots.forEach((node) => {
    node.parent = root;
  });

  let minimum = new Vector3(Infinity, Infinity, Infinity);
  let maximum = new Vector3(-Infinity, -Infinity, -Infinity);
  for (const mesh of result.meshes) {
    if (mesh.getTotalVertices() === 0) continue;
    mesh.computeWorldMatrix(true);
    const bounds = mesh.getBoundingInfo().boundingBox;
    minimum = Vector3.Minimize(minimum, bounds.minimumWorld);
    maximum = Vector3.Maximize(maximum, bounds.maximumWorld);
  }
  if (!Number.isFinite(minimum.x) || !Number.isFinite(maximum.y)) {
    throw new Error(`Model ${file} has no visible mesh bounds.`);
  }

  return {
    root,
    roots,
    meshes: result.meshes,
    minimum,
    maximum,
    animations: result.animationGroups,
  };
}

/**
 * Bakes a static GLB into one mesh whose base sits on y=0, so it can be drawn
 * many times with hardware instancing (one draw call per material).
 */
function createPrefab(
  model: ImportedModel,
  name: string,
  extent: number,
  useHeight: boolean,
  material?: StandardMaterial,
): Mesh {
  const sources = model.meshes.filter(
    (mesh): mesh is Mesh => mesh instanceof Mesh && mesh.getTotalVertices() > 0,
  );
  sources.forEach((mesh) => mesh.computeWorldMatrix(true));
  const merged = Mesh.MergeMeshes(sources, false, true, undefined, false, true);
  if (!merged) throw new Error(`Could not prepare model ${name}.`);
  merged.name = name;
  const size = model.maximum.subtract(model.minimum);
  const scale =
    extent / (useHeight ? size.y : Math.max(size.x, size.y, size.z));
  merged.position.set(
    (-(model.minimum.x + model.maximum.x) / 2) * scale,
    -model.minimum.y * scale,
    (-(model.minimum.z + model.maximum.z) / 2) * scale,
  );
  merged.scaling.setAll(scale);
  merged.bakeCurrentTransformIntoVertices();
  if (material) merged.material = material;
  merged.isPickable = false;
  merged.position.y = -2000;
  return merged;
}

function placeModel(
  scene: Scene,
  model: ImportedModel,
  name: string,
  x: number,
  z: number,
  targetExtent: number,
  useHeight = true,
  rotation = 0,
): TransformNode {
  const size = model.maximum.subtract(model.minimum);
  const extent = useHeight ? size.y : Math.max(size.x, size.y, size.z);
  if (extent <= 0) throw new Error(`Model ${name} has invalid dimensions.`);

  const placement = new TransformNode(name, scene);
  placement.position.set(x, terrainHeight(x, z), z);
  placement.rotation.y = rotation;
  placement.scaling.setAll(targetExtent / extent);

  const content = new TransformNode(`${name}-content`, scene);
  content.parent = placement;
  content.position.set(
    -(model.minimum.x + model.maximum.x) / 2,
    -model.minimum.y,
    -(model.minimum.z + model.maximum.z) / 2,
  );
  for (const root of model.roots) {
    const clone = root.clone(`${name}-${root.name}`, content);
    if (!clone) throw new Error(`Could not clone model ${name}.`);
  }
  return placement;
}

function placeAnimatedCharacter(
  scene: Scene,
  model: ImportedModel,
  name: string,
  height = 1.95,
): TransformNode {
  const modelHeight = model.maximum.y - model.minimum.y;
  if (modelHeight <= 0) throw new Error(`Model ${name} has invalid dimensions.`);
  const placement = new TransformNode(name, scene);
  placement.scaling.setAll(height / modelHeight);
  model.root.parent = placement;
  model.root.position.set(
    -(model.minimum.x + model.maximum.x) / 2,
    -model.minimum.y,
    -(model.minimum.z + model.maximum.z) / 2,
  );
  return placement;
}

/** Simple radio mast built from primitives, shaped like an imported model. */
function createAntennaModel(scene: Scene): ImportedModel {
  const root = new TransformNode("antenna-source", scene);
  const pole = MeshBuilder.CreateCylinder(
    "antenna-pole",
    { height: 4, diameterTop: 0.06, diameterBottom: 0.16 },
    scene,
  );
  pole.position.y = 2;
  pole.material = createMaterial(scene, "antenna-pole", "#5b4a3a");
  const crossbar = MeshBuilder.CreateBox(
    "antenna-crossbar",
    { width: 0.9, height: 0.05, depth: 0.05 },
    scene,
  );
  crossbar.position.y = 3.3;
  crossbar.material = pole.material;
  const light = MeshBuilder.CreateSphere("antenna-light", { diameter: 0.22 }, scene);
  light.position.y = 4.05;
  const lightMaterial = createMaterial(scene, "antenna-light", "#ff6b4a");
  lightMaterial.emissiveColor = Color3.FromHexString("#ff4d2e");
  light.material = lightMaterial;
  const meshes = [pole, crossbar, light];
  meshes.forEach((mesh) => {
    mesh.parent = root;
    mesh.isPickable = false;
  });
  return {
    root,
    roots: meshes,
    meshes,
    minimum: new Vector3(-0.45, 0, -0.08),
    maximum: new Vector3(0.45, 4.16, 0.08),
    animations: [],
  };
}

function createTrailSign(scene: Scene, luminous = false): ImportedModel {
  const root = new TransformNode("trail-sign-source", scene);
  const post = MeshBuilder.CreateBox("trail-sign-post", { width: 0.12, height: 2, depth: 0.12 }, scene);
  post.position.y = 1;
  const board = MeshBuilder.CreateBox("trail-sign-board", { width: 1.1, height: 0.45, depth: 0.12 }, scene);
  board.position.y = 1.7;
  const wood = createMaterial(scene, luminous ? "ridge-marker-wood" : "trail-sign-wood", "#795531");
  if (luminous) {
    wood.emissiveColor = Color3.FromHexString("#b8aa46");
    wood.fogEnabled = false;
  }
  post.material = wood;
  board.material = post.material;
  const meshes = [post, board];
  meshes.forEach((mesh) => { mesh.parent = root; mesh.isPickable = false; });
  return {
    root, roots: meshes, meshes,
    minimum: new Vector3(-0.55, 0, -0.06),
    maximum: new Vector3(0.55, 2, 0.06),
    animations: [],
  };
}

function createMineSupport(scene: Scene): ImportedModel {
  const root = new TransformNode("mine-support-source", scene);
  const wood = createMaterial(scene, "mine-support-wood", "#795531");
  const left = MeshBuilder.CreateBox("mine-support-left", { width: 0.22, height: 2.4, depth: 0.22 }, scene);
  const right = MeshBuilder.CreateBox("mine-support-right", { width: 0.22, height: 2.4, depth: 0.22 }, scene);
  const beam = MeshBuilder.CreateBox("mine-support-beam", { width: 2.2, height: 0.24, depth: 0.24 }, scene);
  left.position.set(-0.95, 1.2, 0);
  right.position.set(0.95, 1.2, 0);
  beam.position.y = 2.4;
  const meshes = [left, right, beam];
  meshes.forEach((mesh) => { mesh.parent = root; mesh.material = wood; mesh.isPickable = false; });
  return {
    root, roots: meshes, meshes,
    minimum: new Vector3(-1.1, 0, -0.12),
    maximum: new Vector3(1.1, 2.52, 0.12),
    animations: [],
  };
}

function createPowerPole(scene: Scene): ImportedModel {
  const root = new TransformNode("power-pole-source", scene);
  const wood = createMaterial(scene, "power-pole-wood", "#795531");
  const post = MeshBuilder.CreateBox("power-pole-post", { width: 0.22, height: 3.8, depth: 0.22 }, scene);
  const beam = MeshBuilder.CreateBox("power-pole-crossbar", { width: 1.8, height: 0.18, depth: 0.18 }, scene);
  post.position.y = 1.9;
  beam.position.y = 3.5;
  const meshes = [post, beam];
  meshes.forEach((mesh) => { mesh.parent = root; mesh.material = wood; mesh.isPickable = false; });
  return {
    root, roots: meshes, meshes,
    minimum: new Vector3(-0.9, 0, -0.11),
    maximum: new Vector3(0.9, 3.8, 0.11),
    animations: [],
  };
}

/**
 * Circles covering a structure's rectangular footprint along its long axis,
 * so the player cannot walk into walls but can still reach its centre point.
 */
function footprintColliders(
  id: string,
  model: ImportedModel,
  extent: number,
  rotation: number,
  center: Point,
): Obstacle[] {
  const size = model.maximum.subtract(model.minimum);
  const scale = extent / Math.max(size.x, size.y, size.z);
  const width = size.x * scale;
  const depth = size.z * scale;
  const radius = Math.min(id === "shelter" ? 1.85 : 1.6, (Math.min(width, depth) / 2) * 0.95);
  const halfLong = Math.min(Math.max(width, depth) / 2 - radius, MAX_STRUCTURE_REACH - radius);
  const count = halfLong > 0.05 ? Math.ceil((halfLong * 2) / radius) + 1 : 1;
  const alongX = width >= depth;
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  return Array.from({ length: count }, (_, index) => {
    const offset = count === 1 ? 0 : -halfLong + (index * 2 * halfLong) / (count - 1);
    const lx = alongX ? offset : 0;
    const lz = alongX ? 0 : offset;
    return {
      id: `${id}:${index}`,
      x: center.x + lx * cos + lz * sin,
      z: center.z - lx * sin + lz * cos,
      radius,
    };
  });
}

function hash(text: string): number {
  let value = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    value = Math.imul(value ^ text.charCodeAt(index), 16777619);
  }
  return (value >>> 0) / 4294967296;
}

function playAnimation(
  animations: AnimationGroup[],
  active: AnimationGroup | undefined,
  name: string,
): AnimationGroup | undefined {
  const next = animations.find(
    (group) => group.name.toLocaleLowerCase() === name,
  );
  if (!next || next === active) return active;
  active?.stop();
  next.start(true);
  return next;
}

function percentile(values: number[], fraction: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[
    Math.min(sorted.length - 1, Math.floor(sorted.length * fraction))
  ];
}

function createTerrain(scene: Scene): Mesh {
  const ground = MeshBuilder.CreateGround(
    "terrain",
    {
      width: TERRAIN_WIDTH,
      height: TERRAIN_DEPTH,
      subdivisions: 255,
      updatable: true,
    },
    scene,
  );
  const positions = ground.getVerticesData(VertexBuffer.PositionKind);
  const indices = ground.getIndices();
  if (!positions || !indices) throw new Error("Could not build terrain.");
  const colors: number[] = [];
  const sand = Color3.FromHexString("#e4c47d");
  const grass = Color3.FromHexString("#6b9a50");
  const meadow = Color3.FromHexString("#7fae5a");
  const forest = Color3.FromHexString("#3d6537");
  const rock = Color3.FromHexString("#8c8a7c");
  for (let index = 0; index < positions.length; index += 3) {
    const x = positions[index];
    const z = positions[index + 2];
    const height = terrainHeight(x, z);
    positions[index + 1] = height;
    const variation = Math.sin(x * 0.31) * Math.cos(z * 0.27) * 0.04;
    let color = isForestFloor(x, z) ? forest : height > 1.6 ? grass : meadow;
    if (height > 4.2) color = Color3.Lerp(color, rock, Math.min(1, (height - 4.2) / 2));
    color = Color3.Lerp(color, sand, beachBlend(x, z, height));
    colors.push(
      color.r + variation,
      color.g + variation,
      color.b + variation,
      1,
    );
  }
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  ground.updateVerticesData(VertexBuffer.PositionKind, positions);
  ground.setVerticesData(VertexBuffer.NormalKind, normals);
  ground.setVerticesData(VertexBuffer.ColorKind, colors);
  const material = createMaterial(scene, "terrain-material", "#ffffff");
  material.specularColor = Color3.Black();
  ground.material = material;
  ground.isPickable = false;
  ground.freezeWorldMatrix();
  return ground;
}

function createLandmarks(scene: Scene): void {
  const poleMaterial = createMaterial(scene, "signal-pole", "#5b4a3a");
  const lightMaterial = createMaterial(scene, "signal-light", "#ff6b4a");
  lightMaterial.emissiveColor = Color3.FromHexString("#ff4d2e");
  for (const id of ["signal_north", "signal_east", "signal_west"] as const) {
    const { x, z } = WORLD_POINTS[id];
    const base = terrainHeight(x + 1.2, z);
    const pole = MeshBuilder.CreateCylinder(
      `${id}-pole`,
      { height: 3.6, diameter: 0.18 },
      scene,
    );
    pole.position.set(x + 1.2, base + 1.8, z);
    pole.material = poleMaterial;
    const light = MeshBuilder.CreateSphere(
      `${id}-light`,
      { diameter: 0.5 },
      scene,
    );
    light.position.set(x + 1.2, base + 3.7, z);
    light.material = lightMaterial;
  }

  const tower = WORLD_POINTS.radio_tower;
  const towerBase = terrainHeight(tower.x - 2, tower.z - 1.5);
  const towerMaterial = createMaterial(scene, "tower", "#8a8f93");
  for (const [dx, dz] of [
    [-0.8, -0.8],
    [0.8, -0.8],
    [-0.8, 0.8],
    [0.8, 0.8],
  ]) {
    const leg = MeshBuilder.CreateCylinder(
      `tower-leg-${dx}-${dz}`,
      { height: 8, diameterTop: 0.08, diameterBottom: 0.22 },
      scene,
    );
    leg.position.set(
      tower.x - 2 + dx * 0.6,
      towerBase + 4,
      tower.z - 1.5 + dz * 0.6,
    );
    leg.rotation.set(dz * 0.08, 0, -dx * 0.08);
    leg.material = towerMaterial;
  }
  const platform = MeshBuilder.CreateBox(
    "tower-platform",
    { width: 1.5, height: 0.12, depth: 1.5 },
    scene,
  );
  platform.position.set(tower.x - 2, towerBase + 8, tower.z - 1.5);
  platform.material = towerMaterial;

  const water = WORLD_POINTS.water_source;
  const pool = MeshBuilder.CreateDisc(
    "spring-pool",
    { radius: 2.2, tessellation: 32 },
    scene,
  );
  pool.rotation.x = Math.PI / 2;
  pool.position.set(
    water.x - 1.8,
    terrainHeight(water.x - 1.8, water.z + 0.6) + 0.12,
    water.z + 0.6,
  );
  const poolMaterial = createMaterial(scene, "spring", "#3fa3c4");
  poolMaterial.emissiveColor = Color3.FromHexString("#0f3846");
  pool.material = poolMaterial;

  const crossing = MeshBuilder.CreateDisc(
    "stream-crossing",
    { radius: 4.5, tessellation: 32 },
    scene,
  );
  crossing.rotation.x = Math.PI / 2;
  crossing.scaling.z = 0.65;
  crossing.position.set(-18.5, terrainHeight(-18.5, -10) + 0.13, -10);
  crossing.material = poolMaterial;
  crossing.isPickable = false;

  const lagoon = MeshBuilder.CreateDisc(
    "blue-lagoon",
    { radius: LAGOON_WATER_RADIUS, tessellation: 64 },
    scene,
  );
  lagoon.rotation.x = Math.PI / 2;
  lagoon.position.set(
    LAGOON_CENTER.x,
    terrainHeight(LAGOON_CENTER.x, LAGOON_CENTER.z) + 0.43,
    LAGOON_CENTER.z,
  );
  lagoon.material = poolMaterial;
  lagoon.isPickable = false;

  const lake = MeshBuilder.CreateDisc(
    "freshwater-lake",
    { radius: 8, tessellation: 64 },
    scene,
  );
  lake.rotation.x = Math.PI / 2;
  lake.scaling.y = 0.75;
  lake.position.set(LAKE_CENTER.x, 0.8, LAKE_CENTER.z);
  const lakeMaterial = createMaterial(scene, "lake-water", "#277985");
  lakeMaterial.specularColor = Color3.FromHexString("#172c30");
  lake.material = lakeMaterial;
  lake.isPickable = false;
  const streamBanks = [-1, 1].map((side) => STREAM_POINTS.map((point, index) => {
    const before = STREAM_POINTS[Math.max(0, index - 1)];
    const after = STREAM_POINTS[Math.min(STREAM_POINTS.length - 1, index + 1)];
    const dx = after.x - before.x;
    const dz = after.z - before.z;
    const length = Math.hypot(dx, dz);
    return new Vector3(point.x + side * dz / length * 1.45, 0.79, point.z - side * dx / length * 1.45);
  }));
  const stream = MeshBuilder.CreateRibbon("lake-stream", { pathArray: streamBanks, sideOrientation: Mesh.DOUBLESIDE }, scene);
  stream.material = lakeMaterial;
  stream.isPickable = false;

  const crash = WORLD_POINTS.crash_site;
  const canopy = MeshBuilder.CreateSphere(
    "parachute",
    { diameter: 2.8, slice: 0.5, segments: 12 },
    scene,
  );
  canopy.position.set(
    crash.x + 1.4,
    terrainHeight(crash.x + 1.4, crash.z + 1) + 0.05,
    crash.z + 1,
  );
  canopy.rotation.z = 0.5;
  canopy.material = createMaterial(scene, "parachute", "#e98b3a");
}

export async function createIslandScene(
  canvas: HTMLCanvasElement,
  gender: CharacterGender,
  spawn: Point,
  callbacks: IslandSceneCallbacks,
  nameLayer: HTMLDivElement,
): Promise<IslandSceneController> {
  const setupStartedAt = performance.now();
  const engine = new Engine(canvas, true, {
    adaptToDeviceRatio: true,
    antialias: true,
    preserveDrawingBuffer: false,
  });
  const device = navigator as Navigator & { deviceMemory?: number };
  const profile = rendererProfile({
    deviceMemory: device.deviceMemory,
    hardwareConcurrency: navigator.hardwareConcurrency,
    prefersReducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  });
  engine.setHardwareScalingLevel(profile.hardwareScale);
  const scene = new Scene(engine);
  const nameSlots: HTMLSpanElement[] = [];

  try {
    const characterFile = CHARACTER_MODEL_FILES[gender];
    const load = (folder: string, file: string) =>
      importModel(scene, folder, file);
    const [
      character,
      linhModel,
      duyModel,
      anModel,
      maiModel,
      vanModel,
      forestTreeModel,
      pineModel,
      palmModel,
      bambooModel,
      bananaModel,
      fernModel,
      lilyModel,
      grassModel,
      largeRockModel,
      smallRockModel,
      bushModel,
      driftwoodModel,
      branchesModel,
      axeModel,
      pickaxeModel,
      hoeModel,
      fishingRodModel,
      fishModel,
      rabbitModel,
      deerModel,
      birdModel,
      bearModel,
      frogModel,
      batModel,
      chest,
      leafShelter,
      commandHut,
      bedroll,
      campfire,
      workbench,
      barrel,
      bucket,
      logLarge,
      bridge,
      dirt,
      cropA,
      cropB,
      cropC,
      cropD,
      canoe,
      cargoShipModel,
      rescueBackpack,
      rescueRope,
      firstAidKit,
      plateauSensor,
      dataLogger,
    ] = await Promise.all([
      load("kenney-mini-characters", characterFile),
      load("kenney-mini-characters", "character-female-b.glb"),
      load("kenney-mini-characters", "character-male-b.glb"),
      load("kenney-mini-characters", "character-female-c.glb"),
      load("kenney-mini-characters", "character-female-b.glb"),
      load("kenney-mini-characters", "character-female-c.glb"),
      load("kenney-nature-kit", "tree_default.glb"),
      load("kenney-nature-kit", "tree_pineDefaultA.glb"),
      load("kenney-nature-kit", "tree_palm.glb"),
      load("island-expansion", "bamboo.glb"),
      load("island-expansion", "banana-tree.glb"),
      load("island-expansion", "fern.glb"),
      load("island-expansion", "lilypad.glb"),
      load("kenney-nature-kit", "grass.glb"),
      load("kenney-nature-kit", "rock_largeA.glb"),
      load("kenney-nature-kit", "rock_smallA.glb"),
      load("kenney-nature-kit", "plant_bush.glb"),
      load("kenney-nature-kit", "log.glb"),
      load("kenney-survival-kit", "tree-log-small.glb"),
      load("kenney-survival-kit", "tool-axe.glb"),
      load("kenney-survival-kit", "tool-pickaxe.glb"),
      load("kenney-survival-kit", "tool-hoe.glb"),
      load("island-expansion", "fishing-rod.glb"),
      load("kenney-survival-kit", "fish.glb"),
      load("island-expansion", "rabbit.glb"),
      load("quaternius-ultimate-animated-animals", "Deer.gltf"),
      load("island-expansion", "bird-animated.glb"),
      load("island-expansion", "black-bear.glb"),
      load("island-expansion", "frog.glb"),
      load("island-expansion", "bat.glb"),
      load("kenney-survival-kit", "chest.glb"),
      load("poly-pizza", "Leaf_Shelter.glb"),
      load("poly-pizza", "Command_Hut.glb"),
      load("kenney-survival-kit", "bedroll.glb"),
      load("kenney-survival-kit", "campfire-pit.glb"),
      load("kenney-survival-kit", "workbench.glb"),
      load("kenney-survival-kit", "barrel.glb"),
      load("kenney-survival-kit", "bucket.glb"),
      load("kenney-nature-kit", "log_large.glb"),
      load("kenney-nature-kit", "bridge_wood.glb"),
      load("kenney-nature-kit", "crops_dirtSingle.glb"),
      load("kenney-nature-kit", "crops_cornStageA.glb"),
      load("kenney-nature-kit", "crops_cornStageB.glb"),
      load("kenney-nature-kit", "crops_cornStageC.glb"),
      load("kenney-nature-kit", "crops_cornStageD.glb"),
      load("kenney-nature-kit", "canoe.glb"),
      load("kernelcad-quest-kit", "cargo-ship.glb"),
      load("kernelcad-quest-kit", "camping-backpack.glb"),
      load("kernelcad-quest-kit", "throw-rope-bag.glb"),
      load("kernelcad-quest-kit", "first-aid-kit.glb"),
      load("kernelcad-quest-kit", "irradiance-sensor.glb"),
      load("kernelcad-quest-kit", "solar-data-logger.glb"),
    ]);
    // The shelter's cover is a single plane: tint it palm-leaf green, make it
    // matte, and render both sides so it does not vanish when seen from behind.
    for (const mesh of leafShelter.meshes) {
      const material = mesh.material as
        | (Material & { albedoColor?: Color3; metallic?: number; roughness?: number })
        | null;
      if (!material) continue;
      material.backFaceCulling = false;
      material.metallic = 0;
      if (/cloth/i.test(material.name)) {
        material.albedoColor = Color3.FromHexString("#4f7a2c").toLinearSpace();
        material.roughness = 1;
      }
    }
    const models: Record<PropModel, ImportedModel> = {
      chest,
      rescueBackpack,
      rescueRope,
      firstAidKit,
      plateauSensor,
      dataLogger,
      leafShelter,
      commandHut,
      bedroll,
      bush: bushModel,
      antenna: createAntennaModel(scene),
      campfire,
      workbench,
      barrel,
      bucket,
      logLarge,
      bridge,
      dirt,
      cropA,
      cropB,
      cropC,
      cropD,
      trailSign: createTrailSign(scene),
      ridgeMarker: createTrailSign(scene, true),
      mineSupport: createMineSupport(scene),
      powerPole: createPowerPole(scene),
      cliffRock: largeRockModel,
      caveBear: bearModel,
      canoe,
    };

    const calmSky = new Color4(0.5, 0.74, 0.82, 1);
    const stormSky = new Color4(0.27, 0.33, 0.38, 1);
    scene.clearColor = calmSky.clone();
    scene.fogMode = Scene.FOGMODE_EXP2;
    scene.fogDensity = 0.012;
    scene.fogColor = new Color3(calmSky.r, calmSky.g, calmSky.b);

    const skyLight = new HemisphericLight(
      "sky-light",
      new Vector3(0, 1, 0),
      scene,
    );
    skyLight.intensity = 0.85;
    skyLight.groundColor = new Color3(0.32, 0.36, 0.3);
    const sun = new DirectionalLight("sun", new Vector3(-0.4, -1, 0.3), scene);
    sun.position = new Vector3(25, 60, -20);
    sun.intensity = 1.1;

    const updateOcean = createOcean(scene);
    createTerrain(scene);
    createLandmarks(scene);
    const footprintMaterial = createMaterial(scene, "exploration-footprints", "#594a35");
    footprintMaterial.specularColor = Color3.Black();
    const footprints = (["a", "b"] as const).map((track) =>
      Array.from({ length: 4 }, (_, index) => {
        const mesh = MeshBuilder.CreateDisc(`ex01-track-${track}-${index}`, { radius: 0.18, tessellation: 8 }, scene);
        mesh.rotation.x = Math.PI / 2;
        mesh.scaling.set(0.65, 1.2, 1);
        mesh.material = footprintMaterial;
        mesh.isPickable = false;
        mesh.setEnabled(false);
        return mesh;
      }),
    );
    const seaLandmarks: Mesh[] = [];
    const reefMaterial = createMaterial(scene, "voyage-reef", "#777e7a");
    for (const [index, reef] of VOYAGE_REEFS.entries()) {
      const [x, y] = reef.split(":").map(Number);
      const point = voyageWorldPosition({ x, y });
      const rock = MeshBuilder.CreatePolyhedron(`sea-reef-${index}`, { type: 1, size: 2 }, scene);
      rock.position.set(point.x, 0.6, point.z);
      rock.scaling.y = 0.6;
      rock.material = reefMaterial;
      seaLandmarks.push(rock);
    }
    const piratePoint = voyageWorldPosition(VOYAGE_PIRATE);
    const pirate = MeshBuilder.CreateBox("sea-pirate", { width: 3, height: 1, depth: 5 }, scene);
    pirate.position.set(piratePoint.x, 0.7, piratePoint.z);
    pirate.material = createMaterial(scene, "sea-pirate-material", "#352e2a");
    seaLandmarks.push(pirate);
    const destinationPoint = voyageWorldPosition(VOYAGE_DESTINATION);
    const destination = MeshBuilder.CreateCylinder("sea-destination", { diameter: 7, height: 1 }, scene);
    destination.position.set(destinationPoint.x, 0.1, destinationPoint.z);
    destination.material = createMaterial(scene, "sea-destination-material", "#d9c897");
    seaLandmarks.push(destination);
    seaLandmarks.forEach((mesh) => { mesh.isPickable = false; mesh.setEnabled(false); });

    const ironMaterial = createMaterial(scene, "iron-ore", "#7a4a35");
    ironMaterial.emissiveColor = Color3.FromHexString("#2b1208");
    const prefabs: Record<string, Mesh> = {
      tree: createPrefab(forestTreeModel, "prefab-tree", 5.4, true),
      pine: createPrefab(pineModel, "prefab-pine", 6.4, true),
      palm: createPrefab(palmModel, "prefab-palm", 6.4, true),
      bamboo: createPrefab(bambooModel, "prefab-bamboo", 3, true),
      banana: createPrefab(bananaModel, "prefab-banana", 4, true),
      fern: createPrefab(fernModel, "prefab-fern", 1, false),
      lily: createPrefab(lilyModel, "prefab-lily", 1.2, false),
      grass: createPrefab(grassModel, "prefab-grass", 0.8, true),
      rock: createPrefab(largeRockModel, "prefab-rock", 2.8, false),
      pebbles: createPrefab(smallRockModel, "prefab-pebbles", 0.7, false),
      iron: createPrefab(largeRockModel, "prefab-iron", 2.3, false, ironMaterial),
      bush: createPrefab(bushModel, "prefab-bush", 1.3, false),
      driftwood: createPrefab(driftwoodModel, "prefab-driftwood", 1.9, false),
      branches: createPrefab(branchesModel, "prefab-branches", 1, false),
      stump: createPrefab(branchesModel, "prefab-stump", 0.7, false),
    };

    const lakeFish = [0, 1].map((index) =>
      placeModel(scene, fishModel, `lake-fish-${index}`, LAKE_CENTER.x, LAKE_CENTER.z, 0.7, false),
    );
    const rabbit = placeAnimatedCharacter(scene, rabbitModel, "wild-rabbit", 0.65);
    const deer = placeAnimatedCharacter(scene, deerModel, "wild-deer", 1.7);
    const bird = placeAnimatedCharacter(scene, birdModel, "shore-bird", 0.4);
    const frog = placeAnimatedCharacter(scene, frogModel, "lake-frog", 0.2);
    const bat = placeAnimatedCharacter(scene, batModel, "cave-bat", 0.45);
    frog.position.set(LAKE_FROG.x, terrainHeight(LAKE_FROG.x, LAKE_FROG.z), LAKE_FROG.z);
    const bearWarning = MeshBuilder.CreateTorus("bear-warning", { diameter: CAVE_BEAR_ATTACK_RADIUS * 2, thickness: 0.12, tessellation: 32 }, scene);
    const bearWarningMaterial = createMaterial(scene, "bear-warning-material", "#ffb14d");
    bearWarningMaterial.emissiveColor = Color3.FromHexString("#b34516");
    bearWarning.material = bearWarningMaterial;
    bearWarning.isPickable = false;
    bearWarning.setEnabled(false);
    rabbit.position.set(-30, terrainHeight(-30, 28), 28);
    const deerHome = { x: -32, z: -30 };
    deer.position.set(deerHome.x, terrainHeight(deerHome.x, deerHome.z), deerHome.z);
    const rabbitWalk = rabbitModel.animations.find((group) => group.name.toLowerCase().endsWith("|walk"));
    const rabbitRun = rabbitModel.animations.find((group) => group.name.toLowerCase().endsWith("|run"));
    const deerWalk = deerModel.animations.find((group) => group.name.toLowerCase() === "walk");
    const deerRun = deerModel.animations.find((group) => group.name.toLowerCase() === "gallop");
    const deerEat = deerModel.animations.find((group) => group.name.toLowerCase() === "eating");
    const birdWalk = birdModel.animations.find((group) => group.name.toLowerCase().endsWith("|walk"));
    const frogIdle = frogModel.animations.find((group) => group.name.toLowerCase().endsWith("|frog_idle"));
    const batFlying = batModel.animations.find((group) => group.name.toLowerCase().endsWith("|bat_flying"));
    if (!rabbitWalk || !rabbitRun || !deerWalk || !deerRun || !deerEat || !birdWalk || !frogIdle || !batFlying) throw new Error("Wildlife model is missing a movement animation.");
    rabbitWalk.start(true);
    deerModel.animations.forEach((group) => group.stop());
    deerWalk.start(true);
    birdWalk.start(true);
    frogModel.animations.forEach((group) => group.stop());
    batModel.animations.forEach((group) => group.stop());
    frogIdle.start(true);
    batFlying.start(true);
    let rabbitFleeing = false;
    let deerBehavior: DeerBehavior = { mode: "roam", seconds: 0 };
    let deerAnimation = deerWalk;
    const cave = createCave(scene, [skyLight, sun]);
    placeModel(scene, models.trailSign, "cave-warning", CAVE_ENTRANCE.x, CAVE_ENTRANCE.z + 3, 1.6);

    const nodeInstances = new Map<string, InstancedMesh>();
    const stumps = new Map<string, InstancedMesh>();
    for (const node of RESOURCE_NODES) {
      const variant = hash(node.id);
      const prefab =
        node.kind === "tree"
          ? variant > 0.6
            ? prefabs.pine
            : prefabs.tree
          : prefabs[node.kind];
      const instance = prefab.createInstance(`node-${node.id}`);
      instance.position.set(node.x, terrainHeight(node.x, node.z) - 0.05, node.z);
      instance.rotation.y = variant * Math.PI * 2;
      instance.scaling.setAll(0.85 + variant * 0.3);
      instance.isPickable = false;
      instance.freezeWorldMatrix();
      nodeInstances.set(node.id, instance);
    }

    for (const [index, point] of STREAM_BAMBOO.entries()) {
      const bamboo = prefabs.bamboo.createInstance(`stream-bamboo-${index}`);
      bamboo.position.set(point.x, terrainHeight(point.x, point.z), point.z);
      bamboo.rotation.y = hash(`${point.x}:${point.z}:bamboo`) * Math.PI * 2;
      bamboo.scaling.setAll(0.82 + hash(`${point.x}:${point.z}:scale`) * 0.32);
      bamboo.isPickable = false;
      bamboo.freezeWorldMatrix();
    }

    for (const [kind, points] of [["banana", BANANA_TREES], ["fern", FERNS]] as const) {
      for (const [index, point] of points.entries()) {
        const instance = prefabs[kind].createInstance(`${kind}-${index}`);
        instance.position.set(point.x, terrainHeight(point.x, point.z), point.z);
        instance.rotation.y = hash(`${kind}:${index}`) * Math.PI * 2;
        instance.isPickable = false;
        instance.freezeWorldMatrix();
        if (kind === "banana") nodeInstances.set(`visual-banana-${index}`, instance);
      }
    }
    for (const [index, point] of LAKE_LILYPADS.entries()) {
      const lily = prefabs.lily.createInstance(`lake-lily-${index}`);
      lily.position.set(point.x, 0.81, point.z);
      lily.rotation.y = hash(`lily:${index}`) * Math.PI * 2;
      lily.isPickable = false;
      lily.freezeWorldMatrix();
    }

    let grassIndex = 0;
    for (let z = -60; z <= 60; z += 3.4) {
      for (let x = -84; x <= 84; x += 3.4) {
        const jitter = hash(`${x}:${z}`);
        const gx = x + (jitter - 0.5) * 2.4;
        const gz = z + (hash(`${z}:${x}`) - 0.5) * 2.4;
        if (islandEllipse(gx, gz) > 0.78 || jitter > 0.55) continue;
        if (Math.hypot((gx - LAKE_CENTER.x) / 8, (gz - LAKE_CENTER.z) / 6) < 1.05 ||
            Math.hypot(gx - LAGOON_CENTER.x, gz - LAGOON_CENTER.z) < LAGOON_WATER_RADIUS ||
            streamDistance(gx, gz) < 2) continue;
        if (
          RESOURCE_NODES.some(
            (node) => Math.abs(node.x - gx) < 1.4 && Math.abs(node.z - gz) < 1.4,
          )
        ) {
          continue;
        }
        const blade = prefabs.grass.createInstance(`grass-${grassIndex++}`);
        blade.position.set(gx, terrainHeight(gx, gz) - 0.05, gz);
        blade.rotation.y = jitter * 6.28;
        blade.scaling.setAll(0.8 + jitter * 0.5);
        blade.isPickable = false;
        blade.freezeWorldMatrix();
      }
    }

    placeModel(
      scene,
      bucket,
      "spring-bucket",
      WORLD_POINTS.water_source.x + 0.8,
      WORLD_POINTS.water_source.z - 0.8,
      0.6,
    );

    const player = new TransformNode("player", scene);
    player.position.set(spawn.x, terrainHeight(spawn.x, spawn.z), spawn.z);
    character.root.parent = player;
    const characterSize = character.maximum.subtract(character.minimum);
    const characterScale = 2.05 / characterSize.y;
    character.root.scaling.setAll(characterScale);
    character.root.position.set(
      -((character.minimum.x + character.maximum.x) / 2) * characterScale,
      -character.minimum.y * characterScale,
      -((character.minimum.z + character.maximum.z) / 2) * characterScale,
    );

    const rightArm = character.root
      .getChildTransformNodes(false)
      .find((node) => node.name === "arm-right");
    const heldTools = new Map<string, TransformNode>();
    for (const [item, model] of [
      ["stone_axe", axeModel],
      ["stone_pickaxe", pickaxeModel],
      ["garden_hoe", hoeModel],
      ["fishing_rod", fishingRodModel],
    ] as const) {
      const holder = new TransformNode(`held-${item}`, scene);
      holder.parent = rightArm ?? player;
      holder.position.set(0.02, -0.32, 0.12);
      holder.rotation.set(Math.PI / 2, 0, 0);
      holder.scaling.setAll(rightArm ? 1.5 : characterScale * 1.5);
      for (const root of model.roots) {
        root.clone(`${item}-${root.name}`, holder);
      }
      holder.setEnabled(false);
      heldTools.set(item, holder);
    }
    const lantern = new TransformNode("held-cave-lantern", scene);
    lantern.parent = player;
    lantern.position.set(0.7, 1.2, 0);
    const lanternBody = MeshBuilder.CreateCylinder("lantern-body", { height: 0.4, diameter: 0.22, tessellation: 6 }, scene);
    lanternBody.parent = lantern;
    lanternBody.material = createMaterial(scene, "lantern-frame", "#514331");
    const lanternFlame = MeshBuilder.CreateSphere("lantern-flame", { diameter: 0.22, segments: 6 }, scene);
    lanternFlame.parent = lantern;
    lanternFlame.position.y = 0.22;
    const flameMaterial = createMaterial(scene, "lantern-flame-material", "#ffcb68");
    flameMaterial.emissiveColor = Color3.FromHexString("#e89a38");
    lanternFlame.material = flameMaterial;
    lanternBody.isPickable = false;
    lanternFlame.isPickable = false;
    const lanternLight = new PointLight("lantern-light", new Vector3(0, 0.3, 0), scene);
    lanternLight.parent = lantern;
    lanternLight.diffuse = Color3.FromHexString("#ffd68c");
    lanternLight.intensity = 2;
    lanternLight.range = 12;
    lantern.setEnabled(false);
    heldTools.set("cave_lantern", lantern);

    const coreMaterial = createMaterial(scene, "transport-core", "#85bfcc");
    coreMaterial.emissiveColor = Color3.FromHexString("#204e59");
    const carriedCore = MeshBuilder.CreateBox("carried-power-core", { size: 0.6 }, scene);
    carriedCore.parent = player;
    carriedCore.position.set(0, 1.15, 0.55);
    carriedCore.material = coreMaterial;
    carriedCore.isPickable = false;
    carriedCore.setEnabled(false);
    const cart = new TransformNode("power-core-cart", scene);
    let cartActive = false;
    let cartRevision = -1;
    let cartTarget: Point | null = null;
    const setCoreCart = (next: Point, revision: number) => {
      if (revision < cartRevision) return;
      if (!cartTarget) cart.position.set(next.x, terrainHeight(next.x, next.z), next.z);
      else if (next.x !== cartTarget.x || next.z !== cartTarget.z) {
        cart.rotation.y = Math.atan2(next.x - cartTarget.x, next.z - cartTarget.z);
      }
      cartRevision = revision;
      cartTarget = { ...next };
    };
    const cartWood = createMaterial(scene, "power-core-cart-wood", "#795531");
    const cartBed = MeshBuilder.CreateBox("power-core-cart-bed", { width: 1.4, height: 0.2, depth: 1.8 }, scene);
    cartBed.parent = cart;
    cartBed.position.y = 0.55;
    cartBed.material = cartWood;
    const cartCore = MeshBuilder.CreateBox("cart-power-core", { size: 0.6 }, scene);
    cartCore.parent = cart;
    cartCore.position.y = 0.95;
    cartCore.material = coreMaterial;
    for (const x of [-0.8, 0.8]) {
      const wheel = MeshBuilder.CreateCylinder("power-core-cart-wheel", { height: 0.16, diameter: 0.65 }, scene);
      wheel.parent = cart;
      wheel.position.set(x, 0.35, 0);
      wheel.rotation.z = Math.PI / 2;
      wheel.material = cartWood;
      wheel.isPickable = false;
    }
    cartBed.isPickable = false;
    cartCore.isPickable = false;
    cart.setEnabled(false);

    const linh = placeAnimatedCharacter(scene, linhModel, "npc-linh");
    linh.setEnabled(false);
    const duy = placeAnimatedCharacter(scene, duyModel, "npc-duy");
    duy.setEnabled(false);
    const an = placeAnimatedCharacter(scene, anModel, "npc-an");
    an.setEnabled(false);
    const mai = placeAnimatedCharacter(scene, maiModel, "npc-mai");
    mai.setEnabled(false);
    const van = placeAnimatedCharacter(scene, vanModel, "npc-van");
    van.setEnabled(false);
    for (const mesh of cargoShipModel.meshes) {
      if (mesh.material) mesh.material.backFaceCulling = false;
    }
    const sailingBoat = placeModel(scene, cargoShipModel, "sailing-boat", 0, 0, 5, false);
    sailingBoat.setEnabled(false);
    let sailing = false;
    let incapacitated = false;
    let caveBearFocus: Point | null = null;
    let bearWindingUp = false;
    let canSprint = true;
    let raftOnBoard = false;
    let raftVelocity: Point = { x: 0, z: 0 };
    let q22Diving = false;
    let lagoonWalkRestricted = false;
    let boatTarget = new Vector3();
    let sailSentAt = 0;
    let sailPending = false;
    let duyMode: SceneWorld["duy"] = "hidden";
    let duyWorkPath: Point[] = [];
    let duyWorkReachable = false;
    let duyWorkKey = "";
    let duyJob: "wood" | "stone" | "fiber" | null = null;
    let duyWorkTarget: Point | null = null;
    let gardenPreparing = false;
    let anGardenPath: Point[] = [];
    let anGardenReachable = false;
    let anGardenKey = "";
    let anMode: SceneWorld["an"] = "hidden";
    let linhMode: SceneWorld["linh"] = "hidden";
    let surveyReady = false;
    let maiMode: SceneWorld["mai"] = "hidden";
    let linhAnimation = playAnimation(linhModel.animations, undefined, "idle");
    let duyAnimation = playAnimation(duyModel.animations, undefined, "idle");
    const duyArm = duyModel.root.getChildTransformNodes(false).find((node) => node.name === "arm-right");
    const duyTools = new Map<string, TransformNode>();
    for (const [item, model] of [["stone_axe", axeModel], ["stone_pickaxe", pickaxeModel], ["garden_hoe", hoeModel]] as const) {
      const holder = new TransformNode(`duy-held-${item}`, scene);
      holder.parent = duyArm ?? duy;
      holder.position.set(0.02, -0.32, 0.12);
      holder.rotation.set(Math.PI / 2, 0, 0);
      holder.scaling.setAll(duyArm ? 1.5 : 1);
      for (const root of model.roots) root.clone(`duy-${item}-${root.name}`, holder);
      holder.setEnabled(false);
      duyTools.set(item, holder);
    }
    const anArm = anModel.root.getChildTransformNodes(false).find((node) => node.name === "arm-right");
    const anHoe = new TransformNode("an-held-hoe", scene);
    anHoe.parent = anArm ?? an;
    anHoe.position.set(0.02, -0.32, 0.12);
    anHoe.rotation.set(Math.PI / 2, 0, 0);
    anHoe.scaling.setAll(anArm ? 1.5 : 1);
    for (const root of hoeModel.roots) root.clone(`an-hoe-${root.name}`, anHoe);
    anHoe.setEnabled(false);
    let anAnimation = playAnimation(anModel.animations, undefined, "idle");
    let maiAnimation = playAnimation(maiModel.animations, undefined, "idle");
    playAnimation(vanModel.animations, undefined, "idle");

    for (const model of [
      forestTreeModel,
      pineModel,
      palmModel,
      bambooModel,
      bananaModel,
      fernModel,
      lilyModel,
      grassModel,
      largeRockModel,
      smallRockModel,
      bushModel,
      driftwoodModel,
      branchesModel,
      axeModel,
      pickaxeModel,
      hoeModel,
      fishingRodModel,
      fishModel,
      cargoShipModel,
      ...Object.values(models),
    ]) {
      model.root.position.y = -1000;
    }

    const props = new Map<string, TransformNode>();
    const powerWires = new Map<string, LinesMesh>();
    const showPowerWire = (id: string, from: Point, to: Point, visible: boolean): void => {
      const existing = powerWires.get(id);
      if (!visible) {
        existing?.setEnabled(false);
        return;
      }
      const startY = terrainHeight(from.x, from.z) + 3.5;
      const endY = terrainHeight(to.x, to.z) + 3.5;
      const points = Array.from({ length: 17 }, (_, index) => {
        const t = index / 16;
        const x = from.x + (to.x - from.x) * t;
        const z = from.z + (to.z - from.z) * t;
        const height = startY + (endY - startY) * t - Math.sin(Math.PI * t) * 0.9;
        return new Vector3(x, Math.max(height, terrainHeight(x, z) + 0.4), z);
      });
      const wire = existing
        ? MeshBuilder.CreateLines(id, { points, instance: existing })
        : MeshBuilder.CreateLines(id, { points, updatable: true }, scene);
      wire.color = Color3.FromHexString("#242c29");
      wire.isPickable = false;
      wire.setEnabled(true);
      powerWires.set(id, wire);
    };
    const showProp = (
      id: string,
      model: PropModel,
      point: Point,
      extent: number,
      visible: boolean,
      rotation = 0,
    ): TransformNode | undefined => {
      let node = props.get(id);
      if (!node && !visible) return undefined;
      if (!node) {
        node = placeModel(
          scene,
          models[model],
          `prop-${id}`,
          point.x,
          point.z,
          extent,
          false,
          rotation,
        );
        props.set(id, node);
      }
      node.position.set(point.x, terrainHeight(point.x, point.z), point.z);
      node.setEnabled(visible);
      return node;
    };

    const scrapMaterial = createMaterial(scene, "scrap", "#9aa3a8");
    scrapMaterial.specularColor = new Color3(0.6, 0.6, 0.6);
    const scrapMeshes = new Map<string, Mesh>();
    const showScrap = (id: string, point: Point, visible: boolean): void => {
      let mesh = scrapMeshes.get(id);
      if (!mesh) {
        mesh = MeshBuilder.CreateBox(
          `scrap-${id}`,
          { width: 0.8, height: 0.4, depth: 0.55 },
          scene,
        );
        mesh.position.set(
          point.x,
          terrainHeight(point.x, point.z) + 0.2,
          point.z,
        );
        mesh.rotation.y = point.x;
        mesh.material = scrapMaterial;
        scrapMeshes.set(id, mesh);
      }
      mesh.setEnabled(visible);
    };

    const cropSignalMaterial = createMaterial(scene, "crop-ready", "#ffe29a");
    cropSignalMaterial.emissiveColor = Color3.FromHexString("#ffe29a");
    cropSignalMaterial.disableLighting = true;
    const cropSignals = Array.from({ length: 4 }, (_, signalIndex) => {
      const root = new TransformNode(`crop-ready-${signalIndex}`, scene);
      for (let index = 0; index < 3; index += 1) {
        const spark = MeshBuilder.CreateSphere(`crop-ready-${signalIndex}-${index}`, { diameter: 0.18, segments: 4 }, scene);
        const angle = index * Math.PI * 2 / 3;
        spark.parent = root;
        spark.position.set(Math.cos(angle) * 0.8, 1.7 + index * 0.2, Math.sin(angle) * 0.8);
        spark.material = cropSignalMaterial;
        spark.isPickable = false;
      }
      root.setEnabled(false);
      return root;
    });
    const showCropSignal = (index: number, point: Point, visible: boolean): void => {
      const signal = cropSignals[index];
      signal.position.set(point.x, terrainHeight(point.x, point.z), point.z);
      signal.setEnabled(visible);
    };

    const markerMeshes = new Map<string, { ring: Mesh; icon: Mesh }>();
    const markerMaterials = Object.fromEntries(
      (Object.keys(MARKER_COLORS) as MarkerTone[]).map((tone) => {
        const material = createMaterial(
          scene,
          `marker-${tone}`,
          MARKER_COLORS[tone],
        );
        material.emissiveColor = Color3.FromHexString(MARKER_COLORS[tone]);
        material.alpha = 0.55;
        material.disableLighting = true;
        return [tone, material];
      }),
    ) as Record<MarkerTone, StandardMaterial>;
    const markerIconMaterials = Object.fromEntries(
      (Object.keys(MARKER_COLORS) as MarkerTone[]).map((tone) => {
        const texture = new DynamicTexture(`marker-icon-${tone}`, 128, scene, false);
        texture.hasAlpha = true;
        const context = texture.getContext();
        context.clearRect(0, 0, 128, 128);
        context.beginPath();
        context.arc(64, 64, 54, 0, Math.PI * 2);
        context.fillStyle = MARKER_COLORS[tone];
        context.fill();
        context.lineWidth = 6;
        context.strokeStyle = "#18271e";
        context.stroke();
        texture.drawText("?", null, null, "bold 84px sans-serif", "#18271e", null);
        const material = new StandardMaterial(`marker-icon-material-${tone}`, scene);
        material.diffuseTexture = texture;
        material.useAlphaFromDiffuseTexture = true;
        material.emissiveColor = Color3.White();
        material.disableLighting = true;
        material.backFaceCulling = false;
        return [tone, material];
      }),
    ) as Record<MarkerTone, StandardMaterial>;

    const camera = new ArcRotateCamera(
      "follow-camera",
      -Math.PI / 2,
      1.1,
      14,
      new Vector3(spawn.x, player.position.y + 1.2, spawn.z),
      scene,
    );
    camera.lowerRadiusLimit = 7;
    camera.upperRadiusLimit = 26;
    camera.lowerBetaLimit = 0.5;
    camera.upperBetaLimit = 1.38;
    camera.wheelPrecision = 35;
    camera.maxZ = 320;
    camera.attachControl(canvas, true);

    const instrumentation = new SceneInstrumentation(scene);
    instrumentation.captureFrameTime = true;
    const frameTimes: number[] = [];

    const depleted = new Set<string>();
    let namesVisible = true;
    let visibleNameIds = new Set<string>();
    for (let index = 0; index < 4; index += 1) {
      const element = document.createElement("span");
      element.className = "world-name";
      element.hidden = true;
      nameLayer.appendChild(element);
      nameSlots.push(element);
    }
    const colliders = RESOURCE_NODES.filter(
      (node) => COLLISION_RADII[node.kind] !== undefined,
    );
    let obstacles = new ObstacleIndex();
    const raftObstacles = new ObstacleIndex();
    let navGrid: NavGrid | null = null;
    let obstacleKey = "";
    let mineOpen = false;
    const insideIsland = (x: number, z: number) => isInsideIsland(x, z);
    const surveyPaths = {
      linh: { points: [] as Point[], remaining: 0 },
      an: { points: [] as Point[], remaining: 0 },
    };
    const followSurvey = (npc: TransformNode, path: typeof surveyPaths.linh, delta: number): boolean => {
      const gap = Math.hypot(player.position.x - npc.position.x, player.position.z - npc.position.z);
      if (gap <= 2.8) {
        path.points = [];
        path.remaining = 0;
        return false;
      }
      path.remaining -= delta;
      if (path.remaining <= 0) {
        path.points = navGrid
          ? findPath(navGrid, npc.position, { x: player.position.x, z: player.position.z }) ?? []
          : [];
        path.remaining = 0.6;
      }
      const next = path.points[0];
      if (!next) return false;
      const dx = next.x - npc.position.x;
      const dz = next.z - npc.position.z;
      const distance = Math.hypot(dx, dz);
      if (distance < 0.2) {
        path.points.shift();
        return false;
      }
      const step = Math.min(distance, delta * 7.5);
      const moved = resolveMove(npc.position, {
        x: npc.position.x + dx / distance * step,
        z: npc.position.z + dz / distance * step,
      }, obstacles, insideIsland);
      npc.position.set(moved.x, terrainHeight(moved.x, moved.z), moved.z);
      npc.rotation.y = Math.atan2(dx, dz);
      return true;
    };

    let guide: GuideTarget | null = null;
    let guidePath: Point[] = [];
    let pathDirty = false;
    let lastPathAt = 0;
    let lastPathFrom: Point = { x: spawn.x, z: spawn.z };
    let trailVisible = true;
    let traveling = false;
    let travelProgressAt = 0;
    let travelProgressFrom: Point = { x: spawn.x, z: spawn.z };
    let reportedGuide = "";
    let reportedGuideAt = 0;

    const rebuildObstacles = (
      camp: Region | null,
      structures: readonly string[],
      cliffFallRisk: boolean,
      restrictLagoon: boolean,
    ): void => {
      const key = `${camp}|${structures.join(",")}|${cliffFallRisk}|${restrictLagoon}|${cartActive}|${mineOpen}|${[...depleted].sort().join(",")}`;
      if (key === obstacleKey) return;
      obstacleKey = key;
      const list: Obstacle[] = colliders
        .filter((node) => !depleted.has(node.id))
        .map((node) => ({
          id: node.id,
          x: node.x,
          z: node.z,
          radius: COLLISION_RADII[node.kind] ?? 0,
        }));
      list.push(...CAVE_COLLIDERS);
      if (mineOpen) list.push(...MINE_COLLIDERS);
      if (structures.includes("greenhouse")) {
        list.push(...footprintColliders("greenhouse", models.leafShelter, GREENHOUSE_EXTENT, 0, GREENHOUSE_POINT));
      }
      if (camp) {
        list.push({
          id: "planning_board",
          ...campSitePosition(camp, "planning_board"),
          radius: PLANNING_BOARD_COLLIDER,
        });
        for (const structure of CAMP_STRUCTURES) {
          if (!structures.includes(structure.id)) continue;
          list.push(
            ...footprintColliders(
              structure.id,
              models[structure.model],
              structure.extent,
              structure.rotation,
              campSitePosition(camp, structure.site),
            ),
          );
        }
      }
      obstacles = new ObstacleIndex(list);
      const navigationObstacles = cartActive
        ? list.map((obstacle) => ({ ...obstacle, radius: obstacle.radius + 0.65 }))
        : list;
      navGrid = buildNavGrid(NAV_BOUNDS, navigationObstacles, (x, z) =>
        insideIsland(x, z) && isSafeCliffNavigationPoint({ x, z }, cliffFallRisk) &&
        (!restrictLagoon || isSafeLagoonNavigationPoint({ x, z })),
      );
      pathDirty = true;
    };

    const trailMaterial = createMaterial(scene, "guide-trail", "#ffe08a");
    trailMaterial.emissiveColor = Color3.FromHexString("#ffd25c");
    trailMaterial.disableLighting = true;
    trailMaterial.alpha = 0.8;
    const trailPrefab = MeshBuilder.CreateDisc(
      "guide-dot",
      { radius: 0.16, tessellation: 12 },
      scene,
    );
    trailPrefab.rotation.x = Math.PI / 2;
    trailPrefab.bakeCurrentTransformIntoVertices();
    trailPrefab.material = trailMaterial;
    trailPrefab.isPickable = false;
    trailPrefab.position.y = -2000;
    const trailDots = Array.from({ length: TRAIL_DOTS }, (_, index) => {
      const dot = trailPrefab.createInstance(`guide-dot-${index}`);
      dot.isPickable = false;
      dot.setEnabled(false);
      return dot;
    });
    const guideArrow = MeshBuilder.CreateDisc(
      "guide-arrow",
      { radius: 0.42, tessellation: 3 },
      scene,
    );
    guideArrow.material = trailMaterial;
    guideArrow.isPickable = false;
    guideArrow.setEnabled(false);

    const position = (): Point => ({ x: player.position.x, z: player.position.z });
    const guideDistance = (): number | null => {
      if (!guide) return null;
      const here = position();
      if (Math.hypot(guide.x - here.x, guide.z - here.z) <= guide.stop) return 0;
      return guidePath.length > 0 ? pathLength(here, guidePath) : null;
    };

    const reportGuide = (ended?: GuideInfo["ended"]): void => {
      const distance = guideDistance();
      const key = `${distance === null ? "-" : Math.round(distance)}|${traveling}`;
      const now = performance.now();
      if (!ended && (key === reportedGuide || now - reportedGuideAt < 250)) return;
      reportedGuide = key;
      reportedGuideAt = now;
      callbacks.onGuide?.({ distance, traveling, ...(ended ? { ended } : {}) });
    };

    const stopTravel = (ended: NonNullable<GuideInfo["ended"]>): void => {
      if (!traveling) return;
      traveling = false;
      reportGuide(ended);
    };

    const refreshPath = (force: boolean): void => {
      if (!guide || !navGrid) {
        guidePath = [];
        return;
      }
      const now = performance.now();
      const here = position();
      const moved = Math.hypot(here.x - lastPathFrom.x, here.z - lastPathFrom.z);
      if (!force && !pathDirty && (now - lastPathAt < 700 || moved < 1.5)) return;
      lastPathAt = now;
      lastPathFrom = here;
      pathDirty = false;
      guidePath = findPath(navGrid, here, guide, guide.stop) ?? [];
    };

    const drawTrail = (): void => {
      const here = position();
      const arrived =
        !guide || Math.hypot(guide.x - here.x, guide.z - here.z) <= guide.stop;
      const show = trailVisible && !arrived && guidePath.length > 0;
      let dotIndex = 0;
      if (show) {
        let previous = here;
        let carried = 1.1;
        for (const point of guidePath) {
          const segment = Math.hypot(point.x - previous.x, point.z - previous.z);
          let along = carried;
          while (along < segment && dotIndex < TRAIL_DOTS) {
            const t = along / segment;
            const x = previous.x + (point.x - previous.x) * t;
            const z = previous.z + (point.z - previous.z) * t;
            const dot = trailDots[dotIndex];
            dot.position.set(x, terrainHeight(x, z) + 0.09, z);
            dot.scaling.setAll(1 - (dotIndex / TRAIL_DOTS) * 0.55);
            dot.setEnabled(true);
            dotIndex += 1;
            along += TRAIL_SPACING;
          }
          carried = along - segment;
          previous = point;
          if (dotIndex >= TRAIL_DOTS) break;
        }
      }
      for (let index = dotIndex; index < TRAIL_DOTS; index += 1) {
        trailDots[index].setEnabled(false);
      }
      const next = guidePath[0];
      if (show && next) {
        const angle = Math.atan2(next.x - here.x, next.z - here.z);
        const ax = here.x + Math.sin(angle) * 1.25;
        const az = here.z + Math.cos(angle) * 1.25;
        guideArrow.position.set(ax, terrainHeight(ax, az) + 0.12, az);
        // Disc tip points along local +x; tilt flat, then yaw toward the route.
        guideArrow.rotation.set(Math.PI / 2, angle - Math.PI / 2, 0);
        guideArrow.setEnabled(true);
      } else {
        guideArrow.setEnabled(false);
      }
    };
    const keys = new Set<string>();
    let activeAnimation = playAnimation(
      character.animations,
      undefined,
      "idle",
    );
    let activity: SceneActivity = null;
    let lastReportedAt = 0;
    let lastReported: Point = { x: spawn.x, z: spawn.z };
    let stormTarget = 0;
    let stormMix = 0;
    let plateauMist = false;
    let mistMix = 0;
    const ridgePoints = [LATER_QUEST_POINTS.ridge_a, LATER_QUEST_POINTS.ridge_b, LATER_QUEST_POINTS.plateau];

    const onKeyDown = (event: KeyboardEvent): void => {
      if (
        event.target instanceof HTMLElement &&
        (event.target.isContentEditable ||
          event.target.closest("input, select, textarea"))
      )
        return;
      if (
        [
          "KeyW",
          "KeyA",
          "KeyS",
          "KeyD",
          "ShiftLeft",
          "ShiftRight",
          "KeyE",
        ].includes(event.code) ||
        (sailing && ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code))
      ) {
        event.preventDefault();
      }
      if (sailing && event.target !== canvas) return;
      keys.add(event.code);
      if (!sailing && event.code === "KeyE" && !event.repeat) callbacks.onInteract();
    };
    const onKeyUp = (event: KeyboardEvent): void => {
      keys.delete(event.code);
    };
    const clearKeys = (): void => {
      keys.clear();
      raftVelocity = { x: 0, z: 0 };
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", clearKeys);
    canvas.addEventListener("blur", clearKeys);

    rebuildObstacles(null, [], false, false);

    // Trees between the camera and the player are hidden so they never block the view.
    const occluderNodes = [
      ...RESOURCE_NODES.filter((node) => node.kind === "tree" || node.kind === "palm"),
      ...BANANA_TREES.map((point, index) => ({ ...point, id: `visual-banana-${index}` })),
    ];
    const hiddenOccluders = new Set<string>();
    let lastOcclusionAt = 0;
    const updateOccluders = (): void => {
      const now = performance.now();
      if (now - lastOcclusionAt < 120) return;
      lastOcclusionAt = now;
      const px = player.position.x;
      const pz = player.position.z;
      const cxw = camera.position.x;
      const czw = camera.position.z;
      const segX = cxw - px;
      const segZ = czw - pz;
      const segLength = Math.hypot(segX, segZ);
      const next = new Set<string>();
      if (segLength > 0.5) {
        const ux = segX / segLength;
        const uz = segZ / segLength;
        for (const node of occluderNodes) {
          if (depleted.has(node.id)) continue;
          const dx = node.x - px;
          const dz = node.z - pz;
          const along = dx * ux + dz * uz;
          // Collidable trunks next to the player remain visible.
          const minDistance = node.id.startsWith("visual-banana-") ? 0 : 2.2;
          if (along < minDistance || along > segLength + 2) continue;
          if (Math.abs(dx * uz - dz * ux) < 2.6) next.add(node.id);
        }
      }
      for (const id of hiddenOccluders) {
        if (next.has(id) || depleted.has(id)) continue;
        nodeInstances.get(id)?.setEnabled(true);
      }
      for (const id of next) nodeInstances.get(id)?.setEnabled(false);
      hiddenOccluders.clear();
      next.forEach((id) => hiddenOccluders.add(id));
    };

    const reportPosition = (force: boolean): void => {
      const now = performance.now();
      const moved =
        Math.hypot(
          player.position.x - lastReported.x,
          player.position.z - lastReported.z,
        ) > 0.05;
      if (
        !moved ||
        (!force && now - lastReportedAt < MOVE_REPORT_INTERVAL_MS)
      ) {
        return;
      }
      lastReportedAt = now;
      lastReported = { x: player.position.x, z: player.position.z };
      callbacks.onMove(lastReported);
    };

    const updateWorldNames = (): void => {
      if (!namesVisible || sailing) {
        nameSlots.forEach((element) => { element.hidden = true; });
        visibleNameIds.clear();
        return;
      }
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const renderWidth = engine.getRenderWidth();
      const renderHeight = engine.getRenderHeight();
      const viewport = camera.viewport.toGlobal(renderWidth, renderHeight);
      const project = (point: Vector3) => {
        const result = Vector3.Project(point, Matrix.IdentityReadOnly, scene.getTransformMatrix(), viewport);
        return { x: result.x * width / renderWidth, y: result.y * height / renderHeight, z: result.z };
      };
      const candidates: ProjectedWorldLabel[] = [];
      const add = (id: string, text: string, position: Vector3, offset: number): void => {
        const distance = Math.hypot(position.x - player.position.x, position.z - player.position.z);
        if (distance > WORLD_LABEL_RETAIN_DISTANCE) return;
        const screen = project(new Vector3(position.x, position.y + offset, position.z));
        if (screen.z < 0 || screen.z > 1) return;
        candidates.push({ id, text, distance, x: screen.x, y: screen.y });
      };
      for (const node of RESOURCE_NODES) {
        const instance = nodeInstances.get(node.id);
        if (instance?.isEnabled() && !depleted.has(node.id) &&
            Math.hypot(node.x - player.position.x, node.z - player.position.z) <= WORLD_LABEL_RETAIN_DISTANCE) {
          add(node.id, resourceLabel(node.kind), instance.position, node.kind === "tree" || node.kind === "palm" ? 3 : 1.4);
        }
      }
      for (const [index] of BANANA_TREES.entries()) {
        const node = nodeInstances.get(`visual-banana-${index}`);
        if (node?.isEnabled()) add(`banana-${index}`, t("worldNames.banana"), node.position, 2.8);
      }
      for (const [id, node] of [["linh", linh], ["duy", duy], ["an", an], ["mai", mai], ["van", van]] as const) {
        if (node.isEnabled()) add(id, id === "van" ? t("worldNames.van") : t(`voyage.crew.${id}`), node.position, 2.2);
      }
      for (const [id, node] of [["rabbit", rabbit], ["deer", deer], ["bird", bird], ["frog", frog], ["bat", bat]] as const) {
        if (node.isEnabled()) add(id, t(`worldNames.${id}`), node.position, 1.2);
      }
      const namedProps = [
        ["shelter", "shelter"], ["campfire", "campfire"], ["storage", "storage"],
        ["water_filter", "water_filter"], ["medical_station", "medical_station"],
        ["fortified_house", "fortified_house"], ["furnace", "furnace"],
        ["greenhouse", "greenhouse"], ["stream-handrail", "stream_handrail"],
        ["trail-marker", "trail_marker"],
      ] as const;
      for (const [id, name] of namedProps) {
        const node = props.get(id);
        if (node?.isEnabled()) add(id, structureName(name), node.position, 2.6);
      }
      for (const [id, name] of [["planning-board", "planning_board"], ["workshop", "workshop"]] as const) {
        const node = props.get(id);
        if (node?.isEnabled()) add(id, placeLabel({ id: `camp:${name}`, label: name }), node.position, 2.6);
      }
      for (const [id, name] of [
        ["command_post", "commandPost"], ["generator", "generator"], ["data-reader", "dataReader"],
        ["ravine-bridge", "bridge"], ["flood-bridge", "bridge"], ["waystation", "waystation"],
        ["central-outpost", "outpost"], ["rescue-raft", "raft"], ["shipyard", "shipyard"],
        ["safe-harbor", "harbor"], ["patrol-boat", "patrolBoat"],
      ] as const) {
        const node = props.get(id);
        if (node?.isEnabled()) add(id, t(`worldNames.${name}`), node.position, 2.6);
      }
      const bear = props.get("cave-bear");
      if (bear?.isEnabled()) add("cave-bear", t("worldNames.bear"), bear.position, 2.4);
      const reserved = [...markerMeshes.values()].filter(({ icon }) => icon.isEnabled())
        .map(({ icon }) => project(icon.position)).filter((point) => point.z >= 0 && point.z <= 1);
      const selected = selectWorldLabels(candidates, reserved, width, height, visibleNameIds);
      visibleNameIds = new Set(selected.map((label) => label.id));
      nameSlots.forEach((element, index) => {
        const label = selected[index];
        element.hidden = !label;
        if (!label) return;
        if (element.dataset.worldId !== label.id) element.dataset.worldId = label.id;
        if (element.textContent !== label.text) element.textContent = label.text;
        element.style.left = `${label.x}px`;
        element.style.top = `${label.y}px`;
      });
    };

    engine.runRenderLoop(() => {
      if (scene.isDisposed) return;
      const cropTime = performance.now() / 1000;
      cropSignals.forEach((signal) => {
        if (!signal.isEnabled()) return;
        signal.rotation.y = cropTime * 0.7;
        signal.scaling.setAll(1 + 0.12 * Math.sin(cropTime * 2));
      });
      for (const { ring, icon } of markerMeshes.values()) {
        const nearby = markerIsNearby(ring.position, player.position);
        ring.setEnabled(nearby);
        icon.setEnabled(nearby);
      }
      const fishTime = performance.now() / 2500;
      lakeFish.forEach((fish, index) => {
        const angle = fishTime + index * Math.PI;
        fish.position.set(LAKE_CENTER.x + Math.cos(angle) * 2.5, 0.8, LAKE_CENTER.z + Math.sin(angle) * 1.5);
        fish.rotation.y = -angle;
      });
      const deltaMs = engine.getDeltaTime();
      frameTimes.push(deltaMs);
      if (frameTimes.length > 600) frameTimes.shift();
      const delta = Math.min(deltaMs / 1000, 0.05);
      cave.update(player.position, camera.position, caveBearFocus);
      const batOffset = caveBatOffset(performance.now() / 1000);
      bat.position.set(-118 + batOffset.x, terrainHeight(-118 + batOffset.x, -39 + batOffset.z) + batOffset.y, -39 + batOffset.z);
      bat.rotation.y = Math.atan2(-Math.sin(performance.now() / 4000) * 3, Math.cos(performance.now() / 4000) * 2);
      if (bearWindingUp) bearWarningMaterial.alpha = 0.65 + 0.35 * Math.sin(performance.now() / 450) ** 2;
      const birdAngle = performance.now() / 12000 + 1.7;
      const birdX = -3 + Math.cos(birdAngle) * 2;
      const birdZ = 29 + Math.sin(birdAngle) * 2;
      bird.position.set(birdX, terrainHeight(birdX, birdZ), birdZ);
      bird.rotation.y = -birdAngle;
      const rabbitDistance = Math.hypot(rabbit.position.x - player.position.x, rabbit.position.z - player.position.z);
      const flee = rabbitDistance < (rabbitFleeing ? 11 : 8);
      if (flee !== rabbitFleeing) {
        (flee ? rabbitWalk : rabbitRun).stop();
        (flee ? rabbitRun : rabbitWalk).start(true);
        rabbitFleeing = flee;
      }
      const rabbitAngle = performance.now() / 12000;
      const target = flee
        ? { x: rabbit.position.x - player.position.x, z: rabbit.position.z - player.position.z }
        : { x: -30 + Math.cos(rabbitAngle) * 2 - rabbit.position.x, z: 28 + Math.sin(rabbitAngle) * 2 - rabbit.position.z };
      const rabbitGap = Math.hypot(target.x, target.z);
      if (rabbitGap > 0.01) {
        const step = Math.min(rabbitGap, delta * (flee ? 3 : 1));
        const next = resolveMove(rabbit.position, {
          x: rabbit.position.x + target.x / rabbitGap * step,
          z: rabbit.position.z + target.z / rabbitGap * step,
        }, obstacles, insideIsland);
        rabbit.position.set(next.x, terrainHeight(next.x, next.z), next.z);
        rabbit.rotation.y = Math.atan2(target.x, target.z);
      }
      const deerNext = deerMovement(deer.position, player.position, deerHome, deerBehavior, performance.now(), delta);
      deerBehavior = deerNext.behavior;
      const nextDeerAnimation = deerBehavior.mode === "flee" ? deerRun
        : deerBehavior.mode === "graze" ? deerEat : deerWalk;
      if (nextDeerAnimation !== deerAnimation) {
        deerAnimation.stop();
        nextDeerAnimation.start(true);
        deerAnimation = nextDeerAnimation;
      }
      const deerPosition = resolveMove(deer.position, deerNext.target, obstacles, insideIsland);
      const deerDx = deerPosition.x - deer.position.x;
      const deerDz = deerPosition.z - deer.position.z;
      deer.position.set(deerPosition.x, terrainHeight(deerPosition.x, deerPosition.z), deerPosition.z);
      if (Math.hypot(deerDx, deerDz) > 0.001) deer.rotation.y = Math.atan2(deerDx, deerDz);
      const forwardInput = sailing || incapacitated ? 0 : Number(keys.has("KeyW")) - Number(keys.has("KeyS"));
      const sideInput = sailing || incapacitated ? 0 : Number(keys.has("KeyD")) - Number(keys.has("KeyA"));
      if (sailing && callbacks.onSail && document.activeElement === canvas && !sailPending && performance.now() - sailSentAt >= 250) {
        const x = Number(keys.has("KeyD") || keys.has("ArrowRight")) - Number(keys.has("KeyA") || keys.has("ArrowLeft"));
        const y = Number(keys.has("KeyS") || keys.has("ArrowDown")) - Number(keys.has("KeyW") || keys.has("ArrowUp"));
        if (x || y) {
          const direction: VoyageSteering = y < 0
            ? x < 0 ? "northwest" : x > 0 ? "northeast" : "north"
            : y > 0 ? x < 0 ? "southwest" : x > 0 ? "southeast" : "south"
              : x < 0 ? "west" : "east";
          sailPending = true;
          sailSentAt = performance.now();
          void callbacks.onSail(direction).finally(() => { sailPending = false; });
        }
      }
      const length = Math.hypot(forwardInput, sideInput);
      if (length > 0 || sailing) stopTravel("cancelled");

      refreshPath(false);
      const here = position();
      while (
        guidePath.length > 1 &&
        Math.hypot(guidePath[0].x - here.x, guidePath[0].z - here.z) < 0.6
      ) {
        guidePath.shift();
      }
      let travelStep: Point | null = null;
      if (traveling && guide) {
        const remaining = Math.hypot(guide.x - here.x, guide.z - here.z);
        const next = guidePath[0];
        const waterEdgeStop = distance(guide, LAGOON_CENTER) - LAGOON_RAFT_RADIUS + 0.15;
        const stop = raftOnBoard && waterEdgeStop <= guide.stop + 0.5
          ? Math.max(guide.stop, waterEdgeStop) : guide.stop;
        if (remaining <= stop) {
          stopTravel("arrived");
        } else if (!next) {
          stopTravel("blocked");
        } else {
          const gap = Math.hypot(next.x - here.x, next.z - here.z);
          if (gap > 1e-3) {
            travelStep = { x: (next.x - here.x) / gap, z: (next.z - here.z) / gap };
          }
          const now = performance.now();
          if (Math.hypot(here.x - travelProgressFrom.x, here.z - travelProgressFrom.z) > 0.5) {
            travelProgressFrom = here;
            travelProgressAt = now;
          } else if (now - travelProgressAt > 1500) {
            pathDirty = true;
            if (now - travelProgressAt > 3500) stopTravel("blocked");
          }
        }
      }

      if (!sailing && !q22Diving && !incapacitated &&
          (length > 0 || travelStep || (raftOnBoard && (raftVelocity.x !== 0 || raftVelocity.z !== 0)))) {
        const forwardX = -Math.cos(camera.alpha);
        const forwardZ = -Math.sin(camera.alpha);
        const rightX = forwardZ;
        const rightZ = -forwardX;
        const directionX = travelStep
          ? travelStep.x
          : length > 0 ? (forwardX * forwardInput + rightX * sideInput) / length : 0;
        const directionZ = travelStep
          ? travelStep.z
          : length > 0 ? (forwardZ * forwardInput + rightZ * sideInput) / length : 0;
        const isRunning = canSprint &&
          (travelStep !== null || keys.has("ShiftLeft") || keys.has("ShiftRight"));
        const speed = isRunning ? MAX_MOVE_SPEED : WALK_SPEED;
        const desired = { x: directionX * speed, z: directionZ * speed };
        if (raftOnBoard && !travelStep) {
          raftVelocity = updateRaftVelocity(raftVelocity, desired, delta);
        } else {
          raftVelocity = { x: 0, z: 0 };
        }
        const movement = raftOnBoard && !travelStep ? raftVelocity : desired;
        const target = {
          x: here.x + movement.x * delta,
          z: here.z + movement.z * delta,
        };
        const moved = resolveMove(
          here,
          target,
          raftOnBoard ? raftObstacles : obstacles,
          raftOnBoard ? (x, z) => isInsideRaftArea({ x, z }) :
            (x, z) => insideIsland(x, z) &&
              (!lagoonWalkRestricted || canWalkLagoonStep(here, { x, z })),
        );
        if (raftOnBoard && Math.hypot(moved.x - target.x, moved.z - target.z) > 0.001) {
          raftVelocity = { x: 0, z: 0 };
        }
        player.position.x = moved.x;
        player.position.z = moved.z;
        if (movement.x !== 0 || movement.z !== 0) player.rotation.y = Math.atan2(movement.x, movement.z);
        activeAnimation = playAnimation(
          character.animations,
          activeAnimation,
          raftOnBoard ? "idle" : isRunning ? "sprint" : "walk",
        );
        reportPosition(false);
      } else {
        activeAnimation = playAnimation(
          character.animations,
          activeAnimation,
          activity === "chop"
            ? "attack-melee-right"
            : activity === "gather"
              ? "pick-up"
              : "idle",
        );
        if (!sailing) reportPosition(true);
      }
      drawTrail();
      reportGuide();
      updateOccluders();
      const groundY = terrainHeight(player.position.x, player.position.z);
      const onLagoonWater = Math.hypot(
        player.position.x - LAGOON_CENTER.x,
        player.position.z - LAGOON_CENTER.z,
      ) <= LAGOON_WATER_RADIUS;
      const raftY = onLagoonWater
        ? Math.max(groundY, terrainHeight(LAGOON_CENTER.x, LAGOON_CENTER.z) + 0.43)
        : groundY;
      player.position.y += (Math.max(raftOnBoard ? raftY : groundY, -0.4) + (q22Diving ? -0.8 : raftOnBoard ? 0.4 : 0) - player.position.y) *
        Math.min(1, delta * 14);
      const raft = props.get("rescue-raft");
      if (raftOnBoard && raft) {
        raft.position.set(player.position.x, raftY, player.position.z);
        raft.rotation.y = player.rotation.y;
      }
      if (cartActive && cartTarget) {
        const factor = Math.min(1, delta * 8);
        cart.position.x += (cartTarget.x - cart.position.x) * factor;
        cart.position.z += (cartTarget.z - cart.position.z) * factor;
        cart.position.y = terrainHeight(cart.position.x, cart.position.z);
      }

      if (duyMode === "work" || duyMode === "return" || duyMode === "garden") {
        const next = duyWorkPath[0];
        if (next) {
          const dx = next.x - duy.position.x;
          const dz = next.z - duy.position.z;
          const gap = Math.hypot(dx, dz);
          if (gap < 0.2) duyWorkPath.shift();
          else {
            const step = Math.min(gap, delta * 2.2);
            const moved = resolveMove(duy.position, {
              x: duy.position.x + (dx / gap) * step,
              z: duy.position.z + (dz / gap) * step,
            }, obstacles, insideIsland);
            duy.position.x = moved.x;
            duy.position.z = moved.z;
            duy.position.y = terrainHeight(moved.x, moved.z);
            duy.rotation.y = Math.atan2(dx, dz);
          }
        } else if (duyMode === "work" && duyWorkTarget) {
          duy.rotation.y = Math.atan2(duyWorkTarget.x - duy.position.x, duyWorkTarget.z - duy.position.z);
        }
        duyAnimation = playAnimation(duyModel.animations, duyAnimation,
          next ? "walk" : duyMode === "work" && duyJob && duyWorkReachable ? "attack-melee-right"
            : duyMode === "garden" && gardenPreparing && duyWorkReachable ? "pick-up" : "idle");
      } else if (duyMode === "escort" || duyMode === "patrol") {
        const dx = player.position.x - duy.position.x;
        const dz = player.position.z - duy.position.z;
        const gap = Math.hypot(dx, dz);
        if (gap > 2.5) {
          const step = Math.min(gap - 2.5, delta * 7.5);
          duy.position.x += (dx / gap) * step;
          duy.position.z += (dz / gap) * step;
          duy.position.y = terrainHeight(duy.position.x, duy.position.z);
          duy.rotation.y = Math.atan2(dx, dz);
        }
        duyAnimation = playAnimation(duyModel.animations, duyAnimation, gap > 2.5 ? "walk" : "idle");
      } else {
        duyAnimation = playAnimation(duyModel.animations, duyAnimation, "idle");
      }
      linhAnimation = playAnimation(linhModel.animations, linhAnimation,
        linhMode === "survey" && followSurvey(linh, surveyPaths.linh, delta) ? "walk" : "idle");
      if (anMode === "survey") {
        anAnimation = playAnimation(anModel.animations, anAnimation,
          followSurvey(an, surveyPaths.an, delta) ? "walk" : "idle");
      } else if (anMode === "garden") {
        const next = anGardenPath[0];
        if (next) {
          const dx = next.x - an.position.x;
          const dz = next.z - an.position.z;
          const gap = Math.hypot(dx, dz);
          if (gap < 0.2) anGardenPath.shift();
          else {
            const step = Math.min(gap, delta * 2.2);
            const moved = resolveMove(an.position, {
              x: an.position.x + (dx / gap) * step,
              z: an.position.z + (dz / gap) * step,
            }, obstacles, insideIsland);
            an.position.x = moved.x;
            an.position.z = moved.z;
            an.position.y = terrainHeight(moved.x, moved.z);
            an.rotation.y = Math.atan2(dx, dz);
          }
        }
        anAnimation = playAnimation(anModel.animations, anAnimation, next ? "walk" : gardenPreparing && anGardenReachable ? "pick-up" : "idle");
      } else if (anMode === "escort") {
        const dx = player.position.x - an.position.x;
        const dz = player.position.z - an.position.z;
        const gap = Math.hypot(dx, dz);
        if (gap > 2.5) {
          const step = Math.min(gap - 2.5, delta * 7.5);
          an.position.x += (dx / gap) * step;
          an.position.z += (dz / gap) * step;
          an.position.y = terrainHeight(an.position.x, an.position.z);
          an.rotation.y = Math.atan2(dx, dz);
        }
        anAnimation = playAnimation(anModel.animations, anAnimation, gap > 2.5 ? "walk" : "idle");
      } else {
        anAnimation = playAnimation(anModel.animations, anAnimation, "idle");
      }
      const nextSurveyReady = linhMode === "survey" && anMode === "survey" &&
        Math.hypot(linh.position.x - player.position.x, linh.position.z - player.position.z) <= 4 &&
        Math.hypot(an.position.x - player.position.x, an.position.z - player.position.z) <= 4;
      if (nextSurveyReady !== surveyReady) {
        surveyReady = nextSurveyReady;
        callbacks.onSurveyReady?.(surveyReady);
      }
      if (maiMode === "escort") {
        const dx = player.position.x - mai.position.x;
        const dz = player.position.z - mai.position.z;
        const gap = Math.hypot(dx, dz);
        if (gap > 2.5) {
          const step = Math.min(gap - 2.5, delta * 7.5);
          mai.position.x += (dx / gap) * step;
          mai.position.z += (dz / gap) * step;
          mai.position.y = terrainHeight(mai.position.x, mai.position.z);
          mai.rotation.y = Math.atan2(dx, dz);
        }
        maiAnimation = playAnimation(maiModel.animations, maiAnimation, gap > 2.5 ? "walk" : "idle");
      } else {
        maiAnimation = playAnimation(maiModel.animations, maiAnimation, "idle");
      }

      stormMix += (stormTarget - stormMix) * Math.min(1, delta * 1.5);
      let mistTarget = 0;
      if (plateauMist) {
        let ridgeDistance = Infinity;
        for (const point of ridgePoints) {
          ridgeDistance = Math.min(ridgeDistance, Math.hypot(player.position.x - point.x, player.position.z - point.z));
        }
        mistTarget = Math.max(0, Math.min(1, (24 - ridgeDistance) / 12));
      }
      mistMix += (mistTarget - mistMix) * Math.min(1, delta * 1.5);
      Color4.LerpToRef(calmSky, stormSky, stormMix, scene.clearColor);
      scene.fogColor.set(
        scene.clearColor.r,
        scene.clearColor.g,
        scene.clearColor.b,
      );
      scene.fogDensity = 0.012 + stormMix * 0.018 + mistMix * 0.018;
      sun.intensity = 1.1 - stormMix * 0.6;
      updateOcean(performance.now() / 1000, camera.globalPosition);

      if (sailing) {
        Vector3.LerpToRef(sailingBoat.position, boatTarget, Math.min(1, delta * 6), sailingBoat.position);
        camera.target.copyFromFloats(sailingBoat.position.x, 1.5, sailingBoat.position.z);
      } else {
        camera.target.copyFromFloats(player.position.x, player.position.y + 1.1, player.position.z);
      }
      scene.render();
      updateWorldNames();
    });

    const resize = (): void => engine.resize();
    window.addEventListener("resize", resize);
    if (document.activeElement === document.body || document.activeElement === canvas) {
      canvas.focus({ preventScroll: true });
    }
    const readyAt = performance.now();

    let disposed = false;
    return {
      dispose: () => {
        if (disposed) return;
        disposed = true;
        window.removeEventListener("keydown", onKeyDown);
        window.removeEventListener("keyup", onKeyUp);
        window.removeEventListener("blur", clearKeys);
        canvas.removeEventListener("blur", clearKeys);
        window.removeEventListener("resize", resize);
        camera.detachControl();
        instrumentation.dispose();
        nameSlots.forEach((element) => element.remove());
        engine.stopRenderLoop();
        scene.dispose();
        engine.dispose();
      },
      setWorld: (world) => {
        lakeFish.forEach((fish) => fish.setEnabled(world.lakeFishAvailable));
        if (world.raftOnBoard !== raftOnBoard || world.q22Diving || world.incapacitated) {
          raftVelocity = { x: 0, z: 0 };
        }
        if (world.incapacitated && !incapacitated) {
          keys.clear();
          stopTravel("cancelled");
        }
        incapacitated = world.incapacitated;
        raftOnBoard = world.raftOnBoard;
        q22Diving = world.q22Diving;
        lagoonWalkRestricted = world.lagoonWalkRestricted;
        const nextSailing = world.voyage.phase === "outbound" || world.voyage.phase === "returning";
        const seaPoint = voyageWorldPosition(world.voyage);
        const nextBoatTarget = new Vector3(seaPoint.x, 0.1, seaPoint.z);
        if (!sailing && nextSailing) {
          sailingBoat.position.copyFrom(nextBoatTarget);
          keys.clear();
          stopTravel("cancelled");
        } else if (sailing && nextSailing) {
          const dx = nextBoatTarget.x - boatTarget.x;
          const dz = nextBoatTarget.z - boatTarget.z;
          if (dx || dz) sailingBoat.rotation.y = Math.atan2(dx, dz) - Math.PI / 2;
        } else if (!nextSailing) {
          const harbor = voyageWorldPosition(VOYAGE_HARBOR);
          sailingBoat.position.set(harbor.x, 0.1, harbor.z);
        }
        sailing = nextSailing;
        boatTarget = nextBoatTarget;
        player.setEnabled(!sailing);
        sailingBoat.setEnabled(sailing || world.structures.includes("cargo_boat"));
        seaLandmarks.forEach((mesh) => mesh.setEnabled(sailing || world.structures.includes("safe_harbor")));
        plateauMist = world.plateauMist;
        carriedCore.setEnabled(world.coreTransport === "carry");
        const nextCartActive = world.coreTransport === "cart";
        if (nextCartActive && !cartActive) {
          cartRevision = -1;
          cartTarget = null;
        }
        cartActive = nextCartActive;
        cart.setEnabled(cartActive);
        if (cartActive && world.coreCart) setCoreCart(world.coreCart.position, world.coreCart.revision);
        const nextDepleted = new Set(world.depletedNodes);
        for (const id of new Set([...depleted, ...nextDepleted])) {
          const instance = nodeInstances.get(id);
          if (!instance) continue;
          const isDepleted = nextDepleted.has(id);
          instance.setEnabled(!isDepleted);
          const node = RESOURCE_NODES.find((candidate) => candidate.id === id);
          if (node?.kind !== "tree") continue;
          let stump = stumps.get(id);
          if (!stump && isDepleted) {
            stump = prefabs.stump.createInstance(`stump-${id}`);
            stump.position.copyFrom(instance.position);
            stump.rotation.y = instance.rotation.y;
            stump.isPickable = false;
            stumps.set(id, stump);
          }
          stump?.setEnabled(isDepleted);
        }
        depleted.clear();
        nextDepleted.forEach((id) => depleted.add(id));
        mineOpen = world.mineOpen;
        rebuildObstacles(world.campRegion, world.structures, world.cliffFallRisk, world.lagoonWalkRestricted);

        showProp(
          "starter-cache",
          "rescueBackpack",
          starterCachePosition(world.landingRegion),
          0.7,
          !world.starterCacheOpened,
        );
        for (const [group, track] of (["a", "b"] as const).entries()) {
          const point = explorationTrackPosition(world.landingRegion, track);
          footprints[group].forEach((mesh, index) => {
            const x = point.x + (index % 2 === 0 ? -0.18 : 0.18);
            const z = point.z + (index - 1.5) * 0.4;
            mesh.position.set(x, terrainHeight(x, z) + 0.04, z);
            mesh.setEnabled(world.explorationTracksVisible);
          });
        }
        for (const [side, point] of Object.entries(LAKE_WATER_MARKS)) {
          showProp(`water-marker-${side}`, "ridgeMarker", point, 1.4, world.waterMarkersVisible);
        }
        for (const [mark, point] of Object.entries(CAVE_WATER_MARKS)) {
          showProp(`cave-water-marker-${mark}`, "ridgeMarker", point, 1.4, world.caveMarkersVisible);
        }
        const bear = world.caveBear;
        const bearVisible = bear.visible && bear.phase !== "defeated";
        bearWindingUp = bearVisible && bear.phase === "windup";
        caveBearFocus = bearVisible ? bear.position : null;
        showProp("cave-bear", "caveBear", bear.position, 2.4, bearVisible);
        const boar = world.boar;
        showProp("wild-boar", "caveBear", boar.position, 1.4, boar.visible && boar.phase !== "defeated");
        bearWarning.position.set(bear.position.x, terrainHeight(bear.position.x, bear.position.z) + 0.12, bear.position.z);
        bearWarningMaterial.diffuseColor = Color3.FromHexString(bear.phase === "windup" ? "#ff3434" : "#ffb14d");
        bearWarningMaterial.emissiveColor = Color3.FromHexString(bearWindingUp ? "#a80000" : "#b34516");
        if (!bearWindingUp) bearWarningMaterial.alpha = 1;
        bearWarning.setEnabled(bearVisible && (bear.phase === "warning" || bear.phase === "chase" || bear.phase === "windup"));
        const questNodes = new Set(world.questNodes);
        for (const [id, model, extent] of QUEST_PICKUPS) {
          const point = WORLD_POINTS[id as keyof typeof WORLD_POINTS];
          if (model === "scrap") showScrap(id, point, questNodes.has(id));
          else showProp(id, model, point, extent, questNodes.has(id));
        }
        showProp("q08-medical-cache", "firstAidKit", {
          x: LATER_QUEST_POINTS.duy_rescue.x + 1.4, z: LATER_QUEST_POINTS.duy_rescue.z,
        }, 0.55, questNodes.has("q08_medical_cache"));
        for (const [pointId, point] of Object.entries(LATER_QUEST_POINTS)) {
          const visible = Object.entries(LATER_QUEST_NODES).some(
            ([id, location]) => id !== "q08_medical_cache" && location === pointId && questNodes.has(id),
          );
          showProp(`quest-supplies-${pointId}`, "chest", point, 0.9, visible);
        }
        showProp(
          "linh-debris",
          "logLarge",
          WORLD_POINTS.linh_debris,
          3.2,
          world.linhDebris,
          0.6,
        );
        showProp("cliff-rock", "cliffRock", LATER_QUEST_POINTS.western_cliff, 2.4, world.cliffRock);
        showProp(
          "cliff-route",
          "trailSign",
          { x: LATER_QUEST_POINTS.western_cliff.x + 2, z: LATER_QUEST_POINTS.western_cliff.z },
          1.5,
          world.structures.includes("cliff_safety_rope"),
        );
        showProp("observation-station", "workbench", LATER_QUEST_POINTS.observation, 1.3, world.westernStation);
        showProp("ravine-bridge", "bridge", LATER_QUEST_POINTS.ravine, 6, world.structures.includes("ravine_bridge"));
        const rescueRaft = showProp("rescue-raft", "canoe", raftOnBoard ? position() : LATER_QUEST_POINTS.lagoon_board, 3.8, world.structures.includes("coastal_raft"));
        if (rescueRaft) rescueRaft.position.y = terrainHeight(LAGOON_CENTER.x, LAGOON_CENTER.z) + 0.43;
        showProp("flood-bridge", "bridge", LATER_QUEST_POINTS.flood, 6, world.structures.includes("flood_bridge"));
        showProp("flood-bridge-damage", "logLarge", { x: LATER_QUEST_POINTS.flood.x + 1, z: LATER_QUEST_POINTS.flood.z }, 2, world.bridgeNeedsRepair);
        showProp("waystation", "chest", { x: LATER_QUEST_POINTS.flood.x + 3, z: LATER_QUEST_POINTS.flood.z }, 1.4, world.structures.includes("waystation"));
        showProp("central-outpost", "workbench", LATER_QUEST_POINTS.center, 1.3, world.structures.includes("central_outpost"));
        for (const [index, wall] of MINE_COLLIDERS.entries()) {
          if (index % 2 === 0)
            showProp(wall.id, "cliffRock", wall, 2, world.mineOpen);
        }
        showProp("mine-support-a", "mineSupport", LATER_QUEST_POINTS.mine_support_a, 2.5, world.mineSupports[0]);
        showProp("mine-support-b", "mineSupport", LATER_QUEST_POINTS.mine_support_b, 2.5, world.mineSupports[1]);
        showProp("ridge-marker-a", "ridgeMarker", LATER_QUEST_POINTS.ridge_a, 1.8, world.ridgeMarkers[0]);
        showProp("ridge-marker-b", "ridgeMarker", LATER_QUEST_POINTS.ridge_b, 1.8, world.ridgeMarkers[1]);
        showProp("ridge-marker-c", "ridgeMarker", LATER_QUEST_POINTS.plateau, 1.8, world.ridgeMarkers[2]);
        showProp("plateau-sensor", "plateauSensor", {
          x: LATER_QUEST_POINTS.plateau.x + 1.4, z: LATER_QUEST_POINTS.plateau.z,
        }, 1.15, world.plateauMist);
        const outpostPole = { x: LATER_QUEST_POINTS.center.x + 2, z: LATER_QUEST_POINTS.center.z - 1 };
        const towerPole = { x: LATER_QUEST_POINTS.tower.x + 2, z: LATER_QUEST_POINTS.tower.z - 1 };
        showProp("power-pole-b", "powerPole", outpostPole, 3.8, world.powerPoles[1]);
        showProp("power-pole-c", "powerPole", towerPole, 3.8, world.powerPoles[2]);
        showProp("greenhouse", "leafShelter", GREENHOUSE_POINT, GREENHOUSE_EXTENT, world.structures.includes("greenhouse"));
        showCropSignal(3, GREENHOUSE_POINT, world.greenhouseReady && world.structures.includes("greenhouse"));
        showProp("shipyard", "workbench", { x: 67, z: 31 }, 1.3, world.structures.includes("shipyard"));
        showProp("safe-harbor", "bridge", { x: 73, z: 36.5 }, 12, world.structures.includes("safe_harbor"), -Math.PI / 2 + 0.45);
        showProp("patrol-boat", "canoe", { x: 72, z: 39 }, 3, world.structures.includes("patrol_boat"));

        const camp = world.campRegion;
        const at = (site: CampSite): Point =>
          camp ? campSitePosition(camp, site) : CAMP_ANCHORS.center;
        const gardenDestination = world.gardener?.plot === "native" && world.nativePlot
          ? NATIVE_PLOTS[world.nativePlot] : at("garden");
        if (world.nativePlot) {
          const point = NATIVE_PLOTS[world.nativePlot];
          showCropSignal(2, point, world.nativeGardenReady);
          showProp("native-garden-dirt", "dirt", point, 2.6, true);
          for (const [stage, model] of ["cropA", "cropB", "cropC", "cropD"].entries())
            showProp(`native-garden-crop-${stage}`, model as PropModel, point, 2.2, stage === world.nativeGardenStage);
        } else cropSignals[2].setEnabled(false);
        const board = at("planning_board");
        const campPole = { x: board.x + 2, z: board.z + 3 };
        showProp("power-pole-a", "powerPole", campPole, 3.8, camp !== null && world.powerPoles[0]);
        showPowerWire("camp-outpost-wire", campPole, outpostPole, camp !== null && world.powerPoles[0] && world.powerPoles[1]);
        showPowerWire("outpost-tower-wire", outpostPole, towerPole, world.powerPoles[1] && world.powerPoles[2]);
        showProp("workshop", "workbench", { x: board.x + 2, z: board.z - 1 }, 1.3, camp !== null && world.structures.includes("workshop"));
        showProp("generator", "barrel", { x: board.x + 1, z: board.z + 1 }, 1.4, camp !== null && world.structures.includes("generator"));
        showProp("furnace", "campfire", { x: board.x - 3, z: board.z + 1 }, 1.4, camp !== null && world.structures.includes("furnace"));
        showProp("data-reader", "workbench", { x: board.x - 3, z: board.z - 1 }, 1.3, camp !== null && world.structures.includes("data_reader"));
        const logger = showProp("data-reader-logger", "dataLogger", { x: board.x - 3, z: board.z - 1.5 }, 0.5, camp !== null && world.structures.includes("data_reader"));
        // Tabletop height of the workbench at extent 1.3.
        if (logger) logger.position.y = terrainHeight(board.x - 3, board.z - 1) + 0.945;
        showProp(
          "planning-board",
          "workbench",
          at("planning_board"),
          1.3,
          camp !== null,
          Math.PI / 2,
        );
        for (const structure of CAMP_STRUCTURES) {
          const node = showProp(
            structure.id,
            structure.model,
            at(structure.site),
            structure.extent,
            camp !== null && world.structures.includes(structure.id),
            structure.rotation,
          );
          const built = camp !== null && world.structures.includes(structure.id);
          const center = at(structure.site);
          const cos = Math.cos(structure.rotation);
          const sin = Math.sin(structure.rotation);
          structure.extras?.forEach((extra, index) => {
            showProp(
              `${structure.id}-extra-${index}`,
              extra.model,
              {
                x: center.x + extra.dx * cos + extra.dz * sin,
                z: center.z - extra.dx * sin + extra.dz * cos,
              },
              extra.extent,
              built,
              structure.rotation + (extra.rotation ?? 0),
            );
          });
          if (node) {
            const damaged = world.damaged.includes(structure.id);
            node.rotation.z = damaged ? 0.3 : 0;
            if (damaged) node.position.y -= 0.2;
          }
          showProp(
            "stream-handrail",
            "bridge",
            { x: -18.5, z: -10 },
            9,
            world.structures.includes("stream_handrail"),
            Math.PI / 2,
          );
          showProp(
            "trail-marker",
            "trailSign",
            { x: LATER_QUEST_POINTS.stream_near.x, z: LATER_QUEST_POINTS.stream_near.z + 3 },
            2,
            world.structures.includes("trail_marker"),
          );
          const gardenBuilt = camp !== null && world.structures.includes("garden_bed");
          const garden = at("garden");
          const gardenPlots = world.structures.includes("expanded_garden") ? 2 : 1;
          for (let index = 0; index < 2; index += 1) {
            const point = { x: garden.x + index * 2.8, z: garden.z };
            showCropSignal(index, point, gardenBuilt && index < gardenPlots && world.gardenReady);
            showProp(`garden-dirt-${index}`, "dirt", point, 2.6, gardenBuilt && index < gardenPlots);
            for (const [stage, model] of ["cropA", "cropB", "cropC", "cropD"].entries()) {
              showProp(
                `garden-crop-${index}-${stage}`,
                model as PropModel,
                point,
                2.2,
                gardenBuilt && index < gardenPlots && stage === world.gardenStage,
              );
            }
          }
        }

        const drillPoint = (person: keyof typeof DRILL_VILLAGERS): Point | undefined => {
          const role = world.drillAssignments[person];
          if (!camp || !role) return undefined;
          const site: CampSite = role === "shelter" ? "shelter" : role === "supplies" ? "storage" : world.structures.includes("medical_station") ? "medical_station" : "campfire";
          const anchor = at(site);
          const offset = Object.keys(DRILL_VILLAGERS).indexOf(person);
          return { x: anchor.x + 2.5 + offset * 0.8, z: anchor.z + 2.5 };
        };
        if (world.linh === "hidden") {
          linh.setEnabled(false);
        } else {
          if (world.linh !== "survey" || linhMode === "hidden") {
            const point = world.linh === "survey"
              ? { x: player.position.x - 2, z: player.position.z }
              : world.linh === "crash" || !camp
                ? WORLD_POINTS.linh_crash
                : drillPoint("linh") ?? campSitePosition(camp, "linh");
            linh.position.set(point.x, terrainHeight(point.x, point.z), point.z);
            linh.rotation.y = world.linh === "crash" ? Math.PI / 2 : Math.PI;
          }
          linh.setEnabled(true);
        }
        if (world.linh !== linhMode) surveyPaths.linh.remaining = 0;
        linhMode = world.linh;
        if (world.duy !== duyMode || world.duy === "camp") {
          if (world.duy === "rescue" || (world.duy === "escort" && duyMode !== "rescue")) {
            const point = LATER_QUEST_POINTS.duy_rescue;
            duy.position.set(point.x, terrainHeight(point.x, point.z), point.z);
          } else if (world.duy === "camp") {
            const point = drillPoint("duy") ?? at("duy");
            duy.position.set(point.x, terrainHeight(point.x, point.z), point.z);
          } else if (world.duy === "patrol" && duyMode === "hidden") {
            const point = at("duy");
            duy.position.set(point.x, terrainHeight(point.x, point.z), point.z);
          }
          duyMode = world.duy;
        }
        gardenPreparing = world.gardener?.status === "preparing";
        const destination = world.duy === "work" ? world.helper?.target
          : world.duy === "return" ? at("storage") : world.duy === "garden" ? gardenDestination : undefined;
        const workKey = destination ? `${world.duy}:${world.helper?.nodeId}:${destination.x}:${destination.z}:${obstacleKey}` : "";
        if (workKey !== duyWorkKey) {
          duyWorkKey = workKey;
          duyWorkTarget = destination ?? null;
          duyJob = world.helper?.job ?? null;
          const route = destination && navGrid ? findPath(navGrid, duy.position, destination) : null;
          duyWorkReachable = route !== null;
          duyWorkPath = route ?? [];
        }
        for (const [item, holder] of duyTools)
          holder.setEnabled(((world.duy === "work" || world.duy === "return") && world.helper?.tool === item) ||
            (world.duy === "garden" && item === "garden_hoe"));
        anHoe.setEnabled(world.an === "garden");
        duy.setEnabled(world.duy !== "hidden");
        if (world.an !== anMode || world.an === "camp") {
          if (world.an !== "hidden" && (world.an !== "escort" || anMode !== "lagoon") &&
              (world.an !== "survey" || anMode === "hidden")) {
            const point = world.an === "lagoon" || world.an === "escort"
              ? LATER_QUEST_POINTS.lagoon
              : world.an === "survey"
                ? { x: player.position.x + 2, z: player.position.z }
              : world.an === "safe"
                ? LATER_QUEST_POINTS.lagoon_safe
                : drillPoint("an") ?? { x: at("duy").x + 1, z: at("duy").z };
            an.position.set(point.x, world.an === "lagoon" || world.an === "escort"
              ? terrainHeight(LAGOON_CENTER.x, LAGOON_CENTER.z) + 0.43
              : terrainHeight(point.x, point.z), point.z);
            an.rotation.y = Math.PI;
          }
          if (world.an === "escort" && Math.hypot(an.position.x - player.position.x, an.position.z - player.position.z) < 1.5) {
            an.position.x = player.position.x + 2;
            an.position.z = player.position.z;
            an.position.y = terrainHeight(an.position.x, an.position.z);
          }
          surveyPaths.an.remaining = 0;
          anMode = world.an;
        }
        const nextAnKey = world.an === "garden" ? `garden:${gardenDestination.x}:${gardenDestination.z}:${obstacleKey}` : "";
        if (nextAnKey !== anGardenKey) {
          anGardenKey = nextAnKey;
          const route = nextAnKey && navGrid ? findPath(navGrid, an.position, gardenDestination) : null;
          anGardenReachable = route !== null;
          anGardenPath = route ?? [];
        }
        an.setEnabled(world.an !== "hidden");
        if (world.mai !== maiMode || world.mai === "camp") {
          if (world.mai === "shelter" || (world.mai === "escort" && maiMode !== "shelter")) {
            const point = LATER_QUEST_POINTS.old_shelter;
            mai.position.set(point.x, terrainHeight(point.x, point.z), point.z);
          } else if (world.mai === "camp") {
            const point = drillPoint("mai") ?? { x: at("duy").x - 1, z: at("duy").z };
            mai.position.set(point.x, terrainHeight(point.x, point.z), point.z);
          }
          maiMode = world.mai;
        }
        mai.setEnabled(world.mai !== "hidden");
        if (world.van) {
          const point = LATER_QUEST_POINTS.harbor;
          van.position.set(point.x, terrainHeight(point.x, point.z), point.z);
          van.rotation.y = Math.PI;
        }
        van.setEnabled(world.van);
        for (const [item, holder] of heldTools) {
          holder.setEnabled(world.handItem === item);
        }
        stormTarget = world.stormWarning ? 1 : 0;
      },
      setMarkers: (markers) => {
        const wanted = new Set(markers.map((marker) => marker.id));
        for (const [id, meshes] of markerMeshes) {
          if (wanted.has(id)) continue;
          meshes.ring.dispose();
          meshes.icon.dispose();
          markerMeshes.delete(id);
        }
        for (const marker of markers) {
          const existing = markerMeshes.get(marker.id);
          const ground = terrainHeight(marker.x, marker.z);
          if (existing) {
            existing.ring.position.set(marker.x, ground + 0.15, marker.z);
            existing.icon.position.set(marker.x, ground + 3.4, marker.z);
            existing.ring.material = markerMaterials[marker.tone];
            existing.icon.material = markerIconMaterials[marker.tone];
            continue;
          }
          const ring = MeshBuilder.CreateTorus(
            `marker-ring-${marker.id}`,
            { diameter: 2.4, thickness: 0.12, tessellation: 32 },
            scene,
          );
          ring.position.set(marker.x, ground + 0.15, marker.z);
          ring.material = markerMaterials[marker.tone];
          ring.isPickable = false;
          const icon = MeshBuilder.CreatePlane(`marker-icon-${marker.id}`, { size: 1.4 }, scene);
          icon.position.set(marker.x, ground + 3.4, marker.z);
          icon.billboardMode = Mesh.BILLBOARDMODE_ALL;
          icon.material = markerIconMaterials[marker.tone];
          icon.isPickable = false;
          icon.renderingGroupId = 2;
          const nearby = markerIsNearby(marker, player.position);
          ring.setEnabled(nearby);
          icon.setEnabled(nearby);
          markerMeshes.set(marker.id, { ring, icon });
        }
      },
      setNamesVisible: (visible) => {
        namesVisible = visible;
        if (!visible) nameSlots.forEach((element) => { element.hidden = true; });
      },
      setPosition: (position) => {
        raftVelocity = { x: 0, z: 0 };
        player.position.set(
          position.x,
          terrainHeight(position.x, position.z),
          position.z,
        );
        lastReported = { ...position };
      },
      setCoreCart,
      setStamina: (stamina, exhausted = false) => {
        if (exhausted || stamina < 5) canSprint = false;
        else if (stamina >= 15) canSprint = true;
      },
      getPosition: () => ({ x: player.position.x, z: player.position.z }),
      isSurveyReady: () => surveyReady,
      setActivity: (next) => {
        activity = next;
      },
      setGuide: (target) => {
        const changed =
          !target ||
          !guide ||
          Math.hypot(target.x - guide.x, target.z - guide.z) > 0.01 ||
          Math.abs(target.stop - guide.stop) > 0.01;
        guide = target;
        if (!target) {
          guidePath = [];
          stopTravel("cancelled");
        } else if (changed) {
          refreshPath(true);
        }
        reportedGuide = "";
        reportGuide();
      },
      setTrailVisible: (visible) => {
        trailVisible = visible;
      },
      setTravel: (active) => {
        if (!active) {
          stopTravel("cancelled");
          return true;
        }
        if (!guide || incapacitated) return false;
        refreshPath(true);
        if (guidePath.length === 0) return false;
        raftVelocity = { x: 0, z: 0 };
        traveling = true;
        travelProgressAt = performance.now();
        travelProgressFrom = position();
        reportedGuide = "";
        reportGuide();
        return true;
      },
      getPerfStats: () => {
        const memory = (
          performance as Performance & {
            memory?: { usedJSHeapSize: number };
          }
        ).memory;
        return {
          fps: engine.getFps(),
          frameTimeP95Ms: percentile(frameTimes, 0.95),
          drawCalls: instrumentation.drawCallsCounter.current,
          activeTriangles: Math.round(scene.getActiveIndices() / 3),
          activeMeshes: scene.getActiveMeshes().length,
          jsHeapMB: memory ? memory.usedJSHeapSize / 1_048_576 : null,
          coldLoadMs: readyAt,
          sceneSetupMs: readyAt - setupStartedAt,
        };
      },
    };
  } catch (error) {
    nameSlots.forEach((element) => element.remove());
    scene.dispose();
    engine.dispose();
    throw error;
  }
}
