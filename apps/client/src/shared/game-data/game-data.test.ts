import clientErrorCodes from "./error-codes.ts?raw";
import serverErrorCodes from "../../../../server/src/common/error-codes.ts?raw";
import clientItems from "./items.ts?raw";
import serverItems from "../../../../server/src/game/items.ts?raw";
import clientAssignments from "./helper-assignments.ts?raw";
import serverAssignments from "../../../../server/src/game/helper-assignments.ts?raw";
import clientLayout from "./world-layout.ts?raw";
import serverLayout from "../../../../server/src/game/world-layout.ts?raw";
import clientChapters from "./chapter-quests.ts?raw";
import serverChapters from "../../../../server/src/game/chapter-quests.ts?raw";
import clientVoyage from "./voyage.ts?raw";
import serverVoyage from "../../../../server/src/game/voyage.ts?raw";
import clientHarbor from "./harbor-layout.ts?raw";
import serverHarbor from "../../../../server/src/social/harbor-layout.ts?raw";
import { describe, expect, it } from "vitest";
import { usedSlots } from "./items";
import { availableHelperNode } from "./helper-assignments";
import { CROP_CATALOG, cropGrowthSeconds } from "./chapter-quests";
import {
  CAMP_ANCHORS,
  CAMP_OFFSETS,
  ISLAND_BOUND_X,
  ISLAND_BOUND_Z,
  LAKE_CENTER,
  LAKE_SHORE,
  REGIONS,
  RESOURCE_NODES,
  WALKABLE_ISLAND_FACTOR,
  WORLD_POINTS,
  campSitePosition,
  distance,
  getInteractionPoint,
  isInsideIsland,
  islandEllipse,
  streamCrossingAt,
  type CampSite,
} from "./world-layout";

