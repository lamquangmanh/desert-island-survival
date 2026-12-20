import { describe, expect, it } from "vitest";
import { RESOURCE_NODES } from "../../shared/game-data/world-layout";
import type { PlacedAction } from "../quests/placement";
import { missingMaterials } from "../quests/quest-actions";
import { actionKey, pickGuideTarget } from "./guide-target";

const state = { equipment: {}, inventory: {} };

function placed(action: string, x: number, inRange: boolean, disabled = false): PlacedAction {
  return {
    action,
    label: action,
    disabled,
    point: { id: action, label: action, x, z: 0, radius: 3 },
    distance: inRange ? 1 : 20,
    inRange,
  };
}

describe("guide target", () => {
  it("leads to the first available objective and stops inside its radius", () => {
    const target = pickGuideTarget(
      [placed("locked", 5, false, true), placed("next", 30, false), placed("later", 60, false)],
      [],
      state,
      { x: 0, z: 0 },
      new Set(),
      null,
    );
    expect(target).toMatchObject({ kind: "action", x: 30, z: 0 });
    expect(target?.stop).toBeLessThan(3);
  });

  it("prefers the objective the player picked and hides when one is in reach", () => {
    const actions = [placed("next", 30, false), placed("picked", 60, false)];
    expect(
      pickGuideTarget(actions, [], state, { x: 0, z: 0 }, new Set(), actionKey(actions[1])),
    ).toMatchObject({ x: 60 });
    expect(
      pickGuideTarget([placed("here", 1, true), placed("far", 40, false)], [], state, { x: 0, z: 0 }, new Set(), null),
    ).toBeNull();
  });

  it("falls back to the nearest source of a missing material, skipping depleted nodes", () => {
    const bushes = RESOURCE_NODES.filter((node) => node.kind === "bush");
    const origin = { x: bushes[0].x + 0.5, z: bushes[0].z };
    const target = pickGuideTarget(
      [{ ...placed("craft", 0, false, true), point: null, inRange: true }],
      [{ item: "fiber", missing: 2 }],
      state,
      origin,
      new Set([bushes[0].id]),
      null,
    );
    expect(target).toMatchObject({ kind: "resource", resource: "bush", item: "fiber" });
    expect(target?.id).not.toBe(`node:${bushes[0].id}`);
  });

  it("does not mistake optional community work for a blocked quest", () => {
    const optional = { ...placed("filter", 12, false, true), optional: true, cost: { wood: 6 } };
    expect(missingMaterials([optional], {})).toEqual([]);
    const target = pickGuideTarget(
      [{ ...placed("optional", 20, false), optional: true }],
      [{ item: "wood", missing: 2 }],
      state,
      { x: 0, z: 0 },
      new Set(),
      null,
    );
    expect(target?.kind).toBe("resource");
  });

  it("guides toward inputs when a required crafted material cannot yet be made", () => {
    const project = { ...placed("advance_chapter", 12, false, true), cost: { plank: 6 } };
    const craft = { ...placed("craft_item", 5, false, true), target: "plank", cost: { wood: 2 } };
    expect(missingMaterials([project, craft], {})).toEqual([{ item: "wood", missing: 2 }]);
  });

  it("guides to fiber for missing rope only until one rope can be crafted", () => {
    const optional = { ...placed("explore", 20, false), optional: true };
    const argumentsFor = (fiber: number): Parameters<typeof pickGuideTarget> => [
      [optional],
      [{ item: "rope", missing: 2 }],
      { equipment: {}, inventory: { fiber } },
      { x: 0, z: 0 },
      new Set<string>(),
      null,
    ];
    expect(pickGuideTarget(...argumentsFor(2))).toMatchObject({
      kind: "resource", resource: "bush", item: "fiber",
    });
    expect(pickGuideTarget(...argumentsFor(3))).toMatchObject({ kind: "action" });
  });

  it("guides to raw inputs for planks and cloth until the recipe is affordable", () => {
    const choose = (item: string, inventory: Record<string, number>) =>
      pickGuideTarget([], [{ item, missing: 1 }], { equipment: {}, inventory },
        { x: 0, z: 0 }, new Set(), null);
    expect(choose("plank", { wood: 1 })).toMatchObject({ kind: "resource", item: "wood" });
    expect(choose("plank", { wood: 2 })).toBeNull();
    expect(choose("cloth", { fiber: 3 })).toMatchObject({ kind: "resource", item: "fiber" });
    expect(choose("cloth", { fiber: 4 })).toBeNull();
  });
});
