import type { Point } from "../../shared/game-data/world-layout";
import { RESOURCE_KINDS } from "../../shared/game-data/world-layout";
import type { GameActionButton } from "../quests/quest-actions";

export interface GatherChannel {
  action: GameActionButton;
  label: string;
  origin: Point;
  startedAt: number;
  duration: number;
}

/** Quest actions that take a short channel, matching server-side pacing. */
export const CHANNELED_ACTIONS: Record<string, number> = {
  clear_linh_path: RESOURCE_KINDS.tree.gatherMs,
  collect_raw_water: 1000,
  craft_receiver: 5000,
  craft_handrail_rope: 3000,
  boil_water: 1000,
  boil_far_water: 1000,
  filter_water: 1000,
  cook_community_meal: 3000,
};

export function channelDuration(action: GameActionButton): number | undefined {
  if (action.action === "advance_chapter" && action.target === "q15_repair_kit") return 5000;
  if (action.action === "advance_chapter" && action.target === "q20_smelt") return 10000;
  if (action.action !== "craft_item") return CHANNELED_ACTIONS[action.action];
  if (action.target === "warm_coat" || action.target === "warm_coat_hide" ||
      action.target === "refined_metal") return 10000;
  if (action.target === "iron_bar") return 7000;
  if (action.target === "stone_axe" || action.target === "stone_pickaxe" ||
      action.target === "garden_hoe" || action.target === "fishing_rod" ||
      action.target === "cave_lantern") return 3000;
  return 1000;
}

export function isCraftChannel(action: GameActionButton): boolean {
  return ["craft_item", "craft_receiver", "craft_handrail_rope", "boil_water",
    "boil_far_water", "filter_water", "cook_community_meal"].includes(action.action) ||
    (action.action === "advance_chapter" && ["q15_repair_kit", "q20_smelt"].includes(action.target ?? ""));
}

export const TOOLS = ["stone_axe", "stone_pickaxe", "fishing_rod", "cave_lantern"];

export function nextTool(inventory: Record<string, number>, held: string | null): string | undefined {
  const heldIndex = held ? TOOLS.indexOf(held) : -1;
  const ordered = [...TOOLS.slice(heldIndex + 1), ...TOOLS.slice(0, heldIndex + 1)];
  return ordered.find((tool) => (inventory[tool] ?? 0) > 0);
}
