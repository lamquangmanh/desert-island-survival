import type { GameActionButton } from "../features/quests/quest-actions";
import type { IslandState } from "../shared/api/http";
import { ITEMS } from "../shared/game-data/items";

export function isContextRetryAction(action: GameActionButton): boolean {
  return [
    "equip_item",
    "unequip_item",
    "waystation_deposit",
    "waystation_withdraw",
    "cargo_deposit",
    "cargo_withdraw",
    "recover_dropped_items",
    "mark_water_source",
    "rest_at_camp",
    "open_cache",
    "build_shelter",
    "light_campfire",
    "collect_rescue_gear",
    "clear_linh_path",
    "choose_camp",
    "scan_signal",
    "rescue_linh",
    "choose_linh_priority",
    "cancel_project_escrow",
  ].includes(action.action);
}

export function canRetryVoyageMove(before: IslandState, after: IslandState): boolean {
  const previous = before.voyage;
  const current = after.voyage;
  return (previous.phase === "outbound" || previous.phase === "returning") &&
    previous.phase === current.phase &&
    previous.x === current.x && previous.y === current.y &&
    before.flags.q30SailAt === after.flags.q30SailAt &&
    before.flags.q30_depart === true && after.flags.q30_depart === true &&
    before.quests.Q30?.status === "ACTIVE" && after.quests.Q30?.status === "ACTIVE" &&
    before.incapacitation.recoverAt === null && after.incapacitation.recoverAt === null;
}

export function canRetryWithContext(
  action: GameActionButton,
  before: IslandState,
  after: IslandState,
): boolean {
  if (before.incapacitation.recoverAt !== null || after.incapacitation.recoverAt !== null) return false;
  switch (action.action) {
    case "cancel_project_escrow": {
      const target = action.target;
      if (!target) return false;
      const beforeEscrow = before.projectEscrow[target];
      const afterEscrow = after.projectEscrow[target];
      return Boolean(beforeEscrow && afterEscrow &&
        Object.keys(beforeEscrow).length > 0 &&
        Object.keys(afterEscrow).length > 0 &&
        Object.keys(beforeEscrow).every((item) => beforeEscrow[item] === afterEscrow[item]));
    }
    case "equip_item": {
      const item = action.target;
      const slot = item && Object.hasOwn(ITEMS, item) ? ITEMS[item].slot : undefined;
      if (!item || !slot || !Object.hasOwn(before.equipment, slot) || !Object.hasOwn(after.equipment, slot)) return false;
      const previous = item === "loaned_coat" ? before.questItems : before.inventory;
      const current = item === "loaned_coat" ? after.questItems : after.inventory;
      if ((previous[item] ?? 0) < 1 || previous[item] !== current[item]) return false;
      return before.equipment[slot] === after.equipment[slot] &&
        (slot !== "body" || before.flags.q19PreviousBody === after.flags.q19PreviousBody);
    }
    case "unequip_item": {
      const slot = action.target;
      if (!slot || slot === "back" || !Object.hasOwn(before.equipment, slot) ||
        !Object.hasOwn(after.equipment, slot) || !before.equipment[slot]) return false;
      return before.equipment[slot] === after.equipment[slot] &&
        (slot !== "body" || before.flags.q19PreviousBody === after.flags.q19PreviousBody);
    }
    case "waystation_deposit":
    case "waystation_withdraw":
    case "cargo_deposit":
    case "cargo_withdraw": {
      const item = action.target;
      if (!item || !Object.hasOwn(ITEMS, item) ||
        !["material", "supply"].includes(ITEMS[item].category) ||
        (action.choice !== "one" && action.choice !== "all")) return false;
      const cargo = action.action.startsWith("cargo_");
      if (cargo && (before.voyage.phase !== after.voyage.phase ||
        after.voyage.phase === "outbound" || after.voyage.phase === "returning")) return false;
      const deposit = action.action.endsWith("_deposit");
      const previous = deposit ? before.inventory : cargo ? before.cargoStorage : before.waystationStorage;
      const current = deposit ? after.inventory : cargo ? after.cargoStorage : after.waystationStorage;
      return (previous[item] ?? 0) > 0 && previous[item] === current[item];
    }
    case "recover_dropped_items": {
      if (action.target === "bag") {
        const previous = before.incapacitation.bag;
        const current = after.incapacitation.bag;
        return previous !== null && current !== null &&
          previous.position.x === current.position.x && previous.position.z === current.position.z &&
          previous.returnAt === current.returnAt && sameItems(previous.items, current.items);
      }
      return action.target === "lost" &&
        sameItems(before.incapacitation.lostAndFound, after.incapacitation.lostAndFound);
    }
    case "mark_water_source":
      return before.quests.Q02?.status === "ACTIVE" && after.quests.Q02?.status === "ACTIVE" &&
        before.quests.Q02.objectiveStep === after.quests.Q02.objectiveStep &&
        before.flags.waterSourceMarked !== true && after.flags.waterSourceMarked !== true;
    case "open_cache":
      return sameQuestStage(before, after, "Q01") &&
        before.flags.profileChosen === true && after.flags.profileChosen === true &&
        before.profile !== null && after.profile !== null &&
        before.profile.landingRegion === after.profile.landingRegion &&
        before.flags.starterCacheOpened !== true && after.flags.starterCacheOpened !== true;
    case "build_shelter":
    case "light_campfire": {
      const flag = action.action === "build_shelter" ? "shelterBuilt" : "campfireLit";
      return sameQuestStage(before, after, "Q01") &&
        before.flags.campChosen === true && after.flags.campChosen === true &&
        before.flags.campRegion === after.flags.campRegion &&
        before.profile?.landingRegion === after.profile?.landingRegion &&
        (action.action !== "build_shelter" || (before.flags.axeCrafted === true && after.flags.axeCrafted === true)) &&
        before.flags[flag] !== true && after.flags[flag] !== true;
    }
    case "collect_rescue_gear":
      return sameQuestStage(before, after, "Q03") &&
        ["signal:north", "signal:east", "signal:west", "node:rescue_line", "node:rescue_scrap"]
          .every((flag) => before.flags[flag] === true && after.flags[flag] === true) &&
        before.flags.rescueGearCollected !== true && after.flags.rescueGearCollected !== true;
    case "clear_linh_path":
      return sameQuestStage(before, after, "Q03") &&
        before.flags.rescueGearCollected === true && after.flags.rescueGearCollected === true &&
        before.flags.linhPathCleared !== true && after.flags.linhPathCleared !== true &&
        before.equipment.hand === "stone_axe" && after.equipment.hand === "stone_axe" &&
        before.quests.Q03.data.debrisChops === after.quests.Q03.data.debrisChops;
    case "choose_camp":
      return sameQuestStage(before, after, "Q01") &&
        before.flags.starterCacheOpened === true && after.flags.starterCacheOpened === true &&
        before.flags.campChosen !== true && after.flags.campChosen !== true &&
        before.profile !== null && after.profile !== null &&
        before.profile.landingRegion === after.profile.landingRegion &&
        action.target === before.profile.landingRegion &&
        action.target === after.profile.landingRegion;
    case "scan_signal": {
      const target = action.target;
      if (target !== "north" && target !== "east" && target !== "west") return false;
      const flag = `signal:${target}`;
      const beforeSignals = before.quests.Q03.data.scannedSignals;
      const afterSignals = after.quests.Q03.data.scannedSignals;
      const sameSignalProgress =
        Array.isArray(beforeSignals) && Array.isArray(afterSignals) &&
        beforeSignals.length === afterSignals.length &&
        beforeSignals.every((signal, index) => signal === afterSignals[index]);
      return sameQuestStage(before, after, "Q03") &&
        before.flags[flag] !== true && after.flags[flag] !== true &&
        sameSignalProgress;
    }
    case "rescue_linh":
      return sameQuestStage(before, after, "Q03") &&
        before.flags.rescueGearCollected === true && after.flags.rescueGearCollected === true &&
        before.flags.linhPathCleared === true && after.flags.linhPathCleared === true &&
        before.flags.linhRescued !== true && after.flags.linhRescued !== true;
    case "choose_linh_priority":
      return sameQuestStage(before, after, "Q03") &&
        before.flags.linhRescued === true && after.flags.linhRescued === true &&
        before.flags.linhPriorityChosen !== true && after.flags.linhPriorityChosen !== true &&
        action.choice === "safety";
    case "rest_at_camp":
      return before.quests.Q01?.status === "ACTIVE" && after.quests.Q01?.status === "ACTIVE" &&
        before.quests.Q01.objectiveStep === after.quests.Q01.objectiveStep &&
        before.quests.Q02?.status === after.quests.Q02?.status &&
        before.flags.shelterBuilt === true && after.flags.shelterBuilt === true &&
        before.flags.campfireLit === true && after.flags.campfireLit === true &&
        before.flags.restedAtCamp !== true && after.flags.restedAtCamp !== true;
    default:
      return false;
  }
}

