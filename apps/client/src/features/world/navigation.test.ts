import { describe, expect, it } from "vitest";
import { CHAPTER_QUESTS } from "../../shared/game-data/chapter-quests";
import {
  CAMP_ANCHORS,
  campSitePosition,
  CAVE_COLLIDERS,
  CAVE_DEEP,
  CAVE_ENTRANCE,
  CAVE_SHALLOW,
  CAVE_WATER_MARKS,
  ISLAND_BOUND_X,
  ISLAND_BOUND_Z,
  ISLAND_RADIUS_X,
  ISLAND_RADIUS_Z,
  LAKE_SHORE,
  LAKE_WATER_MARKS,
  LAGOON_CENTER,
  LAGOON_RAFT_RADIUS,
  LATER_QUEST_POINTS,
  LATER_QUEST_NODES,
  NATIVE_PLOTS,
  REGIONS,
  RESOURCE_NODES,
  WESTERN_CLIFF_FALL_ZONE,
  getInteractionPoint,
  distance,
  isInsideIsland,
  isLagoonWalkable,
} from "../../shared/game-data/world-layout";
import {
  PLAYER_RADIUS,
  ObstacleIndex,
  buildNavGrid,
  findPath,
  isSafeCliffNavigationPoint,
  isSafeLagoonNavigationPoint,
  resolveMove,
  type Obstacle,
} from "./navigation";

const open = () => true;

function walk(
  start: { x: number; z: number },
  direction: { x: number; z: number },
  obstacles: ObstacleIndex,
  steps: number,
) {
  let position = start;
  for (let step = 0; step < steps; step += 1) {
    position = resolveMove(
      position,
      { x: position.x + direction.x * 0.1, z: position.z + direction.z * 0.1 },
      obstacles,
      open,
    );
  }
  return position;
}

describe("movement collision", () => {
  it("slides around a trunk instead of stopping when walking slightly off-centre into it", () => {
    const tree = new ObstacleIndex([{ id: "tree", x: 0, z: 0, radius: 0.42 }]);
    const end = walk({ x: 0.05, z: -3 }, { x: 0, z: 1 }, tree, 60);
    expect(end.z).toBeGreaterThan(1.5);
    expect(Math.hypot(end.x, end.z)).toBeGreaterThanOrEqual(0.42 + PLAYER_RADIUS - 1e-6);
  });

  it("never ends a step inside an obstacle", () => {
    const rocks = new ObstacleIndex([
      { id: "a", x: 0, z: 0, radius: 1.15 },
      { id: "b", x: 1.6, z: 0.4, radius: 0.42 },
    ]);
    const end = walk({ x: -3, z: 0.2 }, { x: 1, z: 0 }, rocks, 80);
    expect(rocks.blocks(end.x, end.z, PLAYER_RADIUS - 0.03)).toBe(false);
  });
});

describe("starting inside a building", () => {
  it("lets the player walk out in any direction that does not go deeper", () => {
    const shelter = new ObstacleIndex([
      { id: "s:0", x: -0.6, z: 0, radius: 1.2 },
      { id: "s:1", x: 0, z: 0, radius: 1.2 },
      { id: "s:2", x: 0.6, z: 0, radius: 1.2 },
    ]);
    for (const direction of [
      { x: 1, z: 0 },
      { x: 0, z: 1 },
      { x: -1, z: 0 },
      { x: 0, z: -1 },
    ]) {
      const end = walk({ x: 0.1, z: 0.2 }, direction, shelter, 40);
      expect(shelter.blocks(end.x, end.z, PLAYER_RADIUS - 0.03)).toBe(false);
    }
  });
});

