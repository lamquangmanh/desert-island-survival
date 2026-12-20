import { STARTING_EQUIPMENT, type EquipmentSlot } from './items';
import {
  createWildlifePopulation,
  type WildlifePopulation,
} from './defensive-wildlife';
import {
  createIncapacitationState,
  type IncapacitationState,
} from './incapacitation';
import {
  GREENHOUSE_GROWTH_SECONDS,
  PROTECTED_RECORDS,
  Q13_JOURNAL,
  TOWER_TEST_READINGS,
} from './chapter-quests';

export type CharacterGender = 'female' | 'male';
export type LandingRegion = 'north' | 'south' | 'east' | 'west' | 'center';

export type QuestStatus = 'AVAILABLE' | 'ACTIVE' | 'COMPLETED';

export interface QuestProgress {
  status: QuestStatus;
  objectiveStep: number;
  data: Record<string, boolean | boolean[] | number | string | string[]>;
}

export interface CharacterProfile {
  gender: CharacterGender;
  landingRegion: LandingRegion;
}

export interface IslandState {
  schemaVersion: 1;
  profile: CharacterProfile | null;
  /** Last authoritative player position; absent in snapshots saved before spatial validation. */
  position?: { x: number; z: number } | null;
  islandLevel: number;
  vitals: { health: number; stamina: number; staminaRevision: number };
  wildlife: WildlifePopulation;
  wildlifeClock: {
    lastTickAt: number | null;
    attackCooldown: number;
    revision: number;
  };
  incapacitation: IncapacitationState;
  inventory: Record<string, number>;
  waystationStorage: Record<string, number>;
  cargoStorage: Record<string, number>;
  harborCoins: number;
  questItems: Record<string, number>;
  greenhouse: { planted: boolean; watered: boolean; growthSeconds: number };
  power: {
    generatorOn: boolean;
    campSwitch: boolean;
    outpostSwitch: boolean;
    fault: boolean;
    tower: 'idle' | 'testing' | 'tripped' | 'monitoring';
    readings: number[];
  };
  voyage: {
    phase: 'idle' | 'outbound' | 'returning' | 'completed';
    x: number;
    y: number;
  };
  structures: string[];
  flags: Record<string, boolean | number | string | string[]>;
  quests: Record<string, QuestProgress>;
  projectEscrow: Record<string, Record<string, number>>;
  /** Worn and held items; equipped items are not counted in `inventory`. */
  equipment: Record<EquipmentSlot, string | null>;
  /** Harvest state for generated resource nodes that have been used. */
  nodes: Record<string, { used: number; respawnAt: number | null }>;
  farm: { planted: boolean; watered: boolean; growthSeconds: number };
  nativeFarm: { planted: boolean; watered: boolean; growthSeconds: number };
  villager: {
    assignment: 'farm' | 'gather' | 'patrol' | null;
    pending: 'farm' | 'gather' | 'patrol' | null;
    changeAt: number | null;
    workSeconds: number;
    stored: { farm: number; gather: number };
  };
  helper: {
    job: 'wood' | 'stone' | 'fiber';
    tool: 'stone_axe' | 'stone_pickaxe';
    nodeId: string;
    progressSeconds: number;
    status: 'working' | 'finished' | 'blocked';
    paused?: boolean;
    resumedAt?: number;
    blockedReason?:
      | 'drill'
      | 'patrol'
      | 'node_regrowing'
      | 'weather'
      | 'danger'
      | 'inventory_full'
      | 'missing_input'
      | 'safe_region';
  } | null;
  gardener: {
    person: 'duy' | 'an';
    plot: 'camp' | 'native';
    travelSeconds: number;
    preparationSeconds: number;
    status: 'traveling' | 'preparing' | 'growing' | 'blocked' | 'finished';
    paused?: boolean;
    resumedAt?: number;
    blockedReason?: 'drill' | 'patrol' | 'rescue';
  } | null;
  clock: {
    /** Accumulated active play time used for node regrowth. */
    activeSeconds: number;
    lastHeartbeatAt: number | null;
    lastGatherAt: number | null;
  };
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

export function createInitialIslandState(): IslandState {
  return {
    schemaVersion: 1,
    profile: null,
    position: null,
    islandLevel: 1,
    vitals: { health: 100, stamina: 100, staminaRevision: 0 },
    wildlife: createWildlifePopulation(),
    wildlifeClock: { lastTickAt: null, attackCooldown: 0, revision: 0 },
    incapacitation: createIncapacitationState(),
    inventory: {},
    waystationStorage: {},
    cargoStorage: {},
    harborCoins: 0,
    questItems: {},
    greenhouse: { planted: false, watered: false, growthSeconds: 0 },
    power: {
      generatorOn: false,
      campSwitch: false,
      outpostSwitch: false,
      fault: false,
      tower: 'idle',
      readings: [],
    },
    voyage: { phase: 'idle', x: 0, y: 2 },
    structures: [],
    flags: {},
    quests: {
      Q01: { status: 'AVAILABLE', objectiveStep: 0, data: {} },
      Q02: { status: 'AVAILABLE', objectiveStep: 0, data: {} },
      Q03: { status: 'AVAILABLE', objectiveStep: 0, data: {} },
      Q04: { status: 'AVAILABLE', objectiveStep: 0, data: {} },
      Q05: { status: 'AVAILABLE', objectiveStep: 0, data: {} },
      Q06: { status: 'AVAILABLE', objectiveStep: 0, data: {} },
      Q07: { status: 'AVAILABLE', objectiveStep: 0, data: {} },
      Q08: { status: 'AVAILABLE', objectiveStep: 0, data: {} },
      Q09: { status: 'AVAILABLE', objectiveStep: 0, data: {} },
      Q10: { status: 'AVAILABLE', objectiveStep: 0, data: {} },
      Q11: { status: 'AVAILABLE', objectiveStep: 0, data: {} },
      Q12: { status: 'AVAILABLE', objectiveStep: 0, data: {} },
      Q13: { status: 'AVAILABLE', objectiveStep: 0, data: {} },
      Q14: { status: 'AVAILABLE', objectiveStep: 0, data: {} },
      Q15: { status: 'AVAILABLE', objectiveStep: 0, data: {} },
      Q16: { status: 'AVAILABLE', objectiveStep: 0, data: {} },
      Q17: { status: 'AVAILABLE', objectiveStep: 0, data: {} },
      Q18: { status: 'AVAILABLE', objectiveStep: 0, data: {} },
      Q19: { status: 'AVAILABLE', objectiveStep: 0, data: {} },
      Q20: { status: 'AVAILABLE', objectiveStep: 0, data: {} },
      Q21: { status: 'AVAILABLE', objectiveStep: 0, data: {} },
      Q22: { status: 'AVAILABLE', objectiveStep: 0, data: {} },
      Q23: { status: 'AVAILABLE', objectiveStep: 0, data: {} },
      Q24: { status: 'AVAILABLE', objectiveStep: 0, data: {} },
      Q25: { status: 'AVAILABLE', objectiveStep: 0, data: {} },
      Q26: { status: 'AVAILABLE', objectiveStep: 0, data: {} },
      Q27: { status: 'AVAILABLE', objectiveStep: 0, data: {} },
      Q28: { status: 'AVAILABLE', objectiveStep: 0, data: {} },
      Q29: { status: 'AVAILABLE', objectiveStep: 0, data: {} },
      Q30: { status: 'AVAILABLE', objectiveStep: 0, data: {} },
    },
    projectEscrow: {},
    equipment: { ...STARTING_EQUIPMENT },
    nodes: {},
    farm: { planted: false, watered: false, growthSeconds: 0 },
    nativeFarm: { planted: false, watered: false, growthSeconds: 0 },
    villager: {
      assignment: null,
      pending: null,
      changeAt: null,
      workSeconds: 0,
      stored: { farm: 0, gather: 0 },
    },
    helper: null,
    gardener: null,
    clock: { activeSeconds: 0, lastHeartbeatAt: null, lastGatherAt: null },
    storm: {
      warningStartedAt: null,
      reinforced: [],
      damaged: [],
      started: false,
      activeSeconds: 0,
      lastHeartbeatAt: null,
    },
  };
}

/** Fills fields added after a snapshot was first saved. */
export function normalizeIslandState(state: IslandState): IslandState {
  const partial = state as Partial<IslandState> & IslandState;
  partial.vitals ??= { health: 100, stamina: 100, staminaRevision: 0 };
  partial.vitals.staminaRevision ??= 0;
  partial.wildlife ??= createWildlifePopulation();
  partial.wildlifeClock ??= {
    lastTickAt: null,
    attackCooldown: 0,
    revision: 0,
  };
  partial.wildlifeClock.revision ??= 0;
  partial.incapacitation ??= createIncapacitationState();
  partial.helper ??= null;
  partial.gardener ??= null;
  partial.nativeFarm ??= { planted: false, watered: false, growthSeconds: 0 };
  if (partial.gardener) {
    partial.gardener.plot ??= 'camp';
    partial.gardener.travelSeconds ??= 0;
  }
  partial.voyage ??= { phase: 'idle', x: 0, y: 2 };
  partial.cargoStorage ??= {};
  partial.harborCoins ??= 0;
  if (!partial.questItems) {
    partial.questItems = {};
    if (state.flags.q24_bio === true && state.flags.q24_damper !== true)
      partial.questItems.bio_sample = 1;
    if (state.flags.q24_damper === true && state.flags.q25_damper !== true)
      partial.questItems.damping_module = 1;
  }
  if (
    state.flags.ex07_copy === true ||
    state.quests.EX07?.status === 'COMPLETED'
  )
    state.questItems.cave_water_notes = 1;
  if (state.flags.ex10_record === true)
    state.questItems.water_level_journal = 1;
  if (state.flags.protectedRecordsInitialized !== true) {
    for (const [step, item] of Object.entries(PROTECTED_RECORDS)) {
      if (state.flags[step] === true) state.questItems[item] = 1;
    }
    state.flags.protectedRecordsInitialized = true;
  }
  if (state.flags.q13JournalInitialized !== true) {
    for (const [step, item] of Object.entries(Q13_JOURNAL)) {
      if (state.flags[step] === true) state.questItems[item] = 1;
    }
    state.flags.q13JournalInitialized = true;
  }
  if (
    state.flags.batteryRecovered === true &&
    state.flags.q14BatteryInitialized !== true
  ) {
    if (state.flags.q14_deliver !== true) state.questItems.rescue_battery = 1;
    state.flags.q14BatteryInitialized = true;
  }
  if (
    state.flags.q14_signal === true &&
    state.flags.q14RaftInitialized !== true
  ) {
    state.flags.q14_board = true;
    state.flags.q14_disembark = true;
    state.flags.q14LegacyRaft = true;
    state.flags.q14RaftInitialized = true;
  }
  if (
    state.quests.Q22?.status === 'ACTIVE' &&
    state.flags.q22TransportInitialized !== true
  ) {
    if (state.flags.q22_route === true) state.flags.q22LegacyRaft = true;
    if (state.quests.Q14?.status === 'COMPLETED') {
      state.flags.q14_board = true;
      if (!state.structures.includes('coastal_raft'))
        state.structures.push('coastal_raft');
    }
    state.flags.q22TransportInitialized = true;
  }
  if (
    state.flags.q14_choice === true &&
    state.flags.q14EvacuationInitialized !== true
  ) {
    if (
      state.flags.an_rescue_priority === 'an' &&
      state.flags.q14_first === true
    )
      state.flags.q14_evacuate_first = true;
    if (
      state.flags.an_rescue_priority === 'battery' &&
      state.flags.q14_second === true
    )
      state.flags.q14_evacuate_second = true;
    state.flags.q14EvacuationInitialized = true;
  }
  if (
    state.flags.q17_check === true &&
    state.flags.q17BridgeKitInitialized !== true
  ) {
    if (state.flags.q17_repair !== true) state.questItems.bridge_repair_kit = 1;
    state.flags.q17BridgeKitInitialized = true;
  }
  if (
    state.flags.q19_coat === true &&
    state.flags.q19LoanInitialized !== true
  ) {
    if (state.flags.q19_sensor !== true) {
      state.questItems.loaned_coat = 1;
      state.questItems.plateau_meal = 1;
      state.questItems.plateau_rope = 1;
    }
    state.flags.q19LoanInitialized = true;
  }
  if (
    state.flags.q19_sensor === true &&
    state.flags.q19SensorInitialized !== true
  ) {
    if (state.flags.q20_reader !== true) state.questItems.calibrated_sensor = 1;
    state.flags.q19SensorInitialized = true;
  }
  if (
    state.flags.q26_insulators === true &&
    state.flags.q26InsulatorsInitialized !== true
  ) {
    const installed = ['q26_pole_a', 'q26_pole_b', 'q26_pole_c'].filter(
      (flag) => state.flags[flag] === true,
    ).length;
    if (installed < 3) state.questItems.power_insulator = 3 - installed;
    state.flags.q26InsulatorsInitialized = true;
  }
  if (
    state.flags.q22_navigate === true &&
    state.flags.q22NavigatorInitialized !== true
  ) {
    if (state.flags.q25_navigation !== true)
      state.questItems.navigation_unit = 1;
    state.flags.q22NavigatorInitialized = true;
  }
  if (
    state.flags.q23_recover === true &&
    state.flags.q23CoreInitialized !== true
  ) {
    if (state.flags.q25_core !== true) state.questItems.power_core = 1;
    state.flags.q23CoreInitialized = true;
  }
  partial.greenhouse ??=
    state.flags.q24_sow === true && state.flags.q24_bio !== true
      ? {
          planted: true,
          watered: true,
          growthSeconds: GREENHOUSE_GROWTH_SECONDS,
        }
      : { planted: false, watered: false, growthSeconds: 0 };
  if (!partial.power) {
    const powered = state.flags.q26_power === true;
    const started = state.flags.q30_activate === true;
    const tripped = state.flags.q30_read_c === true;
    const safe = state.flags.q30_safety === true;
    partial.power = {
      generatorOn: powered,
      campSwitch: powered,
      outpostSwitch:
        powered &&
        (safe || (started && !tripped) || state.flags.q26_isolate !== true),
      fault: powered && state.flags.q26_isolate !== true,
      tower: safe
        ? 'monitoring'
        : tripped
          ? 'tripped'
          : started
            ? 'testing'
            : 'idle',
      readings: [
        ...(state.flags.q30_read_a === true ? [TOWER_TEST_READINGS[0]] : []),
        ...(state.flags.q30_read_b === true ? [TOWER_TEST_READINGS[1]] : []),
        ...(tripped ? [TOWER_TEST_READINGS[2]] : []),
      ],
    };
    if (started || state.flags.level30TurnedIn === true)
      state.flags.q30_connect = true;
  }
  if (
    state.flags.q19_return === true &&
    state.flags.q19_furnace_materials === undefined
  ) {
    state.flags.q19_furnace_materials = true;
  }
  if (
    (state.flags.level18TurnedIn === true ||
      state.quests.Q18?.status === 'COMPLETED') &&
    !state.structures.includes('medical_station')
  ) {
    state.structures.push('medical_station');
  }
  if (state.islandLevel >= 21) state.flags.centralRegionUnlocked = true;
  if (
    state.flags.level30TurnedIn === true &&
    state.flags.q30_voyage !== true &&
    state.quests.Q30?.status === 'COMPLETED'
  ) {
    state.quests.Q30.status = 'ACTIVE';
    delete state.flags.campaignCompleted;
  } else if (
    state.flags.q30_voyage === true &&
    state.flags.level30TurnedIn === true
  ) {
    state.flags.campaignCompleted = true;
    state.quests.Q30.status = 'COMPLETED';
  }
  if (
    state.flags.q30_shipyard === true &&
    !state.structures.includes('shipyard')
  ) {
    state.structures.push('shipyard');
  }
  if (
    (state.flags.q30_depart === true || state.flags.q30_patrol === true) &&
    !state.structures.includes('patrol_boat')
  ) {
    state.structures.push('patrol_boat');
  }
  if (
    state.flags.q29_policy === true &&
    typeof state.flags.q29_policy_choice !== 'string' &&
    typeof state.flags.tower_policy === 'string'
  ) {
    state.flags.q29_policy_choice = state.flags.tower_policy;
  }
  if (!partial.waystationStorage) {
    partial.waystationStorage =
      state.flags.q17_store === true && state.flags.waystationWood === 3
        ? { wood: 3 }
        : {};
  }
  state.quests.Q11 ??= {
    status:
      state.islandLevel === 10 && state.quests.Q10?.status === 'COMPLETED'
        ? 'ACTIVE'
        : 'AVAILABLE',
    objectiveStep: 0,
    data: {},
  };
  for (let level = 12; level <= 30; level += 1) {
    const id = `Q${level}`;
    state.quests[id] ??= {
      status:
        state.islandLevel === level - 1 &&
        state.quests[`Q${level - 1}`]?.status === 'COMPLETED'
          ? 'ACTIVE'
          : 'AVAILABLE',
      objectiveStep: 0,
      data: {},
    };
  }
  partial.equipment ??= { ...STARTING_EQUIPMENT };
  partial.nodes ??= {};
  partial.farm ??= {
    planted: state.flags.gardenSeedsSown === true,
    watered: state.flags.gardenWatered === true,
    growthSeconds: 0,
  };
  const previousAssignment = state.flags.villagerAssignment;
  partial.villager ??= {
    assignment:
      previousAssignment === 'farm' || previousAssignment === 'gather'
        ? previousAssignment
        : null,
    pending: null,
    changeAt: null,
    workSeconds: 0,
    stored: { farm: 0, gather: 0 },
  };
  partial.clock ??= {
    activeSeconds: 0,
    lastHeartbeatAt: null,
    lastGatherAt: null,
  };
  if (state.flags.q28_plan === true && state.flags.q28PlanV2 !== true) {
    for (const id of [
      'q28_plan_shelter',
      'q28_plan_storage',
      'q28_plan_garden',
      'q28_plan_medical',
    ]) {
      state.flags[id] = true;
    }
    state.flags.q28PlanV2 = true;
  }
  if (
    state.flags.q28_supplies === true &&
    state.flags.q28KitInitialized !== true
  ) {
    if (state.flags.q28_repair !== true) state.questItems.drill_repair_kit = 1;
    state.flags.q28KitInitialized = true;
  }
  if (
    state.flags.q28_drill === true &&
    typeof state.flags.q28DrillStartedAt !== 'number'
  ) {
    state.flags.q28DrillStartedAt = state.clock.activeSeconds;
  }
  return state;
}
