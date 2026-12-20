import { expect, test } from "@playwright/test";
import type { IslandState } from "../src/shared/api/http";
import { campSitePosition, RESOURCE_NODES } from "../src/shared/game-data/world-layout";

test("scene and HUD use the latest saved position when a heartbeat arrives during loading", async ({ page }) => {
  const initialPosition = { x: -78, z: 0 };
  const savedPosition = { x: -60, z: 0 };
  const snapshot = {
    stateVersion: 1,
    islandLevel: 1,
    state: {
      schemaVersion: 1,
      profile: { gender: "female", landingRegion: "west" },
      position: initialPosition,
      islandLevel: 1,
      inventory: {},
      structures: [],
      flags: {},
      quests: { Q01: { status: "ACTIVE", objectiveStep: 0, data: {} } },
      projectEscrow: {},
      storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
    },
  };
  let releaseModels!: () => void;
  const modelsReleased = new Promise<void>((resolve) => { releaseModels = resolve; });
  let modelRequested!: () => void;
  const modelReady = new Promise<void>((resolve) => { modelRequested = resolve; });
  await page.addInitScript(() => localStorage.setItem("island.language", "en"));
  await page.routeWebSocket("**/api/socket.io/**", (socket) => socket.close());
  await page.route("**/models/**", async (route) => {
    modelRequested();
    await modelsReleased;
    await route.continue();
  });
  await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") {
      await route.fulfill({ json: { account: { id: "preview", username: "preview", characterName: "Mai" } } });
    } else if (path === "/api/game/state") {
      await route.fulfill({ json: snapshot });
    } else if (path === "/api/game/heartbeat") {
      await modelReady;
      snapshot.stateVersion = 2;
      snapshot.state.position = savedPosition;
      await route.fulfill({ json: snapshot });
    } else if (path === "/api/health") {
      await route.fulfill({ json: { status: "ok", database: { status: "online" } } });
    } else {
      await route.fulfill({ status: 404, json: { message: "Not available in test" } });
    }
  });
  await page.goto("/");
  await modelReady;
  const action = page.getByRole("button", { name: /Open the rescue pack/ });
  await expect(action).toHaveClass(/is-far/, { timeout: 30_000 });
  releaseModels();
  await expect.poll(() => page.evaluate(() => (window as Window & {
    __islandPosition?: () => { x: number; z: number } | null;
  }).__islandPosition?.()), { timeout: 30_000 }).toEqual(savedPosition);
  await expect(action).toHaveClass(/is-far/);
});

test("Q01 opens the rescue pack and updates the HUD after the server response", async ({ page }) => {
  const snapshot = {
    stateVersion: 1,
    islandLevel: 1,
    state: {
      schemaVersion: 1,
      profile: { gender: "female", landingRegion: "west" },
      position: { x: -78, z: 0 },
      islandLevel: 1,
      inventory: {},
      structures: [],
      flags: {} as Record<string, unknown>,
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
    } else if (path === "/api/game/command") {
      const command = route.request().postDataJSON() as { action: string; expectedVersion: number; x: number; z: number };
      expect(command).toMatchObject({ action: "open_cache", expectedVersion: 1, x: -78, z: 0 });
      snapshot.stateVersion = 2;
      snapshot.state.flags.starterCacheOpened = true;
      snapshot.state.quests.Q01.objectiveStep = 1;
      snapshot.state.inventory = { branch: 6, stone: 4, rope: 6 };
      await route.fulfill({ json: snapshot });
    } else if (path === "/api/health") {
      await route.fulfill({ json: { status: "ok", database: { status: "online" } } });
    } else {
      await route.fulfill({ status: 404, json: { message: "Not available in test" } });
    }
  });
  await page.goto("/");
  await expect(page.locator(".world-name-layer span").first()).toBeAttached({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: /Open the rescue pack/ })).toBeVisible();
  await page.locator("canvas").focus();
  await page.keyboard.press("e");
  await expect(page.getByRole("button", { name: /Q01 · 1\/6/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Open the rescue pack/ })).toHaveCount(0);
});

