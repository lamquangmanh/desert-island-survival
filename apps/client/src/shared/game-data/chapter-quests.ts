// Mirrored in the client. Steps are ordered and validated by the server.
export const GREENHOUSE_GROWTH_SECONDS = 120;
export const CROP_GROWTH_SECONDS = 30 * 60;
export const CROP_CATALOG = {
  carrot: {
    growthSeconds: CROP_GROWTH_SECONDS,
    seedItem: 'seed',
    reward: { meal: 2 },
  },
  corn: {
    growthSeconds: CROP_GROWTH_SECONDS,
    seedItem: 'seed',
    reward: { meal: 3 },
  },
  herb: { growthSeconds: 20 * 60, seedItem: 'herb_seed', reward: { herb: 3 } },
  greenhouse: {
    growthSeconds: GREENHOUSE_GROWTH_SECONDS,
    seedItem: 'seed',
    reward: { meal: 4 },
  },
} as const;
export type CropKind = keyof typeof CROP_CATALOG;
export function cropGrowthSeconds(kind: CropKind): number {
  return CROP_CATALOG[kind].growthSeconds;
}
export const TOWER_TRIP_THRESHOLD = 90;
export const TOWER_TEST_READINGS = [35, 60, 95] as const;
export const Q22_DIVE_SECONDS = 30;
export function q22NeedsRaft(state: {
  flags: Record<string, unknown>;
  quests: Record<string, { status: string }>;
}): boolean {
  return (
    state.quests.Q22?.status === 'ACTIVE' &&
    state.flags.q22_prepare === true &&
    state.flags.q22_deliver !== true &&
    state.flags.q22LegacyRaft !== true
  );
}
export function q22DiveActive(state: {
  flags: Record<string, unknown>;
  quests: Record<string, { status: string }>;
  clock: { activeSeconds: number };
}): boolean {
  const started = state.flags.q22DiveStartedAt;
  return (
    q22NeedsRaft(state) &&
    state.flags.q14OnRaft === true &&
    state.flags.q22_navigate !== true &&
    typeof started === 'number' &&
    state.clock.activeSeconds - started < Q22_DIVE_SECONDS
  );
}
export const EX07_SURVEY_REWARD = { iron_ore: 2 } as const;
export const DRILL_VILLAGERS = {
  linh: 'linhRescued',
  duy: 'duyJoined',
  an: 'anJoined',
  mai: 'maiJoined',
} as const;
export function isVillagerOnDrill(
  flags: Record<string, unknown>,
  person: keyof typeof DRILL_VILLAGERS,
): boolean {
  const assignments = flags.q28Assignments;
  return (
    flags.q28_drill === true &&
    flags.q28_repair !== true &&
    Array.isArray(assignments) &&
    assignments.some(
      (entry: unknown) =>
        typeof entry === 'string' && entry.startsWith(`${person}:`),
    )
  );
}
export function isAnBusyInGarden(state: {
  gardener: { person: string; status: string; paused?: boolean } | null;
}): boolean {
  const garden = state.gardener;
  return (
    garden?.person === 'an' &&
    garden.paused !== true &&
    garden.status !== 'blocked'
  );
}
const VILLAGER_QUESTS: Record<string, string> = {
  linh: 'Q03',
  duy: 'Q08',
  an: 'Q14',
  mai: 'Q18',
};

export function villagerJoined(
  state: {
    flags: Record<string, unknown>;
    quests: Record<string, { status: string }>;
  },
  name: string | undefined,
): boolean {
  const person = Object.entries(DRILL_VILLAGERS).find(([key]) => key === name);
  return (
    !!person &&
    (state.flags[person[1]] === true ||
      state.quests[VILLAGER_QUESTS[person[0]]]?.status === 'COMPLETED')
  );
}
export function waterSurveyUnavailable(state: {
  flags: Record<string, unknown>;
  quests: Record<string, { status: string }>;
  gardener: { person: string; status: string; paused?: boolean } | null;
}): 'linh_missing' | 'an_missing' | 'linh_drill' | 'an_busy' | null {
  if (!villagerJoined(state, 'linh')) return 'linh_missing';
  if (!villagerJoined(state, 'an')) return 'an_missing';
  if (isVillagerOnDrill(state.flags, 'linh')) return 'linh_drill';
  if (
    (state.quests.Q14?.status === 'ACTIVE' &&
      state.flags.q14_deliver !== true) ||
    isVillagerOnDrill(state.flags, 'an') ||
    isAnBusyInGarden(state)
  )
    return 'an_busy';
  return null;
}
export const DRILL_ROLES = ['shelter', 'supplies', 'medical'] as const;
export const DRILL_MAX_ASSIGNEES = 3;
export const PROTECTED_RECORDS: Readonly<Record<string, string>> = {
  q18_record: 'shelter_record',
  q20_record_a: 'operator_record_a',
  q20_record_b: 'operator_record_b',
  q20_record_c: 'operator_record_c',
};
export const Q13_JOURNAL: Readonly<Record<string, string>> = {
  q13_page_a: 'journal_page_a',
  q13_page_b: 'journal_page_b',
  q13_page_c: 'journal_page_c',
};

