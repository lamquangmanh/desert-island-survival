import { describe, expect, it } from "vitest";
import { CAMP_ANCHORS, ISLAND_RADIUS_X, ISLAND_RADIUS_Z, LANDING_POSITIONS, LATER_QUEST_POINTS, LAKE_CENTER, LAKE_SHORE, LAKE_WATER_MARKS, LAGOON_CENTER, LAGOON_RAFT_RADIUS, LAGOON_WATER_RADIUS, NATIVE_PLOTS, RESOURCE_NODES, WALKABLE_ISLAND_FACTOR, WORLD_POINTS, distance, isInsideIsland, isInsideRaftArea, islandCoastScale } from "../../shared/game-data/world-layout";
import { BANANA_TREES, FERNS, LAKE_FROG, LAKE_LILYPADS, STREAM_BAMBOO, STREAM_POINTS, beachBlend, streamDistance, terrainHeight } from "./terrain";

describe("beach coloring", () => {
  it("keeps the raft's navigable area and boarding point over the lagoon basin", () => {
    const waterHeight = terrainHeight(LAGOON_CENTER.x, LAGOON_CENTER.z) + 0.43;
    expect(LAGOON_WATER_RADIUS - LAGOON_RAFT_RADIUS).toBeGreaterThanOrEqual(2);
    expect(isInsideRaftArea(LATER_QUEST_POINTS.lagoon_board)).toBe(true);
    expect(distance(LATER_QUEST_POINTS.lagoon_safe, LAGOON_CENTER) - LAGOON_RAFT_RADIUS).toBeLessThan(3);
    expect(terrainHeight(LATER_QUEST_POINTS.lagoon_safe.x, LATER_QUEST_POINTS.lagoon_safe.z)).toBeGreaterThan(waterHeight);
    expect(RESOURCE_NODES.every((node) => distance(node, LAGOON_CENTER) >= LAGOON_WATER_RADIUS + 1)).toBe(true);
    expect([...BANANA_TREES, ...FERNS, ...STREAM_BAMBOO].every((node) =>
      distance(node, LAGOON_CENTER) >= LAGOON_WATER_RADIUS)).toBe(true);
    for (let radius = 0; radius <= LAGOON_WATER_RADIUS; radius += 1) {
      for (let angle = 0; angle < 360; angle += 10) {
        const x = LAGOON_CENTER.x + radius * Math.cos(angle * Math.PI / 180);
        const z = LAGOON_CENTER.z + radius * Math.sin(angle * Math.PI / 180);
        expect(terrainHeight(x, z)).toBeLessThan(waterHeight);
        if (radius < LAGOON_RAFT_RADIUS) expect(isInsideRaftArea({ x, z })).toBe(true);
      }
    }
    expect(isInsideRaftArea({ x: LAGOON_CENTER.x + LAGOON_RAFT_RADIUS + 0.01, z: LAGOON_CENTER.z })).toBe(false);
  });

  it("transitions from inland grass to sand on the walkable coast", () => {
    const blendAt = (factor: number) => {
      const x = ISLAND_RADIUS_X * islandCoastScale(0) * Math.sqrt(factor);
      return beachBlend(x, 0, terrainHeight(x, 0));
    };
    expect(blendAt(0.65)).toBe(0);
    expect(blendAt(0.8)).toBeGreaterThan(0);
    expect(blendAt(0.88)).toBe(1);
  });

  describe("lake stream", () => {
    it("keeps new land decoration away from water, camps, objectives and resources", () => {
      expect(BANANA_TREES.length).toBeGreaterThanOrEqual(3);
      expect(FERNS.length).toBeGreaterThanOrEqual(3);
      const landmarks = [...Object.values(WORLD_POINTS), ...Object.values(LATER_QUEST_POINTS),
        ...Object.values(LAKE_WATER_MARKS), ...Object.values(NATIVE_PLOTS),
        ...Object.values(LANDING_POSITIONS), LAKE_SHORE];
      for (const point of [...BANANA_TREES, ...FERNS]) {
        expect(isInsideIsland(point.x, point.z)).toBe(true);
        expect(Math.hypot((point.x - LAKE_CENTER.x) / 8, (point.z - LAKE_CENTER.z) / 6)).toBeGreaterThanOrEqual(1.15);
        expect(streamDistance(point.x, point.z)).toBeGreaterThanOrEqual(3.5);
        expect(landmarks.every((landmark) => distance(point, landmark) >= 6)).toBe(true);
        expect(Object.values(CAMP_ANCHORS).every((camp) => distance(point, camp) >= 13)).toBe(true);
        expect(RESOURCE_NODES.every((node) => distance(point, node) >= 3.5)).toBe(true);
        expect(STREAM_BAMBOO.every((bamboo) => distance(point, bamboo) >= 3)).toBe(true);
      }
    });

    it("keeps lily pads on the lake and the frog on the shore", () => {
      for (const point of LAKE_LILYPADS) {
        expect(Math.hypot((point.x - LAKE_CENTER.x) / 8, (point.z - LAKE_CENTER.z) / 6)).toBeLessThan(0.9);
        for (let step = 0; step < 100; step += 1) {
          const angle = step * 2 * Math.PI / 100;
          expect(distance(point, { x: LAKE_CENTER.x + Math.cos(angle) * 2.5, z: LAKE_CENTER.z + Math.sin(angle) * 1.5 })).toBeGreaterThan(1.2);
        }
      }
      expect(Math.hypot((LAKE_FROG.x - LAKE_CENTER.x) / 8, (LAKE_FROG.z - LAKE_CENTER.z) / 6)).toBeGreaterThan(1);
      expect(terrainHeight(LAKE_FROG.x, LAKE_FROG.z)).toBeGreaterThan(0.8);
      expect(RESOURCE_NODES.every((node) => distance(LAKE_FROG, node) >= 2)).toBe(true);
    });

    it("places decorative bamboo on both banks away from resources and landmarks", () => {
      expect(STREAM_BAMBOO.length).toBeGreaterThanOrEqual(4);
      expect(STREAM_BAMBOO.some((point) => point.x < -18)).toBe(true);
      expect(STREAM_BAMBOO.some((point) => point.x > -15)).toBe(true);
      const landmarks = [...Object.values(WORLD_POINTS), ...Object.values(LATER_QUEST_POINTS),
        ...Object.values(LAKE_WATER_MARKS), ...Object.values(NATIVE_PLOTS),
        ...Object.values(LANDING_POSITIONS), LAKE_SHORE];
      for (const point of STREAM_BAMBOO) {
        expect(isInsideIsland(point.x, point.z)).toBe(true);
        expect(streamDistance(point.x, point.z)).toBeGreaterThanOrEqual(3.5);
        expect(streamDistance(point.x, point.z)).toBeLessThanOrEqual(8);
        expect(landmarks.every((landmark) => distance(point, landmark) >= 5)).toBe(true);
        expect(Object.values(CAMP_ANCHORS).every((camp) => distance(point, camp) >= 12)).toBe(true);
        expect(RESOURCE_NODES.every((node) => distance(point, node) >= 2.5)).toBe(true);
      }
    });

    it("joins the freshwater source to the lake with a shallow continuous bed", () => {
      for (let index = 1; index < STREAM_POINTS.length; index += 1) {
        const a = STREAM_POINTS[index - 1];
        const b = STREAM_POINTS[index];
        for (let step = 0; step <= 10; step += 1) {
          const x = a.x + (b.x - a.x) * step / 10;
          const z = a.z + (b.z - a.z) * step / 10;
          expect(streamDistance(x, z)).toBeCloseTo(0);
          expect(terrainHeight(x, z)).toBeCloseTo(0.6);
        }
      }
    });
  });

  it("keeps the color blend within bounds on low and elevated ground", () => {
    expect(beachBlend(0, 0, -2)).toBe(1);
    expect(beachBlend(0, 0, 4)).toBe(0);
  });

  it("keeps the walkable shoreline above the water surface", () => {
    for (let index = 0; index < 360; index += 1) {
      const angle = index * Math.PI / 180;
      const radius = islandCoastScale(angle) * Math.sqrt(WALKABLE_ISLAND_FACTOR);
      const x = ISLAND_RADIUS_X * radius * Math.cos(angle);
      const z = ISLAND_RADIUS_Z * radius * Math.sin(angle);
      expect(terrainHeight(x, z)).toBeGreaterThan(0.1);
    }
  });
});
