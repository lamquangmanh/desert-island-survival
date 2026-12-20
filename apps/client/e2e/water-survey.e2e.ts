import { expect, test } from "@playwright/test";
import { LAKE_WATER_MARKS } from "../src/shared/game-data/world-layout";

test("Linh and An accompany the survey at both markers and can be dismissed", async ({ page }) => {
  const snapshot = {
    stateVersion: 1,
    islandLevel: 20,
    state: {
      schemaVersion: 1,
      profile: { gender: "female", landingRegion: "north" },
      position: { x: Number(LAKE_WATER_MARKS.west.x), z: Number(LAKE_WATER_MARKS.west.z) },
      islandLevel: 20,
      inventory: {},
      structures: [],
      flags: { campChosen: true, campRegion: "north", ex10_start: true, ex10_party: true } as Record<string, unknown>,
      quests: {
        Q03: { status: "COMPLETED", objectiveStep: 1, data: {} },
        Q14: { status: "COMPLETED", objectiveStep: 1, data: {} },
        Q20: { status: "COMPLETED", objectiveStep: 1, data: {} },
        EX02: { status: "COMPLETED", objectiveStep: 4, data: {} },
        EX07: { status: "COMPLETED", objectiveStep: 5, data: {} },
      },
      projectEscrow: {},
      storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
    },
  };
  await page.addInitScript(() => localStorage.setItem("island.language", "en"));
  await page.routeWebSocket("**/api/socket.io/**", (socket) => socket.close());
  await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") {
      await route.fulfill({ json: { account: { id: "preview", username: "preview", characterName: "Mai" } } });
    } else if (path === "/api/game/state" || path === "/api/game/heartbeat") {
      await route.fulfill({ json: snapshot });
    } else if (path === "/api/game/command") {
      const command = route.request().postDataJSON() as { action: string; target: string; expectedVersion: number };
      expect(command.action).toBe("advance_exploration");
      expect(command.expectedVersion).toBe(snapshot.stateVersion);
      if (command.target === "ex10_leave") snapshot.state.flags.ex10_party = false;
      else if (command.target === "ex10_mark_west" || command.target === "ex10_mark_east")
        snapshot.state.flags[command.target] = true;
      else throw new Error(`Unexpected command: ${command.target}`);
      snapshot.stateVersion += 1;
      await route.fulfill({ json: snapshot });
    } else if (path === "/api/health") {
      await route.fulfill({ json: { status: "ok", database: { status: "online" } } });
    } else {
      await route.fulfill({ status: 404, json: { message: "Not available in test" } });
    }
  });
  const names = page.locator(".world-name:visible");
  await page.goto("/");
  await expect(names.filter({ hasText: "Linh" })).toBeVisible({ timeout: 30_000 });
  await expect(names.filter({ hasText: "An" })).toBeVisible();
  await page.getByRole("button", { name: /EX10 · Check the western water marker/ }).click();
  snapshot.state.position = { ...LAKE_WATER_MARKS.east };
  await page.reload();
  await expect(names.filter({ hasText: "Linh" })).toBeVisible({ timeout: 30_000 });
  await expect(names.filter({ hasText: "An" })).toBeVisible();
  await page.getByRole("button", { name: /EX10 · Check the eastern water marker/ }).click();
  await page.getByRole("button", { name: /EX10 · Dismiss the survey team/ }).click();
  await expect(names.filter({ hasText: "Linh" })).toHaveCount(0);
  await expect(names.filter({ hasText: "An" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /EX10 · Save the water-level journal/ })).toBeVisible();
});
