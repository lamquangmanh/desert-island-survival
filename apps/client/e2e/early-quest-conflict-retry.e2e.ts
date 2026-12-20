import { expect, test } from "@playwright/test";
import { campSitePosition, starterCachePosition, WORLD_POINTS } from "../src/shared/game-data/world-layout";

test("sends the saved position when acting before the scene finishes loading", async ({ page }) => {
  const point = starterCachePosition("west");
  const snapshot = {
    stateVersion: 1, islandLevel: 1,
    state: {
      schemaVersion: 1, profile: { gender: "female", landingRegion: "west" },
      position: { x: point.x, z: point.z }, islandLevel: 1,
      inventory: {}, equipment: { hand: null }, structures: [],
      flags: { profileChosen: true },
      quests: { Q01: { status: "ACTIVE", objectiveStep: 0, data: {} } },
      projectEscrow: {},
      storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
    },
  };
  let releaseScene!: () => void;
  const sceneHeld = new Promise<void>((resolve) => { releaseScene = resolve; });
  let command: Record<string, unknown> | undefined;
  await page.addInitScript(() => localStorage.setItem("island.language", "en"));
  await page.routeWebSocket("**/api/socket.io/**", (socket) => socket.close());
  await page.route("**/src/features/world/IslandScene.ts*", async (route) => {
    await sceneHeld;
    await route.continue();
  });
  await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") {
      await route.fulfill({ json: { account: { id: "preview", username: "preview", characterName: "Mai" } } });
    } else if (path === "/api/game/state" || path === "/api/game/heartbeat") {
      await route.fulfill({ json: snapshot });
    } else if (path === "/api/game/command") {
      command = route.request().postDataJSON() as Record<string, unknown>;
      await route.fulfill({ json: { ...snapshot, stateVersion: 2 } });
    } else if (path === "/api/health") {
      await route.fulfill({ json: { status: "ok", database: { status: "ready" } } });
    } else {
      await route.fulfill({ status: 404, json: { message: "Not available in test" } });
    }
  });
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Open the rescue pack/ }).click();
    await expect.poll(() => command).toMatchObject({ action: "open_cache", x: point.x, z: point.z });
  } finally {
    releaseScene();
  }
});

for (const action of ["open_cache", "build_shelter", "light_campfire", "collect_rescue_gear", "clear_linh_path"] as const) {
  const scenarios = action === "build_shelter"
    ? ["unchanged", "changed", "missing-input", "second-conflict"] as const
    : ["unchanged", "changed"] as const;
  for (const scenario of scenarios) {
    test(`${action} ${scenario} after conflict`, async ({ page }) => {
      const rescue = action === "collect_rescue_gear" || action === "clear_linh_path";
      const point = action === "open_cache" ? starterCachePosition("west")
        : action === "build_shelter" ? campSitePosition("west", "shelter")
        : action === "light_campfire" ? campSitePosition("west", "campfire")
        : action === "collect_rescue_gear" ? WORLD_POINTS.crash_site : WORLD_POINTS.linh_debris;
      const quest = rescue ? "Q03" : "Q01";
      const initial = {
        stateVersion: 1, islandLevel: rescue ? 3 : 1,
        state: {
          schemaVersion: 1, profile: { gender: "female", landingRegion: "west" },
          position: { x: point.x, z: point.z }, islandLevel: rescue ? 3 : 1,
          inventory: { wood: 12, leaf: 10, rope: 6, branch: 6, stone: 4 },
          equipment: { hand: "stone_axe" },
          structures: [],
          flags: {
            profileChosen: true, starterCacheOpened: action !== "open_cache",
            campChosen: action !== "open_cache", campRegion: "west", axeCrafted: true,
            shelterBuilt: action === "light_campfire", campfireLit: action === "build_shelter",
            "signal:north": true, "signal:east": true, "signal:west": true,
            "node:rescue_line": true, "node:rescue_scrap": true,
            rescueGearCollected: action === "clear_linh_path",
          },
          quests: { [quest]: { status: "ACTIVE", objectiveStep: 2, data: { debrisChops: 1 } } },
          projectEscrow: {},
          storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
        },
      };
      const fresh = structuredClone(initial);
      fresh.stateVersion = 2;
      if (scenario === "missing-input") fresh.state.inventory.wood = 0;
      if (scenario === "changed") {
        if (action === "open_cache") fresh.state.flags.starterCacheOpened = true;
        if (action === "build_shelter") fresh.state.flags.shelterBuilt = true;
        if (action === "light_campfire") fresh.state.flags.campfireLit = true;
        if (action === "collect_rescue_gear") fresh.state.flags.rescueGearCollected = true;
        if (action === "clear_linh_path") fresh.state.quests[quest].data.debrisChops = 2;
      }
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
          if (commands.length === 1 || scenario === "second-conflict") {
            await route.fulfill({ status: 409, json: { code: "STATE_CONFLICT", message: "State changed" } });
          } else if (scenario === "missing-input") {
            await route.fulfill({ status: 409, json: { code: "INSUFFICIENT_ITEMS", message: "Missing materials" } });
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
      const label = action === "open_cache" ? "Open the rescue pack"
        : action === "build_shelter" ? "Build a shelter"
        : action === "light_campfire" ? "Light a campfire"
        : action === "collect_rescue_gear" ? "Gather the rescue gear" : "Chop the fallen tree";
      await page.getByRole("button", { name: new RegExp(label) }).click();
      if (scenario !== "changed") {
        await expect.poll(() => commands.length, { timeout: 15_000 }).toBe(2);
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
        await expect(page.locator(".global-alert")).toBeVisible({ timeout: 15_000 });
        expect(commands).toHaveLength(1);
        await expect(page.locator(".toast-stack")).toHaveCount(0);
      }
    });
  }
}
