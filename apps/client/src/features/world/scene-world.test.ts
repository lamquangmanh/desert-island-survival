import { describe, expect, it } from "vitest";
import { parseGameSnapshot } from "../../shared/api/http";
import { CROP_GROWTH_SECONDS, GREENHOUSE_GROWTH_SECONDS } from "../../shared/game-data/chapter-quests";
import { deriveSceneWorld } from "./scene-world";

describe("ripe crop signals", () => {
  it("restricts walking into the lagoon only during Q14 while off the raft", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 13,
      state: {
        schemaVersion: 1, profile: null, islandLevel: 13, inventory: {},
        structures: [], flags: {}, quests: {}, projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    expect(deriveSceneWorld(snapshot, new Set()).lagoonWalkRestricted).toBe(false);
    snapshot.state.quests.Q14 = { status: "ACTIVE", objectiveStep: 0, data: {} };
    expect(deriveSceneWorld(snapshot, new Set()).lagoonWalkRestricted).toBe(true);
    snapshot.state.flags.q14OnRaft = true;
    expect(deriveSceneWorld(snapshot, new Set()).lagoonWalkRestricted).toBe(false);
    snapshot.state.quests.Q14.status = "COMPLETED";
    snapshot.state.quests.Q22 = { status: "ACTIVE", objectiveStep: 1, data: {} };
    snapshot.state.flags.q22_prepare = true;
    snapshot.state.flags.q14OnRaft = false;
    expect(deriveSceneWorld(snapshot, new Set()).lagoonWalkRestricted).toBe(true);
    snapshot.state.flags.q22LegacyRaft = true;
    expect(deriveSceneWorld(snapshot, new Set()).lagoonWalkRestricted).toBe(false);
  });

  it("only avoids the cliff fall zone while Q11 is active and unsecured", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 10,
      state: {
        schemaVersion: 1, profile: null, islandLevel: 10, inventory: {},
        structures: [], flags: {}, quests: {}, projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    expect(deriveSceneWorld(snapshot, new Set()).cliffFallRisk).toBe(false);
    snapshot.state.quests.Q11 = { status: "ACTIVE", objectiveStep: 0, data: {} };
    expect(deriveSceneWorld(snapshot, new Set()).cliffFallRisk).toBe(true);
    snapshot.state.flags.cliffRouteSecured = true;
    expect(deriveSceneWorld(snapshot, new Set()).cliffFallRisk).toBe(false);
  });

  it("only marks planted, watered crops at their actual maturity thresholds", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 10,
      state: {
        schemaVersion: 1, profile: null, islandLevel: 10, inventory: {},
        structures: [], flags: {}, quests: {}, projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const { farm, nativeFarm, greenhouse } = snapshot.state;
    Object.assign(farm, { planted: true, watered: true, growthSeconds: CROP_GROWTH_SECONDS - 1 });
    Object.assign(nativeFarm, { planted: true, watered: false, growthSeconds: CROP_GROWTH_SECONDS });
    Object.assign(greenhouse, { planted: true, watered: true, growthSeconds: GREENHOUSE_GROWTH_SECONDS - 1 });
    expect(deriveSceneWorld(snapshot, new Set())).toMatchObject({
      gardenReady: false, nativeGardenReady: false, greenhouseReady: false,
    });

    farm.growthSeconds += 1;
    nativeFarm.watered = true;
    greenhouse.growthSeconds += 1;
    expect(deriveSceneWorld(snapshot, new Set())).toMatchObject({
      gardenReady: true, nativeGardenReady: true, greenhouseReady: true,
    });

    farm.planted = false;
    nativeFarm.planted = false;
    greenhouse.planted = false;
    expect(deriveSceneWorld(snapshot, new Set())).toMatchObject({
      gardenReady: false, nativeGardenReady: false, greenhouseReady: false,
    });
  });
});