test("gathering uses the latest state after a heartbeat during the progress bar", async ({ page }) => {
  const tree = RESOURCE_NODES.find((node) => node.kind === "tree")!;
  const snapshot = {
    stateVersion: 1,
    islandLevel: 5,
    state: {
      schemaVersion: 1,
      profile: { gender: "female", landingRegion: "west" },
      position: { x: tree.x, z: tree.z },
      islandLevel: 5,
      inventory: { wood: 0 },
      equipment: { hand: "stone_axe" },
      structures: ["shelter", "campfire", "storage"],
      flags: { campChosen: true, campRegion: "west", level5TurnedIn: true },
      quests: { Q05: { status: "ACTIVE", objectiveStep: 8, data: {} } },
      projectEscrow: {},
      storm: { warningStartedAt: null, reinforced: [], damaged: [], started: true, activeSeconds: 120, lastHeartbeatAt: null },
    },
  };
  let releaseHeartbeat!: () => void;
  const heartbeatReady = new Promise<void>((resolve) => { releaseHeartbeat = resolve; });
  await page.addInitScript(() => localStorage.setItem("island.language", "en"));
  await page.routeWebSocket("**/api/socket.io/**", (socket) => socket.close());
  await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") {
      await route.fulfill({ json: { account: { id: "preview", username: "preview", characterName: "Mai" } } });
    } else if (path === "/api/game/state") {
      await route.fulfill({ json: snapshot });
    } else if (path === "/api/game/heartbeat") {
      await heartbeatReady;
      snapshot.stateVersion = 2;
      snapshot.state.inventory.wood = 1;
      await route.fulfill({ json: snapshot });
    } else if (path === "/api/game/command") {
      const command = route.request().postDataJSON() as { action: string; expectedVersion: number; target: string };
      expect(command).toMatchObject({ action: "gather_resource", expectedVersion: 2, target: tree.id });
      snapshot.stateVersion = 3;
      snapshot.state.inventory.wood = 4;
      await route.fulfill({ json: snapshot });
    } else if (path === "/api/health") {
      await route.fulfill({ json: { status: "ok", database: { status: "online" } } });
    } else {
      await route.fulfill({ status: 404, json: { message: "Not available in test" } });
    }
  });
  await page.goto("/");
  await expect(page.locator(".world-name-layer span").first()).toBeAttached({ timeout: 30_000 });
  await expect(page.locator(".interaction-prompt")).toContainText("Forest tree", { timeout: 30_000 });
  await page.locator("canvas").focus();
  await page.keyboard.press("e");
  await expect(page.locator(".interaction-prompt.is-channel")).toBeVisible();
  const remaining = page.locator(".interaction-prompt.is-channel small").filter({ hasText: "seconds remaining" });
  await expect(remaining).toBeVisible();
  const initialSeconds = Number.parseFloat(await remaining.innerText());
  expect(initialSeconds).toBeGreaterThan(0);
  await expect.poll(async () => Number.parseFloat(await remaining.innerText()), { timeout: 1_000 }).toBeLessThan(initialSeconds);
  releaseHeartbeat();
  await expect(page.locator(".action-list")).toContainText("Wood 1/2");
  await expect(page.locator(".action-list")).toContainText("Wood 4/2");
  await expect(page.locator(".interaction-prompt.is-channel")).toBeHidden();
  await expect(page.locator(".toast-stack")).toContainText("+3");
});

