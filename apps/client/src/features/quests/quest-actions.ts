import { isFlagSet, type GameSnapshot, type IslandState, type LandingRegion } from "../../shared/api/http";
import { INVENTORY_SLOTS, MEDICAL_STATION_HEAL, RECIPES, usedSlots } from "../../shared/game-data/items";
import { DEFAULT_HELPER_RANGE, HELPER_RANGES, availableHelperNode, gardenerHarvest, gardenerRefund, helperHarvest, type HelperRange } from "../../shared/game-data/helper-assignments";
import { CAVE_BEAR_WARNING_RADIUS, HELPER_WORK_SECONDS, RESOURCE_NODE_BY_ID, campRegionOf, hasFloodLeadMarker } from "../../shared/game-data/world-layout";
import { CHAPTER_QUESTS, CROP_GROWTH_SECONDS, DRILL_MAX_ASSIGNEES, DRILL_ROLES, DRILL_VILLAGERS, EX07_SURVEY_REWARD, GREENHOUSE_GROWTH_SECONDS, Q22_DIVE_SECONDS, TOWER_TRIP_THRESHOLD, chapterStepApplies, isAnBusyInGarden, isVillagerOnDrill, q22DiveActive, q22NeedsRaft, villagerJoined, waterSurveyUnavailable } from "../../shared/game-data/chapter-quests";
import { measurePower, type TowerLoad } from "../../shared/game-data/power-grid";
import { t } from "../../i18n";
import {
  itemName,
  objectiveLabel,
  questSummary,
  questTitle,
  recipeName,
  regionName,
  structureName,
} from "../../i18n/game-text";

export interface GameActionButton {
  action: string;
  label: string;
  target?: string;
  choice?: string;
  gender?: "female" | "male";
  landingRegion?: LandingRegion;
  detail?: string;
  disabled?: boolean;
  /** Materials consumed by the action, used for "what is missing" hints. */
  cost?: Record<string, number>;
  optional?: boolean;
}

const CHAPTER_CONSTRUCTION_STEPS = new Set(
  Object.values(CHAPTER_QUESTS).flatMap((steps) =>
    steps.filter((step) => step.structure).map((step) => step.id),
  ),
);

export function isConstructionAction(action: GameActionButton): boolean {
  return action.action.startsWith("build_") ||
    ["light_campfire", "expand_garden", "secure_cliff_route"].includes(action.action) ||
    (action.action === "advance_chapter" && CHAPTER_CONSTRUCTION_STEPS.has(action.target ?? ""));
}

export function requiresChoiceReview(action: GameActionButton): boolean {
  return ["set_tower_policy", "set_drill_assignment", "assign_helper", "set_helper_paused", "assign_gardener", "set_gardener_paused", "treat_at_medical_station"].includes(action.action) ||
    ["ex03_complete", "ex09_plot", "q28_assign", "q28_repair", "q29_policy", "q30_policy", "q30_warning", "q30_crew_a", "q30_crew_b", "q30_depart"].includes(action.target ?? "");
}

export interface QuestObjective {
  flag: string;
  label: string;
}

export interface QuestView {
  id: string;
  title: string;
  summary: string;
  objectives: QuestObjective[];
}

/** Objective flags in display order; text lives in the locale files. */
const QUEST_OBJECTIVES: Record<string, string[]> = {
  Q01: ["starterCacheOpened", "campChosen", "axeCrafted", "shelterBuilt", "campfireLit", "restedAtCamp"],
  Q02: ["waterSourceMarked", "rawWaterCollected", "cleanWaterMade", "cleanWaterDrank", "mapMarked"],
  Q03: ["signal:north", "signal:east", "signal:west", "rescueGearCollected", "linhPathCleared", "linhRescued", "linhPriorityChosen"],
  Q04: ["pickaxeCrafted", "receiverCrafted", "calibrated:north", "calibrated:east", "calibrated:west", "towerWarningRecorded"],
  Q05: [
    "level5ProjectStarted",
    "level5ProjectFunded",
    "storageBuilt",
    "suppliesStored",
    "stormWarningStarted",
    "stormSurvived",
    "stormDamageRepaired",
    "level5TurnedIn",
    "commandPostBuilt",
  ],
  Q06: ["streamRouteFound", "streamBanksMarked", "handrailRopeCrafted", "handrailBuilt", "farWaterBoiled", "level6TurnedIn"],
  Q07: [
    "gardenSurveyed",
    "gardenSeedsCollected",
    "fieldNotesRecorded",
    "gardenBedBuilt",
    "gardenSeedsSown",
    "gardenWatered",
    "gardenFoodStored",
    "level7TurnedIn",
  ],
  Q08: ["duyTracksFound", "duyRouteChosen", "duyRescued", "duyJoined", "duyRouteReported", "level8TurnedIn"],
  Q09: ["regionMapMarked", "safeRouteConfirmed", "trailMarkerBuilt", "trailReported", "level9TurnedIn"],
  Q10: [
    "level10ProjectFunded",
    "fortifiedHouseBuilt",
    "gardenExpanded",
    "communityMealStored",
    "animalThreatResolved",
    "villagerAssigned",
    "level10TurnedIn",
  ],
  Q11: ["pickaxeCrafted", "cliffRockCleared", "cliffSamplesCollected", "cliffRouteSecured", "cliffReturnReported", "level11TurnedIn"],
  ...Object.fromEntries(Object.entries(CHAPTER_QUESTS).map(([level, steps]) => [
    `Q${level}`, [
      ...steps.filter((step) => !step.afterLevelUp).map((step) => step.id),
      `level${level}TurnedIn`,
      ...steps.filter((step) => step.afterLevelUp).map((step) => step.id),
    ],
  ])),
};

/** Translated objective label for a quest flag, if any quest defines it. */
export function objectiveLabelForFlag(flag: string): string | undefined {
  const questId = Object.keys(QUEST_OBJECTIVES).find((id) =>
    QUEST_OBJECTIVES[id].includes(flag),
  );
  return questId ? objectiveLabel(questId, flag) : undefined;
}

function pendingTowerPreparation(state: GameSnapshot["state"]) {
  if (state.flags.q30_policy !== true || state.flags.q30_activate === true) return undefined;
  return CHAPTER_QUESTS[29].find((entry) =>
    ["q29_rescue", "q29_preserve"].includes(entry.id) &&
    chapterStepApplies(entry, state.flags) && state.flags[entry.id] !== true);
}

export function getQuest(questId: string, snapshot?: GameSnapshot | null): QuestView | undefined {
  const steps = CHAPTER_QUESTS[Number(questId.slice(1))];
  const hidden = new Set(steps?.filter((step) =>
    snapshot && !chapterStepApplies(step, snapshot.state.flags)).map((step) => step.id));
  const flags = QUEST_OBJECTIVES[questId]?.filter((flag) => !hidden.has(flag));
  if (!flags) return undefined;
  const objectives = flags.map((flag) => ({ flag, label: objectiveLabel(questId, flag) }));
  const pending = questId === "Q30" && snapshot && pendingTowerPreparation(snapshot.state);
  if (pending) {
    const policyIndex = objectives.findIndex((objective) => objective.flag === "q30_policy");
    objectives.splice(policyIndex + 1, 0, { flag: pending.id, label: objectiveLabel("Q29", pending.id) });
  }
  return {
    id: questId,
    title: questTitle(questId),
    summary: questSummary(questId),
    objectives,
  };
}

export const QUEST_ORDER = [
  "Q01",
  "Q02",
  "Q03",
  "Q04",
  "Q05",
  "Q06",
  "Q07",
  "Q08",
  "Q09",
  "Q10",
  "Q11",
  "Q12",
  "Q13",
  "Q14",
  "Q15",
  "Q16",
  "Q17",
  "Q18",
  "Q19",
  "Q20",
  "Q21",
  "Q22",
  "Q23",
  "Q24",
  "Q25",
  "Q26",
  "Q27",
  "Q28",
  "Q29",
  "Q30",
];

export function findActiveQuest(
  snapshot: GameSnapshot | null,
): string | undefined {
  if (!snapshot) return undefined;
  return QUEST_ORDER.find(
    (questId) => snapshot.state.quests[questId]?.status === "ACTIVE",
  );
}

