import { isFlagSet, type GameSnapshot } from "../../shared/api/http";
import { LATER_QUEST_NODES, RESOURCE_NODE_BY_ID, isRegion, type Point } from "../../shared/game-data/world-layout";
import { CROP_GROWTH_SECONDS, DRILL_ROLES, DRILL_VILLAGERS, GREENHOUSE_GROWTH_SECONDS, q22DiveActive, q22NeedsRaft, villagerJoined, waterSurveyUnavailable } from "../../shared/game-data/chapter-quests";
import { findActiveQuest } from "../quests/quest-actions";
import type { MarkerTone, SceneWorld } from "./IslandScene";

const QUEST_PICKUP_QUESTS: Record<string, string> = {
  rescue_line: "Q03",
  rescue_scrap: "Q03",
  level4_scrap_a: "Q04",
  level4_scrap_b: "Q04",
  level4_scrap_c: "Q04",
};

export const MARKER_VISIBILITY_DISTANCE = 16;

export function markerIsNearby(marker: Point, player: Point): boolean {
  return Math.hypot(marker.x - player.x, marker.z - player.z) <= MARKER_VISIBILITY_DISTANCE;
}

export function deriveSceneWorld(
  snapshot: GameSnapshot,
  depleted: Set<string>,
): SceneWorld {
  const { state } = snapshot;
  const flag = (key: string) => isFlagSet(state, key);
  const activeQuestId = findActiveQuest(snapshot);
  const campRegion =
    flag("campChosen") && isRegion(state.flags.campRegion)
      ? state.flags.campRegion
      : null;
  const drillAssignments: SceneWorld["drillAssignments"] = {};
  const surveyTeam = flag("ex10_start") && !flag("ex10_record") &&
    flag("ex10_party") && waterSurveyUnavailable(state) === null;
  const saved = state.flags.q28Assignments;
  const cartX = state.flags.q23CartX;
  const cartZ = state.flags.q23CartZ;
  const cartPosition = typeof cartX === "number" && Number.isFinite(cartX) &&
    typeof cartZ === "number" && Number.isFinite(cartZ)
    ? { x: cartX, z: cartZ } : state.position;
  if (activeQuestId === "Q28" && flag("q28_drill") && !flag("q28_repair") && Array.isArray(saved)) {
    for (const entry of saved) {
      if (typeof entry !== "string") continue;
      const [person, role] = entry.split(":");
      const duty = DRILL_ROLES.find((candidate) => candidate === role);
      if ((person === "linh" || person === "duy" || person === "an" || person === "mai") && duty) {
        if (flag(DRILL_VILLAGERS[person])) drillAssignments[person] = duty;
      }
    }
  }
  return {
    landingRegion: state.profile?.landingRegion ?? "center",
    campRegion,
    structures: state.structures,
    voyage: state.voyage,
    raftOnBoard: flag("q14OnRaft"),
    q22Diving: q22DiveActive(state),
    lagoonWalkRestricted: (state.quests.Q14?.status === "ACTIVE" || q22NeedsRaft(state)) && !flag("q14OnRaft"),
    cliffFallRisk: state.quests.Q11?.status === "ACTIVE" && !flag("cliffRouteSecured"),
    damaged: state.storm.damaged,
    starterCacheOpened: flag("starterCacheOpened"),
    explorationTracksVisible: flag("ex01_start") && !flag("ex01_complete"),
    lakeFishAvailable: typeof state.flags.lakeFishReadyAt !== "number" ||
      state.clock.activeSeconds >= state.flags.lakeFishReadyAt,
    waterMarkersVisible: flag("ex10_start"),
    caveMarkersVisible: flag("ex07_prepare"),
    incapacitated: state.incapacitation.recoverAt !== null,
    boar: { ...state.wildlife.boar, visible: state.quests.Q11?.status === "COMPLETED" },
    caveBear: { ...state.wildlife.cave_bear, visible: state.quests.Q11?.status === "COMPLETED" },
    depletedNodes: [...depleted],
    questNodes: Object.entries(QUEST_PICKUP_QUESTS)
      .filter(([id, quest]) => quest === activeQuestId && !flag(`node:${id}`))
      .map(([id]) => id)
      .concat(
        Object.keys(LATER_QUEST_NODES).filter(
          (id) => id.startsWith(`${activeQuestId?.toLowerCase()}_`) && !flag(`node:${id}`) &&
            (!id.startsWith("q07_seed_") || flag("gardenSurveyed")) &&
            (!id.startsWith("q11_rock_") || flag("cliffRockCleared")) &&
            (id !== "q08_medical_cache" || flag("duyRouteChosen")),
        ),
      ),
    linh: villagerJoined(state, "linh")
      ? surveyTeam ? "survey" : "camp"
      : activeQuestId === "Q03"
        ? "crash"
        : "hidden",
    duy: flag("duyJoined")
      ? drillAssignments.duy ? "camp"
        : activeQuestId === "Q23" && state.villager.assignment === "patrol"
        ? "patrol"
        : state.gardener?.person === "duy" && state.gardener.status !== "blocked" && !state.gardener.paused ? "garden"
        : state.helper?.status === "working" && !state.helper.paused ? "work"
        : state.helper?.status === "finished" ? "return"
        : "camp"
      : flag("duyRescued")
        ? "escort"
        : activeQuestId === "Q08" && flag("duyRouteChosen")
          ? "rescue"
          : "hidden",
    helper: state.helper && RESOURCE_NODE_BY_ID.has(state.helper.nodeId)
      ? { ...state.helper, target: RESOURCE_NODE_BY_ID.get(state.helper.nodeId)! }
      : null,
    gardener: state.gardener,
    nativePlot: state.flags.ex09_plot_choice === "west" || state.flags.ex09_plot_choice === "east"
      ? state.flags.ex09_plot_choice : null,
    nativeGardenStage: !state.nativeFarm.planted ? -1 : Math.min(3, Math.floor(state.nativeFarm.growthSeconds / 600)),
    nativeGardenReady: state.nativeFarm.planted && state.nativeFarm.watered && state.nativeFarm.growthSeconds >= CROP_GROWTH_SECONDS,
    greenhouseReady: state.greenhouse.planted && state.greenhouse.watered && state.greenhouse.growthSeconds >= GREENHOUSE_GROWTH_SECONDS,
    an: flag("anRescued") || villagerJoined(state, "an")
      ? activeQuestId === "Q14" && !flag("q14_deliver")
        ? flag("q14_evacuate_first") || flag("q14_evacuate_second") ? "safe" : "escort"
        : surveyTeam ? "survey"
        : drillAssignments.an ? "camp"
        : state.gardener?.person === "an" && state.gardener.status !== "blocked" && !state.gardener.paused ? "garden"
        : "camp"
      : activeQuestId === "Q14" && flag("q14_signal")
        ? "lagoon"
        : "hidden",
    mai: flag("maiJoined")
      ? "camp"
      : activeQuestId === "Q18" && flag("q18_exit")
        ? "escort"
        : activeQuestId === "Q18" && flag("q18_signal")
          ? "shelter"
          : "hidden",
    drillAssignments,
    van: state.islandLevel >= 30,
    westernStation: state.islandLevel >= 11,
    mineOpen: flag("q23_entrance"),
    mineSupports: [flag("q23_support_a"), flag("q23_support_b")],
    ridgeMarkers: [flag("q19_marker_a"), flag("q19_marker_b"), flag("q19_marker_c")],
    plateauMist: activeQuestId === "Q19" && flag("q19_prepare") && !flag("q19_sensor"),
    powerPoles: [flag("q26_pole_a"), flag("q26_pole_b"), flag("q26_pole_c")],
    bridgeNeedsRepair: flag("q17_check") && !flag("q17_repair"),
    coreTransport: flag("q23_recover") && !flag("q23_deliver") &&
      state.questItems.power_core === 1 &&
      (state.flags.coreTransport === "carry" || state.flags.coreTransport === "cart")
      ? state.flags.coreTransport : null,
    coreCart: cartPosition ? {
      position: cartPosition,
      revision: typeof state.flags.q23CartRevision === "number" ? state.flags.q23CartRevision : 0,
    } : null,
    gardenStage: !state.farm.planted
      ? -1
      : Math.min(3, Math.floor(state.farm.growthSeconds / 600)),
    gardenReady: state.farm.planted && state.farm.watered && state.farm.growthSeconds >= CROP_GROWTH_SECONDS,
    linhDebris: !flag("linhPathCleared"),
    cliffRock: activeQuestId === "Q11" && !flag("cliffRockCleared"),
    stormWarning:
      (state.storm.warningStartedAt !== null && !state.storm.started) ||
      (activeQuestId === "Q28" && flag("q28_drill") && !flag("q28_repair")),
    handItem: state.equipment.hand ?? null,
  };
}

export function markerTone(action: string): MarkerTone {
  if (
    ["rescue_linh", "choose_linh_priority", "warn_storm"].includes(action)
  ) {
    return "talk";
  }
  if (
    action.startsWith("build_") ||
    [
      "light_campfire",
      "reinforce_structure",
      "repair_storm_damage",
      "craft_receiver",
      "clear_linh_path",
      "craft_item",
    ].includes(action)
  ) {
    return "build";
  }
  return "objective";
}

