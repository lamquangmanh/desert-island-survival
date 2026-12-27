import i18n from "../../i18n";
import { API_BASE_PATH } from "./base-path";
import { VOYAGE_HEIGHT, VOYAGE_WIDTH } from "../game-data/voyage";
import { CAVE_BEAR_HOME } from "../game-data/world-layout";
import {
  ERROR_CODES,
  type ErrorCode,
  type ErrorParams,
} from "../game-data/error-codes";

export type CharacterGender = "female" | "male";
export type LandingRegion = "north" | "south" | "east" | "west" | "center";

export interface Account {
  id: string;
  username: string;
  characterName: string;
}

export interface QuestProgress {
  status: "AVAILABLE" | "ACTIVE" | "COMPLETED";
  objectiveStep: number;
  data: Record<string, unknown>;
}

export interface IslandState {
  schemaVersion: 1;
  profile: {
    gender: CharacterGender;
    landingRegion: LandingRegion;
  } | null;
  position: { x: number; z: number } | null;
  islandLevel: number;
  vitals: { health: number; stamina: number; staminaRevision: number };
  wildlife: {
    boar: { position: { x: number; z: number }; health: number; phase: "patrol" | "warning" | "chase" | "windup" | "return" | "defeated" };
    cave_bear: { position: { x: number; z: number }; health: number; phase: "patrol" | "warning" | "chase" | "windup" | "return" | "defeated" };
  };
  wildlifeClock: { attackCooldown: number; revision: number };
  incapacitation: {
    recoverAt: number | null;
    bag: { position: { x: number; z: number }; items: Record<string, number>; returnAt: number } | null;
    lostAndFound: Record<string, number>;
  };
  inventory: Record<string, number>;
  waystationStorage: Record<string, number>;
  cargoStorage: Record<string, number>;
  questItems: Record<string, number>;
  greenhouse: { planted: boolean; watered: boolean; growthSeconds: number };
  power: {
    generatorOn: boolean; campSwitch: boolean; outpostSwitch: boolean; fault: boolean;
    tower: "idle" | "testing" | "tripped" | "monitoring"; readings: number[];
  };
  voyage: { phase: "idle" | "outbound" | "returning" | "completed"; x: number; y: number };
  structures: string[];
  flags: Record<string, unknown>;
  quests: Record<string, QuestProgress>;
  projectEscrow: Record<string, Record<string, number>>;
  equipment: Record<string, string | null>;
  nodes: Record<string, { used: number; respawnAt: number | null }>;
  farm: { planted: boolean; watered: boolean; growthSeconds: number };
  nativeFarm: { planted: boolean; watered: boolean; growthSeconds: number };
  villager: {
    assignment: "farm" | "gather" | "patrol" | null;
    pending: "farm" | "gather" | "patrol" | null;
    changeAt: number | null;
    workSeconds: number;
    stored: { farm: number; gather: number };
  };
  helper: {
    job: "wood" | "stone" | "fiber";
    tool: "stone_axe" | "stone_pickaxe";
    nodeId: string;
    progressSeconds: number;
    status: "working" | "finished" | "blocked";
    paused?: boolean;
    blockedReason?: "drill" | "patrol" | "node_regrowing" | "weather" | "danger" | "inventory_full" | "missing_input" | "safe_region";
  } | null;
  gardener: {
    person: "duy" | "an";
    plot: "camp" | "native";
    travelSeconds: number;
    preparationSeconds: number;
    status: "traveling" | "preparing" | "growing" | "blocked" | "finished";
    paused?: boolean;
    blockedReason?: "drill" | "patrol" | "rescue";
  } | null;
  clock: { activeSeconds: number };
  storm: {
    warningStartedAt: number | null;
    reinforced: string[];
    damaged: string[];
    started: boolean;
    activeSeconds: number;
    lastHeartbeatAt: number | null;
  };
}

export interface GameSnapshot {
  stateVersion: number;
  islandLevel: number;
  state: IslandState;
}