export function getAvailableActions(
  snapshot: GameSnapshot,
  helperRange: HelperRange = DEFAULT_HELPER_RANGE,
): GameActionButton[] {
  const { incapacitation, clock } = snapshot.state;
  if (incapacitation.recoverAt !== null) {
    return [{
      action: "recover_dropped_items",
      label: t("exploration.incapacitated"),
      detail: t("exploration.recoverCountdown", { seconds: Math.max(0, incapacitation.recoverAt - clock.activeSeconds) }),
      disabled: true,
    }];
  }
  const questId = findActiveQuest(snapshot);
  let actions: GameActionButton[];
  if (questId && QUEST_ORDER.indexOf(questId) >= 5) {
    actions = getExtendedQuestActions(snapshot, questId);
  } else {
    actions = getLevelOneToFiveActions(snapshot);
  }
  if (snapshot.state.structures.includes("coastal_raft") && snapshot.state.flags.q14_board === true) {
    const aboard = snapshot.state.flags.q14OnRaft === true;
    if (!aboard || !actions.some((action) => action.target === "q14_disembark")) {
      actions.push({
        action: aboard ? "leave_raft" : "board_raft",
        label: t(aboard ? "actions.leaveRaft" : "actions.boardRaft"),
        optional: true,
      });
    }
    if (questId === "Q23" && snapshot.state.flags.q23_recover === true &&
        snapshot.state.flags.q23_deliver !== true && snapshot.state.questItems.power_core === 1) {
      const carry = snapshot.state.flags.coreTransport === "cart";
      actions.push({
        action: "set_core_transport",
        choice: carry ? "carry" : "cart",
        label: t(carry ? "actions.carryCore" : "actions.cartCore"),
        detail: t("actions.switchCoreTransportHint"),
        optional: true,
      });
    }
    if (aboard && q22NeedsRaft(snapshot.state)) actions.push({
      action: "tow_raft", label: t("actions.towRaft"),
      detail: t("chapterChoices.q22TowHint"), optional: true,
    });
  }
  if (incapacitation.bag) actions.push({
    action: "recover_dropped_items", target: "bag",
    label: t("exploration.recoverBag"), optional: true,
  });
  if (Object.values(incapacitation.lostAndFound).some((amount) => amount > 0)) actions.push({
    action: "recover_dropped_items", target: "lost",
    label: t("exploration.recoverLost"), optional: true,
  });
  if (snapshot.state.structures.includes("medical_station")) {
    const injured = snapshot.state.vitals.health < 100;
    const hasBandage = (snapshot.state.inventory.bandage ?? 0) > 0;
    actions.push({
      action: "treat_at_medical_station",
      label: t("exploration.medicalTreat"),
      detail: [
        t("exploration.medicalTreatDetail", { health: MEDICAL_STATION_HEAL }),
        !injured ? t("exploration.medicalFullHealth") : undefined,
        !hasBandage ? t("exploration.medicalNeedsBandage") : undefined,
      ].filter(Boolean).join(" "),
      disabled: !injured || !hasBandage,
      cost: { bandage: 1 },
      optional: true,
    });
  }
  return [...actions, ...getExplorationActions(snapshot, helperRange), ...getCommunityActions(snapshot)];
}

