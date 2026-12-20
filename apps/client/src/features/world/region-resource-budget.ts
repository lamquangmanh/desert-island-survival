import type { Region } from "../../shared/game-data/world-layout";

export type RegionResource = "coastal" | "forest" | "cliff" | "center" | "harbor";

export interface RegionBudget {
  region: RegionResource;
  maxActiveMeshes: number;
  maxActiveTriangles: number;
  maxColdLoadMs: number;
}

export const REGION_RESOURCE_BUDGETS: Record<RegionResource, RegionBudget> = {
  coastal: { region: "coastal", maxActiveMeshes: 180, maxActiveTriangles: 220_000, maxColdLoadMs: 8_000 },
  forest: { region: "forest", maxActiveMeshes: 220, maxActiveTriangles: 280_000, maxColdLoadMs: 9_000 },
  cliff: { region: "cliff", maxActiveMeshes: 180, maxActiveTriangles: 240_000, maxColdLoadMs: 9_000 },
  center: { region: "center", maxActiveMeshes: 260, maxActiveTriangles: 320_000, maxColdLoadMs: 10_000 },
  harbor: { region: "harbor", maxActiveMeshes: 220, maxActiveTriangles: 300_000, maxColdLoadMs: 10_000 },
};

export function regionForPoint(point: { x: number; z: number }): RegionResource {
  if (point.x >= 55) return "harbor";
  if (point.x <= -38) return "cliff";
  if (point.z >= 26) return "coastal";
  if (point.z <= -30) return "center";
  if (point.z <= 18 && point.x < 0) return "forest";
  return "center";
}

export function regionBudgetForRegion(region: Region): RegionResource {
  if (region === "west") return "cliff";
  if (region === "east") return "coastal";
  if (region === "north") return "forest";
  if (region === "south") return "coastal";
  return "center";
}
