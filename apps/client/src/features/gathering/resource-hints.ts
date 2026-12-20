import type { IslandState } from "../../shared/api/http";
import { itemDefinition } from "../../shared/game-data/items";
import { t } from "../../i18n";
import { itemName, resourceLabel } from "../../i18n/game-text";
import {
  RESOURCE_KINDS,
  RESOURCE_NODE_BY_ID,
  RESOURCE_NODES,
  WORLD_POINTS,
  distance,
  type Point,
  type ResourceKind,
  type ResourceNode,
} from "../../shared/game-data/world-layout";

export function depletedNodeIds(state: IslandState): Set<string> {
  const active = state.clock.activeSeconds;
  return new Set(
    Object.entries(state.nodes)
      .filter(([, entry]) => entry.respawnAt !== null && active < entry.respawnAt)
      .map(([id]) => id),
  );
}

export function nearestNode(
  kinds: readonly ResourceKind[],
  position: Point,
  depleted: Set<string>,
  maxDistance = Infinity,
): { node: ResourceNode; distance: number } | undefined {
  let best: { node: ResourceNode; distance: number } | undefined;
  for (const node of RESOURCE_NODES) {
    if (!kinds.includes(node.kind) || depleted.has(node.id)) continue;
    const gap = distance(node, position);
    if (gap <= maxDistance && (!best || gap < best.distance)) {
      best = { node, distance: gap };
    }
  }
  return best;
}

/** Nearest resource node close enough to gather right now. */
export function nodeInReach(
  position: Point,
  depleted: Set<string>,
  preferredId?: string,
): ResourceNode | undefined {
  const preferred = preferredId ? RESOURCE_NODE_BY_ID.get(preferredId) : undefined;
  if (preferred && !depleted.has(preferred.id) &&
      distance(preferred, position) <= RESOURCE_KINDS[preferred.kind].radius) return preferred;
  let best: { node: ResourceNode; distance: number } | undefined;
  for (const node of RESOURCE_NODES) {
    if (depleted.has(node.id)) continue;
    const gap = distance(node, position);
    if (gap <= RESOURCE_KINDS[node.kind].radius && (!best || gap < best.distance)) {
      best = { node, distance: gap };
    }
  }
  return best?.node;
}

export function nodeForInteraction(
  position: Point,
  depleted: Set<string>,
  preferredId: string | undefined,
  actionInReach: boolean,
): ResourceNode | undefined {
  const node = nodeInReach(position, depleted, preferredId);
  return actionInReach && (!preferredId || node?.id !== preferredId) ? undefined : node;
}

const DIRECTIONS = ["n", "ne", "e", "se", "s", "sw", "w", "nw"];

/** Compass direction where north is −z, matching the island map. */
export function compassDirection(from: Point, to: Point): string {
  const angle = Math.atan2(to.x - from.x, -(to.z - from.z));
  const index = Math.round(((angle + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8;
  return t(`directions.${DIRECTIONS[index]}`);
}

const ITEM_SOURCES: Record<string, ResourceKind[]> = {
  wood: ["tree", "driftwood"],
  leaf: ["palm"],
  fiber: ["bush"],
  branch: ["branches"],
  iron_ore: ["iron"],
};

const CRAFTED_HINTS = new Set(["rope", "plank", "cloth", "charcoal", "clean_water", "raw_water", "scrap", "meal"]);

/** Resource kinds that yield an item, or undefined for crafted/quest items. */
export function sourceKinds(
  item: string,
  state: Pick<IslandState, "equipment" | "inventory">,
): ResourceKind[] | undefined {
  if (CRAFTED_HINTS.has(item)) return undefined;
  if (item !== "stone") return ITEM_SOURCES[item];
  const hasPickaxe =
    state.equipment.hand === "stone_pickaxe" ||
    (state.inventory.stone_pickaxe ?? 0) > 0;
  return hasPickaxe ? ["rock", "pebbles"] : ["pebbles"];
}

/** Human-readable hint on where to get an item from the player's position. */
export function sourceHint(
  item: string,
  state: IslandState,
  position: Point,
  depleted: Set<string>,
): string {
  if (CRAFTED_HINTS.has(item)) {
    return t(`sources.${item}`, {
      place: t("places.water_source", {
        defaultValue: WORLD_POINTS.water_source.label,
      }),
    });
  }
  const kinds = sourceKinds(item, state);
  if (!kinds) return t(`items.${item}.description`, { defaultValue: itemDefinition(item).description });
  const nearest = nearestNode(kinds, position, depleted);
  if (!nearest) return t("sources.regrowing");
  const kind = RESOURCE_KINDS[nearest.node.kind];
  const tool = kind.tool ? t("sources.needsTool", { tool: itemName(kind.tool) }) : "";
  return (
    t("sources.nearest", {
      resource: resourceLabel(nearest.node.kind),
      distance: Math.round(nearest.distance),
      direction: compassDirection(position, nearest.node),
    }) + tool
  );
}