function getExplorationActions({ state }: GameSnapshot, helperRange: HelperRange): GameActionButton[] {
  const blockedDetail = (person: "duy" | "an", reason?: "drill" | "patrol" | "rescue" | "node_regrowing" | "weather" | "danger" | "inventory_full" | "missing_input" | "safe_region") =>
    t(`exploration.helperBlocked_${reason ?? "unknown"}`, { person: t(`voyage.crew.${person}`) });
  const gardenDetail = (gardener: NonNullable<typeof state.gardener>): string => {
    const farm = gardener.plot === "native" ? state.nativeFarm : state.farm;
    if (gardener.paused) {
      const pausedStatus = gardener.status === "blocked" ? blockedDetail(gardener.person, gardener.blockedReason)
        : gardener.travelSeconds > 0 ? t("exploration.gardenPausedTravel", { seconds: gardener.travelSeconds })
        : !farm.watered ? t("exploration.gardenPausedPreparation", { seconds: gardener.preparationSeconds })
          : t("actions.cropGrowing", { time: formatTime(Math.max(0, CROP_GROWTH_SECONDS - farm.growthSeconds)) });
      return `${t("exploration.gardenPaused")} ${pausedStatus}`;
    }
    const status = gardener.status === "blocked" ? blockedDetail(gardener.person, gardener.blockedReason)
      : gardener.status === "traveling" ? t("exploration.gardenTravel", { seconds: gardener.travelSeconds })
      : gardener.status === "preparing" ? t("exploration.gardenPreparing")
        : t("actions.cropGrowing", { time: formatTime(Math.max(0, CROP_GROWTH_SECONDS - farm.growthSeconds)) });
    return status;
  };
  const receiveDetails = (items: Record<string, number>, detail?: string) => {
    const inventory = { ...state.inventory };
    for (const [item, amount] of Object.entries(items)) inventory[item] = (inventory[item] ?? 0) + amount;
    const missing = Math.max(0, usedSlots(inventory) - INVENTORY_SLOTS);
    return {
      disabled: missing > 0,
      detail: [detail, missing > 0 ? t("exploration.helperBagFull", { slots: missing }) : undefined].filter(Boolean).join(" ") || undefined,
    };
  };
  const action = (target: string): GameActionButton => ({
    action: "advance_exploration",
    target,
    label: t(`exploration.${target}`),
    detail: target === "ex01_start" ? t("exploration.introduction")
      : target === "ex02_start" ? t("exploration.lakeIntroduction")
      : target === "ex06_warning" ? t("exploration.ex06WarningText", { radius: CAVE_BEAR_WARNING_RADIUS })
      : target === "ex06_observe" ? t("exploration.ex06ObserveText")
      : target === "ex06_survey" ? t("exploration.ex06SurveyText")
      : target === "ex08_start" ? t("exploration.ex08Introduction")
      : target === "ex08_avoid" ? t("exploration.ex08AvoidDetail")
      : target === "ex09_start" ? t("exploration.nativeIntroduction")
      : target === "ex09_complete" ? t("exploration.nativeConservation")
      : target === "ex10_start" ? t("exploration.journalIntroduction")
      : target === "ex10_share" ? t(state.flags.q29_confirm === true || state.quests.Q29?.status === "COMPLETED" ? "exploration.journalShareCamp" : "exploration.journalShareMeeting")
      : undefined,
    optional: true,
  });
  const actions: GameActionButton[] = [];
  if (state.quests.EX06?.status === "COMPLETED") {
    if (state.quests.EX08?.status !== "COMPLETED") {
      if (state.flags.ex08_start !== true) actions.push(action("ex08_start"));
      else if (state.flags.ex08_avoid !== true && state.flags.ex08_defend !== true)
        actions.push(action("ex08_avoid"));
      else actions.push(action("ex08_report"));
    }
    if (typeof state.flags.ex08_loot_x === "number" && typeof state.flags.ex08_loot_z === "number" &&
        state.flags.ex08_loot !== true) actions.push(action("ex08_loot"));
  }
  if (state.quests.Q11?.status === "COMPLETED" && state.quests.EX06?.status !== "COMPLETED") {
    if (state.flags.ex06_warning !== true) actions.push(action("ex06_warning"));
    else if (state.flags.ex06_observe !== true) actions.push(action("ex06_observe"));
    else if (state.flags.ex06_retreat !== true && state.flags.ex06_defend !== true) actions.push(action("ex06_retreat"));
    else if (state.flags.ex06_survey !== true) actions.push(action("ex06_survey"));
    else actions.push(action("ex06_report"));
  }
  if (state.quests.Q11?.status === "COMPLETED" &&
      (state.wildlife.boar.phase === "windup" || state.wildlife.boar.phase === "chase" ||
       state.wildlife.cave_bear.phase === "windup" || state.wildlife.cave_bear.phase === "chase")) {
    for (const choice of ["left", "right"] as const) {
      actions.push({
        action: "dodge_wildlife", choice, optional: true,
        label: t("exploration.dodgeWildlife", { direction: t(`exploration.direction.${choice}`) }),
        disabled: state.vitals.stamina < 18,
        detail: state.vitals.stamina < 18 ? t("exploration.dodgeNeedsStamina") : t("exploration.dodgeDetail"),
      });
    }
  }
  if (state.quests.Q11?.status === "COMPLETED" && state.wildlife.boar.phase !== "defeated") {
    const weaponReady = state.equipment.hand === "stone_axe" || state.equipment.hand === "stone_pickaxe";
    actions.push({
      action: "attack_wildlife", target: "boar", optional: true,
      label: t("exploration.defendBoar", { health: state.wildlife.boar.health }),
      disabled: !weaponReady || state.wildlifeClock.attackCooldown > 0,
      detail: !weaponReady ? t("exploration.defendNeedsWeapon")
        : state.wildlifeClock.attackCooldown > 0 ? t("exploration.defendCooldown")
        : t("exploration.defendWarning"),
    });
  }
  if (state.quests.Q11?.status === "COMPLETED" &&
      (state.flags.ex06_observe === true || state.flags.ex08_start === true) &&
      state.wildlife.cave_bear.phase !== "defeated") {
    const weaponReady = state.equipment.hand === "stone_axe" || state.equipment.hand === "stone_pickaxe";
    actions.push({
      action: "attack_wildlife", target: "cave_bear", optional: true,
      label: t("exploration.defendBear", { health: state.wildlife.cave_bear.health }),
      disabled: !weaponReady || state.wildlifeClock.attackCooldown > 0,
      detail: !weaponReady ? t("exploration.defendNeedsWeapon")
        : state.wildlifeClock.attackCooldown > 0 ? t("exploration.defendCooldown")
        : state.flags.ex08_start === true && state.flags.ex08_avoid !== true &&
          state.flags.ex08_defend !== true ? t("exploration.ex08DefendDetail")
        : t("exploration.defendWarning"),
    });
  }
  if (state.quests.Q13?.status === "COMPLETED" &&
      state.quests.EX06?.status === "COMPLETED" &&
      state.quests.EX07?.status !== "COMPLETED" &&
      state.flags.ex07_exit !== true) {
    const lanternOwned = state.equipment.hand === "cave_lantern" || (state.inventory.cave_lantern ?? 0) > 0;
    if (!lanternOwned && state.flags.ex07_copy !== true) {
      const recipe = RECIPES.cave_lantern;
      actions.push({
        action: "craft_item", target: recipe.id, optional: true,
        label: t("exploration.ex07_craft"), cost: recipe.inputs,
        detail: materialStatus(state.inventory, recipe.inputs),
        disabled: !hasItems(state.inventory, recipe.inputs),
      });
    } else {
      const marks = ["ex07_mark_a", "ex07_mark_b"].filter((step) => state.flags[step] !== true);
      const targets = state.flags.ex07_prepare !== true ? ["ex07_prepare"]
        : marks.length ? marks
        : [state.flags.ex07_copy !== true ? "ex07_copy" : "ex07_exit"];
      for (const target of targets) {
        const needsLantern = target !== "ex07_exit" && state.equipment.hand !== "cave_lantern";
        actions.push({
          ...action(target),
          disabled: needsLantern,
          detail: needsLantern ? t("exploration.ex07_equip") : undefined,
        });
      }
    }
  }
  if (state.quests.EX07?.status === "COMPLETED") {
    if (state.flags.ex07_discuss !== true) {
      const busy = isVillagerOnDrill(state.flags, "linh");
      actions.push({
        ...action("ex07_discuss"),
        disabled: busy,
        detail: t(busy ? "exploration.caveHistoryBusy" : "exploration.caveHistoryPrompt"),
      });
    } else if (state.flags.ex07_reward !== true) {
      actions.push({
        ...action("ex07_reward"),
        ...receiveDetails(EX07_SURVEY_REWARD, t("exploration.caveRewardDetail", { amount: EX07_SURVEY_REWARD.iron_ore })),
      });
    }
    if (state.flags.ex07_discuss === true && state.flags.ex07_discuss_an !== true && villagerJoined(state, "an")) {
      const onDrill = isVillagerOnDrill(state.flags, "an");
      const gardening = isAnBusyInGarden(state);
      actions.push({
        ...action("ex07_discuss_an"),
        disabled: onDrill || gardening,
        detail: t(onDrill ? "exploration.caveAnDrillBusy" : gardening ? "exploration.caveAnGardenBusy" : "exploration.caveAnPrompt"),
      });
    }
  }
  if (state.quests.Q03?.status === "COMPLETED" && state.flags.ex01_complete !== true) {
    if (state.flags.ex01_start !== true) actions.push(action("ex01_start"));
    else {
      const tracks = ["ex01_track_a", "ex01_track_b"].filter((track) => state.flags[track] !== true);
      if (tracks.length) actions.push(...tracks.map(action));
      else actions.push(action(state.flags.ex01_mark !== true ? "ex01_mark" : "ex01_complete"));
    }
  }
  if (state.quests.Q06?.status === "COMPLETED" && state.flags.ex02_sample !== true) {
    const next = ["ex02_start", "ex02_lake", "ex02_mark", "ex02_sample"].find((step) => state.flags[step] !== true);
    if (next) actions.push(action(next));
  }
  if (state.quests.Q06?.status === "COMPLETED" && state.quests.EX02?.status === "COMPLETED") {
    const rodOwned = (state.inventory.fishing_rod ?? 0) > 0 || state.equipment.hand === "fishing_rod";
    if (state.flags.ex03_complete !== true) {
      if (state.flags.ex03_start !== true) actions.push(action("ex03_start"));
      else if (!rodOwned) {
        const recipe = RECIPES.fishing_rod;
        actions.push({
          action: "craft_item", target: recipe.id, optional: true,
          label: t("exploration.ex03_rod"),
          cost: recipe.inputs,
          detail: materialStatus(state.inventory, recipe.inputs),
          disabled: !hasItems(state.inventory, recipe.inputs),
        });
      } else if (state.flags.ex03_catch === true && state.flags.ex03_cook !== true) {
        const recipe = RECIPES.cooked_fish;
        actions.push({
          action: "craft_item", target: recipe.id, optional: true,
          label: t("exploration.ex03_cook"),
          cost: recipe.inputs,
          detail: materialStatus(state.inventory, recipe.inputs),
          disabled: !hasItems(state.inventory, recipe.inputs) || state.flags.campfireLit !== true,
        });
      } else if (state.flags.ex03_cook === true) {
        for (const choice of ["share", "keep"] as const) {
          actions.push({
            ...action("ex03_complete"), choice,
            label: t(`exploration.ex03_${choice}`),
            disabled: (state.inventory.cooked_fish ?? 0) < 1,
          });
        }
      }
    }
    if (rodOwned) {
      for (const target of ["lake", "sea"] as const) {
        const readyAt = state.flags[target === "lake" ? "lakeFishReadyAt" : "seaFishReadyAt"];
        const seconds = typeof readyAt === "number" ? Math.max(0, readyAt - state.clock.activeSeconds) : 0;
        actions.push({
          action: "fish", target,
          label: t(target === "lake" ? "exploration.fish" : "exploration.fishSea"),
          detail: state.equipment.hand !== "fishing_rod" ? t("exploration.equipRod")
            : seconds > 0 ? t("exploration.fishRecovering", { seconds }) : undefined,
          disabled: seconds > 0 || state.equipment.hand !== "fishing_rod",
          optional: true,
        });
      }
    }
  }
  if (state.quests.Q08?.status === "COMPLETED" && state.flags.duyJoined === true) {
    if (state.flags.ex04_start !== true) actions.push(action("ex04_start"));
    else if (!state.helper) {
      const region = campRegionOf(state);
      const hasStorage = state.structures.includes("storage");
      for (const [choice, tool] of [["wood", "stone_axe"], ["stone", "stone_pickaxe"], ["fiber", "stone_axe"]] as const) {
        const ownsTool = state.equipment.hand === tool || (state.inventory[tool] ?? 0) > 0;
        const busy = state.gardener?.person === "duy";
        const node = region && availableHelperNode(choice, region, state.nodes, state.clock.activeSeconds, helperRange);
        const warnings = [
          busy ? t("exploration.helperBusy") : undefined,
          !hasStorage ? t("exploration.helperNeedsStorage") : undefined,
          !region ? t("exploration.helperNeedsCamp") : undefined,
          !ownsTool ? t("exploration.helperNeedsTool", { tool: itemName(tool) }) : undefined,
          region && !node ? t("exploration.helperNoNode", { resource: itemName(choice), distance: HELPER_RANGES[helperRange] }) : undefined,
        ].filter(Boolean);
        actions.push({
          action: "assign_helper", choice, target: helperRange, optional: true,
          label: t(`exploration.helper_${choice}`),
          detail: warnings.length ? warnings.join(" ") : t("exploration.helperToolLoan"),
          disabled: warnings.length > 0,
        });
      }
    } else if (state.helper.status === "finished") {
      const assignment = t("exploration.helperAssignment", {
        resource: itemName(state.helper.job),
        tool: itemName(state.helper.tool),
      });
      actions.push({
        action: "collect_helper_output", optional: true,
        label: t("exploration.helperCollect"),
        ...receiveDetails(
          helperHarvest(state.helper.job, state.helper.tool, state.flags.ex04_start === true && state.flags.ex04_complete !== true),
          `${assignment} ${t("exploration.helperReturnTool")}`,
        ),
      });
    } else {
      const progress = t("exploration.helperProgress", { seconds: Math.max(0, HELPER_WORK_SECONDS - state.helper.progressSeconds) });
      const node = RESOURCE_NODE_BY_ID.get(state.helper.nodeId);
      const detail = [
        t("exploration.helperAssignment", { resource: itemName(state.helper.job), tool: itemName(state.helper.tool) }),
        node ? t("exploration.helperDestination", { x: node.x, z: node.z })
          : t("exploration.helperDestinationUnknown"),
        state.helper.paused ? t("exploration.helperPaused") : undefined,
        state.helper.status === "blocked" ? blockedDetail("duy", state.helper.blockedReason) : undefined,
        progress,
      ].filter(Boolean).join(" ");
      actions.push({
        action: "set_helper_paused", choice: state.helper.paused ? "resume" : "pause", optional: true,
        label: t(state.helper.paused ? "exploration.helperResume" : "exploration.helperPause"),
        detail,
      });
      actions.push({
        action: "stop_helper", optional: true,
        label: t("exploration.helperStop"),
        ...receiveDetails(
          { [state.helper.tool]: 1 },
          detail,
        ),
      });
    }
  }
  if (state.gardener && state.gardener.status !== "finished") {
    actions.push({
      action: "set_gardener_paused", choice: state.gardener.paused ? "resume" : "pause", optional: true,
      label: t(state.gardener.paused ? "exploration.gardenResume" : "exploration.gardenPause", { person: t(`voyage.crew.${state.gardener.person}`) }),
      detail: gardenDetail(state.gardener),
    });
  }
  if (state.quests.Q08?.status === "COMPLETED" && state.structures.includes("garden_bed")) {
    if (state.flags.ex05_start !== true) actions.push(action("ex05_start"));
    else if (!state.gardener) {
      const toolOwned = state.equipment.hand === "garden_hoe" || (state.inventory.garden_hoe ?? 0) > 0;
      if (!toolOwned) {
        const recipe = RECIPES.garden_hoe;
        actions.push({
          action: "craft_item", target: recipe.id, optional: true,
          label: t("exploration.gardenCraft"), cost: recipe.inputs,
          detail: materialStatus(state.inventory, recipe.inputs),
          disabled: !hasItems(state.inventory, recipe.inputs),
        });
      } else {
        const reserveSeeds = state.quests.Q10?.status === "ACTIVE" && state.flags.gardenExpanded !== true && (state.inventory.seed ?? 0) <= 4;
        const inputs = { seed: 1, ...(!state.farm.watered ? { clean_water: 1 } : {}) };
        for (const person of ["duy", "an"] as const) {
          if (state.flags[person === "duy" ? "duyJoined" : "anRescued"] !== true) continue;
          const busy = person === "duy" && !!state.helper;
          actions.push({
            action: "assign_gardener", choice: person, optional: true,
            label: t("exploration.gardenAssign", { person: t(`voyage.crew.${person}`) }),
            detail: [
              state.farm.planted ? t("exploration.gardenOccupied") : t("exploration.gardenInputs"),
              !state.farm.planted ? t("exploration.gardenInputStatus", { items: materialStatus(state.inventory, inputs) }) : undefined,
              reserveSeeds ? t("actions.reserveGardenSeeds") : undefined,
              busy ? t("exploration.helperBusy") : undefined,
            ].filter(Boolean).join(" "),
            disabled: state.farm.planted || reserveSeeds || busy || !hasItems(state.inventory, inputs),
          });
        }
      }
    } else if (state.gardener.plot === "camp" && state.gardener.status === "finished") {
      actions.push({
        action: "collect_gardener_output", label: t("exploration.gardenCollect"), optional: true,
        ...receiveDetails(gardenerHarvest("camp", state.flags.ex05_complete !== true)),
      });
    } else if (state.gardener.plot === "camp") {
      actions.push({
        action: "stop_gardener", label: t("exploration.gardenStop"), optional: true,
        ...receiveDetails(
          gardenerRefund("camp", state.farm),
          gardenDetail(state.gardener),
        ),
      });
    }
  }
  if (state.quests.Q14?.status === "COMPLETED" && state.quests.EX05?.status === "COMPLETED") {
    if (state.flags.ex09_start !== true) actions.push(action("ex09_start"));
    else {
      const needsSeed = (state.inventory.native_seed ?? 0) === 0 && !state.nativeFarm.planted && state.gardener?.plot !== "native";
      if (needsSeed) actions.push(action("ex09_sample"));
      if (state.flags.ex09_sample === true && state.flags.ex09_plot !== true) {
        for (const choice of ["west", "east"] as const) {
          actions.push({
            ...action("ex09_plot"), choice, label: t(`exploration.nativePlot_${choice}`),
            disabled: state.equipment.hand !== "garden_hoe" && (state.inventory.garden_hoe ?? 0) < 1,
            detail: t("exploration.nativeNeedsHoe"),
          });
        }
      } else if (state.flags.ex09_plot === true) {
        if (state.gardener?.plot === "native") {
          if (state.gardener.status === "finished") {
            actions.push({
              action: "collect_gardener_output", target: "native", label: t("exploration.nativeCollect"), optional: true,
              ...receiveDetails(gardenerHarvest("native", false)),
            });
          } else {
            actions.push({
              action: "stop_gardener", label: t("exploration.gardenStop"), optional: true,
              ...receiveDetails(
                gardenerRefund("native", state.nativeFarm),
                gardenDetail(state.gardener),
              ),
            });
          }
        } else if (!state.gardener) {
          const inputs = {
            garden_hoe: 1,
            ...(!state.nativeFarm.planted ? { native_seed: 1 } : {}),
            ...(!state.nativeFarm.watered ? { clean_water: 1 } : {}),
          };
          const available = { ...state.inventory, garden_hoe: (state.inventory.garden_hoe ?? 0) + (state.equipment.hand === "garden_hoe" ? 1 : 0) };
          for (const person of ["an", "duy"] as const) {
            if (state.flags[person === "duy" ? "duyJoined" : "anRescued"] !== true) continue;
            const busy = person === "duy" && !!state.helper;
            actions.push({
              action: "assign_gardener", target: "native", choice: person, optional: true,
              label: t("exploration.nativeAssign", { person: t(`voyage.crew.${person}`) }),
              detail: [
                t("exploration.nativeInputs"),
                t("exploration.gardenInputStatus", { items: materialStatus(available, inputs) }),
                busy ? t("exploration.helperBusy") : undefined,
              ].filter(Boolean).join(" "),
              disabled: !hasItems(available, inputs) || busy,
            });
          }
        }
        if (state.flags.ex09_harvest === true && state.flags.ex09_complete !== true) actions.push(action("ex09_complete"));
      }
    }
  }
  if (state.quests.Q20?.status === "COMPLETED" &&
      state.quests.EX02?.status === "COMPLETED" &&
      state.quests.EX07?.status === "COMPLETED" &&
      state.flags.ex10_share !== true) {
    if (state.flags.ex10_start !== true) actions.push(action("ex10_start"));
    else {
      const marks = ["ex10_mark_west", "ex10_mark_east"].filter((step) => state.flags[step] !== true);
      if (marks.length) {
        const unavailable = waterSurveyUnavailable(state);
        const following = state.flags.ex10_party === true;
        actions.push({
          ...action(following ? "ex10_leave" : "ex10_join"),
          disabled: !following && unavailable !== null,
          detail: unavailable ? t(`exploration.survey_${unavailable}`) : t(following ? "exploration.surveyFollowing" : "exploration.surveyInvite"),
        });
        actions.push(...marks.map((step) => ({
          ...action(step),
          disabled: !following || unavailable !== null,
          detail: unavailable ? t(`exploration.survey_${unavailable}`) : !following ? t("exploration.surveyInvite") : t("exploration.surveyTogether"),
        })));
      }
      else {
        if (state.flags.ex10_record !== true && state.flags.ex10_party === true)
          actions.push({ ...action("ex10_leave"), detail: t("exploration.surveyFollowing") });
        actions.push(action(state.flags.ex10_record !== true ? "ex10_record" : "ex10_share"));
      }
    }
  }
  return actions;
}

