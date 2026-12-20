import { describe, expect, it } from "vitest";
import { performanceViolations } from "./performance-budget";
import type { PerfStats } from "./IslandScene";

const stats = (overrides: Partial<PerfStats> = {}): PerfStats => ({
  fps: 60,
  frameTimeP95Ms: 10,
  drawCalls: 80,
  activeTriangles: 200_000,
  activeMeshes: 100,
  jsHeapMB: null,
  coldLoadMs: 3_000,
  sceneSetupMs: 2_000,
  ...overrides,
});

describe("performance budgets", () => {
  it("reports low-device violations and accepts balanced targets", () => {
    expect(performanceViolations("low", stats({ fps: 20, frameTimeP95Ms: 30 })))
      .toEqual(["frameP95", "fps", "triangles"]);
    expect(performanceViolations("high", stats())).toEqual([]);
  });
});
