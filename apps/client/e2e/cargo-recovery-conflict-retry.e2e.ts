import { expect, test } from "@playwright/test";
import { campSitePosition, LATER_QUEST_POINTS, WORLD_POINTS } from "../src/shared/game-data/world-layout";

for (const kind of ["load-one", "load-all", "unload-one", "unload-all", "bag", "lost", "water"] as const) {
  const scenarios = kind === "bag"
    ? ["unchanged", "changed", "inventory-full", "second-conflict"] as const
    : ["unchanged", "changed"] as const;
  for (const scenario of scenarios) {
    test(`${kind} ${scenario} after conflict`, async ({ page }) => {
      const cargo = kind.startsWith("load") || kind.startsWith("unload");
      const action = kind.startsWith("load") ? "cargo_deposit"
        : kind.startsWith("unload") ? "cargo_withdraw"
        : kind === "water" ? "mark_water_source" : "recover_dropped_items";
      const point = cargo ? LATER_QUEST_POINTS.harbor : kind === "water"
        ? WORLD_POINTS.water_source : campSitePosition("west", "storage");
      const position = { x: point.x, z: point.z };
      const initial = {
        stateVersion: 1, islandLevel: kind === "water" ? 2 : 30,
        state: {
          schemaVersion: 1, profile: { gender: "female", landingRegion: "west" },
          position, islandLevel: kind === "water" ? 2 : 30,
          inventory: { wood: 5 }, cargoStorage: { wood: 5 },
          structures: ["shelter", "storage", "cargo_boat"],
          flags: { campChosen: true, campRegion: "west", starterCacheOpened: true },
          quests: {
            Q01: { status: "COMPLETED", objectiveStep: 6, data: {} },
            Q02: { status: kind === "water" ? "ACTIVE" : "COMPLETED", objectiveStep: 1, data: {} },
          },
          incapacitation: {
            recoverAt: null,
            bag: kind === "bag" ? { position, items: { wood: 3, stone: 2 }, returnAt: 900 } : null,
            lostAndFound: kind === "lost" ? { wood: 3, stone: 2 } : {},
          },
          projectEscrow: {},
          storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
        },
      };
      const fresh = structuredClone(initial);
      fresh.stateVersion = 2;
      if (scenario === "changed") {
        if (kind.startsWith("load")) fresh.state.inventory.wood = 4;
        if (kind.startsWith("unload")) fresh.state.cargoStorage.wood = 4;
        if (kind === "bag" && fresh.state.incapacitation.bag) fresh.state.incapacitation.bag.items.wood = 4;
        if (kind === "lost") fresh.state.incapacitation.lostAndFound = { wood: 4, stone: 2 };
        if (kind === "water") fresh.state.quests.Q02.status = "COMPLETED";
      }
      let stateRequests = 0;
      const commands: Array<Record<string, unknown>> = [];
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
          if (commands.length === 1 || scenario === "second-conflict") {
            await route.fulfill({ status: 409, json: { code: "STATE_CONFLICT", message: "State changed" } });
          } else if (scenario === "inventory-full") {
            await route.fulfill({ status: 409, json: { code: "INVENTORY_FULL", message: "Inventory is full" } });
          } else {
            await route.fulfill({ json: { ...fresh, stateVersion: 3 } });
          }
        } else if (path === "/api/health") {
          await route.fulfill({ json: { status: "ok", database: { status: "ready" } } });
        } else {
          await route.fulfill({ status: 404, json: { message: "Not available in test" } });
        }
      });
      await page.goto("/");
      await expect.poll(() => page.evaluate(() => Boolean((window as Window & { __islandPosition?: () => unknown }).__islandPosition?.())), { timeout: 30_000 }).toBe(true);
      if (cargo) {
        await page.getByRole("button", { name: /Backpack Tab/ }).click();
        if (kind.startsWith("load")) await page.locator(".bag-slot[title='Wood']").first().click();
        const label = kind === "load-one" ? "Load 1" : kind === "load-all" ? "Load all"
          : kind === "unload-one" ? "Unload 1" : "Unload all";
        await page.getByRole("button", { name: label, exact: true }).click();
      } else {
        const label = kind === "bag" ? "Retrieve the dropped materials"
          : kind === "lost" ? "Collect materials from lost and found" : "Mark the forest-edge spring";
        await page.getByRole("button", { name: new RegExp(label) }).click();
      }
      if (scenario !== "changed") {
        await expect.poll(() => commands.length).toBe(2);
        expect(commands[0]).toMatchObject({ action, expectedVersion: 1 });
        expect(commands[1]).toEqual({ ...commands[0], expectedVersion: 2 });
        if (scenario === "unchanged") {
          await expect(page.locator(".toast-stack")).toBeVisible();
          await expect(page.locator(".global-alert")).toHaveCount(0);
        } else {
          await expect(page.locator(".global-alert")).toBeVisible();
          await expect(page.locator(".toast-stack")).toHaveCount(0);
          expect(commands).toHaveLength(2);
        }
      } else {
        await expect(page.locator(".global-alert")).toBeVisible();
        expect(commands).toHaveLength(1);
        await expect(page.locator(".toast-stack")).toHaveCount(0);
      }
    });
  }
}