function getCommunityActions({ state }: GameSnapshot): GameActionButton[] {
  const actions: GameActionButton[] = [];
  if (state.quests.Q28?.status === "ACTIVE" && state.flags.q28_plan_medical === true && state.flags.q28_assign !== true) {
    const saved = state.flags.q28Assignments;
    const assignments = Array.isArray(saved) ? saved.filter((entry): entry is string => typeof entry === "string") : [];
    for (const [person, joined] of Object.entries(DRILL_VILLAGERS)) {
      if (state.flags[joined] !== true) continue;
      const current = assignments.find((entry) => entry.startsWith(`${person}:`))?.split(":")[1];
      const roles: readonly string[] = DRILL_ROLES;
      const next = current ? roles[roles.indexOf(current) + 1] ?? "none" : roles[0];
      actions.push({
        action: "set_drill_assignment", target: person, choice: next,
        label: t("drill.changeAssignment", { person: t(`voyage.crew.${person}`), role: t(`drill.roles.${next}`) }),
        detail: t("drill.currentAssignment", { role: t(`drill.roles.${current ?? "none"}`) }),
        disabled: !current && assignments.length >= DRILL_MAX_ASSIGNEES,
      });
    }
  }
  if (state.flags.q29_policy === true && state.flags.q30_activate !== true &&
      (state.quests.Q29?.status === "ACTIVE" || state.quests.Q30?.status === "ACTIVE")) {
    for (const choice of ["RESCUE", "PRESERVE", "BALANCED"]) {
      actions.push({
        action: "set_tower_policy", choice,
        label: t("power.changePolicy", { policy: t(`chapterChoices.${choice}`) }),
        detail: t(`chapterChoices.${choice}Detail`),
        disabled: state.flags.q29_policy_choice === choice,
      });
    }
  }
  if (state.flags.q26_isolate === true) {
    const power = state.power;
    const testing = power.tower === "testing" || power.tower === "tripped";
    const detail = powerDescription(state);
    for (const [target, on] of [["camp", power.campSwitch], ["outpost", power.outpostSwitch]] as const) {
      actions.push({
        action: "set_power", target, choice: on ? "off" : "on",
        label: t(on ? `power.${target}Off` : `power.${target}On`),
        detail,
        disabled: testing || (target === "outpost" && !on && (!power.generatorOn || !power.campSwitch || power.fault)),
      });
    }
    if (state.flags.q30_safety === true) {
      const on = power.tower === "monitoring";
      actions.push({
        action: "set_power", target: "tower", choice: on ? "off" : "on",
        label: t(on ? "power.towerOff" : "power.towerOn"), detail,
        disabled: testing || (!on && (!power.generatorOn || !power.campSwitch || !power.outpostSwitch || power.fault)),
      });
    }
  }
  if (state.structures.includes("greenhouse") && state.flags.q24_bio === true) {
    const greenhouse = state.greenhouse;
    if (!greenhouse.planted) {
      actions.push({
        action: "plant_greenhouse", label: t("actions.plantGreenhouse"),
        cost: { seed: 1 }, disabled: !hasItems(state.inventory, { seed: 1 }),
      });
    } else if (!greenhouse.watered) {
      actions.push({
        action: "water_greenhouse", label: t("actions.waterGreenhouse"),
        cost: { clean_water: 1 }, disabled: !hasItems(state.inventory, { clean_water: 1 }),
      });
    } else {
      const remaining = Math.max(0, GREENHOUSE_GROWTH_SECONDS - greenhouse.growthSeconds);
      actions.push({
        action: "harvest_greenhouse", label: t("actions.harvestGreenhouse"),
        detail: remaining ? t("actions.cropGrowing", { time: formatTime(remaining) }) : undefined,
        disabled: remaining > 0,
      });
    }
  }
  if (state.islandLevel >= 7 && state.structures.includes("garden_bed") && !state.gardener) {
    const { farm } = state;
    if (!farm.planted) {
      const reserved = state.quests.Q10?.status === "ACTIVE" &&
        state.flags.gardenExpanded !== true && (state.inventory.seed ?? 0) <= 4;
      actions.push({
        action: "plant_crop", label: t("actions.plantCrop"),
        cost: { seed: 1 }, disabled: reserved || !hasItems(state.inventory, { seed: 1 }),
        detail: reserved ? t("actions.reserveGardenSeeds") : undefined,
      });
    } else if (!farm.watered) {
      actions.push({
        action: "water_crop", label: t("actions.waterCrop"),
        cost: { clean_water: 1 }, disabled: !hasItems(state.inventory, { clean_water: 1 }),
      });
      if (!hasItems(state.inventory, { clean_water: 1 })) {
        actions.push({ action: "collect_raw_water", label: t("actions.collectRawWaterStream") });
        actions.push({
          action: "boil_water", label: t("actions.boilWater"),
          cost: { raw_water: 1, branch: 1 },
          disabled: !hasItems(state.inventory, { raw_water: 1, branch: 1 }),
        });
      }
    } else {
      const remaining = Math.max(0, CROP_GROWTH_SECONDS - farm.growthSeconds);
      actions.push({
        action: "harvest_crop", label: t("actions.harvestCrop"),
        detail: remaining ? t("actions.cropGrowing", { time: formatTime(remaining) }) : undefined,
        disabled: remaining > 0,
      });
    }
  }
  if (state.islandLevel >= 10 && state.flags.duyJoined === true) {
    const { villager } = state;
    const jobs: Array<"farm" | "gather" | "patrol"> = ["farm", "gather"];
    if (state.islandLevel >= 20) jobs.push("patrol");
    for (const choice of jobs) {
      const selected = villager.pending ?? villager.assignment;
      actions.push({
        action: "assign_villager", choice,
        label: t(choice === "farm" ? "actions.assignFarm" : choice === "gather" ? "actions.assignGather" : "actions.assignPatrol"),
        detail: state.helper || state.gardener?.person === "duy" ? t("exploration.helperBusy") : selected === choice
          ? t(villager.pending ? "actions.assignmentPending" : "actions.assignmentActive")
          : choice === "patrol" ? t("actions.patrolExplanation") : undefined,
        disabled: !!state.helper || state.gardener?.person === "duy" || selected === choice,
      });
    }
    if (villager.stored.farm || villager.stored.gather) {
      actions.push({
        action: "collect_villager_output",
        label: t("actions.collectVillagerOutput"),
        detail: t("actions.villagerOutput", {
          food: villager.stored.farm * 3, wood: villager.stored.gather * 3,
        }),
      });
    }
  }
  if (state.islandLevel >= 5) {
    if (!state.structures.includes("water_filter")) {
      const cost = { wood: 6, charcoal: 4, cloth: 2 };
      actions.push({
        action: "build_water_filter", label: t("actions.buildWaterFilter"),
        cost, detail: materialStatus(state.inventory, cost),
        disabled: !hasItems(state.inventory, cost),
      });
    } else {
      if (!actions.some((action) => action.action === "collect_raw_water")) {
        actions.push({ action: "collect_raw_water", label: t("actions.collectRawWaterStream") });
      }
      const cost = { raw_water: 1, charcoal: 1 };
      actions.push({
        action: "filter_water", label: t("actions.filterWater"), cost,
        detail: materialStatus(state.inventory, cost),
        disabled: !hasItems(state.inventory, cost),
      });
    }
  }
  return actions.map((action) => ({ ...action, optional: true }));
}

