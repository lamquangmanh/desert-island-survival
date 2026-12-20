import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import i18n from "../../i18n";
import { parseGameSnapshot } from "../../shared/api/http";
import { ActionPanel } from "./ActionPanel";
import type { PlacedAction } from "./placement";

describe("NPC assignment tools", () => {
  it("places player actions and NPC job controls in separate tabs", () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 10,
      state: {
        schemaVersion: 1, profile: null, islandLevel: 10,
        inventory: {}, structures: [], flags: {}, quests: {}, projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const npcActions = [
      "assign_helper", "set_helper_paused", "stop_helper", "collect_helper_output",
      "assign_gardener", "set_gardener_paused", "stop_gardener", "collect_gardener_output",
      "assign_villager", "collect_villager_output",
    ];
    const actions: PlacedAction[] = ["craft_item", ...npcActions].map((action) => ({
      action, label: action, point: null, distance: null, inRange: true,
    }));
    const html = renderToStaticMarkup(
      <ActionPanel actions={actions} open busyAction={null} state={snapshot.state} helperRange="range_60"
        onHelperRangeChange={() => {}} onToggle={() => {}} onRefresh={() => {}}
        onRun={() => {}} onTravel={() => {}} />,
    );
    const player = html.match(/id="actions-player".*?<\/div>/)?.[0];
    const npc = html.match(/id="actions-npc".*?<\/div>/)?.[0];
    expect(player).toContain("craft_item");
    expect(npc).not.toContain("craft_item");
    for (const action of npcActions) {
      expect(npc).toContain(action);
      expect(player).not.toContain(action);
    }
  });

  it("distinguishes bag, equipped and NPC-held tools before and after assignments", async () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 10,
      state: {
        schemaVersion: 1, profile: null, islandLevel: 10,
        inventory: { stone_axe: 2, stone_pickaxe: 1, garden_hoe: 1 },
        equipment: { hand: "stone_axe" }, structures: [], flags: {}, quests: {}, projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const render = () => renderToStaticMarkup(
      <ActionPanel actions={[]} open busyAction={null} state={snapshot.state} helperRange="range_60"
        onHelperRangeChange={() => {}} onToggle={() => {}} onRefresh={() => {}}
        onRun={() => {}} onTravel={() => {}} />,
    );
    const language = i18n.language;
    try {
      await i18n.changeLanguage("en");
      expect(render()).not.toContain("NPC assignment tools");
      Object.assign(snapshot.state.flags, { ex04_start: true, ex05_start: true });
      expect(render()).toContain("Stone axe: Bag: 2 · Equipped: 1 · NPC holding: 0");
      snapshot.state.inventory.stone_axe = 1;
      snapshot.state.inventory.garden_hoe = 0;
      snapshot.state.helper = { job: "wood", tool: "stone_axe", nodeId: "tree", progressSeconds: 5, status: "finished" };
      snapshot.state.gardener = { person: "an", plot: "native", travelSeconds: 0, preparationSeconds: 0, status: "growing", paused: true };
      expect(render()).toContain("Stone axe: Bag: 1 · Equipped: 1 · NPC holding: 1 (Duy)");
      expect(render()).toContain("Garden hoe: Bag: 0 · Equipped: 0 · NPC holding: 1 (An)");
      snapshot.state.helper = null;
      snapshot.state.inventory.stone_axe = 2;
      expect(render()).toContain("Stone axe: Bag: 2 · Equipped: 1 · NPC holding: 0");
      await i18n.changeLanguage("vi");
      expect(render()).toContain("Túi: 0 · Đang cầm: 0 · NPC giữ: 1 (An)");
    } finally {
      await i18n.changeLanguage(language);
    }
  });
});
