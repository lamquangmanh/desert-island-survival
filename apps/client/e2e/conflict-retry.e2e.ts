import { expect, test } from "@playwright/test";
import { LAKE_SHORE, RESOURCE_NODES } from "../src/shared/game-data/world-layout";

type Operation = "gather_resource" | "craft_item" | "fish";

function state(action: Operation, version: number) {
  const tree = RESOURCE_NODES.find((node) => node.kind === "tree")!;
  return {
    stateVersion: version,
    islandLevel: 7,
    state: {
      schemaVersion: 1,
      profile: { gender: "female", landingRegion: "west" },
      position: action === "fish" ? LAKE_SHORE : { x: tree.x, z: tree.z },
      islandLevel: 7,
      inventory: { fiber: 6, wood: 0 },
      equipment: { hand: action === "fish" ? "fishing_rod" : "stone_axe" },
      structures: ["shelter", "campfire", "storage"],
      flags: { campChosen: true, campRegion: "west", ex03_start: true },
      quests: {
        Q05: { status: "ACTIVE", objectiveStep: 1, data: {} },
        Q06: { status: "COMPLETED", objectiveStep: 6, data: {} },
        EX02: { status: "COMPLETED", objectiveStep: 4, data: {} },
      },
      projectEscrow: {},
      storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
    },
  };
}

for (const action of ["gather_resource", "craft_item", "fish"] as const) {
  test(`${action} retries one version conflict with the original request ID`, async ({ page }) => {
    const initial = state(action, 1);
    const fresh = state(action, 2);
    fresh.state.inventory.wood = 2;
    const result = state(action, 3);
    result.state.inventory = {
      fiber: action === "craft_item" ? 3 : 6,
      wood: action === "gather_resource" ? 5 : 2,
      ...(action === "craft_item" ? { rope: 1 } : {}),
      ...(action === "fish" ? { raw_fish: 1 } : {}),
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
    if (action === "gather_resource") {
      await expect(page.locator(".interaction-prompt")).toContainText("Forest tree");
      await page.locator("canvas").focus();
      await page.keyboard.press("e");
    } else if (action === "craft_item") {
      await page.getByRole("button", { name: /Backpack Tab/ }).click();
      await page.getByRole("tab", { name: "Crafting" }).click();
      await page.locator("#inventory-crafting li").filter({ hasText: "Twist rope" })
        .getByRole("button", { name: "Craft", exact: true }).click();
    } else {
      await page.getByRole("button", { name: /Fish at the lake/ }).click();
    }
    await expect.poll(() => commands.length, { timeout: 15_000 }).toBe(2);
    await expect(page.locator(".toast-stack")).toBeVisible();
    const [first, second] = commands;
    expect(first).toMatchObject({ action, expectedVersion: 1 });
    expect(second).toEqual({ ...first, expectedVersion: 2 });
    expect(stateRequests).toBe(2);
    await expect(page.locator(".global-alert")).toHaveCount(0);
    if (action === "gather_resource") {
      await expect(page.locator(".toast-stack")).toContainText("+3");
      await expect(page.locator(".toast-stack")).not.toContainText("+5");
    }
  });
}

for (const scenario of ["refresh-failed", "second-conflict", "missing-input", "moved", "other-conflict", "network"] as const) {
  test(`crafting stops safely when ${scenario}`, async ({ page }) => {
    const initial = state("craft_item", 1);
    const fresh = state("craft_item", 2);
    let commands = 0;
    let stateRequests = 0;
    let release!: () => void;
    let started!: () => void;
    const delayed = new Promise<void>((resolve) => { release = resolve; });
    const refreshing = new Promise<void>((resolve) => { started = resolve; });
    await page.addInitScript(() => localStorage.setItem("island.language", "en"));
    await page.routeWebSocket("**/api/socket.io/**", (socket) => socket.close());
    await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/api/auth/me") {
        await route.fulfill({ json: { account: { id: "preview", username: "preview", characterName: "Mai" } } });
      } else if (path === "/api/game/state") {
        stateRequests += 1;
        if (stateRequests > 1 && scenario === "moved") {
          started();
          await delayed;
        }
        if (stateRequests > 1 && scenario === "refresh-failed") {
          await route.fulfill({ status: 500, json: { message: "Refresh failed" } });
        } else {
          await route.fulfill({ json: stateRequests === 1 ? initial : fresh });
        }
      } else if (path === "/api/game/heartbeat") {
        await route.fulfill({ json: initial });
      } else if (path === "/api/game/command") {
        commands += 1;
        if (scenario === "network") {
          await route.abort("failed");
        } else {
          const code = scenario === "other-conflict" || (scenario === "missing-input" && commands > 1)
            ? "INSUFFICIENT_ITEMS" : "STATE_CONFLICT";
          await route.fulfill({ status: 409, json: { code, message: "Command failed" } });
        }
      } else if (path === "/api/health") {
        await route.fulfill({ json: { status: "ok", database: { status: "ready" } } });
      } else {
        await route.fulfill({ status: 404, json: { message: "Not available in test" } });
      }
    });
    await page.goto("/");
    await expect.poll(() => page.evaluate(() => Boolean((window as Window & { __islandPosition?: () => unknown }).__islandPosition?.())), { timeout: 30_000 }).toBe(true);
    await page.getByRole("button", { name: /Backpack Tab/ }).click();
    await page.getByRole("tab", { name: "Crafting" }).click();
    await page.locator("#inventory-crafting li").filter({ hasText: "Twist rope" })
      .getByRole("button", { name: "Craft", exact: true }).click();
    if (scenario === "moved") {
      await refreshing;
      const before = await page.evaluate(() => (window as Window & { __islandPosition: () => { x: number; z: number } }).__islandPosition());
      await page.getByRole("button", { name: "Close backpack" }).click();
      await page.locator("canvas").focus();
      await page.keyboard.down("w");
      await expect.poll(async () => page.evaluate((point) => {
        const now = (window as Window & { __islandPosition: () => { x: number; z: number } }).__islandPosition();
        return Math.hypot(now.x - point.x, now.z - point.z);
      }, before)).toBeGreaterThan(0.1);
      await page.keyboard.up("w");
      release();
    }
    await expect(page.locator(".global-alert")).toBeVisible({ timeout: 15_000 });
    if (scenario === "refresh-failed") await expect(page.locator(".global-alert")).toContainText("Refresh failed");
    const expected = scenario === "second-conflict" || scenario === "missing-input" ? 2 : 1;
    await page.waitForTimeout(300);
    expect(commands).toBe(expected);
    await expect(page.locator(".toast-stack")).toHaveCount(0);
  });
}
