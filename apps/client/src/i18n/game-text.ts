import type { LandingRegion } from "../shared/api/http";
import { itemDefinition, type EquipmentSlot } from "../shared/game-data/items";
import {
  RESOURCE_KINDS,
  RESOURCE_NODE_BY_ID,
  type InteractionPoint,
  type ResourceKind,
} from "../shared/game-data/world-layout";
import { t } from "./index";

// Shared game data (also used by the server) keeps stable ids and Vietnamese
// defaults; the UI translates it by id here.

export function itemName(id: string): string {
  return t(`items.${id}.name`, { defaultValue: itemDefinition(id).name });
}

export function itemDescription(id: string): string {
  return t(`items.${id}.description`, {
    defaultValue: itemDefinition(id).description,
  });
}

export function slotLabel(slot: EquipmentSlot): string {
  return t(`slots.${slot}`);
}

export function recipeName(id: string): string {
  return t(`recipes.${id}`, { defaultValue: id });
}

export function regionName(region: LandingRegion): string {
  return t(`regions.${region}`);
}

export function resourceLabel(kind: ResourceKind): string {
  return t(`resources.${kind}.label`, {
    defaultValue: RESOURCE_KINDS[kind].label,
  });
}

export function resourceVerb(kind: ResourceKind): string {
  return t(`resources.${kind}.verb`, {
    defaultValue: RESOURCE_KINDS[kind].verb,
  });
}

export function structureName(structure: string): string {
  return t(`structures.${structure}`, { defaultValue: structure });
}

/** Translated label for an interaction point id from the shared layout. */
export function placeLabel(
  point: Pick<InteractionPoint, "id" | "label">,
): string {
  const node = RESOURCE_NODE_BY_ID.get(point.id);
  if (node) return resourceLabel(node.kind);
  if (point.id.startsWith("camp_site:")) {
    return t("places.camp_site", { defaultValue: point.label });
  }
  if (point.id === "camp:garden") {
    return t("places.camp_garden");
  }
  const id = point.id.startsWith("camp:") ? point.id.slice(5) : point.id;
  return t(`places.${id}`, { defaultValue: point.label });
}

export function questTitle(questId: string): string {
  return t(`quests.${questId}.title`);
}

export function questSummary(questId: string): string {
  return t(`quests.${questId}.summary`);
}

export function objectiveLabel(questId: string, flag: string): string {
  return t(`quests.${questId}.objectives.${flag}`);
}
