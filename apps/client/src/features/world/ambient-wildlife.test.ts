import { describe, expect, it } from "vitest";
import { caveBatOffset, deerMovement } from "./ambient-wildlife";

describe("cave bat", () => {
  it("flies within the first room and below its roof", () => {
    for (let seconds = 0; seconds < 100; seconds += 0.1) {
      const point = caveBatOffset(seconds);
      expect(Math.abs(point.x)).toBeLessThanOrEqual(3);
      expect(Math.abs(point.z)).toBeLessThanOrEqual(2);
      expect(point.y).toBeGreaterThanOrEqual(2.95);
      expect(point.y).toBeLessThanOrEqual(3.25);
    }
    expect(caveBatOffset(0)).not.toEqual(caveBatOffset(4));
  });
});

describe("deer movement", () => {
  const home = { x: 0, z: 0 };
  const roaming = { mode: "roam", seconds: 0 } as const;

  it("roams near home when the player is distant", () => {
    const result = deerMovement(home, { x: 20, z: 0 }, home, roaming, 0, 0.5);
    expect(result.behavior.mode).toBe("roam");
    expect(result.target).toEqual({ x: 0.5, z: 0 });
  });

  it("flees from nearby players and keeps fleeing until they are farther away", () => {
    const first = deerMovement(home, { x: 5, z: 0 }, home, roaming, 0, 0.5);
    expect(first.behavior.mode).toBe("flee");
    expect(first.target).toEqual({ x: -2, z: 0 });
    expect(deerMovement(home, { x: 12, z: 0 }, home, first.behavior, 0, 0.5).behavior.mode).toBe("flee");
    expect(deerMovement(home, { x: 14, z: 0 }, home, first.behavior, 0, 0.5).behavior.mode).toBe("roam");
  });

  it("can escape when the player overlaps its position", () => {
    const result = deerMovement(home, home, home, roaming, 0, 0.5);
    expect(result.behavior.mode).toBe("flee");
    expect(result.target).toEqual({ x: 2, z: 0 });
  });

  it("stops to graze after roaming and resumes after eating", () => {
    const distant = { x: 20, z: 0 };
    const before = deerMovement(home, distant, home, { mode: "roam", seconds: 7 }, 0, 0.5);
    expect(before.behavior.mode).toBe("roam");
    const eating = deerMovement(home, distant, home, before.behavior, 0, 0.5);
    expect(eating.behavior.mode).toBe("graze");
    expect(eating.target).toEqual(home);
    const stillEating = deerMovement(home, distant, home, eating.behavior, 0, 5.9);
    expect(stillEating.behavior.mode).toBe("graze");
    expect(stillEating.target).toEqual(home);
    const resumed = deerMovement(home, distant, home, stillEating.behavior, 0, 0.1);
    expect(resumed.behavior.mode).toBe("roam");
    expect(resumed.target.x).toBeGreaterThan(home.x);
  });

  it("interrupts grazing immediately and restarts roaming after fleeing", () => {
    const eating = { mode: "graze", seconds: 5 } as const;
    const scared = deerMovement(home, { x: 9, z: 0 }, home, eating, 0, 0.5);
    expect(scared.behavior.mode).toBe("flee");
    expect(scared.target.x).toBeLessThan(home.x);
    const escaped = deerMovement(home, { x: 14, z: 0 }, home, scared.behavior, 0, 0.5);
    expect(escaped.behavior).toEqual({ mode: "roam", seconds: 0 });
  });
});
