import { expect, test } from "@playwright/test";
import { campSitePosition, distance, type Region } from "../src/shared/game-data/world-layout";
import type { PlacedAction } from "../src/features/quests/placement";

for (const region of ["west", "north", "south", "east", "center"] as Region[]) {
  test(`the shelter blocks movement without preventing rest in ${region} camp`, async ({ page }) => {
    const shelter = campSitePosition(region, "shelter");
    const snapshot = {
      stateVersion: 1,
      islandLevel: 1,
      state: {
        schemaVersion: 1,
        profile: { gender: "female", landingRegion: region },
        position: { x: shelter.x + 4, z: shelter.z },
        islandLevel: 1,
        inventory: {},
        structures: ["shelter", "campfire", "storage"],
        flags: {
          starterCacheOpened: true, axeCrafted: true, campChosen: true,
          campRegion: region, shelterBuilt: true, campfireLit: true,
        },
        quests: { Q01: { status: "ACTIVE", objectiveStep: 5, data: {} } },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    };
    let commandPosition: { x: number; z: number } | null = null;
    await page.addInitScript(() => localStorage.setItem("island.language", "en"));
    await page.routeWebSocket("**/api/socket.io/**", (socket) => socket.close());
    await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/api/auth/me") {
        await route.fulfill({ json: { account: { id: "preview", username: "preview", characterName: "Mai" } } });
      } else if (path === "/api/game/state" || path === "/api/game/heartbeat") {
        await route.fulfill({ json: snapshot });
      } else if (path === "/api/game/command") {
        const command = route.request().postDataJSON() as { action: string; x: number; z: number };
        expect(command.action).toBe("rest_at_camp");
        commandPosition = { x: command.x, z: command.z };
        snapshot.stateVersion += 1;
        await route.fulfill({ json: snapshot });
      } else if (path === "/api/health") {
        await route.fulfill({ json: { status: "ok", database: { status: "online" } } });
      } else {
        await route.fulfill({ status: 404, json: { message: "Not available in test" } });
      }
    });
    await page.goto("/");
    await expect.poll(() => page.evaluate(() => (window as Window & {
      __islandActions?: () => PlacedAction[];
    }).__islandActions?.().find((action) => action.action === "rest_at_camp")?.inRange)).toBe(false);
    if (region === "center") {
      await page.getByRole("button", { name: "▶ Auto-travel F" }).click();
      await expect.poll(() => page.evaluate(() => (window as Window & {
        __islandActions?: () => PlacedAction[];
      }).__islandActions?.().find((action) => action.action === "rest_at_camp")?.inRange), {
        timeout: 10_000,
      }).toBe(true);
      await page.locator("canvas").focus();
      await page.keyboard.down("a");
    } else {
      await page.locator("canvas").focus();
      await page.keyboard.down("a");
    }
    await expect.poll(async () => {
      const position = await page.evaluate(() => (window as Window & {
        __islandPosition?: () => { x: number; z: number } | null;
      }).__islandPosition?.());
      return position ? distance(position, shelter) : Infinity;
    }, { intervals: [50], timeout: 10_000 }).toBeLessThan(2.5);
    await page.keyboard.up("a");
    const position = await page.evaluate(() => (window as Window & {
      __islandPosition?: () => { x: number; z: number } | null;
    }).__islandPosition?.());
    expect(position).toBeTruthy();
    expect(distance(position!, shelter)).toBeGreaterThan(2);
    expect(distance(position!, shelter)).toBeLessThan(3);
    await expect.poll(() => page.evaluate(() => (window as Window & {
      __islandActions?: () => PlacedAction[];
    }).__islandActions?.().find((action) => action.action === "rest_at_camp")?.inRange)).toBe(true);
    await page.getByRole("button", { name: /Rest at camp/ }).click();
    await expect.poll(() => commandPosition).not.toBeNull();
    expect(distance(commandPosition!, shelter)).toBeLessThanOrEqual(3);
    await page.locator("canvas").focus();
    await page.keyboard.down("a");
    const closest = await page.evaluate(async (center) => {
      const getPosition = (window as Window & {
        __islandPosition: () => { x: number; z: number };
      }).__islandPosition;
      let minimum = Infinity;
      const end = performance.now() + 1200;
      while (performance.now() < end) {
        await new Promise(requestAnimationFrame);
        const point = getPosition();
        minimum = Math.min(minimum, Math.hypot(point.x - center.x, point.z - center.z));
      }
      return minimum;
    }, shelter);
    await page.keyboard.up("a");
    expect(closest).toBeGreaterThan(2);

    if (region === "west") {
      snapshot.state.position = { ...shelter };
      await page.reload();
      await expect.poll(() => page.evaluate(() => (window as Window & {
        __islandPosition?: () => { x: number; z: number } | null;
      }).__islandPosition?.())).toEqual(shelter);
      await page.locator("canvas").focus();
      await page.keyboard.down("w");
      await expect.poll(async () => {
        const point = await page.evaluate(() => (window as Window & {
          __islandPosition?: () => { x: number; z: number } | null;
        }).__islandPosition?.());
        return point ? distance(point, shelter) : 0;
      }, { timeout: 10_000 }).toBeGreaterThan(2.2);
      await page.keyboard.up("w");
    }
  });
}
