import { expect, test } from "@playwright/test";
import { campSitePosition, LATER_QUEST_POINTS, WORLD_POINTS } from "../src/shared/game-data/world-layout";

for (const action of [
  "collect_raw_water", "boil_water", "collect_far_water", "boil_far_water", "filter_water",
] as const) {
  const scenarios = action === "boil_water"
    ? ["success", "missing-input", "second-conflict", "network"] as const
    : action === "collect_far_water"
      ? ["success", "quest-ended"] as const
      : ["success"] as const;
  for (const scenario of scenarios) {
    test(`${action} handles ${scenario}`, async ({ page }) => {
      const collecting = action.startsWith("collect_");
      const far = action.includes("far_water");
      const quest = far ? "Q06" : action === "filter_water" ? "Q07" : "Q02";
      const point = action === "collect_raw_water" ? WORLD_POINTS.water_source
        : action === "collect_far_water" ? LATER_QUEST_POINTS.stream_far
        : campSitePosition("west", action === "filter_water" ? "water_filter" : "campfire");
      const initial = {
        stateVersion: 1,
        islandLevel: 7,
        state: {
          schemaVersion: 1,
          profile: { gender: "female", landingRegion: "west" },
          position: { x: point.x, z: point.z },
          islandLevel: 7,
          inventory: { raw_water: collecting ? 0 : 2, branch: 2, charcoal: 2 },
          structures: ["shelter", "campfire", ...(action === "filter_water" ? ["water_filter"] : [])],
          flags: {
            campChosen: true, campRegion: "west", campfireLit: true,
            waterSourceMarked: true, rawWaterCollected: true, handrailBuilt: true,
            farWaterCollected: action === "boil_far_water",
          },
          quests: { [quest]: { status: "ACTIVE", objectiveStep: 1, data: {} } },
          projectEscrow: {},
          storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
        },
      };
      const fresh = {
        ...initial,
        stateVersion: 2,
        state: {
          ...initial.state,
          inventory: scenario === "missing-input" ? { ...initial.state.inventory, branch: 0 } : initial.state.inventory,
          quests: scenario === "quest-ended"
            ? { [quest]: { status: "COMPLETED", objectiveStep: 1, data: {} } }
            : initial.state.quests,
        },
      };
      const result = {
        ...fresh,
        stateVersion: 3,
        state: {
          ...fresh.state,
          inventory: {
            ...fresh.state.inventory,
            raw_water: 1,
            ...(collecting ? {} : { clean_water: 1 }),
            branch: fresh.state.inventory.branch - (action === "boil_water" || action === "boil_far_water" ? 1 : 0),
            charcoal: fresh.state.inventory.charcoal - (action === "filter_water" ? 1 : 0),
          },
        },
      };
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
          if (scenario === "network") {
            await route.abort("failed");
          } else if (commands.length === 1 || scenario === "second-conflict") {
            await route.fulfill({ status: 409, json: { code: "STATE_CONFLICT", message: "State changed" } });
          } else if (scenario === "missing-input" || scenario === "quest-ended") {
            await route.fulfill({ status: 409, json: {
              code: scenario === "missing-input" ? "INSUFFICIENT_ITEMS" : "QUEST_NOT_ACTIVE",
              message: "Command failed",
            } });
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
      const label = action === "collect_raw_water" ? "Collect raw water"
        : action === "boil_water" ? "Boil clean water at the campfire"
        : action === "collect_far_water" ? "Take a water sample from the far bank"
        : action === "boil_far_water" ? "Boil the sample into clean water"
        : "Filter clean water";
      await page.getByRole("button", { name: new RegExp(label) }).first().click();
      const attempts = scenario === "network" ? 1 : 2;
      await expect.poll(() => commands.length, { timeout: 15_000 }).toBe(attempts);
      expect(commands[0]).toMatchObject({ action, expectedVersion: 1 });
      if (attempts === 2) expect(commands[1]).toEqual({ ...commands[0], expectedVersion: 2 });
      if (scenario === "success") {
        await expect(page.locator(".toast-stack")).toBeVisible();
        await expect(page.locator(".global-alert")).toHaveCount(0);
      } else {
        await expect(page.locator(".global-alert")).toBeVisible();
        await expect(page.locator(".toast-stack")).toHaveCount(0);
        expect(commands).toHaveLength(attempts);
      }
    });
  }
}
