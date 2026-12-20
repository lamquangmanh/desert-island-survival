import { describe, expect, it } from "vitest";
import { regionForPoint, regionBudgetForRegion } from "./region-resource-budget";

describe("region resource budgets", () => {
  it("maps expanded regions to bounded transfer budgets", () => {
    expect(regionForPoint({ x: 67, z: 34 })).toBe("harbor");
    expect(regionForPoint({ x: -45, z: -36 })).toBe("cliff");
    expect(regionForPoint({ x: 12, z: -5 })).toBe("center");
    expect(regionBudgetForRegion("west")).toBe("cliff");
  });
});
