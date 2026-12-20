import { describe, expect, it } from "vitest";
import { updateRaftVelocity } from "./raft-motion";

describe("raft motion", () => {
  it("accelerates and changes direction gradually without exceeding the target", () => {
    const first = updateRaftVelocity({ x: 0, z: 0 }, { x: 5, z: 0 }, 0.2);
    expect(first).toEqual({ x: 1, z: 0 });
    const turned = updateRaftVelocity(first, { x: 0, z: 5 }, 0.2);
    expect(turned.x).toBeGreaterThan(0);
    expect(turned.z).toBeGreaterThan(0);
    expect(updateRaftVelocity(first, { x: 5, z: 0 }, 10)).toEqual({ x: 5, z: 0 });
  });

  it("coasts to a stop without reversing and ignores negative elapsed time", () => {
    const velocity = { x: 3, z: 4 };
    const coasting = updateRaftVelocity(velocity, { x: 0, z: 0 }, 1);
    expect(Math.hypot(coasting.x, coasting.z)).toBeCloseTo(2);
    expect(updateRaftVelocity(coasting, { x: 0, z: 0 }, 1)).toEqual({ x: 0, z: 0 });
    expect(updateRaftVelocity(velocity, { x: 0, z: 0 }, -1)).toEqual(velocity);
  });
});
