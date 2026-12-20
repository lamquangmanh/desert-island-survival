import { describe, expect, it } from "vitest";
import i18n from "../../i18n";
import { itemName } from "../../i18n/game-text";
import { parseGameSnapshot } from "../../shared/api/http";
import { CAMP_ANCHORS, distance, getInteractionPoint, HELPER_WORK_SECONDS, RESOURCE_NODES } from "../../shared/game-data/world-layout";
import { availableQuestMaterials, getAvailableActions, getQuest, isConstructionAction, requiresChoiceReview } from "./quest-actions";
import { actionKey, placeActions } from "./placement";
import { CHAPTER_QUESTS } from "../../shared/game-data/chapter-quests";
import { deriveSceneWorld, markerIsNearby } from "../world/scene-world";

describe("later quest actions", () => {
  it("counts safe alternative quest material sources", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 10,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "west" },
        position: { x: 0, z: 0 }, islandLevel: 10,
        inventory: { wood: 2 }, waystationStorage: { wood: 3 },
        cargoStorage: { wood: 4 }, voyage: { phase: "idle", x: 0, y: 0 },
        structures: [], flags: {}, quests: {}, projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    expect(availableQuestMaterials(snapshot.state, { wood: 7 })).toEqual({ wood: 7 });
    snapshot.state.voyage.phase = "outbound";
    expect(availableQuestMaterials(snapshot.state, { wood: 7 })).toEqual({ wood: 5 });
  });
  it("only shows world objective markers within their nearby radius", () => {
    const target = { x: -20, z: 5 };
    expect(markerIsNearby(target, { x: -4, z: 5 })).toBe(true);
    expect(markerIsNearby(target, { x: -3.99, z: 5 })).toBe(false);
    expect(markerIsNearby(target, { x: -10, z: 15 })).toBe(true);
  });

  it("finds available early and chapter construction without exposing unrelated objectives", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 1,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "north" },
        islandLevel: 1, inventory: {}, structures: [],
        flags: { starterCacheOpened: true, campChosen: true, campRegion: "north" },
        quests: { Q01: { status: "ACTIVE", objectiveStep: 0, data: {} } }, projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const early = getAvailableActions(snapshot).filter(isConstructionAction);
    expect(early.map((entry) => entry.action)).toEqual(["build_shelter", "light_campfire"]);
    expect(early[0]).toMatchObject({ disabled: true, cost: { wood: 12, leaf: 10, rope: 6 } });
    expect(placeActions(snapshot, early, CAMP_ANCHORS.north)[0].point).not.toBeNull();
    snapshot.islandLevel = 12;
    snapshot.state.islandLevel = 12;
    snapshot.state.quests.Q01.status = "COMPLETED";
    snapshot.state.quests.Q12 = { status: "ACTIVE", objectiveStep: 0, data: {} };
    for (const step of CHAPTER_QUESTS[12]) {
      if (step.id === "q12_bridge") break;
      snapshot.state.flags[step.id] = true;
    }
    const chapter = getAvailableActions(snapshot).filter(isConstructionAction);
    expect(chapter).toContainEqual(expect.objectContaining({ action: "advance_chapter", target: "q12_bridge", cost: { wood: 14, rope: 8 } }));
    expect(isConstructionAction({ action: "advance_chapter", target: "q12_scan", label: "" })).toBe(false);
  });

  it("shows rescue supplies only while their quest pickup is available", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 3,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "north" },
        islandLevel: 3, inventory: {}, structures: [], flags: {},
        quests: { Q03: { status: "ACTIVE", objectiveStep: 0, data: {} } },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const world = () => deriveSceneWorld(snapshot, new Set());
    expect(world().starterCacheOpened).toBe(false);
    expect(world().questNodes).toContain("rescue_line");
    snapshot.state.flags.starterCacheOpened = true;
    snapshot.state.flags["node:rescue_line"] = true;
    expect(world().starterCacheOpened).toBe(true);
    expect(world().questNodes).not.toContain("rescue_line");

    snapshot.state.quests.Q03.status = "COMPLETED";
    snapshot.state.quests.Q08 = { status: "ACTIVE", objectiveStep: 0, data: {} };
    expect(world().questNodes).not.toContain("q08_medical_cache");
    snapshot.state.flags.duyRouteChosen = true;
    expect(world().questNodes).toContain("q08_medical_cache");
    snapshot.state.flags["node:q08_medical_cache"] = true;
    expect(world().questNodes).not.toContain("q08_medical_cache");
  });

  it("offers station treatment only when unlocked and explains missing health or bandages", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 18,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "north" },
        islandLevel: 18, inventory: {}, structures: [], flags: { campRegion: "north", campChosen: true },
        quests: {}, projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const treatment = () => getAvailableActions(snapshot).find((entry) => entry.action === "treat_at_medical_station");
    expect(treatment()).toBeUndefined();
    snapshot.state.structures.push("medical_station");
    expect(treatment()).toMatchObject({ disabled: true });
    expect(treatment()?.detail).toContain(i18n.t("exploration.medicalFullHealth"));
    expect(treatment()?.detail).toContain(i18n.t("exploration.medicalNeedsBandage"));
    snapshot.state.vitals.health = 50;
    expect(treatment()?.disabled).toBe(true);
    snapshot.state.inventory.bandage = 1;
    expect(treatment()).toMatchObject({ disabled: false, cost: { bandage: 1 } });
    expect(requiresChoiceReview(treatment()!)).toBe(true);
    expect(getInteractionPoint(snapshot.state, "treat_at_medical_station")).toMatchObject({
      id: "camp:medical_station",
      x: CAMP_ANCHORS.north.x + 8,
      z: CAMP_ANCHORS.north.z + 5,
    });
    snapshot.state.incapacitation.recoverAt = 60;
    expect(treatment()).toBeUndefined();
  });

  it("blocks actions while incapacitated and offers recovery at the bag or lost property", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 11,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "north" },
        islandLevel: 11, inventory: {}, structures: [], flags: {},
        quests: {}, projectEscrow: {}, clock: { activeSeconds: 30 },
        incapacitation: {
          recoverAt: 60,
          bag: { position: { x: -99, z: 20 }, items: { wood: 9 }, returnAt: 900 },
          lostAndFound: { stone: 3 },
        },
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    expect(getAvailableActions(snapshot)).toMatchObject([{ disabled: true }]);
    expect(deriveSceneWorld(snapshot, new Set()).incapacitated).toBe(true);
    snapshot.state.incapacitation.recoverAt = null;
    const recovery = getAvailableActions(snapshot).filter((entry) => entry.action === "recover_dropped_items");
    expect(recovery.map((entry) => entry.target)).toEqual(["bag", "lost"]);
    expect(getInteractionPoint(snapshot.state, "recover_dropped_items", "bag")).toMatchObject({ x: -99, z: 20 });
    expect(deriveSceneWorld(snapshot, new Set()).incapacitated).toBe(false);
  });

  it("offers EX06 checkpoints and a defensive choice after observing the bear", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 11,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "north" },
        islandLevel: 11, inventory: {}, structures: [],
        flags: { campChosen: true, campRegion: "north" },
        quests: { Q11: { status: "ACTIVE", objectiveStep: 1, data: {} } },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const caveActions = () => getAvailableActions(snapshot).filter((entry) => entry.target?.startsWith("ex06_"));
    expect(caveActions()).toEqual([]);
    snapshot.state.quests.Q11.status = "COMPLETED";
    expect(caveActions().map((entry) => entry.target)).toEqual(["ex06_warning"]);
    expect(caveActions()[0].detail).toBe(i18n.t("exploration.ex06WarningText", { radius: 8 }));
    snapshot.state.flags.ex06_warning = true;
    expect(caveActions()).toMatchObject([{ target: "ex06_observe" }]);
    snapshot.state.flags.ex06_observe = true;
    expect(caveActions().map((entry) => entry.target)).toEqual(["ex06_retreat"]);
    expect(getAvailableActions(snapshot).find((entry) => entry.action === "attack_wildlife")?.disabled).toBe(true);
    snapshot.state.equipment.hand = "stone_axe";
    expect(getAvailableActions(snapshot).find((entry) => entry.action === "attack_wildlife")?.disabled).toBe(false);
    snapshot.state.flags.ex06_retreat = true;
    expect(caveActions().map((entry) => entry.target)).toEqual(["ex06_survey"]);
    snapshot.state.flags.ex06_survey = true;
    expect(caveActions().map((entry) => entry.target)).toEqual(["ex06_report"]);
    snapshot.state.quests.EX06 = { status: "COMPLETED", objectiveStep: 5, data: {} };
    expect(caveActions()).toEqual([]);
  });

  it("offers the EX08 detour, real defense, report, and persistent loot", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 11,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "north" },
        islandLevel: 11, inventory: {}, structures: [], flags: {},
        quests: { Q11: { status: "COMPLETED", objectiveStep: 1, data: {} } },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const actions = () => getAvailableActions(snapshot);
    const ex08 = () => actions().filter((entry) => entry.target?.startsWith("ex08_"));
    expect(ex08()).toEqual([]);
    snapshot.state.quests.EX06 = { status: "COMPLETED", objectiveStep: 5, data: {} };
    expect(ex08().map((entry) => entry.target)).toEqual(["ex08_start"]);
    snapshot.state.flags.ex08_start = true;
    snapshot.state.equipment.hand = "stone_axe";
    expect(ex08().map((entry) => entry.target)).toEqual(["ex08_avoid"]);
    expect(actions().find((entry) => entry.action === "attack_wildlife")?.disabled).toBe(false);
    snapshot.state.flags.ex08_defend = true;
    snapshot.state.flags.ex08_loot_x = -118;
    snapshot.state.flags.ex08_loot_z = -19;
    expect(ex08().map((entry) => entry.target)).toEqual(["ex08_report", "ex08_loot"]);
    expect(getInteractionPoint(snapshot.state, "advance_exploration", "ex08_loot")).toMatchObject({ x: -118, z: -19 });
    snapshot.state.quests.EX08 = { status: "COMPLETED", objectiveStep: 3, data: {} };
    expect(ex08().map((entry) => entry.target)).toEqual(["ex08_loot"]);
    snapshot.state.flags.ex08_loot = true;
    expect(ex08()).toEqual([]);
  });

  it("requires the lantern at cave markers and offers both observations", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 13,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "north" },
        islandLevel: 13, inventory: {}, structures: [],
        flags: { campChosen: true, campRegion: "north" },
        quests: {
          Q13: { status: "COMPLETED", objectiveStep: 1, data: {} },
          EX06: { status: "COMPLETED", objectiveStep: 1, data: {} },
        },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const caveActions = () => getAvailableActions(snapshot).filter((entry) => entry.target?.startsWith("ex07_") || entry.target === "cave_lantern");
    expect(caveActions().map((entry) => entry.target)).toEqual(["cave_lantern"]);
    snapshot.state.inventory.cave_lantern = 1;
    expect(caveActions()[0]).toMatchObject({ target: "ex07_prepare", disabled: true });
    snapshot.state.equipment.hand = "cave_lantern";
    expect(caveActions()[0]).toMatchObject({ target: "ex07_prepare", disabled: false });
    snapshot.state.flags.ex07_prepare = true;
    expect(deriveSceneWorld(snapshot, new Set()).caveMarkersVisible).toBe(true);
    expect(caveActions().map((entry) => entry.target)).toEqual(["ex07_mark_a", "ex07_mark_b"]);
    snapshot.state.flags.ex07_mark_a = true;
    snapshot.state.flags.ex07_mark_b = true;
    expect(caveActions().map((entry) => entry.target)).toEqual(["ex07_copy"]);
    snapshot.state.flags.ex07_copy = true;
    snapshot.state.equipment.hand = null;
    delete snapshot.state.inventory.cave_lantern;
    expect(caveActions()).toMatchObject([{ target: "ex07_exit", disabled: false }]);
  });

  it("offers the optional EX07 conversation and reward to completed legacy saves", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 29,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "north" },
        islandLevel: 29, inventory: {}, structures: [], flags: { campChosen: true, campRegion: "north" },
        quests: {
          Q13: { status: "COMPLETED", objectiveStep: 1, data: {} },
          Q29: { status: "COMPLETED", objectiveStep: 1, data: {} },
          EX06: { status: "COMPLETED", objectiveStep: 5, data: {} },
          EX07: { status: "COMPLETED", objectiveStep: 5, data: {} },
        },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const actions = () => getAvailableActions(snapshot).filter((entry) => entry.target?.startsWith("ex07_"));
    expect(actions()).toMatchObject([{ target: "ex07_discuss", disabled: false }]);
    expect(getInteractionPoint(snapshot.state, "advance_exploration", "ex07_discuss")?.id).toBe("camp:linh");
    Object.assign(snapshot.state.flags, { q28_drill: true, q28Assignments: ["linh:shelter"] });
    expect(actions()[0]).toMatchObject({ target: "ex07_discuss", disabled: true, detail: i18n.t("exploration.caveHistoryBusy") });
    snapshot.state.flags.q28_repair = true;
    expect(actions()[0].disabled).toBe(false);
    snapshot.state.flags.ex07_discuss = true;
    snapshot.state.inventory = { stone_axe: 23, iron_ore: 98 };
    expect(actions()[0]).toMatchObject({ target: "ex07_reward", disabled: true });
    expect(actions()[0].detail).toContain(i18n.t("exploration.helperBagFull", { slots: 1 }));
    expect(getInteractionPoint(snapshot.state, "advance_exploration", "ex07_reward")?.id).toBe("camp:storage");
    snapshot.state.inventory.iron_ore = 97;
    expect(actions()[0].disabled).toBe(false);
    snapshot.state.flags.ex07_reward = true;
    expect(actions()).toEqual([]);
  });

  it("offers An's optional cave conversation when she is available, including old saves", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 20,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "north" },
        islandLevel: 20, inventory: {}, structures: [],
        flags: { campChosen: true, campRegion: "north", ex07_discuss: true, ex07_reward: true },
        quests: { EX07: { status: "COMPLETED", objectiveStep: 5, data: {} } },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const action = () => getAvailableActions(snapshot).find((entry) => entry.target === "ex07_discuss_an");
    expect(action()).toBeUndefined();
    snapshot.state.quests.Q14 = { status: "COMPLETED", objectiveStep: 1, data: {} };
    expect(deriveSceneWorld(snapshot, new Set()).an).toBe("camp");
    expect(action()).toMatchObject({ disabled: false, detail: i18n.t("exploration.caveAnPrompt") });
    expect(getInteractionPoint(snapshot.state, "advance_exploration", "ex07_discuss_an")?.id).toBe("camp:an");
    Object.assign(snapshot.state.flags, { q28_drill: true, q28Assignments: ["an:medical"] });
    expect(action()).toMatchObject({ disabled: true, detail: i18n.t("exploration.caveAnDrillBusy") });
    snapshot.state.flags.q28_repair = true;
    snapshot.state.gardener = { person: "an", plot: "camp", status: "traveling", travelSeconds: 10, preparationSeconds: 0 };
    expect(action()).toMatchObject({ disabled: true, detail: i18n.t("exploration.caveAnGardenBusy") });
    snapshot.state.gardener.status = "finished";
    expect(deriveSceneWorld(snapshot, new Set()).an).toBe("garden");
    expect(action()).toMatchObject({ disabled: true, detail: i18n.t("exploration.caveAnGardenBusy") });
    snapshot.state.gardener.paused = true;
    expect(action()?.disabled).toBe(false);
    snapshot.state.flags.ex07_discuss_an = true;
    expect(action()).toBeUndefined();
  });

  it("offers water-journal checkpoints only after their prerequisites", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 20,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "north" },
        islandLevel: 20, inventory: {}, structures: [],
        flags: { campChosen: true, campRegion: "north" },
        quests: {
          Q20: { status: "COMPLETED", objectiveStep: 1, data: {} },
          EX02: { status: "COMPLETED", objectiveStep: 4, data: {} },
        },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const journalActions = () => getAvailableActions(snapshot).filter((entry) => entry.target?.startsWith("ex10_"));
    expect(journalActions()).toEqual([]);
    snapshot.state.quests.EX07 = { status: "COMPLETED", objectiveStep: 1, data: {} };
    expect(journalActions().map((entry) => entry.target)).toEqual(["ex10_start"]);
    snapshot.state.flags.ex10_start = true;
    expect(deriveSceneWorld(snapshot, new Set()).waterMarkersVisible).toBe(true);
    expect(journalActions().map((entry) => entry.target)).toEqual(["ex10_join", "ex10_mark_west", "ex10_mark_east"]);
    expect(journalActions().every((entry) => entry.disabled)).toBe(true);
    snapshot.state.quests.Q03 = { status: "COMPLETED", objectiveStep: 1, data: {} };
    snapshot.state.quests.Q14 = { status: "COMPLETED", objectiveStep: 1, data: {} };
    expect(journalActions()[0].disabled).toBe(false);
    snapshot.state.flags.ex10_party = true;
    expect(journalActions().map((entry) => entry.target)).toEqual(["ex10_leave", "ex10_mark_west", "ex10_mark_east"]);
    expect(deriveSceneWorld(snapshot, new Set())).toMatchObject({ linh: "survey", an: "survey" });
    snapshot.state.gardener = { person: "an", plot: "camp", status: "traveling", travelSeconds: 10, preparationSeconds: 0 };
    expect(journalActions()[1]).toMatchObject({ disabled: true, detail: i18n.t("exploration.survey_an_busy") });
    expect(deriveSceneWorld(snapshot, new Set())).toMatchObject({ linh: "camp", an: "garden" });
    snapshot.state.gardener.paused = true;
    expect(journalActions()[1].disabled).toBe(false);
    expect(deriveSceneWorld(snapshot, new Set())).toMatchObject({ linh: "survey", an: "survey" });
    Object.assign(snapshot.state.flags, { q28_drill: true, q28Assignments: ["linh:shelter"] });
    expect(journalActions()[1]).toMatchObject({ disabled: true, detail: i18n.t("exploration.survey_linh_drill") });
    snapshot.state.flags.q28_repair = true;
    snapshot.state.flags.ex10_mark_east = true;
    expect(journalActions().map((entry) => entry.target)).toEqual(["ex10_leave", "ex10_mark_west"]);
    snapshot.state.flags.ex10_mark_west = true;
    expect(journalActions().map((entry) => entry.target)).toEqual(["ex10_leave", "ex10_record"]);
    snapshot.state.flags.ex10_record = true;
    expect(journalActions().map((entry) => entry.target)).toEqual(["ex10_share"]);
    expect(journalActions()[0].detail).toContain(i18n.t("exploration.journalShareMeeting"));
    snapshot.state.flags.q29_confirm = true;
    expect(journalActions()[0].detail).toContain(i18n.t("exploration.journalShareCamp"));
    delete snapshot.state.flags.q29_confirm;
    snapshot.state.quests.Q29 = { status: "COMPLETED", objectiveStep: 1, data: {} };
    expect(journalActions()[0].detail).toContain(i18n.t("exploration.journalShareCamp"));
    snapshot.state.flags.ex10_share = true;
    expect(journalActions()).toEqual([]);
    snapshot.state.quests.Q29.status = "ACTIVE";
    expect(getAvailableActions(snapshot).find((entry) => entry.target === "q29_linh")?.detail)
      .toBe(i18n.t("exploration.journalMeeting"));
    snapshot.state.flags.q29_linh = true;
    expect(getAvailableActions(snapshot).find((entry) => entry.target === "q29_an")?.detail)
      .toBe(i18n.t("exploration.journalMeetingAn"));
    delete snapshot.state.flags.ex10_share;
    expect(getAvailableActions(snapshot).find((entry) => entry.target === "q29_an")?.detail).toBeUndefined();
  });

  it("offers explicit native plot choices and reports the gardener's travel", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 15,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "north" },
        islandLevel: 15, inventory: { garden_hoe: 1, native_seed: 1, clean_water: 1 },
        structures: ["garden_bed"],
        flags: { campChosen: true, campRegion: "north", anRescued: true, ex05_start: true, ex09_start: true, ex09_sample: true },
        quests: { Q14: { status: "COMPLETED", objectiveStep: 1, data: {} }, EX05: { status: "COMPLETED", objectiveStep: 4, data: {} } },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const actions = () => getAvailableActions(snapshot);
    const plots = actions().filter((entry) => entry.target === "ex09_plot");
    expect(plots.map((entry) => entry.choice)).toEqual(["west", "east"]);
    expect(plots.every(requiresChoiceReview)).toBe(true);
    snapshot.state.flags.ex09_plot = true;
    snapshot.state.flags.ex09_plot_choice = "west";
    snapshot.state.gardener = { person: "an", plot: "native", travelSeconds: 30, preparationSeconds: 0, status: "traveling" };
    expect(actions().find((entry) => entry.action === "stop_gardener")?.detail).toContain("30");
    const pause = actions().find((entry) => entry.action === "set_gardener_paused")!;
    expect(pause.choice).toBe("pause");
    expect(requiresChoiceReview(pause)).toBe(true);
    expect(getInteractionPoint(snapshot.state, "set_gardener_paused")?.id).toBe("camp:planning_board");
    snapshot.state.gardener.paused = true;
    expect(actions().find((entry) => entry.action === "set_gardener_paused")?.choice).toBe("resume");
    expect(actions().find((entry) => entry.action === "stop_gardener")?.detail).toContain(i18n.t("exploration.gardenPaused"));
    expect(actions().find((entry) => entry.action === "stop_gardener")?.detail).toContain(i18n.t("exploration.gardenPausedTravel", { seconds: 30 }));
    expect(actions().find((entry) => entry.action === "stop_gardener")?.detail).not.toContain(i18n.t("exploration.gardenTravel", { seconds: 30 }));
    expect(deriveSceneWorld(snapshot, new Set()).an).toBe("camp");
    snapshot.state.gardener.paused = false;
    snapshot.state.gardener.status = "blocked";
    snapshot.state.gardener.blockedReason = "drill";
    expect(actions().find((entry) => entry.action === "stop_gardener")?.detail)
      .toBe(i18n.t("exploration.helperBlocked_drill", { person: i18n.t("voyage.crew.an") }));
    expect(deriveSceneWorld(snapshot, new Set()).nativePlot).toBe("west");
  });

  it("offers helper jobs and reflects loan, progress, and collection", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 10,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "north" },
        islandLevel: 10, inventory: { stone_axe: 1 }, structures: ["storage"],
        flags: { duyJoined: true, campChosen: true, campRegion: "north" },
        quests: { Q08: { status: "COMPLETED", objectiveStep: 6, data: {} } },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const actions = () => getAvailableActions(snapshot);
    expect(actions().some((entry) => entry.target === "ex04_start")).toBe(true);
    snapshot.state.flags.ex04_start = true;
    expect(actions().find((entry) => entry.action === "assign_helper" && entry.choice === "wood")?.disabled).toBe(false);
    expect(actions().find((entry) => entry.action === "assign_helper" && entry.choice === "stone")?.disabled).toBe(true);
    const node = RESOURCE_NODES.find((candidate) => candidate.kind === "tree")!;
    snapshot.state.helper = { job: "wood", tool: "stone_axe", nodeId: node.id, progressSeconds: 10, status: "working" };
    expect(actions().some((entry) => entry.action === "stop_helper")).toBe(true);
    expect(actions().find((entry) => entry.action === "set_helper_paused")).toMatchObject({ choice: "pause" });
    const summary = actions().find((entry) => entry.action === "set_helper_paused")?.detail;
    expect(summary).toContain(i18n.t("exploration.helperAssignment", { resource: itemName("wood"), tool: itemName("stone_axe") }));
    expect(summary).toContain(i18n.t("exploration.helperDestination", { x: node.x, z: node.z }));
    expect(summary).toContain(i18n.t("exploration.helperProgress", { seconds: HELPER_WORK_SECONDS - 10 }));
    expect(requiresChoiceReview(actions().find((entry) => entry.action === "set_helper_paused")!)).toBe(true);
    expect(getInteractionPoint(snapshot.state, "set_helper_paused")?.id).toBe("camp:planning_board");
    expect(actions().filter((entry) => entry.action === "assign_villager").every((entry) => entry.disabled)).toBe(true);
    expect(deriveSceneWorld(snapshot, new Set())).toMatchObject({ duy: "work", helper: { target: { x: node.x, z: node.z } } });
    snapshot.state.helper.paused = true;
    expect(actions().find((entry) => entry.action === "set_helper_paused")).toMatchObject({ choice: "resume" });
    expect(actions().find((entry) => entry.action === "stop_helper")?.detail).toContain(i18n.t("exploration.helperPaused"));
    expect(actions().find((entry) => entry.action === "stop_helper")?.detail)
      .toContain(i18n.t("exploration.helperProgress", { seconds: HELPER_WORK_SECONDS - 10 }));
    expect(deriveSceneWorld(snapshot, new Set()).duy).toBe("camp");
    snapshot.state.helper.paused = false;
    snapshot.state.helper.status = "blocked";
    for (const reason of ["drill", "patrol", "node_regrowing", "weather", "danger", "inventory_full", "missing_input", "safe_region"] as const) {
      snapshot.state.helper.blockedReason = reason;
      expect(actions().find((entry) => entry.action === "stop_helper")?.detail)
        .toContain(i18n.t(`exploration.helperBlocked_${reason}`, { person: i18n.t("voyage.crew.duy") }));
      expect(actions().find((entry) => entry.action === "stop_helper")?.detail)
        .toContain(i18n.t("exploration.helperProgress", { seconds: HELPER_WORK_SECONDS - 10 }));
    }
    delete snapshot.state.helper.blockedReason;
    expect(actions().find((entry) => entry.action === "stop_helper")?.detail)
      .toContain(i18n.t("exploration.helperBlocked_unknown", { person: i18n.t("voyage.crew.duy") }));
    snapshot.state.helper.nodeId = "unknown-node";
    expect(actions().find((entry) => entry.action === "stop_helper")?.detail)
      .toContain(i18n.t("exploration.helperDestinationUnknown"));
    snapshot.state.helper.nodeId = node.id;
    snapshot.state.helper.status = "finished";
    expect(actions().find((entry) => entry.action === "collect_helper_output")?.detail)
      .toContain(i18n.t("exploration.helperAssignment", { resource: itemName("wood"), tool: itemName("stone_axe") }));
    expect(actions().some((entry) => entry.action === "set_helper_paused")).toBe(false);
    expect(deriveSceneWorld(snapshot, new Set()).duy).toBe("return");
  });

  it("explains unavailable helper jobs and enables each resource when it regrows", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 10,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "north" },
        islandLevel: 10, inventory: { stone_axe: 1, stone_pickaxe: 1 }, structures: [],
        flags: { duyJoined: true, campChosen: true, campRegion: "north", ex04_start: true },
        quests: { Q08: { status: "COMPLETED", objectiveStep: 6, data: {} } },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const job = (choice: "wood" | "stone") =>
      getAvailableActions(snapshot).find((entry) => entry.action === "assign_helper" && entry.choice === choice)!;
    expect(job("wood")).toMatchObject({ disabled: true });
    expect(job("wood").detail).toContain(i18n.t("exploration.helperNeedsStorage"));
    snapshot.state.structures.push("storage");
    const trees = RESOURCE_NODES.filter((node) => node.kind === "tree");
    const nearby = trees.find((node) => distance(node, CAMP_ANCHORS.north) <= 60)!;
    for (const tree of trees) snapshot.state.nodes[tree.id] = { used: 1, respawnAt: 100 };
    expect(job("wood").disabled).toBe(true);
    expect(job("wood").detail).toContain(i18n.t("exploration.helperNoNode", { resource: i18n.t("items.wood.name"), distance: 60 }));
    expect(job("stone").disabled).toBe(false);
    snapshot.state.inventory.stone_axe = 0;
    expect(job("wood").detail).toContain(i18n.t("exploration.helperNeedsTool", { tool: i18n.t("items.stone_axe.name") }));
    snapshot.state.equipment.hand = "stone_axe";
    snapshot.state.nodes[nearby.id].respawnAt = 0;
    expect(job("wood").disabled).toBe(false);
    snapshot.state.gardener = { person: "duy", plot: "camp", travelSeconds: 0, preparationSeconds: 0, status: "preparing" };
    expect(job("wood").detail).toContain(i18n.t("exploration.helperBusy"));
    expect(job("wood").disabled).toBe(true);
  });

  it("shows availability and submits the selected helper gathering radius", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 10,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "north" },
        islandLevel: 10, inventory: { stone_axe: 1 }, structures: ["storage"],
        flags: { duyJoined: true, campChosen: true, campRegion: "north", ex04_start: true },
        quests: { Q08: { status: "COMPLETED", objectiveStep: 6, data: {} } },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const trees = RESOURCE_NODES.filter((node) => node.kind === "tree");
    const between = trees.find((node) => {
      const gap = distance(node, CAMP_ANCHORS.north);
      return gap > 15 && gap <= 30;
    })!;
    for (const tree of trees) snapshot.state.nodes[tree.id] = { used: 1, respawnAt: 100 };
    snapshot.state.nodes[between.id].respawnAt = null;
    const job = (range: "range_15" | "range_30") =>
      getAvailableActions(snapshot, range).find((entry) => entry.action === "assign_helper" && entry.choice === "wood")!;
    expect(job("range_15")).toMatchObject({ disabled: true, target: "range_15" });
    expect(job("range_15").detail).toContain(i18n.t("exploration.helperNoNode", { resource: i18n.t("items.wood.name"), distance: 15 }));
    expect(job("range_30")).toMatchObject({ disabled: false, target: "range_30" });
  });

  it("keeps An's garden assignment accessible while Duy gathers", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 10,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "north" },
        islandLevel: 10, inventory: { garden_hoe: 1, seed: 1, clean_water: 1 }, structures: ["garden_bed"],
        flags: { duyJoined: true, anRescued: true, ex04_start: true, ex05_start: true },
        quests: { Q08: { status: "COMPLETED", objectiveStep: 6, data: {} } },
        helper: { job: "wood", tool: "stone_axe", nodeId: "tree-1", progressSeconds: 10, status: "working" },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });

    const actions = () => getAvailableActions(snapshot);
    expect(actions().find((entry) => entry.action === "assign_gardener" && entry.choice === "duy")?.disabled).toBe(true);
    expect(actions().find((entry) => entry.action === "assign_gardener" && entry.choice === "an")?.disabled).toBe(false);
    expect(actions().filter((entry) => entry.action === "assign_gardener").every(requiresChoiceReview)).toBe(true);
    snapshot.state.gardener = { person: "an", plot: "camp", travelSeconds: 0, status: "preparing", preparationSeconds: 10 };
    expect(actions().some((entry) => entry.action === "stop_gardener")).toBe(true);
    expect(actions().find((entry) => entry.action === "set_gardener_paused")?.choice).toBe("pause");
    expect(actions().some((entry) => entry.action === "plant_crop")).toBe(false);
    expect(deriveSceneWorld(snapshot, new Set()).an).toBe("garden");
    snapshot.state.gardener.status = "blocked";
    snapshot.state.gardener.blockedReason = "rescue";
    expect(actions().find((entry) => entry.action === "stop_gardener")?.detail)
      .toBe(i18n.t("exploration.helperBlocked_rescue", { person: i18n.t("voyage.crew.an") }));
    delete snapshot.state.gardener.blockedReason;
    expect(actions().find((entry) => entry.action === "stop_gardener")?.detail)
      .toBe(i18n.t("exploration.helperBlocked_unknown", { person: i18n.t("voyage.crew.an") }));
    snapshot.state.gardener.status = "finished";
    expect(actions().some((entry) => entry.action === "collect_gardener_output")).toBe(true);
    expect(actions().some((entry) => entry.action === "set_gardener_paused")).toBe(false);
  });

  it("explains garden assignment requirements and respects completed planting steps", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 15,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "north" },
        islandLevel: 15, inventory: { garden_hoe: 1 }, structures: ["garden_bed"],
        flags: { campChosen: true, campRegion: "north", duyJoined: true, anRescued: true, ex05_start: true, ex09_start: true, ex09_plot: true, ex09_plot_choice: "west" },
        quests: {
          Q08: { status: "COMPLETED", objectiveStep: 6, data: {} },
          Q14: { status: "COMPLETED", objectiveStep: 1, data: {} },
          EX05: { status: "COMPLETED", objectiveStep: 4, data: {} },
        },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const assignment = (plot: "camp" | "native", person: "an" | "duy") =>
      getAvailableActions(snapshot).find((entry) => entry.action === "assign_gardener" &&
        (entry.target === "native" ? "native" : "camp") === plot && entry.choice === person)!;

    expect(assignment("camp", "an").disabled).toBe(true);
    expect(assignment("camp", "an").detail).toContain(`${i18n.t("items.seed.name")} 0/1`);
    expect(assignment("camp", "an").detail).toContain(`${i18n.t("items.clean_water.name")} 0/1`);
    snapshot.state.inventory.seed = 1;
    snapshot.state.farm.watered = true;
    expect(assignment("camp", "an").disabled).toBe(false);
    expect(assignment("camp", "an").detail).not.toContain(i18n.t("items.clean_water.name"));
    snapshot.state.quests.Q10 = { status: "ACTIVE", objectiveStep: 1, data: {} };
    expect(assignment("camp", "an").disabled).toBe(true);
    expect(assignment("camp", "an").detail).toContain(i18n.t("actions.reserveGardenSeeds"));
    snapshot.state.inventory.seed = 5;
    expect(assignment("camp", "an").disabled).toBe(false);

    snapshot.state.inventory.garden_hoe = 0;
    expect(assignment("native", "an").detail).toContain(`${i18n.t("items.garden_hoe.name")} 0/1`);
    snapshot.state.equipment.hand = "garden_hoe";
    expect(assignment("native", "an").detail).toContain(`${i18n.t("items.garden_hoe.name")} 1/1`);
    expect(assignment("native", "an").detail).toContain(`${i18n.t("items.native_seed.name")} 0/1`);
    expect(assignment("native", "an").disabled).toBe(true);
    snapshot.state.nativeFarm.planted = true;
    expect(assignment("native", "an").disabled).toBe(true);
    expect(assignment("native", "an").detail).toContain(`${i18n.t("items.clean_water.name")} 0/1`);
    expect(assignment("native", "an").detail).not.toContain(i18n.t("items.native_seed.name"));
    snapshot.state.nativeFarm.watered = true;
    expect(assignment("native", "an").disabled).toBe(false);
    expect(assignment("native", "an").detail).not.toContain(i18n.t("items.native_seed.name"));
    snapshot.state.helper = { job: "wood", tool: "stone_axe", nodeId: "tree-1", progressSeconds: 10, status: "working" };
    expect(assignment("native", "duy")).toMatchObject({ disabled: true });
    expect(assignment("native", "duy").detail).toContain(i18n.t("exploration.helperBusy"));
    expect(assignment("native", "an").disabled).toBe(false);
  });

  it("explains bag capacity for helper and gardener returns using actual stack sizes", async () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 20,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "north" },
        islandLevel: 20, inventory: {}, structures: ["storage", "garden_bed"],
        flags: { duyJoined: true, anRescued: true, ex04_start: true, ex05_start: true, ex09_start: true, ex09_plot: true },
        quests: {
          Q08: { status: "COMPLETED", objectiveStep: 6, data: {} },
          Q14: { status: "COMPLETED", objectiveStep: 1, data: {} },
          EX05: { status: "COMPLETED", objectiveStep: 4, data: {} },
        },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const action = (name: string) => getAvailableActions(snapshot).find((entry) => entry.action === name);
    const full = (slots: number) => i18n.t("exploration.helperBagFull", { slots });
    snapshot.state.helper = { job: "wood", tool: "stone_axe", nodeId: "tree-1", progressSeconds: 20, status: "blocked", blockedReason: "drill" };
    snapshot.state.inventory = { stone_axe: 24 };
    expect(action("stop_helper")).toMatchObject({ disabled: true });
    expect(action("set_helper_paused")).toMatchObject({ choice: "pause" });
    expect(action("set_helper_paused")?.disabled).not.toBe(true);
    expect(action("stop_helper")?.detail).toContain(full(1));
    expect(action("stop_helper")?.detail).toContain(i18n.t("exploration.helperBlocked_drill", { person: i18n.t("voyage.crew.duy") }));

    snapshot.state.helper.status = "finished";
    snapshot.state.inventory = { stone_axe: 23, wood: 98 };
    expect(action("collect_helper_output")).toMatchObject({ disabled: true });
    expect(action("collect_helper_output")?.detail).toContain(full(2));
    snapshot.state.inventory = { stone_axe: 22, wood: 94 };
    expect(action("collect_helper_output")?.disabled).toBe(false);

    snapshot.state.helper = null;
    snapshot.state.gardener = { person: "an", plot: "camp", travelSeconds: 0, preparationSeconds: 0, status: "preparing" };
    snapshot.state.inventory = { stone_axe: 21, seed: 98, clean_water: 19 };
    expect(action("stop_gardener")?.disabled).toBe(false);
    snapshot.state.inventory.seed = 99;
    expect(action("stop_gardener")?.detail).toContain(full(1));
    snapshot.state.farm.planted = true;
    expect(action("stop_gardener")?.disabled).toBe(false);

    snapshot.state.gardener.status = "finished";
    snapshot.state.inventory = { stone_axe: 20, seed: 98, raw_food: 18, meal: 19 };
    expect(action("collect_gardener_output")?.detail).toContain(full(2));
    snapshot.state.flags.ex05_complete = true;
    expect(action("collect_gardener_output")?.detail).toContain(full(1));
    snapshot.state.inventory.raw_food = 17;
    expect(action("collect_gardener_output")?.disabled).toBe(false);

    snapshot.state.gardener.plot = "native";
    snapshot.state.inventory = { stone_axe: 22, native_seed: 98, raw_food: 17 };
    expect(action("collect_gardener_output")?.detail).toContain(full(2));
    snapshot.state.inventory.native_seed = 97;
    snapshot.state.inventory.stone_axe = 21;
    expect(action("collect_gardener_output")?.disabled).toBe(false);
    snapshot.state.gardener.status = "traveling";
    snapshot.state.inventory = { stone_axe: 21, native_seed: 99, clean_water: 19 };
    expect(action("stop_gardener")?.detail).toContain(full(1));
    snapshot.state.nativeFarm.planted = true;
    expect(action("stop_gardener")?.disabled).toBe(false);
    const previousLanguage = i18n.language;
    try {
      await i18n.changeLanguage("en");
      snapshot.state.nativeFarm.planted = false;
      expect(action("stop_gardener")?.detail).toContain("exceed capacity by 1 slot");
    } finally {
      await i18n.changeLanguage(previousLanguage);
    }
  });

  it("offers EX01 independently of the active main quest and resumes from its checkpoint", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 8,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "west" },
        islandLevel: 8, inventory: {}, structures: [],
        flags: { campChosen: true, campRegion: "west" },
        quests: { Q03: { status: "COMPLETED", objectiveStep: 6, data: {} }, Q08: { status: "ACTIVE", objectiveStep: 1, data: {} } },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const exploration = () => getAvailableActions(snapshot).filter((action) => action.action === "advance_exploration");
    expect(exploration().map((action) => action.target)).toEqual(["ex01_start"]);
    expect(deriveSceneWorld(snapshot, new Set()).explorationTracksVisible).toBe(false);
    snapshot.state.flags.ex01_start = true;
    expect(deriveSceneWorld(snapshot, new Set()).explorationTracksVisible).toBe(true);
    snapshot.state.flags.ex01_track_a = true;
    expect(exploration().map((action) => action.target)).toEqual(["ex01_track_b"]);
    snapshot.state.flags.ex01_track_b = true;
    expect(exploration().map((action) => action.target)).toEqual(["ex01_mark"]);
    snapshot.state.flags.ex01_mark = true;
    expect(exploration().map((action) => action.target)).toEqual(["ex01_complete"]);
    snapshot.state.flags.ex01_complete = true;
    expect(exploration()).toEqual([]);
    expect(deriveSceneWorld(snapshot, new Set()).explorationTracksVisible).toBe(false);
    snapshot.state.quests.Q06 = { status: "COMPLETED", objectiveStep: 6, data: {} };
    for (const step of ["ex02_start", "ex02_lake", "ex02_mark", "ex02_sample"]) {
      expect(exploration().map((action) => action.target)).toEqual([step]);
      snapshot.state.flags[step] = true;
    }
    expect(exploration()).toEqual([]);
    snapshot.state.quests.EX02 = { status: "COMPLETED", objectiveStep: 4, data: {} };
    expect(exploration().map((action) => action.target)).toEqual(["ex03_start"]);
    snapshot.state.flags.ex03_start = true;
    expect(getAvailableActions(snapshot).some((action) => action.target === "fishing_rod")).toBe(true);
    snapshot.state.flags.ex03_rod = true;
    snapshot.state.inventory.fishing_rod = 1;
    expect(getAvailableActions(snapshot).find((action) => action.action === "fish")?.disabled).toBe(true);
    delete snapshot.state.inventory.fishing_rod;
    snapshot.state.equipment.hand = "fishing_rod";
    expect(getAvailableActions(snapshot).find((action) => action.action === "fish")?.disabled).toBe(false);
    snapshot.state.flags.ex03_catch = true;
    snapshot.state.flags.ex03_cook = true;
    snapshot.state.inventory.cooked_fish = 1;
    expect(exploration().map((action) => action.choice)).toEqual(["share", "keep"]);
    expect(exploration().every(requiresChoiceReview)).toBe(true);
  });

  it("offers Duy patrol after level 20 and shows him following during Q23", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 19,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "west" },
        islandLevel: 19, inventory: {}, structures: [],
        flags: { duyJoined: true, campChosen: true, campRegion: "west" },
        quests: { Q23: { status: "ACTIVE", objectiveStep: 0, data: {} } },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const patrol = () => getAvailableActions(snapshot).find((action) => action.action === "assign_villager" && action.choice === "patrol");
    expect(patrol()).toBeUndefined();
    snapshot.islandLevel = 20;
    snapshot.state.islandLevel = 20;
    expect(patrol()?.disabled).toBe(false);
    snapshot.state.villager.assignment = "patrol";
    expect(patrol()?.disabled).toBe(true);
    expect(deriveSceneWorld(snapshot, new Set()).duy).toBe("patrol");
    snapshot.state.quests.Q23.status = "COMPLETED";
    expect(deriveSceneWorld(snapshot, new Set()).duy).toBe("camp");
  });

  it("requires a map marker near the flood crossing for the Q16 plan", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 15,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "west" },
        islandLevel: 15, inventory: {}, structures: [],
        flags: { q16_survey: true, q16_symbol_a: true, q16_symbol_b: true, q16_symbol_c: true, q16_an: true },
        quests: { Q16: { status: "ACTIVE", objectiveStep: 5, data: {} } },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const action = () => getAvailableActions(snapshot).find((candidate) => candidate.target === "q16_mark");
    expect(action()?.disabled).toBe(true);
    snapshot.state.flags.userMapMarkers = ["0:0"];
    expect(action()?.disabled).toBe(true);
    snapshot.state.flags.userMapMarkers = ["-7:20"];
    expect(action()?.disabled).toBe(false);
  });

  it("requires the coat and carried supplies to prepare for the plateau", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 18,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "west" },
        islandLevel: 18, inventory: {}, structures: [], flags: { q19_coat: true },
        questItems: { loaned_coat: 1, plateau_meal: 1, plateau_rope: 1 },
        quests: { Q19: { status: "ACTIVE", objectiveStep: 1, data: {} } },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    let actions = getAvailableActions(snapshot);
    expect(actions.find((action) => action.target === "q19_prepare")?.disabled).toBe(true);
    snapshot.state.equipment.body = "loaned_coat";
    actions = getAvailableActions(snapshot);
    expect(actions.find((action) => action.target === "q19_prepare")?.disabled).toBe(false);
    expect(actions.find((action) => action.target === "q19_prepare")?.cost).toBeUndefined();
    snapshot.state.equipment.body = "warm_coat";
    expect(getAvailableActions(snapshot).find((action) => action.target === "q19_prepare")?.disabled).toBe(false);
    delete snapshot.state.questItems.plateau_rope;
    expect(getAvailableActions(snapshot).find((action) => action.target === "q19_prepare")?.disabled).toBe(true);
    snapshot.state.flags.q19_prepare = true;
    expect(getAvailableActions(snapshot).find((action) => action.target === "q19_marker_a")?.disabled).toBe(true);
  });

  it("restores plateau markers and only enables mist during the marked route", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 18,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "west" },
        islandLevel: 18, inventory: {}, structures: [],
        flags: { q19_prepare: true, q19_marker_a: true, q19_marker_b: true },
        quests: { Q19: { status: "ACTIVE", objectiveStep: 0, data: {} } },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    expect(deriveSceneWorld(snapshot, new Set())).toMatchObject({
      ridgeMarkers: [true, true, false], plateauMist: true,
    });
    snapshot.state.flags.q19_sensor = true;
    snapshot.state.flags.q19_marker_c = true;
    expect(deriveSceneWorld(snapshot, new Set())).toMatchObject({
      ridgeMarkers: [true, true, true], plateauMist: false,
    });
  });

  it("shows power poles according to saved Q26 construction progress", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 25,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "west" },
        islandLevel: 25, inventory: {}, structures: [],
        flags: { campRegion: "west", campChosen: true, q26_pole_a: true, q26_pole_b: true },
        quests: { Q26: { status: "ACTIVE", objectiveStep: 0, data: {} } },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    expect(deriveSceneWorld(snapshot, new Set()).powerPoles).toEqual([true, true, false]);
    snapshot.state.flags.q26_pole_c = true;
    expect(deriveSceneWorld(snapshot, new Set()).powerPoles).toEqual([true, true, true]);
  });

  it("only exposes mine walls after its entrance has been opened", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 22,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "west" },
        islandLevel: 22, inventory: {}, structures: [], flags: {},
        quests: { Q23: { status: "ACTIVE", objectiveStep: 0, data: {} } },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    expect(deriveSceneWorld(snapshot, new Set()).mineOpen).toBe(false);
    snapshot.state.flags.q23_entrance = true;
    expect(deriveSceneWorld(snapshot, new Set()).mineOpen).toBe(true);
  });

  it("shows the live fault load while the Q26 branch awaits isolation", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 25,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "west" },
        islandLevel: 25, inventory: {}, structures: ["generator"],
        flags: { campChosen: true, campRegion: "west" },
        quests: { Q26: { status: "ACTIVE", objectiveStep: 0, data: {} } },
        power: {
          generatorOn: true, campSwitch: true, outpostSwitch: true, fault: true,
          tower: "idle", readings: [],
        },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    for (const step of CHAPTER_QUESTS[26]) {
      if (step.id === "q26_isolate") break;
      snapshot.state.flags[step.id] = true;
    }
    const detail = () => getAvailableActions(snapshot).find((action) => action.target === "q26_isolate")?.detail;
    const fault = detail();
    expect(fault).toContain(" A ");
    expect(fault).toContain(i18n.t("power.fault"));
    snapshot.state.power.fault = false;
    expect(detail()).not.toBe(fault);
  });

  it("shows bridge damage only between inspection and repair", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 16,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "west" },
        islandLevel: 16, inventory: {}, structures: ["flood_bridge"],
        flags: { q17_check: true },
        quests: { Q17: { status: "ACTIVE", objectiveStep: 0, data: {} } },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    expect(deriveSceneWorld(snapshot, new Set()).bridgeNeedsRepair).toBe(true);
    snapshot.state.flags.q17_repair = true;
    expect(deriveSceneWorld(snapshot, new Set()).bridgeNeedsRepair).toBe(false);
  });

  it("guides Q22 players to board and return the raft before delivering the unit", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 21,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "west" },
        islandLevel: 21, inventory: {}, structures: ["coastal_raft"],
        flags: { q22_prepare: true, q14_board: true },
        quests: { Q22: { status: "ACTIVE", objectiveStep: 1, data: {} } },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    expect(getAvailableActions(snapshot).find((action) => action.target === "q22_route")?.disabled).toBe(true);
    expect(getAvailableActions(snapshot).some((action) => action.action === "board_raft")).toBe(true);
    snapshot.state.flags.q14OnRaft = true;
    expect(getAvailableActions(snapshot).find((action) => action.target === "q22_route")?.disabled).toBe(false);
    expect(getAvailableActions(snapshot).some((action) => action.action === "tow_raft")).toBe(true);
    snapshot.state.flags.q22_route = true;
    expect(getAvailableActions(snapshot).find((action) => action.target === "q22_dive")?.disabled).toBe(false);
    Object.assign(snapshot.state.flags, { q22_dive: true, q22DiveStartedAt: 0 });
    expect(getAvailableActions(snapshot).some((action) => action.target === "q22_navigate")).toBe(true);
    snapshot.state.clock.activeSeconds = 30;
    expect(getAvailableActions(snapshot).some((action) => action.target === "q22_dive")).toBe(true);
    Object.assign(snapshot.state.flags, { q22_navigate: true, q22_preserve: true });
    expect(getAvailableActions(snapshot).find((action) => action.target === "q22_deliver")?.disabled).toBe(true);
    expect(getAvailableActions(snapshot).some((action) => action.action === "leave_raft")).toBe(true);
    snapshot.state.flags.q14OnRaft = false;
    expect(getAvailableActions(snapshot).some((action) => action.action === "tow_raft")).toBe(false);
    expect(getAvailableActions(snapshot).find((action) => action.target === "q22_deliver")?.disabled).toBe(false);
  });

  it("shows each mine support from its saved progress at a separate location", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 22,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "west" },
        islandLevel: 22, inventory: {}, structures: [], flags: { q23_support_a: true },
        quests: { Q23: { status: "ACTIVE", objectiveStep: 0, data: {} } },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const a = getInteractionPoint(snapshot.state, "advance_chapter", "q23_support_a")!;
    const b = getInteractionPoint(snapshot.state, "advance_chapter", "q23_support_b")!;
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(a.radius + b.radius);
    expect(deriveSceneWorld(snapshot, new Set()).mineSupports).toEqual([true, false]);
    snapshot.state.flags.q23_support_b = true;
    expect(deriveSceneWorld(snapshot, new Set()).mineSupports).toEqual([true, true]);
  });

  it("shows the chosen core transport only while the core is being delivered", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 22,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "west" },
        islandLevel: 22, inventory: {}, structures: [],
        flags: { q23_recover: true, coreTransport: "cart" },
        questItems: { power_core: 1 },
        quests: { Q23: { status: "ACTIVE", objectiveStep: 0, data: {} } },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    expect(deriveSceneWorld(snapshot, new Set()).coreTransport).toBe("cart");
    snapshot.state.flags.coreTransport = "carry";
    expect(deriveSceneWorld(snapshot, new Set()).coreTransport).toBe("carry");
    snapshot.state.flags.q23_deliver = true;
    expect(deriveSceneWorld(snapshot, new Set()).coreTransport).toBeNull();
  });

  it("waits for the greenhouse sample before enabling Q24 harvest", () => {
    const flags: Record<string, boolean> = {};
    for (const step of CHAPTER_QUESTS[24]) {
      if (step.id === "q24_bio") break;
      flags[step.id] = true;
    }
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 23,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "west" },
        islandLevel: 23, inventory: {}, structures: ["greenhouse"], flags,
        greenhouse: { planted: true, watered: true, growthSeconds: 119 },
        quests: { Q24: { status: "ACTIVE", objectiveStep: 0, data: {} } },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    expect(getAvailableActions(snapshot).find((action) => action.target === "q24_bio")?.disabled).toBe(true);
    snapshot.state.greenhouse.growthSeconds = 120;
    expect(getAvailableActions(snapshot).find((action) => action.target === "q24_bio")?.disabled).toBe(false);
  });

  it("requires distinct crew and exposes sailing through the map rather than a quest button", () => {
    const flags: Record<string, boolean | string> = {
      level30TurnedIn: true, q30CrewA: "linh", linhRescued: true, duyJoined: true,
    };
    for (const step of CHAPTER_QUESTS[30]) {
      if (step.id === "q30_crew_b") break;
      flags[step.id] = true;
    }
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 30,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "west" },
        islandLevel: 30, inventory: {}, structures: [], flags,
        quests: { Q30: { status: "ACTIVE", objectiveStep: 0, data: {} } },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const choices = getAvailableActions(snapshot).filter((action) => action.target === "q30_crew_b");
    expect(choices.find((choice) => choice.choice === "linh")?.disabled).toBe(true);
    expect(choices.find((choice) => choice.choice === "duy")?.disabled).toBe(false);
    expect(choices.find((choice) => choice.choice === "an")?.disabled).toBe(true);
    expect(choices.find((choice) => choice.choice === "an")?.label).not.toMatch(/rescue|cứu/i);
    snapshot.state.quests.Q14 = { status: "COMPLETED", objectiveStep: 0, data: {} };
    expect(getAvailableActions(snapshot).find((action) => action.target === "q30_crew_b" && action.choice === "an")?.disabled).toBe(false);
    for (const step of CHAPTER_QUESTS[30]) {
      if (step.id === "q30_depart") break;
      snapshot.state.flags[step.id] = true;
    }
    const departure = getAvailableActions(snapshot).find((action) => action.target === "q30_depart");
    expect(departure?.detail).toBeTruthy();
    expect(departure && requiresChoiceReview(departure)).toBe(true);
    for (const step of CHAPTER_QUESTS[30]) {
      if (step.id !== "q30_voyage") snapshot.state.flags[step.id] = true;
    }
    expect(getAvailableActions(snapshot).some((action) => action.target === "q30_voyage")).toBe(false);
  });

  it("offers both rescue priorities at the lagoon and follows the selected order", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1,
      islandLevel: 13,
      state: {
        schemaVersion: 1,
        profile: { gender: "female", landingRegion: "west" },
        islandLevel: 13,
        inventory: {},
        structures: [],
        flags: { q14_raft: true, q14_lifeline: true, q14_board: true, q14_signal: true },
        quests: { Q14: { status: "ACTIVE", objectiveStep: 3, data: {} } },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const choices = getAvailableActions(snapshot).filter((action) => action.target === "q14_choice");
    expect(choices.map((action) => action.choice)).toEqual(["an", "battery"]);
    expect(new Set(choices.map(actionKey)).size).toBe(2);
    expect(getInteractionPoint(snapshot.state, "advance_chapter", "q14_choice")?.id).toBe("lagoon");
    snapshot.state.flags.q14_choice = true;
    snapshot.state.flags.an_rescue_priority = "battery";
    const next = getAvailableActions(snapshot).find((action) => action.target === "q14_first");
    expect(next?.label).not.toContain("q14_first");
    expect(next?.label).toMatch(/pin|battery/i);
    snapshot.state.flags.q14_first = true;
    snapshot.state.flags.batteryRecovered = true;
    expect(deriveSceneWorld(snapshot, new Set()).an).toBe("lagoon");
    snapshot.state.flags.q14_second = true;
    snapshot.state.flags.anRescued = true;
    expect(deriveSceneWorld(snapshot, new Set()).an).toBe("escort");
    expect(getAvailableActions(snapshot).some((action) => action.target === "q14_evacuate_second")).toBe(true);
    expect(getInteractionPoint(snapshot.state, "advance_chapter", "q14_evacuate_second")?.id).toBe("lagoon_safe");
    snapshot.state.flags.q14_evacuate_second = true;
    expect(deriveSceneWorld(snapshot, new Set()).an).toBe("safe");
    snapshot.state.flags.q14_deliver = true;
    expect(deriveSceneWorld(snapshot, new Set()).an).toBe("camp");
  });

  it.each([16, 17, 18, 19, 20])("offers a localized first objective for Q%s", (level) => {
    const id = `Q${level}`;
    const snapshot = parseGameSnapshot({
      stateVersion: 1,
      islandLevel: level - 1,
      state: {
        schemaVersion: 1,
        profile: { gender: "female", landingRegion: "west" },
        islandLevel: level - 1,
        inventory: {},
        structures: [],
        flags: { campRegion: "west" },
        quests: { [id]: { status: "ACTIVE", objectiveStep: 0, data: {} } },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const action = getAvailableActions(snapshot).find((candidate) => candidate.action === "advance_chapter");
    expect(action?.target).toMatch(new RegExp(`^q${level}_`));
    expect(action?.label).not.toContain(action?.target);
    expect(getInteractionPoint(snapshot.state, "advance_chapter", action?.target)).not.toBeNull();
  });

  it("only shows preparations relevant to the selected tower policy", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1,
      islandLevel: 28,
      state: {
        schemaVersion: 1,
        profile: { gender: "female", landingRegion: "west" },
        islandLevel: 28,
        inventory: {},
        structures: [],
        flags: {
          tower_policy: "RESCUE",
          q29_policy_choice: "RESCUE",
          q29_linh: true, q29_an: true, q29_duy: true, q29_mai: true,
          q29_policy: true, q29_confirm: true,
        },
        quests: { Q29: { status: "ACTIVE", objectiveStep: 6, data: {} } },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    expect(getAvailableActions(snapshot).find((action) => action.action === "advance_chapter")?.target).toBe("q29_rescue");
    const flags = getQuest("Q29", snapshot)?.objectives.map((objective) => objective.flag);
    expect(flags).toContain("q29_rescue");
    expect(flags).not.toContain("q29_preserve");
  });

  it("offers optional drill roles only for joined villagers and respects the limit", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 27,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "west" },
        islandLevel: 27, inventory: {}, structures: [],
        flags: {
          q28_plan: true, q28_plan_shelter: true, q28_plan_storage: true, q28_plan_garden: true, q28_plan_medical: true,
          linhRescued: true, duyJoined: true, anJoined: true, maiJoined: true,
          q28Assignments: ["linh:shelter", "duy:supplies", "an:medical"],
        },
        quests: { Q28: { status: "ACTIVE", objectiveStep: 0, data: {} } },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const actions = getAvailableActions(snapshot);
    expect(actions.find((action) => action.target === "linh" && action.action === "set_drill_assignment")?.choice).toBe("supplies");
    expect(actions.find((action) => action.target === "mai" && action.action === "set_drill_assignment")?.disabled).toBe(true);
    snapshot.state.flags.q28_assign = true;
    expect(getAvailableActions(snapshot).some((action) => action.action === "set_drill_assignment")).toBe(false);
    snapshot.state.flags.q28_drill = true;
    expect(deriveSceneWorld(snapshot, new Set()).drillAssignments).toEqual({
      linh: "shelter", duy: "supplies", an: "medical",
    });
    snapshot.state.flags.q28_repair = true;
    expect(deriveSceneWorld(snapshot, new Set()).drillAssignments).toEqual({});
  });

  it("only enables drill repair choices after the active-time warning", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 27,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "west" },
        islandLevel: 27, inventory: {}, structures: [],
        flags: {
          q28_plan: true, q28_plan_shelter: true, q28_plan_storage: true,
          q28_plan_garden: true, q28_plan_medical: true, q28_assign: true,
          q28_supplies: true, q28_drill: true, q28DrillStartedAt: 10,
        },
        quests: { Q28: { status: "ACTIVE", objectiveStep: 0, data: {} } },
        projectEscrow: {}, clock: { activeSeconds: 129 },
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const repairs = () => getAvailableActions(snapshot).filter((action) => action.target === "q28_repair");
    expect(repairs().map((action) => action.choice)).toEqual(["shelter", "storage", "garden", "medical"]);
    expect(repairs().every((action) => action.disabled)).toBe(true);
    snapshot.state.clock.activeSeconds = 130;
    expect(repairs().every((action) => !action.disabled)).toBe(true);
    expect(new Set(repairs().map(actionKey)).size).toBe(4);
    expect(repairs().map((action) =>
      getInteractionPoint(snapshot.state, action.action, action.target, action.choice)?.id,
    )).toEqual(["camp:shelter", "camp:storage", "camp:garden", "camp:medical_station"]);
  });

  it("offers missing Q29 preparations after changing policy during Q30", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 29,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "west" },
        islandLevel: 29, inventory: {}, structures: [],
        flags: { q29_policy: true, q29_policy_choice: "BALANCED", q29_rescue: true, q30_warning: true, q30_policy: true },
        quests: { Q29: { status: "COMPLETED", objectiveStep: 0, data: {} }, Q30: { status: "ACTIVE", objectiveStep: 0, data: {} } },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const actions = getAvailableActions(snapshot);
    expect(actions.find((action) => action.action === "advance_chapter")?.target).toBe("q29_preserve");
    const objectives = getQuest("Q30", snapshot)!.objectives.map((objective) => objective.flag);
    expect(objectives.indexOf("q29_preserve")).toBe(objectives.indexOf("q30_policy") + 1);
    expect(actions.filter((action) => action.action === "set_tower_policy")).toHaveLength(3);
    snapshot.state.flags.q29_preserve = true;
    expect(getAvailableActions(snapshot).find((action) => action.action === "advance_chapter")?.target).toBe("q30_connect");
    snapshot.state.flags.q30_activate = true;
    expect(getAvailableActions(snapshot).some((action) => action.action === "set_tower_policy")).toBe(false);
  });
});
