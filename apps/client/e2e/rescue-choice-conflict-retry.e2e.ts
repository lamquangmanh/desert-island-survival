import { expect, test } from "@playwright/test";
import { campSitePosition, WORLD_POINTS } from "../src/shared/game-data/world-layout";

for (const kind of ["camp", "north", "east", "west", "rescue", "priority"] as const) {
  for (const scenario of ["unchanged", "changed"] as const) {
    test(`${kind} ${scenario} after conflict`, async ({ page }) => {
      const action = kind === "camp" ? "choose_camp"
        : kind === "rescue" ? "rescue_linh"
        : kind === "priority" ? "choose_linh_priority" : "scan_signal";
      const target = kind === "camp" ? "west"
        : ["north", "east", "west"].includes(kind) ? kind : undefined;
      const point = kind === "camp" ? campSitePosition("west", "planning_board")
        : kind === "rescue" ? WORLD_POINTS.linh_crash
        : kind === "priority" ? campSitePosition("west", "linh")
        : WORLD_POINTS[`signal_${kind}` as "signal_north" | "signal_east" | "signal_west"];
      const quest = kind === "camp" ? "Q01" : "Q03";
      const initial = {
        stateVersion: 1, islandLevel: kind === "camp" ? 1 : 3,
        state: {
          schemaVersion: 1, profile: { gender: "female", landingRegion: "west" },
          position: { x: point.x, z: point.z },
          islandLevel: kind === "camp" ? 1 : 3,
          inventory: {}, equipment: { hand: "stone_axe" },
          structures: ["shelter", "campfire", "storage"],
          flags: {
            profileChosen: true, starterCacheOpened: true,
            campChosen: kind !== "camp", campRegion: "west",
            "signal:north": kind === "north" ? false : true,
            "signal:east": kind === "east" ? false : true,
            "signal:west": kind === "west" ? false : true,
            rescueGearCollected: kind === "rescue" || kind === "priority",
            linhPathCleared: kind === "rescue" || kind === "priority",
            linhRescued: kind === "priority",
          },
          quests: {
            [quest]: {
              status: "ACTIVE",
              objectiveStep: kind === "priority" ? 6 : kind === "rescue" ? 5 : 2,
              data: { scannedSignals: ["north"] },
            },
          },
          projectEscrow: {},
          storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
        },
      };
      const fresh = structuredClone(initial);
      fresh.stateVersion = 2;
      if (scenario === "changed") {
        if (kind === "camp") fresh.state.flags.campChosen = true;
        if (target) fresh.state.flags[`signal:${target}`] = true;
        if (kind === "rescue") fresh.state.flags.linhRescued = true;
        if (kind === "priority") fresh.state.flags.linhPriorityChosen = true;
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
          await route.fulfill(commands.length === 1
            ? { status: 409, json: { code: "STATE_CONFLICT", message: "State changed" } }
            : { json: { ...fresh, stateVersion: 3 } });
        } else if (path === "/api/health") {
          await route.fulfill({ json: { status: "ok", database: { status: "ready" } } });
        } else {
          await route.fulfill({ status: 404, json: { message: "Not available in test" } });
        }
      });
      await page.goto("/");
      await expect.poll(() => page.evaluate(() => Boolean((window as Window & { __islandPosition?: () => unknown }).__islandPosition?.())), { timeout: 30_000 }).toBe(true);
      const label = kind === "camp" ? "Make camp"
        : kind === "rescue" ? "Treat Linh"
        : kind === "priority" ? "Prioritize a safe camp"
        : "Trace signal";
      await page.getByRole("button", { name: new RegExp(label) }).click();
      if (scenario === "unchanged") {
        await expect.poll(() => commands.length).toBe(2);
        expect(commands[0]).toMatchObject({ action, expectedVersion: 1 });
        expect(commands[1]).toEqual({ ...commands[0], expectedVersion: 2 });
        await expect(page.locator(".toast-stack")).toBeVisible();
        await expect(page.locator(".global-alert")).toHaveCount(0);
      } else {
        await expect(page.locator(".global-alert")).toBeVisible();
        expect(commands).toHaveLength(1);
        await expect(page.locator(".toast-stack")).toHaveCount(0);
      }
    });
  }
}
