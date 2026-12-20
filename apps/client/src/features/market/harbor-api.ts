import i18n from "../../i18n";
import { asRecord } from "../../shared/api/http";
import type { HarborPoint } from "./HarborScene";

export function parseHarborPosition(value: unknown): HarborPoint {
  const point = asRecord(value);
  if (!point || typeof point.x !== "number" || !Number.isFinite(point.x) ||
      typeof point.z !== "number" || !Number.isFinite(point.z) ||
      typeof point.revision !== "number" || !Number.isSafeInteger(point.revision) || point.revision < 0) {
    throw new Error(i18n.t("market.invalidPresence"));
  }
  return { x: point.x, z: point.z, revision: point.revision };
}