describe("route finding", () => {
  it("finds a route from the Q16 tablet back to An", () => {
    const radii = { tree: 0.42, palm: 0.32, rock: 1.15, iron: 0.95 } as const;
    const obstacles: Obstacle[] = RESOURCE_NODES.flatMap((node) => {
      const radius = node.kind in radii ? radii[node.kind as keyof typeof radii] : 0;
      return radius ? [{ id: node.id, x: node.x, z: node.z, radius }] : [];
    });
    obstacles.push(...CAVE_COLLIDERS);
    const grid = buildNavGrid(
      { minX: -ISLAND_BOUND_X, maxX: ISLAND_BOUND_X, minZ: -ISLAND_BOUND_Z, maxZ: ISLAND_BOUND_Z },
      obstacles,
      isInsideIsland,
    );
    const target = getInteractionPoint(
      { profile: { landingRegion: "west" }, flags: { campRegion: "west" } },
      "advance_chapter", "q16_an",
    )!;
    expect(findPath(grid, LATER_QUEST_POINTS.tablet, target, target.radius - 0.15)).not.toBeNull();
  });

  it("reaches the Q14 boarding point on foot without crossing the restricted lagoon", () => {
    const grid = buildNavGrid(
      { minX: -ISLAND_BOUND_X, maxX: ISLAND_BOUND_X, minZ: -ISLAND_BOUND_Z, maxZ: ISLAND_BOUND_Z },
      [],
      (x, z) => isInsideIsland(x, z) && isSafeLagoonNavigationPoint({ x, z }),
    );
    const target = getInteractionPoint(
      { profile: { landingRegion: "west" }, flags: { campRegion: "west" } },
      "advance_chapter", "q14_board",
    )!;
    expect(distance(target, LAGOON_CENTER)).toBeLessThan(LAGOON_RAFT_RADIUS);
    for (const region of REGIONS) {
      const path = findPath(grid, CAMP_ANCHORS[region], target, 1);
      expect(path, region).not.toBeNull();
      let previous = CAMP_ANCHORS[region];
      for (const next of path!) {
        for (let t = 0; t <= 1; t += 0.01) {
          expect(isLagoonWalkable({
            x: previous.x + (next.x - previous.x) * t,
            z: previous.z + (next.z - previous.z) * t,
          }), region).toBe(true);
        }
        previous = next;
      }
      expect(distance(path!.at(-1)!, target)).toBeLessThanOrEqual(1);
    }
  });

  it("routes to Q11 cliff objectives without crossing the unsecured fall zone", () => {
    const radii = { tree: 0.42, palm: 0.32, rock: 1.15, iron: 0.95 } as const;
    const obstacles = RESOURCE_NODES.flatMap((node) => {
      const radius = node.kind in radii ? radii[node.kind as keyof typeof radii] : 0;
      return radius ? [{ id: node.id, x: node.x, z: node.z, radius }] : [];
    });
    const grid = buildNavGrid(
      { minX: -ISLAND_BOUND_X, maxX: ISLAND_BOUND_X, minZ: -ISLAND_BOUND_Z, maxZ: ISLAND_BOUND_Z },
      obstacles,
      (x, z) => isInsideIsland(x, z) && isSafeCliffNavigationPoint({ x, z }, true),
    );
    for (const region of REGIONS) {
      const state = { profile: { landingRegion: region }, flags: { campRegion: region } };
      for (const [action, target] of [
        ["clear_cliff_rock", undefined],
        ["gather_node", "q11_rock_a"],
        ["gather_node", "q11_rope_cache"],
        ["secure_cliff_route", undefined],
      ] as const) {
        const point = getInteractionPoint(state, action, target)!;
        const path = findPath(grid, CAMP_ANCHORS[region], point, point.radius - 0.15);
        expect(path, `${region}:${action}:${target}`).not.toBeNull();
        let previous = CAMP_ANCHORS[region];
        for (const next of path!) {
          for (let t = 0; t <= 1; t += 0.01) {
            const sample = { x: previous.x + (next.x - previous.x) * t, z: previous.z + (next.z - previous.z) * t };
            expect(distance(sample, WESTERN_CLIFF_FALL_ZONE)).toBeGreaterThan(WESTERN_CLIFF_FALL_ZONE.radius);
          }
          previous = next;
        }
        expect(distance(path!.at(-1)!, point)).toBeLessThan(point.radius);
      }
    }
    expect(isSafeCliffNavigationPoint(WESTERN_CLIFF_FALL_ZONE, true)).toBe(false);
    expect(isSafeCliffNavigationPoint(WESTERN_CLIFF_FALL_ZONE, false)).toBe(true);
  });

  it("uses the same reachable shelter interaction area for Q01, Q05 and Q28", () => {
    for (const region of REGIONS) {
      const state = { profile: { landingRegion: region }, flags: { campRegion: region } };
      for (const [action, target, choice] of [
        ["build_shelter", undefined, undefined],
        ["rest_at_camp", undefined, undefined],
        ["start_storm", undefined, undefined],
        ["advance_chapter", "q28_plan_shelter", undefined],
        ["advance_chapter", "q28_repair", "shelter"],
      ] as const) {
        expect(getInteractionPoint(state, action, target, choice)).toMatchObject({
          ...campSitePosition(region, "shelter"), id: "camp:shelter", radius: 3,
        });
      }
    }
  });

  it("routes around a wall of trees with a gap", () => {
    const wall: Obstacle[] = [];
    for (let x = -10; x <= 10; x += 1) {
      if (x === 6) continue;
      wall.push({ id: `t${x}`, x, z: 0, radius: 0.42 });
    }
    const grid = buildNavGrid({ minX: -15, maxX: 15, minZ: -15, maxZ: 15 }, wall, open);
    const path = findPath(grid, { x: 0, z: -6 }, { x: 0, z: 6 });
    expect(path).not.toBeNull();
    expect(path?.at(-1)).toEqual({ x: 0, z: 6 });
    // The only way through is the gap near x = 6.
    expect(path?.some((point) => Math.abs(point.x - 6) < 1.5 && Math.abs(point.z) < 1.5)).toBe(true);
    const index = new ObstacleIndex(wall);
    let previous = { x: 0, z: -6 };
    for (const point of path ?? []) {
      for (let t = 0; t <= 1; t += 0.05) {
        const x = previous.x + (point.x - previous.x) * t;
        const z = previous.z + (point.z - previous.z) * t;
        expect(index.blocks(x, z)).toBe(false);
      }
      previous = point;
    }
  });

  it("returns null when the destination is walled off", () => {
    const ring: Obstacle[] = [];
    for (let angle = 0; angle < Math.PI * 2; angle += 0.2) {
      ring.push({ id: `r${angle}`, x: Math.cos(angle) * 4, z: Math.sin(angle) * 4, radius: 0.6 });
    }
    const grid = buildNavGrid({ minX: -10, maxX: 10, minZ: -10, maxZ: 10 }, ring, open);
    expect(findPath(grid, { x: -8, z: -8 }, { x: 0, z: 0 })).toBeNull();
  });

  it("routes to a reachable part of an interaction area even when its centre is walled off", () => {
    const wall = Array.from({ length: 21 }, (_, index) => ({
      id: `wall${index}`, x: 0, z: index - 10, radius: 0.6,
    }));
    const grid = buildNavGrid({ minX: -10, maxX: 10, minZ: -10, maxZ: 10 }, wall, open);
    const from = { x: -8, z: 0 };
    const target = { x: 1, z: 0 };
    expect(findPath(grid, from, target)).toBeNull();
    const path = findPath(grid, from, target, 4);
    expect(path).not.toBeNull();
    expect(distance(path!.at(-1)!, target)).toBeLessThanOrEqual(4);
    expect(path!.at(-1)!.x).toBeLessThan(0);
    expect(findPath(grid, from, target, 1)).toBeNull();
  });

  it("reports an already reachable target without requiring a path through obstacles", () => {
    const grid = buildNavGrid({ minX: -3, maxX: 3, minZ: -3, maxZ: 3 },
      [{ id: "rock", x: 0, z: 0, radius: 2 }], open);
    const from = { x: 1, z: 0 };
    expect(findPath(grid, from, { x: 0, z: 0 }, 1)).toEqual([from]);
  });

  it("finds island-wide routes between distant points quickly", () => {
    const trees = RESOURCE_NODES.filter((node) => node.kind === "tree").map((node) => ({
      id: node.id,
      x: node.x,
      z: node.z,
      radius: 0.42,
    }));
    const grid = buildNavGrid({ minX: -90, maxX: 90, minZ: -65, maxZ: 65 }, trees, isInsideIsland);
    const started = performance.now();
    const path = findPath(grid, { x: -60, z: 10 }, { x: 60, z: -20 });
    expect(path).not.toBeNull();
    expect(performance.now() - started).toBeLessThan(150);
  });

  it("reaches each later-quest landmark from every camp through existing resource obstacles", () => {
    const radii = { tree: 0.42, palm: 0.32, rock: 1.15, iron: 0.95 } as const;
    const obstacles = RESOURCE_NODES.flatMap((node) => {
      const radius = node.kind in radii ? radii[node.kind as keyof typeof radii] : 0;
      return radius ? [{ id: node.id, x: node.x, z: node.z, radius }] : [];
    });
    const grid = buildNavGrid({ minX: -90, maxX: 90, minZ: -65, maxZ: 65 }, obstacles, isInsideIsland);
    for (const region of REGIONS) {
      for (const point of Object.values(LATER_QUEST_POINTS)) {
        const path = findPath(grid, CAMP_ANCHORS[region], point);
        expect(path).not.toBeNull();
        expect(distance(path!.at(-1)!, point)).toBeLessThan(3);
      }
    }
  });

  it("places later-quest supplies and camp actions inside the playable island for every region", () => {
    for (const region of REGIONS) {
      const state = { profile: { landingRegion: region }, flags: { campRegion: region } };
      for (const target of Object.keys(LATER_QUEST_NODES)) {
        const point = getInteractionPoint(state, "gather_node", target);
        expect(point, target).not.toBeNull();
        expect(isInsideIsland(point!.x, point!.z)).toBe(true);
      }
      for (const action of ["build_garden_bed", "build_fortified_house", "assign_villager", "escort_duy", "build_water_filter"]) {
        const point = getInteractionPoint(state, action);
        expect(point, `${region}:${action}`).not.toBeNull();
        expect(isInsideIsland(point!.x, point!.z), `${region}:${action}`).toBe(true);
      }
      for (const steps of Object.values(CHAPTER_QUESTS)) {
        for (const step of steps) {
          const point = getInteractionPoint(state, "advance_chapter", step.id);
          expect(point, `${region}:${step.id}`).not.toBeNull();
          expect(isInsideIsland(point!.x, point!.z), `${region}:${step.id}`).toBe(true);
        }
      }
    }
  });

  it("can route to both EX01 tracks from each camp", () => {
    const radii = { tree: 0.42, palm: 0.32, rock: 1.15, iron: 0.95 } as const;
    const obstacles = RESOURCE_NODES.flatMap((node) => {
      const radius = node.kind in radii ? radii[node.kind as keyof typeof radii] : 0;
      return radius ? [{ id: node.id, x: node.x, z: node.z, radius }] : [];
    });
    const grid = buildNavGrid({ minX: -90, maxX: 90, minZ: -65, maxZ: 65 }, obstacles, isInsideIsland);
    for (const landingRegion of REGIONS) {
      for (const campRegion of REGIONS) {
        const state = { profile: { landingRegion }, flags: { campRegion } };
        for (const target of ["ex01_track_a", "ex01_track_b"]) {
          const point = getInteractionPoint(state, "advance_exploration", target)!;
          const path = findPath(grid, CAMP_ANCHORS[campRegion], point);
          expect(path, `${landingRegion}:${campRegion}:${target}`).not.toBeNull();
          expect(distance(path!.at(-1)!, point)).toBeLessThan(point.radius);
        }
      }
    }
  });

  it("can reach expanded regions from every camp", () => {
    const radii = { tree: 0.42, palm: 0.32, rock: 1.15, iron: 0.95 } as const;
    const obstacles = RESOURCE_NODES.flatMap((node) => {
      const radius = node.kind in radii ? radii[node.kind as keyof typeof radii] : 0;
      return radius ? [{ id: node.id, x: node.x, z: node.z, radius }] : [];
    });
    const grid = buildNavGrid({
      minX: -ISLAND_BOUND_X, maxX: ISLAND_BOUND_X,
      minZ: -ISLAND_BOUND_Z, maxZ: ISLAND_BOUND_Z,
    }, obstacles, isInsideIsland);
    for (const region of REGIONS) {
      const lakePath = findPath(grid, CAMP_ANCHORS[region], LAKE_SHORE);
      expect(lakePath, `${region}:lake`).not.toBeNull();
      expect(distance(lakePath!.at(-1)!, LAKE_SHORE)).toBeLessThan(3);
      for (const [side, mark] of Object.entries(LAKE_WATER_MARKS)) {
        const path = findPath(grid, CAMP_ANCHORS[region], mark);
        expect(path, `${region}:water-marker:${side}`).not.toBeNull();
        expect(distance(path!.at(-1)!, mark)).toBeLessThan(3);
      }
      for (const [name, plot] of Object.entries(NATIVE_PLOTS)) {
        const path = findPath(grid, CAMP_ANCHORS[region], plot);
        expect(path, `${region}:native:${name}`).not.toBeNull();
        expect(distance(path!.at(-1)!, plot)).toBeLessThan(3);
      }
      for (const angle of [-2.3, -0.8, 0.9, 2.3]) {
        const target = {
          x: ISLAND_RADIUS_X * 1.65 * Math.cos(angle),
          z: ISLAND_RADIUS_Z * 1.65 * Math.sin(angle),
        };
        expect(isInsideIsland(target.x, target.z)).toBe(true);
        const path = findPath(grid, CAMP_ANCHORS[region], target);
        expect(path, `${region}:${angle}`).not.toBeNull();
        expect(distance(path!.at(-1)!, target)).toBeLessThan(3);
      }
    }
  });

  it("reaches both cave chambers through the entrance without blocking saved resources", () => {
    const radii = { tree: 0.42, palm: 0.32, rock: 1.15, iron: 0.95 } as const;
    const obstacles = RESOURCE_NODES.flatMap((node) => {
      const radius = node.kind in radii ? radii[node.kind as keyof typeof radii] : 0;
      return radius ? [{ id: node.id, x: node.x, z: node.z, radius }] : [];
    });
    const grid = buildNavGrid({
      minX: -ISLAND_BOUND_X, maxX: ISLAND_BOUND_X,
      minZ: -ISLAND_BOUND_Z, maxZ: ISLAND_BOUND_Z,
    }, [...obstacles, ...CAVE_COLLIDERS], isInsideIsland);
    for (const region of REGIONS) {
      expect(findPath(grid, CAMP_ANCHORS[region], CAVE_ENTRANCE), region).not.toBeNull();
    }
    for (const [from, to] of [[CAVE_ENTRANCE, CAVE_SHALLOW], [CAVE_SHALLOW, CAVE_DEEP]] as const) {
      const path = findPath(grid, from, to);
      expect(path).not.toBeNull();
      expect(distance(path!.at(-1)!, to)).toBeLessThan(3);
    }
    const state = { profile: { landingRegion: "north" as const }, flags: {} };
    for (const target of ["ex06_warning", "ex06_retreat", "ex06_survey", "ex06_observe"]) {
      const point = getInteractionPoint(state, "advance_exploration", target)!;
      const path = findPath(grid, CAMP_ANCHORS.north, point);
      expect(path, target).not.toBeNull();
      expect(distance(path!.at(-1)!, point)).toBeLessThan(point.radius);
    }
    for (const [name, mark] of Object.entries(CAVE_WATER_MARKS)) {
      const path = findPath(grid, CAVE_ENTRANCE, mark);
      expect(path, name).not.toBeNull();
      expect(distance(path!.at(-1)!, mark)).toBeLessThan(3);
    }
    const iron = RESOURCE_NODES.find((node) => node.id === "exp-iron-17")!;
    expect(findPath(grid, CAVE_ENTRANCE, iron)).not.toBeNull();
  });
});
