import { expect, test } from "@playwright/test";

test("crafting can be cancelled and only reports success after server confirmation", async ({ page }) => {
  const snapshot = {
    stateVersion: 1, islandLevel: 1,
    state: {
      schemaVersion: 1, profile: { gender: "female", landingRegion: "west" },
      position: { x: -78, z: 0 }, islandLevel: 1, inventory: { fiber: 6 } as Record<string, number>,
      structures: [], flags: { starterCacheOpened: true },
      quests: { Q01: { status: "ACTIVE", objectiveStep: 1, data: {} } }, projectEscrow: {},
      storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
    },
  };
  let requests = 0;
  let releaseCraft!: () => void;
  const craftResponse = new Promise<void>((resolve) => { releaseCraft = resolve; });
  await page.addInitScript(() => localStorage.setItem("island.language", "en"));
  await page.routeWebSocket("**/api/socket.io/**", (socket) => socket.close());
  await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") {
      await route.fulfill({ json: { account: { id: "preview", username: "preview", characterName: "Mai" } } });
    } else if (path === "/api/game/state" || path === "/api/game/heartbeat") {
      await route.fulfill({ json: snapshot });
    } else if (path === "/api/game/command") {
      expect(route.request().postDataJSON()).toMatchObject({ action: "craft_item", target: "rope", expectedVersion: requests < 2 ? 1 : 2 });
      requests += 1;
      if (requests === 1) {
        await route.fulfill({ status: 409, json: { code: "STATE_CONFLICT", message: "State changed" } });
      } else if (requests === 2) {
        await craftResponse;
        snapshot.stateVersion = 2;
        snapshot.state.inventory = { fiber: 3, rope: 1 };
        await route.fulfill({ json: snapshot });
      } else {
        await route.abort("failed");
      }
    } else if (path === "/api/health") {
      await route.fulfill({ json: { status: "ok", database: { status: "online" } } });
    } else {
      await route.fulfill({ status: 404, json: { message: "Not available in test" } });
    }
  });
  await page.goto("/");
  await expect(page.locator(".world-name-layer span").first()).toBeAttached({ timeout: 30_000 });
  await page.getByRole("button", { name: /Backpack Tab/ }).click();
  await page.getByRole("tab", { name: "Crafting" }).click();
  const craft = page.locator("#inventory-crafting li").filter({ hasText: "Twist rope" }).getByRole("button", { name: "Craft", exact: true });
  await craft.click();
  await expect(page.locator(".is-crafting")).toContainText("seconds remaining");
  await page.getByRole("button", { name: "Cancel crafting" }).click();
  await page.waitForTimeout(1200);
  expect(requests).toBe(0);
  await craft.click();
  await page.getByRole("button", { name: "Close backpack" }).click();
  await page.locator("canvas").focus();
  await page.keyboard.down("w");
  await expect(page.locator(".toast-stack")).toContainText("Crafting stopped because you moved");
  await page.keyboard.up("w");
  await page.waitForTimeout(1100);
  expect(requests).toBe(0);
  await page.getByRole("button", { name: /Backpack Tab/ }).click();
  await page.getByRole("tab", { name: "Crafting" }).click();
  await craft.click();
  await expect(page.locator(".global-alert")).toBeVisible();
  expect(requests).toBe(1);
  await craft.click();
  await expect(page.locator(".is-crafting")).toBeVisible();
  await expect.poll(() => requests).toBe(2);
  expect(await page.locator(".toast-stack").count()).toBe(0);
  releaseCraft();
  await expect(page.locator(".toast-stack")).toContainText("+1");
  await craft.click();
  await expect(page.locator(".global-alert")).toBeVisible();
  expect(requests).toBe(3);
  expect(await page.locator(".toast-stack").count()).toBe(0);
  await page.reload();
  await expect(page.locator(".world-name-layer span").first()).toBeAttached({ timeout: 30_000 });
  expect(requests).toBe(3);
});