test("NPC tool counts update when Duy borrows and returns an axe", async ({ page }) => {
  const tree = RESOURCE_NODES.find((node) => node.kind === "tree")!;
  const inventory = { stone_axe: 2, stone_pickaxe: 1, garden_hoe: 0, branch: 2, stone: 2, fiber: 2 };
  let helper: IslandState["helper"] = null;
  let version = 1;
  const snapshot = () => ({
    stateVersion: version,
    islandLevel: 10,
    state: {
      schemaVersion: 1,
      profile: { gender: "female", landingRegion: "west" },
      position: campSitePosition("west", "planning_board"),
      islandLevel: 10,
      inventory,
      equipment: { hand: "stone_pickaxe" },
      structures: ["storage", "garden_bed"],
      flags: { starterCacheOpened: true, campChosen: true, campRegion: "west", duyJoined: true, ex04_start: true, ex05_start: true },
      quests: { Q08: { status: "COMPLETED", objectiveStep: 6, data: {} } },
      helper,
      gardener: { person: "an", plot: "camp", travelSeconds: 0, preparationSeconds: 0, status: "growing", paused: true },
      projectEscrow: {},
      storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
    },
  });
  await page.addInitScript(() => localStorage.setItem("island.language", "en"));
  await page.routeWebSocket("**/api/socket.io/**", (socket) => socket.close());
  await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") {
      await route.fulfill({ json: { account: { id: "preview", username: "preview", characterName: "Mai" } } });
    } else if (path === "/api/game/state" || path === "/api/game/heartbeat") {
      await route.fulfill({ json: snapshot() });
    } else if (path === "/api/game/command") {
      const command = route.request().postDataJSON() as { action: string; choice?: string; target?: string };
      if (command.action === "assign_helper" && command.choice === "wood") {
        inventory.stone_axe -= 1;
        helper = { job: "wood", tool: "stone_axe", nodeId: tree.id, progressSeconds: 0, status: "working" };
      } else if (command.action === "craft_item" && command.target === "stone_axe") {
        inventory.branch -= 2;
        inventory.stone -= 2;
        inventory.fiber -= 2;
        inventory.stone_axe += 1;
      } else if (command.action === "stop_helper" && helper) {
        inventory.stone_axe += 1;
        helper = null;
      } else {
        throw new Error(`Unexpected command: ${command.action}`);
      }
      version += 1;
      await route.fulfill({ json: snapshot() });
    } else if (path === "/api/health") {
      await route.fulfill({ json: { status: "ok", database: { status: "online" } } });
    } else {
      await route.fulfill({ status: 404, json: { message: "Not available in test" } });
    }
  });
  await page.goto("/");
  await expect(page.locator(".world-name-layer span").first()).toBeAttached({ timeout: 30_000 });
  const playerTab = page.getByRole("tab", { name: /^Player/ });
  const npcTab = page.getByRole("tab", { name: /^NPC jobs/ });
  await expect(playerTab).toHaveAttribute("aria-selected", "true");
  await playerTab.focus();
  await page.keyboard.press("ArrowRight");
  await expect(npcTab).toBeFocused();
  await expect(npcTab).toHaveAttribute("aria-selected", "true");
  const tools = page.getByRole("region", { name: "NPC assignment tools" });
  await expect(tools).toContainText("Craft more tools in Backpack");
  await expect(tools).toContainText("Stone axe: Bag: 2 · Equipped: 0 · NPC holding: 0");
  await expect(tools).toContainText("Stone pickaxe: Bag: 1 · Equipped: 1 · NPC holding: 0");
  await expect(tools).toContainText("Garden hoe: Bag: 0 · Equipped: 0 · NPC holding: 1 (An)");
  await page.getByRole("button", { name: /Ask Duy to gather wood/ }).click();
  await expect(tools).toContainText("Stone axe: Bag: 1 · Equipped: 0 · NPC holding: 1 (Duy)");
  await page.getByRole("button", { name: /Backpack Tab/ }).click();
  await page.getByRole("tab", { name: "Crafting" }).click();
  const axeRecipe = page.locator("#inventory-crafting li").filter({ hasText: "Stone axe" });
  await expect(axeRecipe.getByRole("button", { name: "Craft", exact: true })).toBeEnabled();
  await axeRecipe.getByRole("button", { name: "Craft", exact: true }).click();
  await page.getByRole("button", { name: "Close backpack" }).click();
  await expect(tools).toContainText("Stone axe: Bag: 2 · Equipped: 0 · NPC holding: 1 (Duy)");
  await page.getByRole("button", { name: /Stop the assignment and retrieve the tool/ }).click();
  await expect(tools).toContainText("Stone axe: Bag: 3 · Equipped: 0 · NPC holding: 0");
  await playerTab.click();
  await expect(tools).toBeHidden();
  await npcTab.click();
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(tools).toBeVisible();
  await expect(tools).toContainText("Garden hoe: Bag: 0 · Equipped: 0 · NPC holding: 1 (An)");
});