export function mergeGameSnapshot(current: GameSnapshot | null, next: GameSnapshot): GameSnapshot {
  if (!current) return next;
  if (current.stateVersion > next.stateVersion) return current;
  if (current.stateVersion === next.stateVersion &&
      current.state.wildlifeClock.revision > next.state.wildlifeClock.revision) {
    return {
      ...next,
      state: { ...next.state, wildlife: current.state.wildlife, wildlifeClock: current.state.wildlifeClock },
    };
  }
  return next;
}

/** An error reported by the server (REST or Socket.IO) with a stable code. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: ErrorCode | null;
  readonly params: ErrorParams;

  constructor(
    message: string,
    status: number,
    code: ErrorCode | null = null,
    params: ErrorParams = {},
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.params = params;
  }
}

export function readErrorCode(value: unknown): ErrorCode | null {
  return typeof value === "string" && (ERROR_CODES as readonly string[]).includes(value)
    ? (value as ErrorCode)
    : null;
}

export async function apiRequest<T>(
  path: string,
  parse: (value: unknown) => T,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(`${API_BASE_PATH}${path}`, {
    ...options,
    headers,
    credentials: "include",
  });
  const payload: unknown = await response.json().catch(() => undefined);
  if (!response.ok) {
    throw new ApiError(
      readErrorMessage(payload, response.status),
      response.status,
      isRecord(payload) ? readErrorCode(payload.code) : null,
      isRecord(payload) && isRecord(payload.params)
        ? (payload.params as ErrorParams)
        : {},
    );
  }
  return parse(payload);
}

export function parseAccountResponse(value: unknown): { account: Account } {
  if (!isRecord(value) || !isRecord(value.account)) {
    throw new Error(i18n.t("errors.invalidAccount"));
  }
  const { id, username, characterName } = value.account;
  if (
    typeof id !== "string" ||
    typeof username !== "string" ||
    typeof characterName !== "string"
  ) {
    throw new Error(i18n.t("errors.invalidAccount"));
  }
  return { account: { id, username, characterName } };
}

export function parseGameSnapshot(value: unknown): GameSnapshot {
  if (!isRecord(value) || !isRecord(value.state)) {
    throw new Error(i18n.t("errors.invalidSnapshot"));
  }
  const stateVersion = numberValue(value.stateVersion);
  const islandLevel = numberValue(value.islandLevel);
  const state = parseIslandState(value.state);
  if (stateVersion === undefined || islandLevel === undefined || !state) {
    throw new Error(i18n.t("errors.invalidSnapshot"));
  }
  return { stateVersion, islandLevel, state };
}

export function isFlagSet(state: IslandState, key: string): boolean {
  return state.flags[key] === true;
}

export function asRecord(value: unknown): Record<string, unknown> | undefined {
  return isRecord(value) ? value : undefined;
}

function parseIslandState(
  value: Record<string, unknown>,
): IslandState | undefined {
  const profile = parseProfile(value.profile);
  if (value.profile !== null && !profile) return undefined;
  const position = parsePosition(value.position);
  if (position === undefined) return undefined;
  const islandLevel = numberValue(value.islandLevel);
  const vitals = parseVitals(value.vitals);
  const wildlife = parseWildlife(value.wildlife);
  const wildlifeClock = parseWildlifeClock(value.wildlifeClock);
  const incapacitation = parseIncapacitation(value.incapacitation);
  const inventory = numberRecord(value.inventory);
  const waystationStorage = value.waystationStorage === undefined
    ? {}
    : numberRecord(value.waystationStorage);
  const cargoStorage = value.cargoStorage === undefined ? {} : numberRecord(value.cargoStorage);
  const questItems = value.questItems === undefined ? {} : numberRecord(value.questItems);
  const voyage = parseVoyage(value.voyage);
  const greenhouse = parseFarm(value.greenhouse);
  const power = parsePower(value.power);
  const structures = stringArray(value.structures);
  const flags = asRecord(value.flags);
  const quests = parseQuests(value.quests);
  const projectEscrow = parseProjectEscrow(value.projectEscrow);
  const storm = parseStorm(value.storm);
  const equipment = parseEquipment(value.equipment);
  const nodes = parseNodes(value.nodes);
  const farm = parseFarm(value.farm);
  const nativeFarm = parseFarm(value.nativeFarm);
  const villager = parseVillager(value.villager);
  const helper = parseHelper(value.helper);
  const gardener = parseGardener(value.gardener);
  const activeSeconds = numberValue(asRecord(value.clock)?.activeSeconds) ?? 0;
  if (
    !equipment ||
    !nodes ||
    !farm ||
    !nativeFarm ||
    !vitals ||
    !wildlife ||
    !wildlifeClock ||
    !incapacitation ||
    !villager ||
    helper === undefined ||
    gardener === undefined ||
    value.schemaVersion !== 1 ||
    islandLevel === undefined ||
    !inventory ||
    !waystationStorage ||
    !cargoStorage ||
    !questItems ||
    !voyage ||
    !greenhouse ||
    !power ||
    !structures ||
    !flags ||
    !quests ||
    !projectEscrow ||
    !storm
  ) {
    return undefined;
  }
  return {
    schemaVersion: 1,
    profile: profile ?? null,
    position,
    islandLevel,
    vitals,
    wildlife,
    wildlifeClock,
    incapacitation,
    inventory,
    waystationStorage,
    cargoStorage,
    questItems,
    voyage,
    greenhouse,
    power,
    structures,
    flags,
    quests,
    projectEscrow,
    equipment,
    nodes,
    farm,
    nativeFarm,
    villager,
    helper,
    gardener,
    clock: { activeSeconds },
    storm,
  };
}

function parseWildlife(value: unknown): IslandState["wildlife"] | undefined {
  if (value === undefined) return {
    boar: { position: { x: -99, z: 20 }, health: 60, phase: "patrol" },
    cave_bear: { position: { ...CAVE_BEAR_HOME }, health: 90, phase: "patrol" },
  };
  if (!isRecord(value) || !isRecord(value.cave_bear)) return undefined;
  const bear = value.cave_bear;
  const position = parsePosition(bear.position);
  const health = numberValue(bear.health);
  const phase = bear.phase;
  if (!position || health === undefined || health < 0 || health > 90 ||
      (phase !== "patrol" && phase !== "warning" && phase !== "chase" && phase !== "windup" && phase !== "return" && phase !== "defeated")) return undefined;
  const boar = isRecord(value.boar) ? value.boar : {
    position: { x: -99, z: 20 }, health: 60, phase: "patrol",
  };
  const boarPosition = parsePosition(boar.position);
  const boarHealth = numberValue(boar.health);
  const boarPhase = boar.phase;
  if (!boarPosition || boarHealth === undefined || boarHealth < 0 || boarHealth > 60 ||
      (boarPhase !== "patrol" && boarPhase !== "warning" && boarPhase !== "chase" && boarPhase !== "windup" && boarPhase !== "return" && boarPhase !== "defeated")) return undefined;
  return {
    boar: { position: boarPosition, health: boarHealth, phase: boarPhase },
    cave_bear: { position, health, phase },
  };
}

function parseWildlifeClock(value: unknown): IslandState["wildlifeClock"] | undefined {
  if (value === undefined) return { attackCooldown: 0, revision: 0 };
  if (!isRecord(value)) return undefined;
  const attackCooldown = numberValue(value.attackCooldown);
  const revision = value.revision === undefined ? 0 : numberValue(value.revision);
  return attackCooldown === undefined || attackCooldown < 0 || revision === undefined ||
    !Number.isSafeInteger(revision) || revision < 0 ? undefined : { attackCooldown, revision };
}

function parseIncapacitation(value: unknown): IslandState["incapacitation"] | undefined {
  if (value === undefined) return { recoverAt: null, bag: null, lostAndFound: {} };
  if (!isRecord(value)) return undefined;
  const recoverAt = value.recoverAt === null ? null : numberValue(value.recoverAt);
  const lostAndFound = numberRecord(value.lostAndFound);
  if (recoverAt === undefined || (recoverAt !== null && recoverAt < 0) || !lostAndFound ||
      Object.values(lostAndFound).some((amount) => !Number.isSafeInteger(amount) || amount < 0)) return undefined;
  if (value.bag === null) return { recoverAt, bag: null, lostAndFound };
  if (!isRecord(value.bag)) return undefined;
  const position = parsePosition(value.bag.position);
  const items = numberRecord(value.bag.items);
  const returnAt = numberValue(value.bag.returnAt);
  if (!position || !items || returnAt === undefined || returnAt < 0 ||
      Object.values(items).some((amount) => !Number.isSafeInteger(amount) || amount < 0)) return undefined;
  return { recoverAt, bag: { position, items, returnAt }, lostAndFound };
}

function parseVitals(value: unknown): IslandState["vitals"] | undefined {
  if (value === undefined) return { health: 100, stamina: 100, staminaRevision: 0 };
  if (!isRecord(value)) return undefined;
  const health = numberValue(value.health);
  const stamina = numberValue(value.stamina);
  const staminaRevision = value.staminaRevision === undefined ? 0 : numberValue(value.staminaRevision);
  if (health === undefined || stamina === undefined ||
      staminaRevision === undefined || !Number.isSafeInteger(staminaRevision) || staminaRevision < 0 ||
      health < 0 || health > 100 || stamina < 0 || stamina > 100) return undefined;
  return { health, stamina, staminaRevision };
}

function parseGardener(value: unknown): IslandState["gardener"] | undefined {
  if (value === undefined || value === null) return null;
  if (!isRecord(value) || (value.person !== "duy" && value.person !== "an") ||
    (value.status !== "traveling" && value.status !== "preparing" && value.status !== "growing" && value.status !== "blocked" && value.status !== "finished"))
    return undefined;
  const preparationSeconds = numberValue(value.preparationSeconds);
  const plot = value.plot === undefined ? "camp" : value.plot;
  if (plot !== "camp" && plot !== "native") return undefined;
  const travelSeconds = value.travelSeconds === undefined ? 0 : numberValue(value.travelSeconds);
  if (travelSeconds === undefined || travelSeconds < 0) return undefined;
  if (preparationSeconds === undefined || preparationSeconds < 0 || preparationSeconds > 20) return undefined;
  const reason = value.blockedReason;
  if (reason !== undefined && reason !== "drill" && reason !== "patrol" && reason !== "rescue") return undefined;
  if (value.paused !== undefined && typeof value.paused !== "boolean") return undefined;
  return { person: value.person, plot, travelSeconds, preparationSeconds, status: value.status, ...(reason ? { blockedReason: reason } : {}), ...(value.paused !== undefined ? { paused: value.paused } : {}) };
}

function parseHelper(value: unknown): IslandState["helper"] | undefined {
  if (value === undefined || value === null) return null;
  if (!isRecord(value) ||
      (value.job !== "wood" && value.job !== "stone" && value.job !== "fiber") ||
      (value.tool !== "stone_axe" && value.tool !== "stone_pickaxe") ||
      (value.job === "wood" && value.tool !== "stone_axe") ||
      (value.job === "stone" && value.tool !== "stone_pickaxe") ||
      (value.job === "fiber" && value.tool !== "stone_axe") ||
      typeof value.nodeId !== "string" ||
      (value.status !== "working" && value.status !== "finished" && value.status !== "blocked")) return undefined;
  const progressSeconds = numberValue(value.progressSeconds);
  if (progressSeconds === undefined || progressSeconds < 0) return undefined;
  const reason = value.blockedReason;
  const helperReasons = ["drill", "patrol", "node_regrowing", "weather", "danger", "inventory_full", "missing_input", "safe_region"] as const;
  if (reason !== undefined && !helperReasons.includes(reason as (typeof helperReasons)[number])) return undefined;
  if (value.paused !== undefined && typeof value.paused !== "boolean") return undefined;
  return { job: value.job, tool: value.tool, nodeId: value.nodeId, status: value.status, progressSeconds, ...(reason ? { blockedReason: reason as (typeof helperReasons)[number] } : {}), ...(value.paused !== undefined ? { paused: value.paused } : {}) };
}

function parsePower(value: unknown): IslandState["power"] | undefined {
  if (value === undefined) return { generatorOn: false, campSwitch: false, outpostSwitch: false, fault: false, tower: "idle", readings: [] };
  if (!isRecord(value) || typeof value.generatorOn !== "boolean" ||
      typeof value.campSwitch !== "boolean" || typeof value.outpostSwitch !== "boolean" ||
      typeof value.fault !== "boolean" ||
      (value.tower !== "idle" && value.tower !== "testing" && value.tower !== "tripped" && value.tower !== "monitoring") ||
      !Array.isArray(value.readings) || !value.readings.every((reading: unknown) => typeof reading === "number" && Number.isFinite(reading))) return undefined;
  return {
    generatorOn: value.generatorOn, campSwitch: value.campSwitch,
    outpostSwitch: value.outpostSwitch, fault: value.fault,
    tower: value.tower, readings: value.readings,
  };
}

function parseVoyage(value: unknown): IslandState["voyage"] | undefined {
  if (value === undefined) return { phase: "idle", x: 0, y: 2 };
  if (!isRecord(value) ||
      !["idle", "outbound", "returning", "completed"].includes(String(value.phase)) ||
      typeof value.x !== "number" || typeof value.y !== "number" ||
      !Number.isFinite(value.x) || !Number.isFinite(value.y) ||
      value.x < 0 || value.x > VOYAGE_WIDTH - 1 || value.y < 0 || value.y > VOYAGE_HEIGHT - 1) return undefined;
  const phase = value.phase;
  if (phase !== "idle" && phase !== "outbound" && phase !== "returning" && phase !== "completed") return undefined;
  return { phase, x: value.x, y: value.y };
}

function parseFarm(value: unknown): IslandState["farm"] | undefined {
  if (value === undefined) return { planted: false, watered: false, growthSeconds: 0 };
  if (!isRecord(value) || typeof value.planted !== "boolean" || typeof value.watered !== "boolean") return undefined;
  const growthSeconds = numberValue(value.growthSeconds);
  return growthSeconds === undefined ? undefined : {
    planted: value.planted,
    watered: value.watered,
    growthSeconds,
  };
}

function parseVillager(value: unknown): IslandState["villager"] | undefined {
  if (value === undefined) return {
    assignment: null, pending: null, changeAt: null, workSeconds: 0,
    stored: { farm: 0, gather: 0 },
  };
  if (!isRecord(value) || !isRecord(value.stored)) return undefined;
  const job = (v: unknown): v is "farm" | "gather" | "patrol" | null =>
    v === null || v === "farm" || v === "gather" || v === "patrol";
  const changeAt = value.changeAt === null ? null : numberValue(value.changeAt);
  const workSeconds = numberValue(value.workSeconds);
  const farm = numberValue(value.stored.farm);
  const gather = numberValue(value.stored.gather);
  if (!job(value.assignment) || !job(value.pending) || changeAt === undefined ||
      workSeconds === undefined || farm === undefined || gather === undefined) return undefined;
  return {
    assignment: value.assignment, pending: value.pending, changeAt, workSeconds,
    stored: { farm, gather },
  };
}

function parseEquipment(
  value: unknown,
): IslandState["equipment"] | undefined {
  if (value === undefined) return {};
  if (!isRecord(value)) return undefined;
  const equipment: IslandState["equipment"] = {};
  for (const [slot, item] of Object.entries(value)) {
    if (item !== null && typeof item !== "string") return undefined;
    equipment[slot] = item;
  }
  return equipment;
}

function parseNodes(value: unknown): IslandState["nodes"] | undefined {
  if (value === undefined) return {};
  if (!isRecord(value)) return undefined;
  const nodes: IslandState["nodes"] = {};
  for (const [id, entry] of Object.entries(value)) {
    const record = asRecord(entry);
    const used = numberValue(record?.used);
    const respawnAt =
      record?.respawnAt === null ? null : numberValue(record?.respawnAt);
    if (used === undefined || respawnAt === undefined) return undefined;
    nodes[id] = { used, respawnAt };
  }
  return nodes;
}

function parseProfile(value: unknown): IslandState["profile"] | undefined {
  if (value === null) return null;
  if (!isRecord(value)) return undefined;
  const { gender, landingRegion } = value;
  if (
    (gender !== "female" && gender !== "male") ||
    (landingRegion !== "north" &&
      landingRegion !== "south" &&
      landingRegion !== "east" &&
      landingRegion !== "west" &&
      landingRegion !== "center")
  ) {
    return undefined;
  }
  return { gender, landingRegion };
}

function parsePosition(
  value: unknown,
): IslandState["position"] | undefined {
  if (value === undefined || value === null) return null;
  if (!isRecord(value)) return undefined;
  const x = numberValue(value.x);
  const z = numberValue(value.z);
  return x === undefined || z === undefined ? undefined : { x, z };
}

function parseQuests(
  value: unknown,
): Record<string, QuestProgress> | undefined {
  if (!isRecord(value)) return undefined;
  const quests: Record<string, QuestProgress> = {};
  for (const [id, rawQuest] of Object.entries(value)) {
    if (!isRecord(rawQuest) || !isRecord(rawQuest.data)) return undefined;
    const { status, objectiveStep } = rawQuest;
    const parsedObjectiveStep = numberValue(objectiveStep);
    if (
      (status !== "AVAILABLE" &&
        status !== "ACTIVE" &&
        status !== "COMPLETED") ||
      parsedObjectiveStep === undefined
    ) {
      return undefined;
    }
    quests[id] = {
      status,
      objectiveStep: parsedObjectiveStep,
      data: rawQuest.data,
    };
  }
  return quests;
}

function parseProjectEscrow(
  value: unknown,
): Record<string, Record<string, number>> | undefined {
  if (!isRecord(value)) return undefined;
  const escrow: Record<string, Record<string, number>> = {};
  for (const [project, materials] of Object.entries(value)) {
    const parsedMaterials = numberRecord(materials);
    if (!parsedMaterials) return undefined;
    escrow[project] = parsedMaterials;
  }
  return escrow;
}

function parseStorm(value: unknown): IslandState["storm"] | undefined {
  if (!isRecord(value)) return undefined;
  const {
    warningStartedAt,
    reinforced,
    damaged,
    started,
    activeSeconds,
    lastHeartbeatAt,
  } = value;
  const parsedWarningStartedAt =
    warningStartedAt === null ? null : numberValue(warningStartedAt);
  const parsedReinforced = stringArray(reinforced);
  const parsedDamaged = stringArray(damaged);
  const parsedActiveSeconds = numberValue(activeSeconds);
  const parsedLastHeartbeatAt =
    lastHeartbeatAt === null ? null : numberValue(lastHeartbeatAt);
  if (
    parsedWarningStartedAt === undefined ||
    !parsedReinforced ||
    !parsedDamaged ||
    typeof started !== "boolean" ||
    parsedActiveSeconds === undefined ||
    parsedLastHeartbeatAt === undefined
  ) {
    return undefined;
  }
  return {
    warningStartedAt: parsedWarningStartedAt,
    reinforced: parsedReinforced,
    damaged: parsedDamaged,
    started,
    activeSeconds: parsedActiveSeconds,
    lastHeartbeatAt: parsedLastHeartbeatAt,
  };
}

function numberRecord(value: unknown): Record<string, number> | undefined {
  if (!isRecord(value)) return undefined;
  const result: Record<string, number> = {};
  for (const [key, item] of Object.entries(value)) {
    const parsed = numberValue(item);
    if (parsed === undefined) return undefined;
    result[key] = parsed;
  }
  return result;
}

function stringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const strings = value.filter(
    (item): item is string => typeof item === "string",
  );
  return strings.length === value.length ? strings : undefined;
}

function numberValue(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readErrorMessage(value: unknown, status: number): string {
  if (isRecord(value) && typeof value.message === "string")
    return value.message;
  if (
    isRecord(value) &&
    Array.isArray(value.message) &&
    value.message.every((item) => typeof item === "string")
  ) {
    return value.message.join(" ");
  }
  return i18n.t("errors.requestFailed", { status });
}
