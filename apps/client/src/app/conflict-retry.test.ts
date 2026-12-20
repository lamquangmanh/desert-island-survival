import { describe, expect, it } from "vitest";
import { parseGameSnapshot } from "../shared/api/http";
import {
  canRetryWithContext, canRetryOutputOrRecovery, canRetryVoyageMove,
  isContextRetryAction, isOutputOrRecoveryAction,
} from "./conflict-retry";

function state() {
  return parseGameSnapshot({
    stateVersion: 1, islandLevel: 14,
    state: {
      schemaVersion: 1, profile: { gender: "female", landingRegion: "west" },
      position: { x: 0, z: 0 }, islandLevel: 14,
      vitals: { health: 50, stamina: 100, staminaRevision: 0 },
      inventory: { bandage: 1 }, structures: ["medical_station"],
      equipment: { hand: null, body: null, back: "small_bag" },
      flags: { ex04_start: true, ex05_start: true },
      quests: {}, projectEscrow: {},
      villager: { assignment: "farm", pending: null, changeAt: null, workSeconds: 0, stored: { farm: 1, gather: 2 } },
      helper: { job: "wood", tool: "stone_axe", nodeId: "tree", progressSeconds: 60, status: "finished" },
      gardener: { person: "an", plot: "camp", travelSeconds: 0, preparationSeconds: 0, status: "finished" },
      storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
    },
  }).state;
}

describe("conflict retry for voyage controls", () => {
  it("retries only if the active voyage and last movement are unchanged", () => {
    const before = state();
    const after = state();
    for (const value of [before, after]) {
      value.voyage = { phase: "returning", x: 4, y: 1 };
      value.flags.q30_depart = true;
      value.flags.q30SailAt = 123;
      value.quests.Q30 = { status: "ACTIVE", objectiveStep: 22, data: {} };
    }
    expect(canRetryVoyageMove(before, after)).toBe(true);
    after.voyage.x = 3.75;
    expect(canRetryVoyageMove(before, after)).toBe(false);
    after.voyage.x = 4;
    after.flags.q30SailAt = 124;
    expect(canRetryVoyageMove(before, after)).toBe(false);
    after.flags.q30SailAt = 123;
    after.voyage.phase = "completed";
    expect(canRetryVoyageMove(before, after)).toBe(false);
  });
});

describe("conflict retry for recovery and output", () => {
  for (const action of ["use_recovery_item", "treat_at_medical_station"] as const) {
    it(`retries ${action} only while health and incapacitation are unchanged`, () => {
      const command = { action, target: "bandage", label: "" };
      const before = state();
      const after = state();
      expect(isOutputOrRecoveryAction(command)).toBe(true);
      expect(canRetryOutputOrRecovery(command, before, after)).toBe(true);
      after.vitals.health = 60;
      expect(canRetryOutputOrRecovery(command, before, after)).toBe(false);
      after.vitals.health = 50;
      after.incapacitation.recoverAt = 60;
      expect(canRetryOutputOrRecovery(command, before, after)).toBe(false);
    });


  }

  it("does not collect a changed or empty villager stock", () => {
    const command = { action: "collect_villager_output", label: "" };
    const before = state();
    const after = state();
    expect(canRetryOutputOrRecovery(command, before, after)).toBe(true);
    after.villager.stored.farm += 1;
    expect(canRetryOutputOrRecovery(command, before, after)).toBe(false);
    before.villager.stored = { farm: 0, gather: 0 };
    after.villager.stored = { farm: 0, gather: 0 };
    expect(canRetryOutputOrRecovery(command, before, after)).toBe(false);
  });

  it("does not collect a different helper assignment or quest reward", () => {
    const command = { action: "collect_helper_output", label: "" };
    const before = state();
    const after = state();
    expect(canRetryOutputOrRecovery(command, before, after)).toBe(true);
    after.helper!.nodeId = "other";
    expect(canRetryOutputOrRecovery(command, before, after)).toBe(false);
    after.helper!.nodeId = "tree";
    after.flags.ex04_complete = true;
    expect(canRetryOutputOrRecovery(command, before, after)).toBe(false);
    after.helper = null;
    expect(canRetryOutputOrRecovery(command, before, after)).toBe(false);
  });

  it("checks the gardener, plot and camp quest reward", () => {
    const before = state();
    const after = state();
    const camp = { action: "collect_gardener_output", label: "" };
    const native = { ...camp, target: "native" };
    expect(canRetryOutputOrRecovery(camp, before, after)).toBe(true);
    after.gardener!.person = "duy";
    expect(canRetryOutputOrRecovery(camp, before, after)).toBe(false);
    after.gardener!.person = "an";
    after.flags.ex05_complete = true;
    expect(canRetryOutputOrRecovery(camp, before, after)).toBe(false);
    before.gardener!.plot = "native";
    after.gardener!.plot = "native";
    expect(canRetryOutputOrRecovery(camp, before, after)).toBe(false);
    expect(canRetryOutputOrRecovery(native, before, after)).toBe(true);
    after.gardener!.status = "growing";
    expect(canRetryOutputOrRecovery(native, before, after)).toBe(false);
  });
});