function sameQuestStage(before: IslandState, after: IslandState, quest: string): boolean {
  return before.quests[quest]?.status === "ACTIVE" && after.quests[quest]?.status === "ACTIVE" &&
    before.quests[quest].objectiveStep === after.quests[quest].objectiveStep;
}

function sameItems(previous: Record<string, number>, current: Record<string, number>): boolean {
  const keys = Object.keys(previous);
  return keys.length > 0 && keys.length === Object.keys(current).length &&
    keys.every((item) => Object.hasOwn(current, item) && previous[item] === current[item]);
}

export function isOutputOrRecoveryAction(action: GameActionButton): boolean {
  return [
    "use_recovery_item",
    "treat_at_medical_station",
    "collect_villager_output",
    "collect_helper_output",
    "collect_gardener_output",
  ].includes(action.action);
}

export function canRetryOutputOrRecovery(
  action: GameActionButton,
  before: IslandState,
  after: IslandState,
): boolean {
  if (before.incapacitation.recoverAt !== null || after.incapacitation.recoverAt !== null) return false;
  switch (action.action) {
    case "use_recovery_item":
    case "treat_at_medical_station":
      return before.vitals.health < 100 && before.vitals.health === after.vitals.health;
    case "collect_villager_output":
      return (before.villager.stored.farm > 0 || before.villager.stored.gather > 0) &&
        before.villager.stored.farm === after.villager.stored.farm &&
        before.villager.stored.gather === after.villager.stored.gather;
    case "collect_helper_output": {
      const previous = before.helper;
      const current = after.helper;
      return previous?.status === "finished" && current?.status === "finished" &&
        previous.job === current.job && previous.tool === current.tool &&
        previous.nodeId === current.nodeId &&
        (before.flags.ex04_start === true && before.flags.ex04_complete !== true) ===
        (after.flags.ex04_start === true && after.flags.ex04_complete !== true);
    }
    case "collect_gardener_output": {
      const previous = before.gardener;
      const current = after.gardener;
      const plot = action.target === "native" ? "native" : "camp";
      return previous?.status === "finished" && current?.status === "finished" &&
        previous.plot === plot && current.plot === plot && previous.person === current.person &&
        (plot === "native" || (before.flags.ex05_complete !== true) === (after.flags.ex05_complete !== true));
    }
    default:
      return false;
  }
}