function powerDescription(state: GameSnapshot["state"]): string {
  const power = state.power;
  const load: TowerLoad = power.tower === "monitoring" ? "monitoring" :
    power.tower === "testing" && power.readings.length > 0
      ? power.readings.length === 1 ? "test-low" : "test-medium"
      : "off";
  const live = measurePower(power, load);
  return t("power.status", {
    camp: t(power.campSwitch ? "power.on" : "power.off"),
    outpost: t(power.outpostSwitch ? "power.on" : "power.off"),
    tower: t(`power.${power.tower}`),
    reading: power.readings.length ? power.readings[power.readings.length - 1] : "–",
    fault: t(power.fault ? "power.fault" : "power.safe"),
    threshold: TOWER_TRIP_THRESHOLD,
    volts: live.volts,
    amps: live.amps,
    load: live.loadPercent,
  });
}

function getExtendedQuestActions(
  snapshot: GameSnapshot,
  questId: string,
): GameActionButton[] {
  const { state } = snapshot;
  const actions: GameActionButton[] = [];
  const flag = (key: string) => isFlagSet(state, key);
  const node = (target: string, label: string) => {
    if (!flag(`node:${target}`)) {
      actions.push({ action: "gather_node", target, label });
    }
  };
  const addLevelTurnIn = (level: number) =>
    actions.push({
      action: "turn_in_level",
      target: String(level),
      label: t("actions.turnIn", { level }),
    });

  if (questId === "Q06") {
    if (!flag("streamRouteFound")) {
      actions.push({
        action: "start_stream_route",
        label: t("actions.followStream"),
      });
    } else {
      for (const target of ["near", "far"]) {
        if (!flag(`streamBank:${target}`)) {
          actions.push({
            action: "mark_stream_bank",
            target,
            label: t("actions.markBank", { bank: t(`actions.banks.${target}`) }),
          });
        }
      }
    }
    node("q06_wood_cache", t("actions.q06Wood"));
    node("q06_stone_cache", t("actions.q06Stone"));
    node("q06_fiber_a", t("actions.q06Fiber", { index: 1 }));
    node("q06_fiber_b", t("actions.q06Fiber", { index: 2 }));
    node("q06_branch_cache", t("actions.q06Branch"));
    if (flag("streamBanksMarked") && !flag("handrailRopeCrafted")) {
      actions.push({
        action: "craft_handrail_rope",
        label: t("actions.craftHandrailRope"),
        cost: { fiber: 2 },
        detail: materialStatus(state.inventory, { fiber: 2 }),
        disabled: !hasItems(state.inventory, { fiber: 2 }),
      });
    }
    if (flag("handrailRopeCrafted") && !flag("handrailBuilt")) {
      actions.push({
        action: "build_handrail",
        label: t("actions.buildHandrail"),
        cost: { wood: 8, stone: 4, rope: 2 },
        detail: materialStatus(state.inventory, {
          wood: 8,
          stone: 4,
          rope: 2,
        }),
        disabled: !hasItems(state.inventory, { wood: 8, stone: 4, rope: 2 }),
      });
    }
    if (flag("handrailBuilt") && !flag("farWaterBoiled") &&
        (!flag("farWaterCollected") || (state.inventory.raw_water ?? 0) < 1)) {
      actions.push({
        action: "collect_far_water",
        label: t("actions.collectFarWater"),
      });
    }
    if (flag("farWaterCollected") && !flag("farWaterBoiled")) {
      actions.push({
        action: "boil_far_water",
        label: t("actions.boilFarWater"),
        cost: { raw_water: 1, branch: 1 },
        detail: t("actions.needsBranchFire"),
        disabled: !hasItems(state.inventory, { raw_water: 1, branch: 1 }),
      });
    }
    if (flag("farWaterBoiled")) addLevelTurnIn(6);
  } else if (questId === "Q07") {
    if (!flag("gardenSurveyed")) {
      actions.push({
        action: "survey_garden",
        label: t("actions.surveyGarden"),
      });
    }
    node("q07_wood_cache", t("actions.q07Wood"));
    node("q07_rope_cache", t("actions.q07Rope"));
    node("q07_water_cache", t("actions.q07Water"));
    node("q07_food_cache", t("actions.q07Food"));
    if (flag("gardenSurveyed")) {
      node("q07_seed_a", t("actions.q07Seed", { index: 1 }));
      node("q07_seed_b", t("actions.q07Seed", { index: 2 }));
      node("q07_seed_c", t("actions.q07Seed", { index: 3 }));
      if (!flag("fieldNotesRecorded")) {
        actions.push({
          action: "record_field_notes",
          label: t("actions.recordNotes"),
        });
      }
    }
    if (
      flag("gardenSeedsCollected") &&
      flag("fieldNotesRecorded") &&
      !flag("gardenBedBuilt")
    ) {
      actions.push({
        action: "build_garden_bed",
        label: t("actions.buildGardenBed"),
        cost: { wood: 8, rope: 2 },
        detail: materialStatus(state.inventory, { wood: 8, rope: 2 }),
        disabled: !hasItems(state.inventory, { wood: 8, rope: 2 }),
      });
    }
    if (flag("gardenBedBuilt") && !flag("gardenSeedsSown")) {
      actions.push({
        action: "sow_garden_seeds",
        label: t("actions.sowSeeds"),
        cost: { seed: 3 },
        disabled: (state.inventory.seed ?? 0) < 3,
      });
    }
    if (flag("gardenSeedsSown") && !flag("gardenWatered")) {
      actions.push({
        action: "water_garden",
        label: t("actions.waterGarden"),
        cost: { clean_water: 1 },
        disabled: (state.inventory.clean_water ?? 0) < 1,
      });
    }
    if (flag("gardenWatered") && !flag("gardenFoodStored")) {
      actions.push({
        action: "store_garden_food",
        label: t("actions.storeGardenFood"),
        disabled:
          !state.structures.includes("storage") ||
          (state.inventory.meal ?? 0) < 1,
      });
    }
    if (flag("gardenFoodStored")) addLevelTurnIn(7);
  } else if (questId === "Q08") {
    for (const target of ["first", "second", "third"]) {
      if (!flag(`duyTrack:${target}`)) {
        actions.push({
          action: "scan_duy_track",
          target,
          label: t("actions.followDuyTrack", {
            track: t(`actions.duyTracks.${target}`),
          }),
        });
      }
    }
    if (flag("duyTracksFound") && !flag("duyRouteChosen")) {
      actions.push(
        {
          action: "choose_duy_route",
          choice: "safe",
          label: t("actions.safeRoute"),
        },
        {
          action: "choose_duy_route",
          choice: "short",
          label: t("actions.shortRoute"),
        },
      );
    }
    if (flag("duyRouteChosen")) {
      node("q08_medical_cache", t("actions.medicalCache"));
    }
    if (flag("duyRouteChosen") && !flag("duyRescued")) {
      actions.push({
        action: "rescue_duy",
        label: t("actions.rescueDuy"),
        cost: { bandage: 1 },
        disabled: (state.inventory.bandage ?? 0) < 1,
      });
    }
    if (flag("duyRescued") && !flag("duyJoined")) {
      actions.push({ action: "escort_duy", label: t("actions.escortDuy") });
    }
    if (flag("duyJoined") && !flag("duyRouteReported")) {
      actions.push({
        action: "report_duy_route",
        label: t("actions.reportDuyRoute"),
      });
    }
    if (flag("duyRouteReported")) addLevelTurnIn(8);
  } else if (questId === "Q09") {
    for (const target of ["camp", "stream", "garden", "duy"]) {
      if (!flag(`mapPoint:${target}`)) {
        actions.push({
          action: "mark_region_point",
          target,
          label: t("actions.markRegionPoint", {
            point: t(`actions.mapPoints.${target}`),
          }),
        });
      }
    }
    if (flag("regionMapMarked") && !flag("safeRouteConfirmed")) {
      actions.push({
        action: "travel_safe_route",
        label: t("actions.travelSafeRoute"),
      });
    }
    node("q09_marker_wood", t("actions.q09Wood"));
    node("q09_marker_rope", t("actions.q09Rope"));
    if (flag("safeRouteConfirmed") && !flag("trailMarkerBuilt")) {
      actions.push({
        action: "build_trail_marker",
        label: t("actions.buildTrailMarker"),
        cost: { wood: 6, rope: 2 },
        detail: materialStatus(state.inventory, { wood: 6, rope: 2 }),
        disabled: !hasItems(state.inventory, { wood: 6, rope: 2 }),
      });
    }
    if (flag("trailMarkerBuilt") && !flag("trailReported")) {
      actions.push({
        action: "report_trail",
        label: t("actions.reportTrail"),
      });
    }
    if (flag("trailReported")) addLevelTurnIn(9);
  } else if (questId === "Q10") {
    node("q10_project_wood", t("actions.q10Wood"));
    node("q10_project_stone", t("actions.q10Stone"));
    node("q10_project_rope", t("actions.q10Rope"));
    node("q10_food_cache", t("actions.q10Food"));
    node("q10_fuel_cache", t("actions.q10Fuel"));
    node("q10_seed_cache", t("actions.q10Seeds"));
    if (!flag("level10ProjectStarted") && !flag("level10ProjectFunded")) {
      actions.push({
        action: "start_level10_project",
        label: t("actions.startLevel10"),
        detail: t("actions.startProjectDetail"),
      });
    } else if (!flag("level10ProjectFunded")) {
      actions.push({
        action: "fund_level10_project",
        label: t("actions.fundLevel10"),
        cost: { plank: 18, stone: 9, rope: 6, cloth: 3 },
        detail: materialStatus(state.inventory, {
          plank: 18,
          stone: 9,
          rope: 6,
          cloth: 3,
        }),
        disabled: !hasItems(state.inventory, { plank: 18, stone: 9, rope: 6, cloth: 3 }),
      });
    }
    if (flag("level10ProjectFunded") && !flag("fortifiedHouseBuilt")) {
      actions.push({
        action: "build_fortified_house",
        label: t("actions.buildFortifiedHouse"),
        cost: { plank: 30, stone: 12, rope: 10 },
        detail: materialStatus(state.inventory, {
          plank: 30,
          stone: 12,
          rope: 10,
        }),
        disabled: !hasItems(state.inventory, { plank: 30, stone: 12, rope: 10 }),
      });
    }
    if (flag("level10ProjectFunded") && !flag("gardenExpanded")) {
      actions.push({
        action: "expand_garden",
        label: t("actions.expandGarden"),
        cost: { wood: 12, leaf: 8, seed: 4 },
        detail: materialStatus(state.inventory, { wood: 12, leaf: 8, seed: 4 }),
        disabled: !hasItems(state.inventory, { wood: 12, leaf: 8, seed: 4 }),
      });
    }
    if (!flag("communityMealCooked")) {
      actions.push({
        action: "cook_community_meal",
        label: t("actions.cookMeal"),
        cost: { raw_food: 1, branch: 1 },
        detail: t("actions.cookMealDetail"),
        disabled: !hasItems(state.inventory, { raw_food: 1, branch: 1 }),
      });
    }
    if (flag("communityMealCooked") && !flag("communityMealStored")) {
      actions.push({
        action: "store_community_meal",
        label: t("actions.storeMeal"),
      });
    }
    if (flag("animalThreatStarted") && !flag("animalThreatResolved")) {
      actions.push(
        {
          action: "resolve_animal_threat",
          choice: "secure_food",
          label: t("actions.secureFood"),
        },
        {
          action: "resolve_animal_threat",
          choice: "perimeter_fire",
          label: t("actions.perimeterFire"),
          detail: t("actions.needsBranch"),
          disabled: (state.inventory.branch ?? 0) < 1,
        },
      );
    }
    if (flag("duyJoined") && flag("gardenExpanded") && !flag("villagerAssigned")) {
      actions.push(
        {
          action: "assign_villager",
          choice: "farm",
          label: t("actions.assignFarm"),
          disabled: !!state.helper || state.gardener?.person === "duy",
          detail: state.helper || state.gardener?.person === "duy" ? t("exploration.helperBusy") : undefined,
        },
        {
          action: "assign_villager",
          choice: "gather",
          label: t("actions.assignGather"),
          disabled: !!state.helper || state.gardener?.person === "duy",
          detail: state.helper || state.gardener?.person === "duy" ? t("exploration.helperBusy") : undefined,
        },
      );
    }
    if (
      flag("fortifiedHouseBuilt") &&
      flag("gardenExpanded") &&
      flag("communityMealStored") &&
      flag("animalThreatResolved") &&
      flag("villagerAssigned")
    ) {
      addLevelTurnIn(10);
    }
  } else if (questId === "Q11") {
    if (!flag("cliffRockCleared")) {
      actions.push({ action: "clear_cliff_rock", label: t("actions.clearCliffRock"), detail: t("actions.needsPickaxe") });
    } else {
      for (const [index, part] of ["a", "b", "c"].entries()) {
        node(`q11_rock_${part}`, t("actions.cliffSample", { index: index + 1 }));
      }
    }
    node("q11_rope_cache", t("actions.cliffRope"));
    if (flag("cliffSamplesCollected") && !flag("cliffRouteSecured")) {
      actions.push({
        action: "secure_cliff_route", label: t("actions.secureCliffRoute"),
        cost: { rope: 2 }, detail: materialStatus(state.inventory, { rope: 2 }),
        disabled: !hasItems(state.inventory, { rope: 2 }),
      });
    }
    if (flag("cliffRouteSecured") && !flag("cliffReturnReported")) {
      actions.push({ action: "return_from_cliff", label: t("actions.returnFromCliff") });
    }
    if (flag("cliffReturnReported")) addLevelTurnIn(11);
  } else {
    const level = Number(questId.slice(1));
    const pendingPolicy = level === 30 ? pendingTowerPreparation(state) : undefined;
    const retryDive = level === 22 && flag("q22_dive") && !flag("q22_navigate") &&
      q22NeedsRaft(state) && !q22DiveActive(state);
    const step = pendingPolicy ?? (retryDive ? CHAPTER_QUESTS[22].find((entry) => entry.id === "q22_dive") :
      CHAPTER_QUESTS[level]?.find((entry) => chapterStepApplies(entry, state.flags) && !flag(entry.id)));
    if (!step) {
      if (CHAPTER_QUESTS[level] && !flag(`level${level}TurnedIn`)) addLevelTurnIn(level);
    } else if (step.id !== "q30_voyage") {
      const base = objectiveLabel(pendingPolicy ? "Q29" : questId, step.id);
      const choices = step.choices ?? [undefined];
      const drillStarted = state.flags.q28DrillStartedAt;
      const drillRemaining = step.id === "q28_repair" && typeof drillStarted === "number"
        ? Math.max(0, 120 - (state.clock.activeSeconds - drillStarted)) : 0;
      const greenhouseRemaining = step.id === "q24_bio"
        ? Math.max(0, GREENHOUSE_GROWTH_SECONDS - state.greenhouse.growthSeconds) : 0;
      const plateauTravel = ["q19_prepare", "q19_marker_a", "q19_marker_b", "q19_marker_c", "q19_sensor"].includes(step.id);
      for (const choice of choices) {
        const q22RaftStep = ["q22_route", "q22_dive", "q22_navigate", "q22_preserve"].includes(step.id) &&
          q22NeedsRaft(state) && state.flags.q14OnRaft !== true;
        const q22ShoreStep = step.id === "q22_deliver" &&
          q22NeedsRaft(state) && state.flags.q14OnRaft === true;
        const crewChoice = step.id === "q30_crew_a" || step.id === "q30_crew_b";
        const crewJoined = crewChoice && villagerJoined(state, choice);
        const choiceKey = crewChoice ? `voyage.crew.${choice}` :
          step.id === "q28_repair" ? `drill.targets.${choice}` : `chapterChoices.${choice}`;
        let label = choice ? `${base}: ${t(choiceKey)}` : base;
        if (step.id === "q14_first" || step.id === "q14_second") {
          const rescueFirst = state.flags.an_rescue_priority === "an";
          const isRescue = step.id === "q14_first" ? rescueFirst : !rescueFirst;
          label = t(isRescue ? "chapterChoices.rescueAn" : "chapterChoices.recoverBattery");
        }
        actions.push({
          action: "advance_chapter", target: step.id, choice, label,
          cost: step.cost,
          detail: q22RaftStep ? t("chapterChoices.q22BoardRaft") :
            q22ShoreStep ? t("chapterChoices.q22ReturnToShore") :
            step.id === "q22_navigate" && q22DiveActive(state) && typeof state.flags.q22DiveStartedAt === "number" ?
              t("chapterChoices.q22DiveRemaining", { seconds: Math.max(0, Q22_DIVE_SECONDS - (state.clock.activeSeconds - state.flags.q22DiveStartedAt)) }) :
            step.id === "q22_dive" ? t("chapterChoices.q22DiveHint") :
            step.id === "q26_power" || step.id === "q26_isolate" ||
            step.id.startsWith("q30_read_") || step.id === "q30_safety" ||
            step.id === "q30_connect" || step.id === "q30_activate" ? powerDescription(state) :
            greenhouseRemaining ? t("actions.cropGrowing", { time: formatTime(greenhouseRemaining) }) :
            drillRemaining ? t("chapterChoices.drillWaiting", { time: formatTime(drillRemaining) }) :
            step.id === "q28_supplies" ? t("drill.kit") :
            step.id === "q28_repair" ? t("drill.repairReady") :
            plateauTravel ? t("plateau.prepare") :
            step.id === "q27_archive" ? t("archive.evidence") :
            step.id === "q29_linh" && flag("ex10_share") ? t("exploration.journalMeeting") :
            step.id === "q29_an" && flag("ex10_share") ? t("exploration.journalMeetingAn") :
            step.id === "q16_mark" ? t("map.floodLeadHint") :
            step.id === "q30_depart" ? t("voyage.departureBriefing") :
            step.cost ? materialStatus(state.inventory, step.cost) :
            step.id === "q15_weather" ? t("chapterChoices.weatherExplanation") :
            step.id === "q30_warning" ? t("chapterChoices.level30Warning") :
            step.id === "q28_assign" ? t("drill.optional") :
            crewChoice && !crewJoined ? t("voyage.crewUnavailable") :
            step.id === "q29_policy" || step.id === "q30_policy"
              ? t(`chapterChoices.${choice}Detail`) : undefined,
          disabled: q22RaftStep || q22ShoreStep || drillRemaining > 0 || greenhouseRemaining > 0 ||
            (step.id === "q16_mark" && !hasFloodLeadMarker(state.flags.userMapMarkers)) ||
            (plateauTravel &&
              (!["loaned_coat", "warm_coat"].includes(state.equipment.body ?? "") ||
                state.questItems.plateau_meal !== 1 || state.questItems.plateau_rope !== 1)) ||
            (step.id === "q30_crew_b" && choice === state.flags.q30CrewA) ||
            (crewChoice && !crewJoined) ||
            (step.cost ? !hasItems(state.inventory, step.cost) : false),
        });
      }
    }
  }
  for (const recipeId of ["meal", "refined_metal", "iron_bar", "charcoal", "rope", "plank", "cloth"]) {
    const needed = actions.some(
      (action) =>
        action.disabled &&
        action.cost?.[recipeId] !== undefined &&
        (state.inventory[recipeId] ?? 0) < action.cost[recipeId],
    );
    const recipe = RECIPES[recipeId];
    if (needed && state.islandLevel >= recipe.level) {
      actions.push({
        action: "craft_item",
        target: recipeId,
        label: t("actions.craftRecipe", { recipe: recipeName(recipeId) }),
        cost: recipe.inputs,
        detail: materialStatus(state.inventory, recipe.inputs),
        disabled: !hasItems(state.inventory, recipe.inputs),
      });
    }
  }
  return actions;
}


