import type { IslandState } from "../../shared/api/http";
import { RECIPES } from "../../shared/game-data/items";
import {
  RESOURCE_KINDS,
  type Point,
} from "../../shared/game-data/world-layout";
import { actionKey, type PlacedAction } from "../quests/placement";
export { actionKey } from "../quests/placement";
import { nearestNode, sourceKinds } from "../gathering/resource-hints";

export interface GuideChoice extends Point {
  /** Stable id so the scene only re-routes when the destination changes. */
  id: string;
  /** Stop auto-travel inside the interaction radius. */
  stop: number;
  kind: "action" | "resource";
  action?: PlacedAction;
  resource?: string;
  item?: string;
}

function fromAction(action: PlacedAction): GuideChoice | null {
  if (!action.point) return null;
  return {
    id: `action:${actionKey(action)}`,
    x: action.point.x,
    z: action.point.z,
    stop: Math.max(1, action.point.radius - 0.15),
    kind: "action",
    action,
  };
}

/**
 * Where the guide trail should lead: the action the player picked, else the
 * next available objective, else the nearest source of a missing material.
 * Returns null when an objective is already in reach.
 */
export function pickGuideTarget(
  actions: PlacedAction[],
  missing: Array<{ item: string; missing: number }>,
  state: Pick<IslandState, "equipment" | "inventory">,
  position: Point,
  depleted: Set<string>,
  trackedKey: string | null,
): GuideChoice | null {
  const tracked = trackedKey
    ? actions.find((action) => actionKey(action) === trackedKey && !action.disabled)
    : undefined;
  if (tracked?.point) return tracked.inRange ? null : fromAction(tracked);

  const placed = actions.filter((action) => action.point && !action.disabled && !action.optional);
  if (placed.some((action) => action.inRange)) return null;
  if (placed.length > 0) return fromAction(placed[0]);

  for (const { item } of missing) {
    const recipe = item === "rope" || item === "plank" || item === "cloth" ? RECIPES[item] : undefined;
    const input = recipe && Object.entries(recipe.inputs)[0];
    const sourceItem = input && (state.inventory[input[0]] ?? 0) < input[1] ? input[0] : item;
    const kinds = sourceKinds(sourceItem, state);
    if (!kinds) continue;
    const nearest = nearestNode(kinds, position, depleted);
    if (!nearest) continue;
    const kind = RESOURCE_KINDS[nearest.node.kind];
    return {
      id: `node:${nearest.node.id}`,
      x: nearest.node.x,
      z: nearest.node.z,
      stop: Math.max(0.8, kind.radius - 0.5),
      kind: "resource",
      resource: nearest.node.kind,
      item: sourceItem,
    };
  }
  const optional = actions.filter((action) => action.point && !action.disabled && action.optional);
  if (optional.some((action) => action.inRange)) return null;
  if (optional.length > 0) return fromAction(optional[0]);
  return null;
}
