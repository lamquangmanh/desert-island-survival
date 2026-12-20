// Shared assignment returns. The client copy is checked against this file.

import {
  CAMP_ANCHORS,
  RESOURCE_NODES,
  distance,
  type Region,
  type ResourceNode,
} from './world-layout';

export const HELPER_RANGES = {
  range_15: 15,
  range_30: 30,
  range_60: 60,
} as const;
export type HelperRange = keyof typeof HELPER_RANGES;
export const DEFAULT_HELPER_RANGE: HelperRange = 'range_60';

export function canCraftExtraHelperTool(
  item: string,
  flags: Readonly<Record<string, unknown>>,
): boolean {
  return (
    ((item === 'stone_axe' || item === 'stone_pickaxe') &&
      flags.ex04_start === true) ||
    (item === 'garden_hoe' && flags.ex05_start === true)
  );
}

export function isHelperRange(value: string): value is HelperRange {
  return Object.hasOwn(HELPER_RANGES, value);
}

export function availableHelperNode(
  job: 'wood' | 'stone' | 'fiber',
  region: Region,
  nodes: Readonly<Record<string, { respawnAt: number | null }>>,
  activeSeconds: number,
  range: HelperRange = DEFAULT_HELPER_RANGE,
): ResourceNode | undefined {
  const camp = CAMP_ANCHORS[region];
  let nearest: ResourceNode | undefined;
  const maximumDistance = HELPER_RANGES[range];
  let nearestDistance: number = maximumDistance;
  for (const node of RESOURCE_NODES) {
    if (
      node.kind !==
      (job === 'wood' ? 'tree' : job === 'stone' ? 'rock' : 'fiber')
    )
      continue;
    const respawnAt = nodes[node.id]?.respawnAt;
    if (respawnAt != null && respawnAt > activeSeconds) continue;
    const gap = distance(node, camp);
    if (gap <= maximumDistance && (!nearest || gap < nearestDistance)) {
      nearest = node;
      nearestDistance = gap;
    }
  }
  return nearest;
}

export function helperHarvest(
  job: 'wood' | 'stone' | 'fiber',
  tool: 'stone_axe' | 'stone_pickaxe',
  questReward: boolean,
): Record<string, number> {
  return { [tool]: 1, [job]: questReward ? 5 : 3 };
}

export function gardenerRefund(
  plot: 'camp' | 'native',
  farm: { planted: boolean; watered: boolean },
): Record<string, number> {
  return {
    garden_hoe: 1,
    ...(!farm.planted
      ? { [plot === 'native' ? 'native_seed' : 'seed']: 1 }
      : {}),
    ...(!farm.watered ? { clean_water: 1 } : {}),
  };
}

export function gardenerHarvest(
  plot: 'camp' | 'native',
  questReward: boolean,
): Record<string, number> {
  const native = plot === 'native';
  return {
    garden_hoe: 1,
    raw_food: 3,
    ...(native ? { native_seed: 2 } : { seed: questReward ? 2 : 1 }),
    ...(!native && questReward ? { meal: 1 } : {}),
  };
}