function getLevelOneToFiveActions(snapshot: GameSnapshot): GameActionButton[] {
  const { state } = snapshot;
  const questId = findActiveQuest(snapshot);
  if (!questId || !state.profile) return [];
  const actions: GameActionButton[] = [];
  const inventory = state.inventory;
  const flag = (key: string) => isFlagSet(state, key);
  const node = (target: string, label: string) => {
    if (!flag(`node:${target}`)) {
      actions.push({ action: "gather_node", target, label });
    }
  };
  const spend = (
    action: string,
    label: string,
    cost: Record<string, number>,
    extra: Partial<GameActionButton> = {},
  ) =>
    actions.push({
      action,
      label,
      cost,
      detail: materialStatus(inventory, cost),
      disabled: !hasItems(inventory, cost),
      ...extra,
    });
  const craft = (recipeId: string, label?: string) => {
    const recipe = RECIPES[recipeId];
    spend("craft_item", label ?? t("actions.craftRecipe", { recipe: recipeName(recipe.id) }), recipe.inputs, {
      target: recipeId,
    });
  };
  const turnIn = (level: number, label?: string) =>
    actions.push({
      action: "turn_in_level",
      target: String(level),
      label: label ?? t("actions.turnIn", { level }),
    });
  const waterHelpers = () => {
    if ((inventory.clean_water ?? 0) > 0) return;
    if ((inventory.raw_water ?? 0) < 1) {
      actions.push({
        action: "collect_raw_water",
        label: t("actions.collectRawWaterStream"),
      });
    } else {
      spend("boil_water", t("actions.boilWater"), {
        raw_water: 1,
        branch: 1,
      });
    }
  };

  if (questId === "Q01") {
    if (!flag("starterCacheOpened")) {
      actions.push({ action: "open_cache", label: t("actions.openCache") });
      return actions;
    }
    if (!flag("campChosen")) {
      actions.push({
        action: "choose_camp",
        target: state.profile.landingRegion,
        label: t("actions.chooseCamp", { region: regionName(state.profile.landingRegion) }),
      });
    }
    if (!flag("axeCrafted")) craft("stone_axe", t("actions.craftAxe"));
    if (flag("campChosen") && !flag("shelterBuilt")) {
      spend("build_shelter", t("actions.buildShelter"), { wood: 12, leaf: 10, rope: 6 });
    }
    if (flag("campChosen") && !flag("campfireLit")) {
      spend("light_campfire", t("actions.lightCampfire"), { branch: 6, stone: 4 });
    }
    if (flag("shelterBuilt") && flag("campfireLit") && !flag("restedAtCamp")) {
      actions.push({
        action: "rest_at_camp",
        label: t("actions.restAtCamp"),
      });
    }
  } else if (questId === "Q02") {
    if (!flag("waterSourceMarked")) {
      actions.push({
        action: "mark_water_source",
        label: t("actions.markWaterSource"),
      });
    } else if (!flag("cleanWaterMade")) {
      if ((inventory.raw_water ?? 0) < 1) {
        actions.push({ action: "collect_raw_water", label: t("actions.collectRawWater") });
      } else {
        spend("boil_water", t("actions.boilWater"), {
          raw_water: 1,
          branch: 1,
        });
      }
    }
    if (flag("cleanWaterMade") && !flag("cleanWaterDrank")) {
      spend("drink_clean_water", t("actions.drinkWater"), { clean_water: 1 });
    }
    if (flag("cleanWaterDrank") && !flag("mapMarked")) {
      actions.push({
        action: "mark_map",
        label: t("actions.markMap"),
      });
    }
    if (flag("mapMarked")) turnIn(2);
  } else if (questId === "Q03") {
    for (const signal of ["north", "east", "west"]) {
      if (!flag(`signal:${signal}`)) {
        actions.push({
          action: "scan_signal",
          target: signal,
          label: t("actions.scanSignal", { region: regionName(signal as LandingRegion) }),
        });
      }
    }
    const signalsDone = ["north", "east", "west"].every((signal) =>
      flag(`signal:${signal}`),
    );
    if (signalsDone && !flag("rescueGearCollected")) {
      node("rescue_line", t("actions.gatherRescueLine"));
      node("rescue_scrap", t("actions.gatherRescueScrap"));
      if (flag("node:rescue_line") && flag("node:rescue_scrap")) {
        actions.push({
          action: "collect_rescue_gear",
          label: t("actions.collectRescueGear"),
        });
      }
    }
    if (flag("rescueGearCollected") && !flag("linhPathCleared")) {
      const chops = Number(state.quests.Q03?.data.debrisChops ?? 0);
      const holdingAxe = state.equipment.hand === "stone_axe";
      actions.push({
        action: "clear_linh_path",
        label: t("actions.clearPath", { chops }),
        detail: holdingAxe ? undefined : t("actions.holdAxe"),
        disabled: !holdingAxe,
      });
    }
    if (flag("linhPathCleared") && !flag("linhRescued")) {
      actions.push({
        action: "rescue_linh",
        label: t("actions.rescueLinh"),
      });
    }
    if (flag("linhRescued") && !flag("linhPriorityChosen")) {
      actions.push({
        action: "choose_linh_priority",
        choice: "safety",
        label: t("actions.chooseSafety"),
      });
    }
    if (flag("linhPriorityChosen")) turnIn(3);
  } else if (questId === "Q04") {
    if (!flag("pickaxeCrafted")) craft("stone_pickaxe", t("actions.craftPickaxe"));
    node("level4_scrap_a", t("actions.gatherScrap", { index: 1 }));
    node("level4_scrap_b", t("actions.gatherScrap", { index: 2 }));
    node("level4_scrap_c", t("actions.gatherScrap", { index: 3 }));
    if (!flag("receiverCrafted")) {
      spend("craft_receiver", t("actions.craftReceiver"), {
        scrap: 3,
        rope: 2,
        iron_ore: 2,
      });
    } else {
      for (const signal of ["north", "east", "west"]) {
        if (!flag(`calibrated:${signal}`)) {
          actions.push({
            action: "calibrate_signal",
            target: signal,
            label: t("actions.calibrateSignal", { region: regionName(signal as LandingRegion) }),
          });
        }
      }
    }
    if (
      ["north", "east", "west"].every((signal) =>
        flag(`calibrated:${signal}`),
      ) &&
      !flag("towerWarningRecorded")
    ) {
      actions.push({
        action: "record_warning",
        choice: "do_not_overload",
        label: t("actions.recordWarning"),
      });
    }
    if (flag("towerWarningRecorded")) turnIn(4);
  } else if (questId === "Q05") {
    if (!flag("level5ProjectStarted")) {
      actions.push({
        action: "start_level5_project",
        label: t("actions.startProject"),
        detail: t("actions.startProjectDetail"),
      });
    } else if (!flag("level5ProjectFunded")) {
      spend("fund_level5_project", t("actions.fundProject"), {
        wood: 12,
        stone: 6,
        rope: 3,
        iron_ore: 1,
      });
    }
    if (flag("level5ProjectFunded") && !flag("storageBuilt")) {
      spend("build_storage", t("actions.buildStorage"), { wood: 10, rope: 4 });
    }
    if (flag("storageBuilt") && !flag("suppliesStored")) {
      waterHelpers();
      spend("store_supplies", t("actions.storeSupplies"), {
        meal: 1,
        clean_water: 1,
      });
    }
    if (flag("suppliesStored") && !flag("stormWarningStarted")) {
      actions.push({
        action: "warn_storm",
        label: t("actions.warnStorm"),
      });
    }
    if (flag("stormWarningStarted") && !state.storm.started) {
      for (const structure of ["shelter", "storage", "campfire"]) {
        if (
          state.structures.includes(structure) &&
          !state.storm.reinforced.includes(structure)
        ) {
          spend(
            "reinforce_structure",
            t("actions.reinforce", { structure: structureName(structure) }),
            { wood: 4, rope: 1 },
            { target: structure },
          );
        }
      }
      if (
        state.storm.activeSeconds >= 120 &&
        state.storm.reinforced.length >= 2
      ) {
        actions.push({ action: "start_storm", label: t("actions.startStorm") });
      } else {
        actions.push({
          action: "wait",
          label: t("actions.prepareStorm"),
          detail: t("actions.prepareStormDetail", { time: formatTime(Math.max(0, 120 - state.storm.activeSeconds)) }),
          disabled: true,
        });
      }
    }
    if (state.storm.started && state.storm.damaged.length > 0) {
      actions.push({
        action: "repair_storm_damage",
        label: t("actions.repair", { structures: state.storm.damaged.map(structureName).join(", ") }),
        detail: t("actions.repairDetail"),
      });
    }
    if (
      flag("stormSurvived") &&
      flag("stormDamageRepaired") &&
      !flag("level5TurnedIn")
    ) {
      turnIn(5, t("actions.turnInLevel5"));
    }
    if (flag("level5TurnedIn") && !flag("commandPostBuilt")) {
      if ((inventory.plank ?? 0) < 20) {
        craft("plank", t("actions.craftPlank"));
      }
      spend("build_command_post", t("actions.buildCommandPost"), {
        plank: 20,
        stone: 10,
        rope: 6,
      });
    }
  }

  const needsRope = actions.some(
    (action) =>
      action.disabled &&
      action.cost?.rope !== undefined &&
      (inventory.rope ?? 0) < action.cost.rope,
  );
  if (needsRope) craft("rope", t("actions.craftRope"));
  return actions;
}

