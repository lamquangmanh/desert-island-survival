import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  const snapshot = {
    stateVersion: 1,
    islandLevel: 1,
    state: {
      schemaVersion: 1,
      profile: { gender: "female", landingRegion: "west" },
      position: { x: -67, z: 7 },
      islandLevel: 1,
      inventory: {},
      structures: ["shelter", "campfire", "storage"],
      flags: { campChosen: true, campRegion: "west", linhRescued: true, duyJoined: true },
      quests: { Q01: { status: "ACTIVE", objectiveStep: 0, data: {} } },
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
    } else if (path === "/api/health") {
      await route.fulfill({ json: { status: "ok", database: { status: "online" } } });
    } else {
      await route.fulfill({ status: 404, json: { message: "Not available in test" } });
    }
  });
  await page.goto("/");
});

test("nearby names can be toggled and remain disabled after reload", async ({ page }) => {
  const names = page.locator(".world-name:visible");
  const toggle = page.getByRole("button", { name: /Names N/ });
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(names.filter({ hasText: "Linh" })).toBeVisible({ timeout: 30_000 });
  await expect(names.filter({ hasText: "shelter" })).toBeVisible();
  await page.locator("canvas").focus();
  await page.keyboard.press("n");
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(names).toHaveCount(0);
  await page.reload();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(names).toHaveCount(0);
  await toggle.click();
  await expect(names.filter({ hasText: "Linh" })).toBeVisible({ timeout: 30_000 });
});

test("a nearby name stays on the same object while the camera turns", async ({ page }) => {
  const name = page.locator('.world-name[data-world-id="linh"]');
  await expect(name).toBeVisible({ timeout: 30_000 });
  const before = await name.boundingBox();
  expect(before).not.toBeNull();
  const canvas = await page.locator("canvas").boundingBox();
  expect(canvas).not.toBeNull();
  const x = canvas!.x + canvas!.width / 2;
  const y = canvas!.y + canvas!.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 40, y, { steps: 20 });
  await page.mouse.up();
  await expect(name).toBeVisible();
  const after = await name.boundingBox();
  expect(after).not.toBeNull();
  expect(Math.abs(after!.x - before!.x)).toBeGreaterThan(1);
  await expect(name).toHaveText("Linh");
});

test("backpack tabs remain keyboard accessible", async ({ page }) => {
  await page.getByRole("button", { name: /Backpack Tab/ }).click();
  const character = page.getByRole("tab", { name: "Character" });
  const crafting = page.getByRole("tab", { name: "Crafting" });
  await expect(character).toHaveAttribute("aria-selected", "true");
  await character.focus();
  await page.keyboard.press("ArrowRight");
  await expect(crafting).toHaveAttribute("aria-selected", "true");
  await expect(crafting).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("tablist", { name: "Backpack" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("tablist", { name: "Backpack" })).toBeHidden();
});