describe("conflict retry for Q01 camp and Q03 rescue choices", () => {
  it("only retries choosing the original camp", () => {
    const before = state();
    const after = state();
    before.profile = { gender: "female", landingRegion: "west" };
    after.profile = { gender: "female", landingRegion: "west" };
    before.flags.starterCacheOpened = true;
    after.flags.starterCacheOpened = true;
    before.quests.Q01 = { status: "ACTIVE", objectiveStep: 2, data: {} };
    after.quests.Q01 = { status: "ACTIVE", objectiveStep: 2, data: {} };
    const command = { action: "choose_camp", target: "west", label: "" };
    expect(canRetryWithContext(command, before, after)).toBe(true);
    after.profile.landingRegion = "east";
    expect(canRetryWithContext(command, before, after)).toBe(false);
  });
  for (const target of ["north", "east", "west"] as const) {
    it(`only retries scanning ${target} before it is completed`, () => {
      const before = state();
      const after = state();
      before.quests.Q03 = { status: "ACTIVE", objectiveStep: 2, data: { scannedSignals: ["north"] } };
      after.quests.Q03 = { status: "ACTIVE", objectiveStep: 2, data: { scannedSignals: ["north"] } };
      const flag = `signal:${target}`;
      const command = { action: "scan_signal", target, label: "" };
      expect(canRetryWithContext(command, before, after)).toBe(true);
      after.flags[flag] = true;
      expect(canRetryWithContext(command, before, after)).toBe(false);
      after.flags[flag] = false;
      after.quests.Q03.data.scannedSignals = ["north", "east"];
      expect(canRetryWithContext(command, before, after)).toBe(false);
    });
  }
  it("only retries Linh rescue while both prerequisites remain unchanged", () => {
    const before = state();
    const after = state();
    before.quests.Q03 = { status: "ACTIVE", objectiveStep: 5, data: {} };
    after.quests.Q03 = { status: "ACTIVE", objectiveStep: 5, data: {} };
    before.flags.rescueGearCollected = true;
    after.flags.rescueGearCollected = true;
    before.flags.linhPathCleared = true;
    after.flags.linhPathCleared = true;
    const command = { action: "rescue_linh", label: "" };
    expect(canRetryWithContext(command, before, after)).toBe(true);
    after.flags.linhRescued = true;
    expect(canRetryWithContext(command, before, after)).toBe(false);
  });
  it("only retries the safety choice once before it is selected", () => {
    const before = state();
    const after = state();
    before.quests.Q03 = { status: "ACTIVE", objectiveStep: 6, data: {} };
    after.quests.Q03 = { status: "ACTIVE", objectiveStep: 6, data: {} };
    before.flags.linhRescued = true;
    after.flags.linhRescued = true;
    const command = { action: "choose_linh_priority", choice: "safety", label: "" };
    expect(canRetryWithContext(command, before, after)).toBe(true);
    after.flags.linhPriorityChosen = true;
    expect(canRetryWithContext(command, before, after)).toBe(false);
  });
});

describe("conflict retry for project escrow", () => {
  it("retries cancellation only while the same escrow remains", () => {
    const before = state();
    const after = state();
    before.projectEscrow.Q15 = { plank: 49, iron_ore: 17, scrap: 9 };
    after.projectEscrow.Q15 = { plank: 49, iron_ore: 17, scrap: 9 };
    const command = { action: "cancel_project_escrow", target: "Q15", label: "" };
    expect(isContextRetryAction(command)).toBe(true);
    expect(canRetryWithContext(command, before, after)).toBe(true);
    after.projectEscrow.Q15.iron_ore = 16;
    expect(canRetryWithContext(command, before, after)).toBe(false);
  });
});

