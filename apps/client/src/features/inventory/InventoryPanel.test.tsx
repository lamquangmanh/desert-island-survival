import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import i18n from "../../i18n";
import { parseGameSnapshot } from "../../shared/api/http";
import { InventoryPanel } from "./InventoryPanel";

describe("protected quest items", () => {
  it("allows extra NPC tools only after their work is unlocked", async () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 10,
      state: {
        schemaVersion: 1, profile: null, islandLevel: 10,
        inventory: { branch: 9, stone: 9, fiber: 9, rope: 9, garden_hoe: 1, fishing_rod: 1 },
        equipment: { hand: "stone_axe" }, structures: [], flags: {}, quests: {}, projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const recipe = (name: string) => renderToStaticMarkup(
      <InventoryPanel snapshot={snapshot} busy={false} nearPlanningBoard={false}
        nearCampfire={false} nearFurnace={false} nearMedicalStation={false}
        nearWorkshop={false} nearWaystation={false} nearCargo={false}
        onAction={() => {}} onClose={() => {}} />,
    ).match(/<li>.*?<\/li>/g)?.find((item) => item.includes(name) && item.includes(">Craft<"));
    const language = i18n.language;
    try {
      await i18n.changeLanguage("en");
      expect(recipe("Stone axe")).toContain("disabled");
      expect(recipe("Craft garden hoe")).toContain("disabled");
      snapshot.state.flags.ex04_start = true;
      snapshot.state.flags.ex05_start = true;
      expect(recipe("Stone axe")).not.toContain("disabled");
      expect(recipe("Craft garden hoe")).not.toContain("disabled");
      expect(recipe("Craft a fishing rod")).toContain("disabled");
    } finally {
      await i18n.changeLanguage(language);
    }
  });

  it("explains healing and the medical station according to the current state", async () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 14,
      state: {
        schemaVersion: 1, profile: null, islandLevel: 14, inventory: {},
        structures: [], flags: {}, quests: {}, projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const render = () => renderToStaticMarkup(
      <InventoryPanel snapshot={snapshot} busy={false} nearPlanningBoard={false}
        nearCampfire={false} nearFurnace={false} nearMedicalStation={false}
        nearWorkshop={false} nearWaystation={false} nearCargo={false}
        onAction={() => {}} onClose={() => {}} />,
    );
    const language = i18n.language;
    try {
      await i18n.changeLanguage("en");
      const initial = render();
      expect(initial).toContain('id="inventory-tab-character" role="tab" tabindex="0"');
      expect(initial).toContain('id="inventory-crafting" aria-labelledby="inventory-tab-crafting" hidden=""');
      expect(initial).toContain("Health is full");
      expect(initial).toContain("After completing the level 18 project");
      snapshot.state.vitals.health = 42;
      snapshot.state.structures.push("medical_station");
      expect(render()).toContain("Current health: 42/100");
      expect(render()).toContain("use 1 bandage to restore up to 60 health");
      await i18n.changeLanguage("vi");
      expect(render()).toContain("Máu hiện tại: 42/100");
      expect(render()).toContain("Đến trạm y tế");
    } finally {
      await i18n.changeLanguage(language);
    }
  });

  it("keeps Linh's cave history discussion readable after it happens", async () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 13,
      state: {
        schemaVersion: 1, profile: null, islandLevel: 13, inventory: {},
        questItems: { cave_water_notes: 1 }, structures: [], flags: {}, quests: {}, projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const render = () => renderToStaticMarkup(
      <InventoryPanel snapshot={snapshot} busy={false} nearPlanningBoard={false}
        nearCampfire={false} nearFurnace={false} nearMedicalStation={false}
        nearWorkshop={false} nearWaystation={false} nearCargo={false}
        onAction={() => {}} onClose={() => {}} />,
    );
    const previousLanguage = i18n.language;
    try {
      await i18n.changeLanguage("en");
      expect(render()).not.toContain("Thank you for preserving the copy");
      expect(render()).not.toContain("one reading is not enough");
      snapshot.state.flags.ex07_discuss = true;
      expect(render()).toContain("Thank you for preserving the copy");
      snapshot.state.flags.ex07_discuss_an = true;
      expect(render()).toContain("one reading is not enough");
      await i18n.changeLanguage("vi");
      expect(render()).toContain("Cảm ơn bạn đã giữ lại bản sao");
      expect(render()).toContain("một lần đo chưa đủ kết luận");
    } finally {
      await i18n.changeLanguage(previousLanguage);
    }
  });

  it("keeps the community's water journal response readable only after sharing", async () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 29,
      state: {
        schemaVersion: 1, profile: null, islandLevel: 29, inventory: {},
        questItems: { water_level_journal: 1 }, structures: [], flags: {},
        quests: { Q29: { status: "COMPLETED", objectiveStep: 1, data: {} } }, projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const render = () => renderToStaticMarkup(
      <InventoryPanel snapshot={snapshot} busy={false} nearPlanningBoard={false}
        nearCampfire={false} nearFurnace={false} nearMedicalStation={false}
        nearWorkshop={false} nearWaystation={false} nearCargo={false}
        onAction={() => {}} onClose={() => {}} />,
    );
    const previousLanguage = i18n.language;
    try {
      await i18n.changeLanguage("en");
      expect(render()).toContain("Water-level journal");
      expect(render()).not.toContain("Thank you for sharing the journal");
      expect(render()).not.toContain("western marker still shows");
      expect(render()).not.toContain("eastern marker gives us");
      snapshot.state.flags.ex10_team_west = true;
      snapshot.state.flags.ex10_team_east = true;
      expect(render()).toContain("western marker still shows");
      expect(render()).toContain("eastern marker gives us");
      snapshot.state.flags.ex10_share = true;
      expect(render()).toContain("Thank you for sharing the journal");
      expect(render()).toContain("An: I will keep monitoring");
      await i18n.changeLanguage("vi");
      expect(render()).toContain("Cảm ơn bạn đã chia sẻ nhật ký");
      expect(render()).toContain("An: Tôi sẽ tiếp tục theo dõi");
    } finally {
      await i18n.changeLanguage(previousLanguage);
    }
  });

  it("shows cargo and only allows unloading at the harbor while docked", async () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 30,
      state: {
        schemaVersion: 1, profile: null, islandLevel: 30, inventory: {},
        cargoStorage: { wood: 3 }, structures: ["cargo_boat"], flags: {}, quests: {}, projectEscrow: {},
        voyage: { phase: "idle", x: 0, y: 2 },
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const render = (nearCargo: boolean) => renderToStaticMarkup(
      <InventoryPanel snapshot={snapshot} busy={false} nearPlanningBoard={false}
        nearCampfire={false} nearFurnace={false} nearMedicalStation={false}
        nearWorkshop={false} nearWaystation={false} nearCargo={nearCargo}
        onAction={() => {}} onClose={() => {}} />,
    ).match(/<li>.*?<\/li>/g)?.find((item) => item.includes("Unload all"));
    const previousLanguage = i18n.language;
    try {
      await i18n.changeLanguage("en");
      expect(render(false)).toContain("disabled");
      expect(render(true)).toContain("Wood ×3");
      expect(render(true)).not.toContain("disabled");
      snapshot.state.voyage.phase = "outbound";
      expect(render(true)).toContain("disabled");
    } finally {
      await i18n.changeLanguage(previousLanguage);
    }
  });

  it("only enables the warm-coat recipe at a built workshop", async () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 18,
      state: {
        schemaVersion: 1, profile: null, islandLevel: 18,
        inventory: { cloth: 4, rope: 2, leaf: 6 },
        structures: [], flags: {}, quests: {}, projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const render = (nearWorkshop: boolean) => renderToStaticMarkup(
      <InventoryPanel snapshot={snapshot} busy={false} nearPlanningBoard={false}
        nearCampfire={false} nearFurnace={false} nearMedicalStation={false}
        nearWorkshop={nearWorkshop} nearWaystation={false} nearCargo={false}
        onAction={() => {}} onClose={() => {}} />,
    ).match(/<li>.*?<\/li>/g)?.find((item) => item.includes("Make a warm coat"));
    const previousLanguage = i18n.language;
    try {
      await i18n.changeLanguage("en");
      expect(render(true)).toContain("disabled");
      snapshot.state.structures.push("workshop");
      expect(render(false)).toContain("disabled");
      expect(render(true)).toContain("Make a warm coat");
      expect(render(true)).not.toContain("disabled");
    } finally {
      await i18n.changeLanguage(previousLanguage);
    }
  });

  it("lists held quest items separately from bag slots in both languages", async () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 23,
      state: {
        schemaVersion: 1, profile: null, islandLevel: 23, inventory: {},
        questItems: { power_core: 1, navigation_unit: 0, loaned_coat: 1 },
        structures: [], flags: {}, quests: {}, projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const render = () => renderToStaticMarkup(
      <InventoryPanel snapshot={snapshot} busy={false} nearPlanningBoard={false}
        nearCampfire={false} nearFurnace={false} nearMedicalStation={false} nearWorkshop={false}
        nearWaystation={false} nearCargo={false} onAction={() => {}} onClose={() => {}} />,
    );
    const previousLanguage = i18n.language;
    try {
      await i18n.changeLanguage("vi");
      const vietnamese = render();
      expect(vietnamese).toContain("Lõi nguồn ×1");
      expect(vietnamese).toContain("Áo giữ ấm của Mai");
      expect(vietnamese).not.toContain("Bộ điều hướng ×0");
      expect(vietnamese).not.toContain('title="Lõi nguồn"');
      await i18n.changeLanguage("en");
      expect(render()).toContain("Power core ×1");
    } finally {
      await i18n.changeLanguage(previousLanguage);
    }
  });

  it("only exposes recovered recordings and waits to read Mai's record", async () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 20,
      state: {
        schemaVersion: 1, profile: null, islandLevel: 20, inventory: {},
        questItems: { shelter_record: 1, operator_record_b: 1, journal_page_a: 1 },
        structures: [], flags: {}, quests: {}, projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const render = () => renderToStaticMarkup(
      <InventoryPanel snapshot={snapshot} busy={false} nearPlanningBoard={false}
        nearCampfire={false} nearFurnace={false} nearMedicalStation={false} nearWorkshop={false}
        nearWaystation={false} nearCargo={false} onAction={() => {}} onClose={() => {}} />,
    );
    const previousLanguage = i18n.language;
    try {
      await i18n.changeLanguage("en");
      expect(render()).toContain("the tower does not create storms");
      expect(render()).not.toContain("The record lists the people");
      expect(render()).not.toContain("We built the observation post");
      expect(render()).not.toContain("We shut down the tower");
      expect(render()).not.toContain("could not guarantee a safe calibration");
      snapshot.state.flags.q18_read = true;
      snapshot.state.flags.q13_linh = true;
      snapshot.state.flags.q27_record = true;
      expect(render()).toContain("The record lists the people");
      expect(render()).toContain("We built the observation post");
      expect(render()).toContain("could not guarantee a safe calibration");
    } finally {
      await i18n.changeLanguage(previousLanguage);
    }
  });
});