export interface ChapterStep {
  id: string;
  place:
    | 'cliff'
    | 'ravine'
    | 'station'
    | 'lagoon'
    | 'lagoon_board'
    | 'lagoon_safe'
    | 'harbor'
    | 'camp'
    | 'fire'
    | 'furnace'
    | 'camp_shelter'
    | 'camp_storage'
    | 'camp_garden'
    | 'camp_medical'
    | 'linh'
    | 'duy'
    | 'an'
    | 'mai'
    | 'tablet'
    | 'flood'
    | 'shelter'
    | 'ridge_a'
    | 'ridge_b'
    | 'plateau'
    | 'center'
    | 'reef'
    | 'mine'
    | 'mine_support_a'
    | 'mine_support_b'
    | 'tower';
  cost?: Record<string, number>;
  reward?: Record<string, number>;
  structure?: string;
  choices?: readonly string[];
  policies?: readonly string[];
  rescuePriority?: 'an' | 'battery';
  afterLevelUp?: boolean;
}

export const CHAPTER_QUESTS: Record<number, readonly ChapterStep[]> = {
  12: [
    { id: 'q12_anchor_a', place: 'cliff' },
    { id: 'q12_anchor_b', place: 'ravine' },
    { id: 'q12_lens', place: 'station' },
    { id: 'q12_supplies', place: 'station', reward: { scrap: 2 } },
    {
      id: 'q12_reinforce',
      place: 'station',
      cost: { plank: 6, rope: 4, scrap: 2 },
    },
    {
      id: 'q12_bridge',
      place: 'ravine',
      cost: { wood: 14, rope: 8 },
      structure: 'ravine_bridge',
    },
    { id: 'q12_activate', place: 'station', structure: 'observation_station' },
  ],
  13: [
    { id: 'q13_page_a', place: 'station' },
    { id: 'q13_page_b', place: 'station' },
    { id: 'q13_page_c', place: 'station' },
    { id: 'q13_dry', place: 'fire' },
    { id: 'q13_map', place: 'camp' },
    { id: 'q13_linh', place: 'linh' },
    { id: 'q13_duy', place: 'duy' },
    { id: 'q13_rescue_plan', place: 'camp' },
  ],
  14: [
    {
      id: 'q14_raft',
      place: 'camp',
      cost: { plank: 12, rope: 4, cloth: 2 },
      structure: 'coastal_raft',
    },
    { id: 'q14_lifeline', place: 'camp', cost: { rope: 1 } },
    { id: 'q14_board', place: 'lagoon_board' },
    { id: 'q14_signal', place: 'lagoon' },
    { id: 'q14_choice', place: 'lagoon', choices: ['an', 'battery'] },
    { id: 'q14_first', place: 'lagoon' },
    { id: 'q14_evacuate_first', place: 'lagoon_safe', rescuePriority: 'an' },
    { id: 'q14_second', place: 'lagoon' },
    {
      id: 'q14_evacuate_second',
      place: 'lagoon_safe',
      rescuePriority: 'battery',
    },
    { id: 'q14_disembark', place: 'lagoon_board' },
    { id: 'q14_deliver', place: 'camp' },
    { id: 'q14_talk', place: 'camp' },
  ],
  15: [
    { id: 'q15_supply', place: 'camp' },
    { id: 'q15_materials', place: 'cliff', reward: { iron_ore: 7, scrap: 12 } },
    {
      id: 'q15_fund',
      place: 'camp',
      cost: { plank: 21, iron_ore: 7, scrap: 3 },
    },
    { id: 'q15_repair_kit', place: 'camp', cost: { scrap: 3, rope: 2 } },
    {
      id: 'q15_workshop',
      place: 'camp',
      cost: { plank: 16, stone: 8, scrap: 6 },
      structure: 'workshop',
    },
    { id: 'q15_observer', place: 'duy' },
    { id: 'q15_start', place: 'camp', structure: 'generator' },
    { id: 'q15_weather', place: 'camp', choices: ['disconnect', 'low_load'] },
    { id: 'q15_fuse', place: 'camp' },
    { id: 'q15_stable', place: 'camp' },
  ],
  16: [
    { id: 'q16_survey', place: 'tablet' },
    { id: 'q16_symbol_a', place: 'tablet' },
    { id: 'q16_symbol_b', place: 'tablet' },
    { id: 'q16_symbol_c', place: 'tablet' },
    { id: 'q16_an', place: 'an' },
    { id: 'q16_mark', place: 'camp' },
    { id: 'q16_visit', place: 'flood' },
  ],
  17: [
    { id: 'q17_wood', place: 'flood', reward: { wood: 18 } },
    { id: 'q17_near', place: 'flood' },
    { id: 'q17_far', place: 'tablet' },
    {
      id: 'q17_bridge',
      place: 'flood',
      cost: { wood: 18, rope: 8, plank: 4 },
      structure: 'flood_bridge',
    },
    {
      id: 'q17_storage',
      place: 'flood',
      cost: { plank: 16, stone: 8, rope: 6 },
      structure: 'waystation',
    },
    { id: 'q17_store', place: 'flood', cost: { wood: 3 } },
    { id: 'q17_check', place: 'flood' },
    { id: 'q17_repair', place: 'flood' },
  ],
  18: [
    { id: 'q18_signal', place: 'shelter' },
    { id: 'q18_door', place: 'shelter' },
    { id: 'q18_medical', place: 'shelter', reward: { bandage: 1 } },
    { id: 'q18_record', place: 'shelter' },
    { id: 'q18_rescue', place: 'shelter', cost: { bandage: 1 } },
    { id: 'q18_exit', place: 'shelter' },
    { id: 'q18_return', place: 'camp' },
    { id: 'q18_read', place: 'mai' },
  ],
  19: [
    { id: 'q19_coat', place: 'mai' },
    { id: 'q19_prepare', place: 'camp' },
    { id: 'q19_marker_a', place: 'ridge_a' },
    { id: 'q19_marker_b', place: 'ridge_b' },
    { id: 'q19_marker_c', place: 'plateau' },
    { id: 'q19_sensor', place: 'plateau' },
    {
      id: 'q19_furnace_materials',
      place: 'cliff',
      reward: { clay: 8, charcoal: 6 },
    },
    {
      id: 'q19_return',
      place: 'camp',
      cost: { stone: 18, clay: 8, charcoal: 6 },
      structure: 'furnace',
    },
  ],
  20: [
    {
      id: 'q20_furnace_supplies',
      place: 'cliff',
      reward: { iron_ore: 12, charcoal: 8, scrap: 2 },
    },
    {
      id: 'q20_smelt',
      place: 'furnace',
      cost: { iron_ore: 12, charcoal: 8 },
      reward: { iron_bar: 4 },
    },
    {
      id: 'q20_reader',
      place: 'camp',
      cost: { iron_bar: 4, plank: 8, scrap: 2 },
      structure: 'data_reader',
    },
    { id: 'q20_record_a', place: 'camp' },
    { id: 'q20_record_b', place: 'camp' },
    { id: 'q20_record_c', place: 'camp' },
    { id: 'q20_supply', place: 'camp' },
    { id: 'q20_materials', place: 'plateau', reward: { iron_bar: 9, herb: 4 } },
    {
      id: 'q20_fund',
      place: 'camp',
      cost: { plank: 24, iron_bar: 9, herb: 4 },
    },
    { id: 'q20_route', place: 'plateau' },
  ],
  21: [
    { id: 'q21_marker', place: 'center' },
    { id: 'q21_survey', place: 'center' },
    { id: 'q21_entrance', place: 'center' },
    {
      id: 'q21_outpost',
      place: 'center',
      cost: { plank: 24, stone: 12, rope: 8 },
      structure: 'central_outpost',
    },
    { id: 'q21_isolate', place: 'center' },
  ],
  22: [
    { id: 'q22_prepare', place: 'camp' },
    { id: 'q22_route', place: 'reef' },
    { id: 'q22_dive', place: 'reef' },
    { id: 'q22_navigate', place: 'reef' },
    { id: 'q22_preserve', place: 'reef' },
    { id: 'q22_deliver', place: 'center' },
  ],
  23: [
    { id: 'q23_entrance', place: 'mine' },
    { id: 'q23_survey', place: 'mine' },
    {
      id: 'q23_support_a',
      place: 'mine_support_a',
      cost: { wood: 4, rope: 2 },
    },
    {
      id: 'q23_support_b',
      place: 'mine_support_b',
      cost: { wood: 4, rope: 2 },
    },
    { id: 'q23_recover', place: 'mine', choices: ['carry', 'cart'] },
    { id: 'q23_deliver', place: 'center' },
  ],
  24: [
    { id: 'q24_sample_a', place: 'center' },
    { id: 'q24_sample_b', place: 'center' },
    { id: 'q24_sample_c', place: 'center' },
    { id: 'q24_an', place: 'an' },
    { id: 'q24_choice', place: 'an', choices: ['limited', 'propagate'] },
    { id: 'q24_supplies', place: 'cliff', reward: { glass: 10, herb: 6 } },
    {
      id: 'q24_greenhouse',
      place: 'center',
      cost: { wood: 20, glass: 10, herb: 6 },
      structure: 'greenhouse',
    },
    { id: 'q24_sow', place: 'center' },
    { id: 'q24_bio', place: 'center' },
    { id: 'q24_damper', place: 'an' },
  ],
  25: [
    { id: 'q25_supply', place: 'camp' },
    {
      id: 'q25_materials',
      place: 'mine',
      reward: { refined_metal: 12, scrap: 6 },
    },
    {
      id: 'q25_fund',
      place: 'camp',
      cost: { plank: 30, refined_metal: 12, scrap: 6 },
    },
    { id: 'q25_navigation', place: 'tower' },
    { id: 'q25_core', place: 'tower' },
    { id: 'q25_damper', place: 'tower' },
    { id: 'q25_circuit', place: 'tower' },
    { id: 'q25_signal', place: 'tower' },
    { id: 'q25_meeting', place: 'camp' },
  ],
  26: [
    {
      id: 'q26_supply',
      place: 'center',
      reward: { cloth: 6, sap: 3, scrap: 3 },
    },
    { id: 'q26_insulators', place: 'camp', cost: { cloth: 6, sap: 3 } },
    { id: 'q26_pole_a', place: 'camp', cost: { plank: 2, rope: 1, scrap: 1 } },
    {
      id: 'q26_pole_b',
      place: 'center',
      cost: { plank: 2, rope: 1, scrap: 1 },
    },
    { id: 'q26_pole_c', place: 'tower', cost: { plank: 2, rope: 1, scrap: 1 } },
    { id: 'q26_switch_camp', place: 'camp' },
    { id: 'q26_switch_outpost', place: 'center' },
    { id: 'q26_power', place: 'camp' },
    { id: 'q26_isolate', place: 'center' },
  ],
  27: [
    { id: 'q27_sensor', place: 'plateau' },
    { id: 'q27_archive', place: 'plateau' },
    { id: 'q27_record', place: 'plateau' },
    { id: 'q27_passive', place: 'tower' },
  ],
  28: [
    { id: 'q28_plan', place: 'camp' },
    { id: 'q28_plan_shelter', place: 'camp_shelter' },
    { id: 'q28_plan_storage', place: 'camp_storage' },
    { id: 'q28_plan_garden', place: 'camp_garden' },
    { id: 'q28_plan_medical', place: 'camp_medical' },
    { id: 'q28_assign', place: 'camp' },
    { id: 'q28_supplies', place: 'camp_storage' },
    { id: 'q28_drill', place: 'camp' },
    {
      id: 'q28_repair',
      place: 'camp',
      choices: ['shelter', 'storage', 'garden', 'medical'],
    },
    { id: 'q28_mai', place: 'mai' },
  ],
  29: [
    { id: 'q29_linh', place: 'linh' },
    { id: 'q29_an', place: 'an' },
    { id: 'q29_duy', place: 'duy' },
    { id: 'q29_mai', place: 'mai' },
    {
      id: 'q29_policy',
      place: 'camp',
      choices: ['RESCUE', 'PRESERVE', 'BALANCED'],
    },
    { id: 'q29_confirm', place: 'camp' },
    { id: 'q29_rescue', place: 'tower', policies: ['RESCUE', 'BALANCED'] },
    { id: 'q29_preserve', place: 'tower', policies: ['PRESERVE', 'BALANCED'] },
  ],
  30: [
    { id: 'q30_warning', place: 'camp', choices: ['acknowledge'] },
    {
      id: 'q30_policy',
      place: 'tower',
      choices: ['RESCUE', 'PRESERVE', 'BALANCED'],
    },
    { id: 'q30_connect', place: 'center' },
    { id: 'q30_activate', place: 'tower' },
    { id: 'q30_read_a', place: 'tower' },
    { id: 'q30_read_b', place: 'tower' },
    { id: 'q30_read_c', place: 'tower' },
    { id: 'q30_safety', place: 'tower' },
    { id: 'q30_supply', place: 'camp' },
    {
      id: 'q30_materials',
      place: 'mine',
      reward: { metal_nail: 9, sailcloth: 6, electrical_part: 3 },
    },
    {
      id: 'q30_fund',
      place: 'camp',
      cost: { plank: 36, metal_nail: 9, sailcloth: 6, electrical_part: 3 },
    },
    { id: 'q30_van', place: 'harbor', afterLevelUp: true },
    {
      id: 'q30_harbor_supplies',
      place: 'harbor',
      reward: { metal_nail: 30, sailcloth: 12, rope: 48, cloth: 12, meal: 2 },
      afterLevelUp: true,
    },
    {
      id: 'q30_shipyard',
      place: 'harbor',
      cost: { plank: 40, rope: 20, cloth: 12, metal_nail: 10 },
      structure: 'shipyard',
      afterLevelUp: true,
    },
    {
      id: 'q30_harbor',
      place: 'harbor',
      cost: { plank: 16, rope: 10, metal_nail: 8 },
      structure: 'safe_harbor',
      afterLevelUp: true,
    },
    {
      id: 'q30_cargo',
      place: 'harbor',
      cost: { plank: 24, sailcloth: 8, rope: 10, metal_nail: 4 },
      structure: 'cargo_boat',
      afterLevelUp: true,
    },
    {
      id: 'q30_patrol',
      place: 'harbor',
      cost: { plank: 18, sailcloth: 4, rope: 8, metal_nail: 8 },
      structure: 'patrol_boat',
      afterLevelUp: true,
    },
    {
      id: 'q30_crew_a',
      place: 'harbor',
      choices: ['linh', 'duy', 'an', 'mai'],
      afterLevelUp: true,
    },
    {
      id: 'q30_crew_b',
      place: 'harbor',
      choices: ['linh', 'duy', 'an', 'mai'],
      afterLevelUp: true,
    },
    {
      id: 'q30_provisions',
      place: 'harbor',
      cost: { meal: 2 },
      afterLevelUp: true,
    },
    { id: 'q30_depart', place: 'harbor', afterLevelUp: true },
    { id: 'q30_voyage', place: 'harbor', afterLevelUp: true },
  ],
};

export function chapterStep(
  target: string | undefined,
): { level: number; step: ChapterStep; index: number } | undefined {
  for (const [level, steps] of Object.entries(CHAPTER_QUESTS)) {
    const index = steps.findIndex((step) => step.id === target);
    if (index >= 0) return { level: Number(level), step: steps[index], index };
  }

  return undefined;
}

export function chapterStepApplies(
  step: ChapterStep,
  flags: Record<string, unknown>,
): boolean {
  return (
    (!step.afterLevelUp || flags.level30TurnedIn === true) &&
    (step.id !== 'q22_dive' || flags.q22LegacyRaft !== true) &&
    (!step.rescuePriority ||
      flags.an_rescue_priority === step.rescuePriority) &&
    (!step.policies ||
      (typeof flags.q29_policy_choice === 'string' &&
        step.policies.includes(flags.q29_policy_choice)))
  );
}
