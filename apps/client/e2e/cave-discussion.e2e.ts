import { expect, test } from "@playwright/test";
import { campSitePosition } from "../src/shared/game-data/world-layout";

test("An's cave discussion is shown and remains readable in the journal", async ({ page }) => {
  const duy = campSitePosition("west", "duy");
  const snapshot = {
    stateVersion: 1,
    islandLevel: 20,
    state: {
      schemaVersion: 1,
      profile: { gender: "female", landingRegion: "west" },
      position: { x: duy.x + 1, z: duy.z },
      islandLevel: 20,
      inventory: {},
      questItems: { cave_water_notes: 1 },
      structures: [],
      flags: { campChosen: true, campRegion: "west", anRescued: true, anJoined: true, ex07_discuss: true, ex07_reward: true } as Record<string, unknown>,
      quests: {
        Q14: { status: "COMPLETED", objectiveStep: 1, data: {} },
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
      expect(command).toMatchObject({ action: "advance_exploration", target: "ex07_discuss_an", expectedVersion: 1 });
      snapshot.stateVersion = 2;
      snapshot.state.flags.ex07_discuss_an = true;
      await route.fulfill({ json: snapshot });
    } else if (path === "/api/health") {
      await route.fulfill({ json: { status: "ok", database: { status: "online" } } });
    } else {
      await route.fulfill({ status: 404, json: { message: "Not available in test" } });
    }
  });
  await page.goto("/");
  await expect(page.locator(".world-name-layer span").first()).toBeAttached({ timeout: 30_000 });
  await page.getByRole("button", { name: /EX07 · Ask An about the water notes/ }).click();
  await expect(page.locator(".toast-stack")).toContainText("one reading is not enough");
  await page.getByRole("button", { name: /Backpack Tab/ }).click();
  await page.getByText("Cave measurement notes", { exact: true }).click();
  await expect(page.locator("div.quest-records")).toContainText("one reading is not enough");
});
