import { describe, expect, it } from "vitest";
import { RESOURCE_KINDS, RESOURCE_NODES, distance } from "../../shared/game-data/world-layout";
import { nodeForInteraction, nodeInReach } from "./resource-hints";

describe("nearby resource selection", () => {
  it("prefers an in-range guided resource but not one that is depleted or out of range", () => {
    const pair = RESOURCE_NODES.flatMap((preferred) =>
      RESOURCE_NODES
        .filter((other) => other.id !== preferred.id &&
          distance(preferred, other) < RESOURCE_KINDS[preferred.kind].radius)
        .map((other) => ({ preferred, other })),
    )[0];
    expect(pair).toBeDefined();
    const { preferred, other } = pair;
    expect(nodeInReach(other, new Set(), preferred.id)?.id).toBe(preferred.id);
    expect(nodeInReach(other, new Set([preferred.id]), preferred.id)?.id).toBe(other.id);
    expect(nodeInReach({ x: 10000, z: 10000 }, new Set(), preferred.id)).toBeUndefined();
    expect(nodeInReach(other, new Set())?.id).toBe(other.id);
  });

  it("prioritizes only the guided resource over an action in range", () => {
    const node = RESOURCE_NODES[0];
    expect(nodeForInteraction(node, new Set(), node.id, true)?.id).toBe(node.id);
    expect(nodeForInteraction(node, new Set(), undefined, true)).toBeUndefined();
    expect(nodeForInteraction(node, new Set([node.id]), node.id, true)).toBeUndefined();
    const distant = RESOURCE_NODES.find((other) =>
      distance(node, other) > RESOURCE_KINDS[other.kind].radius)!;
    expect(nodeForInteraction(node, new Set(), distant.id, true)).toBeUndefined();
    expect(nodeForInteraction(node, new Set(), distant.id, false)?.id).toBe(node.id);
  });
});
