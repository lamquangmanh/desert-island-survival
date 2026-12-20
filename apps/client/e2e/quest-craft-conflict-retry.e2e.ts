import { expect, test } from "@playwright/test";
import { campSitePosition, LATER_QUEST_POINTS } from "../src/shared/game-data/world-layout";

const cases = [
  { action: "craft_receiver", quest: "Q04", label: "Build the rescue receiver" },
  { action: "craft_handrail_rope", quest: "Q06", label: "Make 2 handrail ropes" },
  { action: "cook_community_meal", quest: "Q10", label: "Cook a community meal" },
  { action: "advance_chapter", quest: "Q15", target: "q15_repair_kit", label: "Craft the generator repair kit" },
  { action: "advance_chapter", quest: "Q20", target: "q20_smelt", label: "Smelt 4 iron bars" },
  { action: "advance_chapter", quest: "Q20", target: "q20_smelt", label: "Smelt 4 iron bars", failure: "missing-input" },
  { action: "advance_chapter", quest: "Q20", target: "q20_smelt", label: "Smelt 4 iron bars", failure: "second-conflict" },
  { action: "advance_chapter", quest: "Q20", target: "q20_furnace_supplies", label: "Collect furnace supplies", noRetry: true },
] as const;

for (const item of cases) {
  test(`${item.label}: ${"noRetry" in item ? "unrelated chapter" : "failure" in item ? item.failure : "retry"}`, async ({ page }) => {
    const planning = campSitePosition("west", "planning_board");
    const position = item.action === "cook_community_meal" ? campSitePosition("west", "campfire")
      : "noRetry" in item ? LATER_QUEST_POINTS.western_cliff
      : "target" in item && item.target === "q20_smelt" ? { x: planning.x - 3, z: planning.z + 1 }
      : planning;
    const flags = {
      campChosen: true, campRegion: "west", campfireLit: true,
      storageBuilt: true, streamRouteFound: true, streamBanksMarked: true,
      "streamBank:near": true, "streamBank:far": true,
      q15_supply: true, q15_materials: true, q15_fund: true,
      ...("target" in item && item.target === "q20_smelt" ? { q20_furnace_supplies: true } : {}),
    };
    const initial = {
      stateVersion: 1,
      islandLevel: Number(item.quest.slice(1)),
      state: {
        schemaVersion: 1,
        profile: { gender: "female", landingRegion: "west" },
        position: { x: position.x, z: position.z },
        islandLevel: Number(item.quest.slice(1)),
        inventory: { scrap: 10, rope: 5, iron_ore: 12, charcoal: 8, fiber: 4, raw_food: 2, branch: 2 },
        structures: ["shelter", "campfire", "storage", "furnace"],
        flags,
        quests: { [item.quest]: { status: "ACTIVE", objectiveStep: 1, data: {} } },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    };
    const fresh = {
      ...initial,
      stateVersion: 2,
      state: {
        ...initial.state,
        inventory: "failure" in item && item.failure === "missing-input"
          ? { ...initial.state.inventory, iron_ore: 0 } : initial.state.inventory,
      },
    };
    const result = {
      ...fresh,
      stateVersion: 3,
      state: {
        ...fresh.state,
        inventory: "target" in item && item.target === "q20_smelt"
          ? { ...fresh.state.inventory, iron_ore: 0, charcoal: 0, iron_bar: 4 }
          : fresh.state.inventory,
      },
    };
    const commands: Array<Record<string, unknown>> = [];
    let stateRequests = 0;
    await page.addInitScript(() => localStorage.setItem("island.language", "en"));
    await page.routeWebSocket("**/api/socket.io/**", (socket) => socket.close());
    await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/api/auth/me") {
        await route.fulfill({ json: { account: { id: "preview", username: "preview", characterName: "Mai" } } });
      } else if (path === "/api/game/state") {
        stateRequests += 1;
        await route.fulfill({ json: stateRequests === 1 ? initial : fresh });
      } else if (path === "/api/game/heartbeat") {
        await route.fulfill({ json: initial });
      } else if (path === "/api/game/command") {
        commands.push(route.request().postDataJSON() as Record<string, unknown>);
        if (commands.length === 1 || ("failure" in item && item.failure === "second-conflict")) {
          await route.fulfill({ status: 409, json: { code: "STATE_CONFLICT", message: "State changed" } });
        } else if ("failure" in item && item.failure === "missing-input") {
          await route.fulfill({ status: 409, json: { code: "INSUFFICIENT_ITEMS", message: "Missing input" } });
        } else {
          await route.fulfill({ json: result });
        }
      } else if (path === "/api/health") {
        await route.fulfill({ json: { status: "ok", database: { status: "ready" } } });
      } else {
        await route.fulfill({ status: 404, json: { message: "Not available in test" } });
      }
    });
    await page.goto("/");
    await expect.poll(() => page.evaluate(() => Boolean((window as Window & { __islandPosition?: () => unknown }).__islandPosition?.())), { timeout: 30_000 }).toBe(true);
    await page.getByRole("button", { name: new RegExp(item.label) }).click();
    const count = "noRetry" in item ? 1 : 2;
    await expect.poll(() => commands.length, { timeout: 20_000 }).toBe(count);
    expect(commands[0]).toMatchObject({
      action: item.action, expectedVersion: 1,
      ...("target" in item ? { target: item.target } : {}),
    });
    if ("noRetry" in item) {
      await expect(page.locator(".global-alert")).toBeVisible();
      expect(commands).toHaveLength(1);
      await expect(page.locator(".toast-stack")).toHaveCount(0);
    } else {
      expect(commands[1]).toEqual({ ...commands[0], expectedVersion: 2 });
      if ("failure" in item) {
        await expect(page.locator(".global-alert")).toBeVisible();
        await expect(page.locator(".toast-stack")).toHaveCount(0);
        expect(commands).toHaveLength(2);
      } else {
        await expect(page.locator(".toast-stack")).toBeVisible();
        if ("target" in item && item.target === "q20_smelt") {
          await expect(page.locator(".toast-stack")).toContainText("+4");
        }
        await expect(page.locator(".global-alert")).toHaveCount(0);
      }
    }
  });
}