/** Materials still missing for the first blocked quest action. */
export function missingMaterials(
  actions: GameActionButton[],
  inventory: Record<string, number>,
): Array<{ item: string; missing: number }> {
  const blocked = actions.find(
    (action) =>
      action.disabled &&
      !action.optional &&
      action.cost &&
      !hasItems(inventory, action.cost) &&
      action.target !== "rope",
  );
  if (!blocked?.cost) return [];
  const missing = new Map<string, number>();
  for (const [item, amount] of Object.entries(blocked.cost)) {
    const deficit = amount - (inventory[item] ?? 0);
    if (deficit <= 0) continue;
    const craft = actions.find(
      (action) => action.action === "craft_item" && action.target === item && action.disabled,
    );
    const inputs = craft?.cost && Object.entries(craft.cost)
      .map(([input, count]) => ({ item: input, missing: count - (inventory[input] ?? 0) }))
      .filter((entry) => entry.missing > 0);
    for (const entry of inputs?.length ? inputs : [{ item, missing: deficit }]) {
      missing.set(entry.item, Math.max(missing.get(entry.item) ?? 0, entry.missing));
    }
  }
  return [...missing].map(([item, count]) => ({ item, missing: count }));
}

export function objectiveComplete(
  snapshot: GameSnapshot | null,
  flag: string,
): boolean {
  if (!snapshot) return false;
  if (flag === "stormDamageRepaired") {
    return (
      snapshot.state.storm.started && snapshot.state.storm.damaged.length === 0
    );
  }
  return isFlagSet(snapshot.state, flag);
}

export function availableQuestMaterials(
  state: IslandState,
  required: Record<string, number>,
): Record<string, number> {
  return Object.fromEntries(
    Object.entries(required).map(([item, amount]) => [
      item,
      Math.min(
        amount,
        (state.inventory[item] ?? 0) +
          (state.waystationStorage[item] ?? 0) +
          (state.voyage.phase === "idle" ? (state.cargoStorage[item] ?? 0) : 0),
      ),
    ]),
  );
}

export function hasItems(
  inventory: Record<string, number>,
  required: Record<string, number>,
): boolean {
  return Object.entries(required).every(
    ([item, amount]) => (inventory[item] ?? 0) >= amount,
  );
}

export function materialStatus(
  inventory: Record<string, number>,
  required: Record<string, number>,
): string {
  return Object.entries(required)
    .map(
      ([item, amount]) => `${itemName(item)} ${inventory[item] ?? 0}/${amount}`,
    )
    .join(" · ");
}

export function formatTime(seconds: number): string {
  const safeSeconds = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(safeSeconds / 60);
  return `${String(minutes).padStart(2, "0")}:${String(safeSeconds % 60).padStart(2, "0")}`;
}