describe("conflict retry for inventory and camp", () => {
  it("only equips the same item into an unchanged slot", () => {
    const command = { action: "equip_item", target: "stone_axe", label: "" };
    const before = state();
    const after = state();
    before.inventory.stone_axe = 1;
    after.inventory.stone_axe = 1;
    expect(isContextRetryAction(command)).toBe(true);
    expect(canRetryWithContext(command, before, after)).toBe(true);
    after.equipment.hand = "stone_pickaxe";
    expect(canRetryWithContext(command, before, after)).toBe(false);
    after.equipment.hand = before.equipment.hand;
    after.inventory.stone_axe = 2;
    expect(canRetryWithContext(command, before, after)).toBe(false);
    expect(
      canRetryWithContext({ ...command, target: "wood" }, before, after),
    ).toBe(false);
    before.questItems.loaned_coat = 1;
    after.questItems.loaned_coat = 1;
    const coat = { ...command, target: "loaned_coat" };
    expect(canRetryWithContext(coat, before, after)).toBe(true);
    after.flags.q19PreviousBody = "warm_coat";
    expect(canRetryWithContext(coat, before, after)).toBe(false);
  });

  describe("conflict retry for cargo, dropped items and water", () => {
    for (const action of ["cargo_deposit", "cargo_withdraw"] as const) {
      it(`only retries ${action} for the same cargo source while docked`, () => {
        const before = state();
        const after = state();
        const previous = action === "cargo_deposit" ? before.inventory : before.cargoStorage;
        const current = action === "cargo_deposit" ? after.inventory : after.cargoStorage;
        previous.wood = 5;
        current.wood = 5;
        for (const choice of ["one", "all"] as const) {
          const command = { action, target: "wood", choice, label: "" };
          expect(canRetryWithContext(command, before, after)).toBe(true);
          current.wood = 6;
          expect(canRetryWithContext(command, before, after)).toBe(false);
          current.wood = 5;
        }
        after.voyage.phase = "outbound";
        expect(canRetryWithContext({ action, target: "wood", choice: "one", label: "" }, before, after)).toBe(false);
        before.voyage.phase = "outbound";
        expect(canRetryWithContext({ action, target: "wood", choice: "one", label: "" }, before, after)).toBe(false);
      });
    }

    it("only retries retrieval of the same bag at the same position", () => {
      const before = state();
      const after = state();
      before.incapacitation.bag = { position: { x: 2, z: 3 }, items: { wood: 3, stone: 2 }, returnAt: 900 };
      after.incapacitation.bag = { position: { x: 2, z: 3 }, items: { stone: 2, wood: 3 }, returnAt: 900 };
      const command = { action: "recover_dropped_items", target: "bag", label: "" };
      expect(canRetryWithContext(command, before, after)).toBe(true);
      after.incapacitation.bag.position.x = 4;
      expect(canRetryWithContext(command, before, after)).toBe(false);
      after.incapacitation.bag.position.x = 2;
      after.incapacitation.bag.returnAt = 901;
      expect(canRetryWithContext(command, before, after)).toBe(false);
      after.incapacitation.bag.returnAt = 900;
      after.incapacitation.bag.items.wood = 4;
      expect(canRetryWithContext(command, before, after)).toBe(false);
      after.incapacitation.bag = null;
      expect(canRetryWithContext(command, before, after)).toBe(false);
    });

    it("only retries retrieval of the same nonempty lost property", () => {
      const before = state();
      const after = state();
      const command = { action: "recover_dropped_items", target: "lost", label: "" };
      expect(canRetryWithContext(command, before, after)).toBe(false);
      before.incapacitation.lostAndFound = { wood: 3, stone: 2 };
      after.incapacitation.lostAndFound = { stone: 2, wood: 3 };
      expect(canRetryWithContext(command, before, after)).toBe(true);
      after.incapacitation.lostAndFound.stone = 4;
      expect(canRetryWithContext(command, before, after)).toBe(false);
      after.incapacitation.recoverAt = 30;
      expect(canRetryWithContext(command, before, after)).toBe(false);
    });

    it("only retries marking water for the same active Q02 stage", () => {
      const before = state();
      const after = state();
      before.quests.Q02 = { status: "ACTIVE", objectiveStep: 1, data: {} };
      after.quests.Q02 = { status: "ACTIVE", objectiveStep: 1, data: {} };
      const command = { action: "mark_water_source", label: "" };
      expect(canRetryWithContext(command, before, after)).toBe(true);
      after.flags.waterSourceMarked = true;
      expect(canRetryWithContext(command, before, after)).toBe(false);
      after.flags.waterSourceMarked = false;
      after.quests.Q02.status = "COMPLETED";
      expect(canRetryWithContext(command, before, after)).toBe(false);
    });
  });

  it("does not remove changed equipment or change the loaned-coat restoration", () => {
    const command = { action: "unequip_item", target: "body", label: "" };
    const before = state();
    const after = state();
    before.equipment.body = "loaned_coat";
    after.equipment.body = "loaned_coat";
    before.flags.q19PreviousBody = "life_vest";
    after.flags.q19PreviousBody = "life_vest";
    expect(canRetryWithContext(command, before, after)).toBe(true);
    after.flags.q19PreviousBody = "warm_coat";
    expect(canRetryWithContext(command, before, after)).toBe(false);
    after.flags.q19PreviousBody = "life_vest";
    after.equipment.body = "warm_coat";
    expect(canRetryWithContext(command, before, after)).toBe(false);
    expect(
      canRetryWithContext({ ...command, target: "back" }, before, after),
    ).toBe(false);
  });

  for (const action of ["waystation_deposit", "waystation_withdraw"] as const) {
    it(`does not ${action} a changed source amount`, () => {
      const before = state();
      const after = state();
      const sourceBefore =
        action === "waystation_deposit"
          ? before.inventory
          : before.waystationStorage;
      const sourceAfter =
        action === "waystation_deposit"
          ? after.inventory
          : after.waystationStorage;
      sourceBefore.wood = 5;
      sourceAfter.wood = 5;
      for (const choice of ["one", "all"] as const) {
        const command = { action, target: "wood", choice, label: "" };
        expect(canRetryWithContext(command, before, after)).toBe(true);
        sourceAfter.wood = 4;
        expect(canRetryWithContext(command, before, after)).toBe(false);
        sourceAfter.wood = 5;
      }
      after.incapacitation.recoverAt = 30;
      expect(
        canRetryWithContext(
          { action, target: "wood", choice: "one", label: "" },
          before,
          after,
        ),
      ).toBe(false);
    });
  }

  it("only rests while the same Q01 stage and prerequisites remain", () => {
    const before = state();
    const after = state();
    for (const value of [before, after]) {
      value.quests.Q01 = { status: "ACTIVE", objectiveStep: 5, data: {} };
      value.quests.Q02 = { status: "AVAILABLE", objectiveStep: 0, data: {} };
      value.flags.shelterBuilt = true;
      value.flags.campfireLit = true;
    }
    const command = { action: "rest_at_camp", label: "" };
    expect(canRetryWithContext(command, before, after)).toBe(true);
    after.quests.Q01.objectiveStep = 6;
    expect(canRetryWithContext(command, before, after)).toBe(false);
    after.quests.Q01.objectiveStep = 5;
    after.flags.restedAtCamp = true;
    expect(canRetryWithContext(command, before, after)).toBe(false);
  });
});

