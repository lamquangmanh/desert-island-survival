import i18n from "../../i18n";
import {
  itemName,
  placeLabel,
  questTitle,
  recipeName,
  resourceLabel,
  slotLabel,
  structureName,
} from "../../i18n/game-text";
import { objectiveLabelForFlag } from "../../features/quests/quest-actions";
import { ApiError } from "../api/http";
import type { ErrorCode, ErrorParams } from "../game-data/error-codes";
import type { EquipmentSlot } from "../game-data/items";
import type { ResourceKind } from "../game-data/world-layout";

const text = (value: unknown): string =>
  typeof value === "string" || typeof value === "number" ? String(value) : "";

/** Converts server ids in error params into readable, translated values. */
function formatParams(params: ErrorParams): Record<string, string | number> {
  const formatted: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "number") formatted[key] = value;
    else if (typeof value === "string") formatted[key] = value;
  }
  if (Array.isArray(params.items)) {
    formatted.items = params.items
      .map((entry) => {
        if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
          return "";
        }
        return `${itemName(text(entry.item))} ×${text(entry.missing)}`;
      })
      .filter(Boolean)
      .join(", ");
  }
  if (Array.isArray(params.details)) {
    formatted.details = params.details.map(text).join(" ");
  }
  if (typeof params.tool === "string") formatted.tool = itemName(params.tool);
  if (typeof params.item === "string") formatted.item = itemName(params.item);
  if (typeof params.recipe === "string") formatted.recipe = recipeName(params.recipe);
  if (typeof params.resource === "string") {
    formatted.resource = resourceLabel(params.resource as ResourceKind);
  }
  if (typeof params.structure === "string") {
    formatted.structure = structureName(params.structure);
  }
  if (typeof params.slot === "string") {
    formatted.slot = slotLabel(params.slot as EquipmentSlot);
  }
  if (typeof params.quest === "string") formatted.quest = questTitle(params.quest);
  if (typeof params.place === "string") {
    formatted.place = placeLabel({
      id: params.place,
      label: text(params.placeLabel) || params.place,
    });
  }
  for (const key of ["requirement", "objective"] as const) {
    const value = params[key] ?? params.flag;
    const namedKey = typeof value === "string" ? `errors.requirements.${value}` : "";
    const objective = typeof value === "string" ? objectiveLabelForFlag(value) : undefined;
    const explorationKey = typeof value === "string" && value.startsWith("ex") ? `exploration.${value}` : "";
    formatted[key] = namedKey && i18n.exists(namedKey)
      ? i18n.t(namedKey)
      : objective && !objective.startsWith("quests.")
        ? objective
        : explorationKey && i18n.exists(explorationKey)
          ? i18n.t(explorationKey)
        : i18n.t("errors.previousStep");
  }
  return formatted;
}

export function translateErrorCode(
  code: ErrorCode,
  params: ErrorParams = {},
  fallback?: string,
): string {
  return i18n.t(`errors.codes.${code}`, {
    ...formatParams(params),
    defaultValue: fallback ?? i18n.t("errors.unknown"),
  });
}

/** User-facing text for any error, translated when the server sent a code. */
export function errorText(error: unknown): string {
  if (error instanceof ApiError && error.code) {
    return translateErrorCode(error.code, error.params, error.message);
  }
  return error instanceof Error ? error.message : i18n.t("errors.unknown");
}
