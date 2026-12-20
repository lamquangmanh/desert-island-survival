import { describe, expect, it } from "vitest";
import { voyagePathHazard } from "./voyage";

describe("voyage route safety", () => {
  it("detects obstacles crossed between positions rather than only at endpoints", () => {
    expect(voyagePathHazard({ x: 1.4, y: 1 }, { x: 2.6, y: 1 })).toBe("reef");
    expect(voyagePathHazard({ x: 2.4, y: 2 }, { x: 3.6, y: 2 })).toBe("pirate");
  });

  it("allows routes outside the collision radius", () => {
    expect(voyagePathHazard({ x: 1, y: 0 }, { x: 3, y: 0 })).toBeNull();
    expect(voyagePathHazard({ x: 2.7, y: 1.4 }, { x: 3.3, y: 1.4 })).toBeNull();
  });
});
