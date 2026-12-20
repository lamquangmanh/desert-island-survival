import { describe, expect, it } from "vitest";
import { selectWorldLabels } from "./world-labels";

describe("nearby world labels", () => {
  it("limits distance and count, prioritizes the nearest, and avoids other labels and objectives", () => {
    const candidates = [
      { id: "far", text: "far", x: 200, y: 80, distance: 10.1 },
      { id: "near", text: "near", x: 200, y: 80, distance: 2 },
      { id: "overlap", text: "overlap", x: 220, y: 82, distance: 3 },
      { id: "objective", text: "objective", x: 400, y: 80, distance: 4 },
      { id: "edge", text: "edge", x: 10, y: 100, distance: 1 },
      ...[1, 2, 3, 4].map((n) => ({ id: `${n}`, text: `${n}`, x: 200, y: 90 + n * 40, distance: 4 + n })),
    ];
    expect(selectWorldLabels(candidates, [{ x: 400, y: 80 }], 800, 600).map((entry) => entry.id))
      .toEqual(["near", "1", "2", "3"]);
  });

  it("retains a visible label when another overlapping object is only slightly closer", () => {
    const labels = [
      { id: "tree", text: "tree", x: 200, y: 80, distance: 4.5 },
      { id: "bush", text: "bush", x: 220, y: 82, distance: 4 },
    ];
    expect(selectWorldLabels(labels, [], 800, 600, new Set(["tree"])).map((label) => label.id))
      .toEqual(["tree"]);
    labels[1].distance = 3;
    expect(selectWorldLabels(labels, [], 800, 600, new Set(["tree"])).map((label) => label.id))
      .toEqual(["bush"]);
  });

  it("only keeps an existing label just beyond the display distance", () => {
    const labels = [{ id: "tree", text: "tree", x: 200, y: 80, distance: 10.3 }];
    expect(selectWorldLabels(labels, [], 800, 600)).toEqual([]);
    expect(selectWorldLabels(labels, [], 800, 600, new Set(["tree"]))).toEqual(labels);
    labels[0].distance = 10.6;
    expect(selectWorldLabels(labels, [], 800, 600, new Set(["tree"]))).toEqual([]);
  });
});