describe("conflict retry for early quest actions", () => {
  for (const [action, quest, completeFlag, prerequisite] of [
    ["open_cache", "Q01", "starterCacheOpened", "profileChosen"],
    ["build_shelter", "Q01", "shelterBuilt", "axeCrafted"],
    ["light_campfire", "Q01", "campfireLit", "campChosen"],
    ["collect_rescue_gear", "Q03", "rescueGearCollected", "signal:east"],
    ["clear_linh_path", "Q03", "linhPathCleared", "rescueGearCollected"],
  ] as const) {
    it(`only retries ${action} with unchanged prerequisites and quest stage`, () => {
      const before = state();
      const after = state();
      for (const value of [before, after]) {
        value.quests[quest] = { status: "ACTIVE", objectiveStep: 2, data: { debrisChops: 1 } };
        Object.assign(value.flags, {
          profileChosen: true, campChosen: true, campRegion: "west", axeCrafted: true,
          "signal:north": true, "signal:east": true, "signal:west": true,
          "node:rescue_line": true, "node:rescue_scrap": true,
          rescueGearCollected: action === "clear_linh_path",
        });

        value.equipment.hand = "stone_axe";
      }
      const command = { action, label: "" };
      expect(isContextRetryAction(command)).toBe(true);
      expect(canRetryWithContext(command, before, after)).toBe(true);
      after.flags[completeFlag] = true;
      expect(canRetryWithContext(command, before, after)).toBe(false);
      after.flags[completeFlag] = before.flags[completeFlag];
      after.quests[quest].objectiveStep += 1;
      expect(canRetryWithContext(command, before, after)).toBe(false);
      after.quests[quest].objectiveStep -= 1;
      after.flags[prerequisite] = false;
      expect(canRetryWithContext(command, before, after)).toBe(false);
      after.flags[prerequisite] = before.flags[prerequisite];
      after.incapacitation.recoverAt = 60;
      expect(canRetryWithContext(command, before, after)).toBe(false);
    });
  }

  it("does not repeat a chop if the other session has changed progress or tool", () => {
    const before = state();
    const after = state();
    for (const value of [before, after]) {
      value.quests.Q03 = { status: "ACTIVE", objectiveStep: 2, data: { debrisChops: 1 } };
      value.flags.rescueGearCollected = true;
      value.equipment.hand = "stone_axe";
    }
    const command = { action: "clear_linh_path", label: "" };
    expect(canRetryWithContext(command, before, after)).toBe(true);
    after.quests.Q03.data.debrisChops = 2;
    expect(canRetryWithContext(command, before, after)).toBe(false);
    after.quests.Q03.data.debrisChops = 1;
    after.equipment.hand = null;
    expect(canRetryWithContext(command, before, after)).toBe(false);
  });
});