describe("shared game data", () => {
  it("identifies the three constructed stream crossings", () => {
    expect(streamCrossingAt({ x: -18.5, z: -10 }, new Set(["stream_handrail"]))?.id)
      .toBe("camp_handrail");
    expect(streamCrossingAt({ x: -18.5, z: -10 }, new Set())).toBeNull();
  });

  it("provides distinct crop varieties and growth durations", () => {
    expect(Object.keys(CROP_CATALOG)).toEqual(["carrot", "corn", "herb", "greenhouse"]);
    expect(cropGrowthSeconds("herb")).toBe(20 * 60);
    expect(cropGrowthSeconds("corn")).toBe(30 * 60);
  });

  it("is identical to the server copies used for authoritative validation", () => {
    expect(clientLayout).toBe(serverLayout);
    expect(clientItems).toBe(serverItems);
    expect(clientAssignments).toBe(serverAssignments);
    expect(clientErrorCodes).toBe(serverErrorCodes);
    expect(clientChapters).toBe(serverChapters);
    expect(clientVoyage).toBe(serverVoyage);
    expect(clientHarbor).toBe(serverHarbor);
  });

  it("chooses the nearest available helper resource within range for every camp", () => {
    for (const region of REGIONS) {
      for (const job of ["wood", "stone"] as const) {
        const nodes = RESOURCE_NODES.filter((node) =>
          node.kind === (job === "wood" ? "tree" : "rock") &&
          distance(node, CAMP_ANCHORS[region]) <= 60,
        ).sort((a, b) => distance(a, CAMP_ANCHORS[region]) - distance(b, CAMP_ANCHORS[region]));
        expect(nodes.length).toBeGreaterThan(1);
        const depleted = { [nodes[0].id]: { respawnAt: 11 } };
        expect(availableHelperNode(job, region, depleted, 10)?.id).toBe(nodes[1].id);
        expect(availableHelperNode(job, region, depleted, 11)?.id).toBe(nodes[0].id);
      }
    }
  });

  it("limits helper resource selection to the chosen radius without consuming farther nodes", () => {
    const trees = RESOURCE_NODES.filter((node) => node.kind === "tree");
    const between = trees.find((node) => {
      const gap = distance(node, CAMP_ANCHORS.north);
      return gap > 15 && gap <= 30;
    });
    expect(between).toBeDefined();
    const nodes = Object.fromEntries(trees.map((node) =>
      [node.id, { respawnAt: node.id === between?.id ? null : 200 }]));
    expect(availableHelperNode("wood", "north", nodes, 0, "range_15")).toBeUndefined();
    expect(availableHelperNode("wood", "north", nodes, 0, "range_30")?.id).toBe(between?.id);
    expect(availableHelperNode("wood", "north", nodes, 0)?.id).toBe(between?.id);
    nodes[between!.id].respawnAt = 100;
    expect(availableHelperNode("wood", "north", nodes, 99, "range_30")).toBeUndefined();
    expect(availableHelperNode("wood", "north", nodes, 100, "range_30")?.id).toBe(between?.id);
  });

  it("keeps resource nodes on land and clear of camps and quest points", () => {
    const landmarks = [
      ...Object.values(WORLD_POINTS),
      ...REGIONS.flatMap((region) =>
        (Object.keys(CAMP_OFFSETS) as CampSite[]).map((site) =>
          campSitePosition(region, site),
        ),
      ),
    ];
    const misplaced = RESOURCE_NODES.filter(
      (node) =>
        !isInsideIsland(node.x, node.z) ||
        landmarks.some(
          (point) => Math.hypot(point.x - node.x, point.z - node.z) < 2.5,
        ),
    );
    expect(misplaced).toEqual([]);
    expect(new Set(RESOURCE_NODES.map((node) => node.id)).size).toBe(
      RESOURCE_NODES.length,
    );
    expect(RESOURCE_NODES.filter((node) => node.kind === "iron").length).toBeGreaterThanOrEqual(6);
  });

  it("adds roughly four times the original walkable area without removing old land", () => {
    let oldArea = 0;
    let newArea = 0;
    for (let x = -ISLAND_BOUND_X; x <= ISLAND_BOUND_X; x += 2) {
      for (let z = -ISLAND_BOUND_Z; z <= ISLAND_BOUND_Z; z += 2) {
        const wasLand = islandEllipse(x, z) <= WALKABLE_ISLAND_FACTOR;
        const isLand = isInsideIsland(x, z);
        if (wasLand) {
          oldArea += 1;
          expect(isLand, `${x}:${z}`).toBe(true);
        }
        if (isLand) newArea += 1;
      }
    }
    expect(newArea / oldArea).toBeGreaterThan(3.8);
    expect(newArea / oldArea).toBeLessThan(4.2);
  });

  it("places the shallow lake clear of legacy resources and its shore on land", () => {
    expect(RESOURCE_NODES.slice(0, 318).every((node) =>
      Math.hypot(node.x - LAKE_CENTER.x, node.z - LAKE_CENTER.z) > 10,
    )).toBe(true);
    expect(isInsideIsland(LAKE_SHORE.x, LAKE_SHORE.z)).toBe(true);
  });

  it("binds gathering to the node and camp crafting to the planning board", () => {
    const state = {
      profile: { landingRegion: "north" as const },
      flags: { campRegion: "east" },
    };
    const tree = RESOURCE_NODES.find((node) => node.kind === "tree");
    expect(getInteractionPoint(state, "gather_resource", tree?.id)).toMatchObject({
      x: tree?.x,
      z: tree?.z,
      label: "Cây rừng",
    });
    expect(getInteractionPoint(state, "craft_item", "plank")).toMatchObject(
      campSitePosition("east", "planning_board"),
    );
    expect(getInteractionPoint(state, "craft_item", "rope")).toBeNull();
  });

  it("counts bag slots by stack size", () => {
    expect(usedSlots({ wood: 99, stone: 100, clean_water: 21, stone_axe: 2 })).toBe(
      1 + 2 + 2 + 2,
    );
  });
});
