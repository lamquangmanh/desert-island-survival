import { expect, test } from "@playwright/test";
import { campSitePosition, LATER_QUEST_POINTS } from "../src/shared/game-data/world-layout";

for (const action of [
  "plant_crop", "water_crop", "harvest_crop",
  "plant_greenhouse", "water_greenhouse", "harvest_greenhouse",
] as const) {
  const scenarios = action === "water_greenhouse"
    ? ["unchanged", "changed", "missing-input", "second-conflict"] as const
    : ["unchanged", "changed"] as const;
  for (const scenario of scenarios) {
    test(`${action} handles ${scenario}`, async ({ page }) => {
      const greenhouse = action.endsWith("_greenhouse");
      const planting = action.startsWith("plant_");
      const harvesting = action.startsWith("harvest_");
      const plot = greenhouse ? "greenhouse" : "farm";
      const growingTime = greenhouse ? 120 : 1800;
      const crop = {
        planted: !planting,
        watered: harvesting,
        growthSeconds: harvesting ? growingTime : 0,
      };
      const initial = {
        stateVersion: 1,
        islandLevel: greenhouse ? 24 : 7,
        state: {
          schemaVersion: 1,
          profile: { gender: "female", landingRegion: "west" },
          position: greenhouse ? LATER_QUEST_POINTS.center : campSitePosition("west", "garden"),
          islandLevel: greenhouse ? 24 : 7,
          inventory: { seed: 6, clean_water: 2 },
          structures: ["shelter", greenhouse ? "greenhouse" : "garden_bed"],
          flags: { campChosen: true, campRegion: "west", q24_bio: true },
          [plot]: crop,
          quests: {},
          projectEscrow: {},
          storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
        },
      };
      const fresh = {
        ...initial,
        stateVersion: 2,
        state: {
          ...initial.state,
          inventory: scenario === "missing-input" ? { seed: 6, clean_water: 0 } : initial.state.inventory,
          [plot]: scenario !== "changed" ? crop : planting
            ? { ...crop, planted: true }
            : !harvesting
              ? { ...crop, watered: true }
              : { ...crop, growthSeconds: growingTime - 1 },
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
          if (commands.length === 1) {
            await route.fulfill({ status: 409, json: { code: "STATE_CONFLICT", message: "State changed" } });
          } else if (scenario === "missing-input" || scenario === "second-conflict") {
            await route.fulfill({ status: 409, json: {
              code: scenario === "missing-input" ? "INSUFFICIENT_ITEMS" : "STATE_CONFLICT",
              message: "Command failed",
            } });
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
      const label = greenhouse
        ? planting ? "Plant greenhouse seeds" : harvesting ? "Harvest the greenhouse" : "Water the greenhouse"
        : planting ? "Plant a new crop" : harvesting ? "Harvest the garden bed" : "Water the new crop";
      await page.getByRole("button", { name: new RegExp(label) }).click();
      if (scenario === "changed") {
        await expect(page.locator(".global-alert")).toBeVisible();
        expect(commands).toHaveLength(1);
        await expect(page.locator(".toast-stack")).toHaveCount(0);
      } else {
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
      }
    });
  }
}
