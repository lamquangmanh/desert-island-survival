import { expect, test } from "@playwright/test";
import { RESOURCE_NODES } from "../src/shared/game-data/world-layout";

test("representative structures and animals remain proportionate to the player", async ({ page }) => {
  const snapshot = {
    stateVersion: 1, islandLevel: 29,
    state: {
      schemaVersion: 1, profile: { gender: "female", landingRegion: "west" },
      position: { x: -74, z: 0 }, islandLevel: 29, inventory: { seed: 1 },
      structures: ["shelter", "campfire", "storage", "water_filter", "medical_station", "command_post", "fortified_house", "garden_bed", "greenhouse", "coastal_raft", "central_outpost", "shipyard", "workshop", "data_reader", "ravine_bridge", "flood_bridge", "safe_harbor", "patrol_boat"],
      flags: { campChosen: true, campRegion: "west", linhRescued: true, duyJoined: true, anRescued: true, q14_board: true, q24_bio: true },
      greenhouse: { planted: false, watered: false, growthSeconds: 0 },
      quests: { Q11: { status: "COMPLETED", objectiveStep: 6, data: {} }, Q14: { status: "ACTIVE", objectiveStep: 1, data: {} } }, projectEscrow: {},
      storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
    },
  };
  await page.addInitScript(() => localStorage.setItem("island.language", "en"));
  await page.routeWebSocket("**/api/socket.io/**", (socket) => socket.close());
  await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") await route.fulfill({ json: { account: { id: "preview", username: "preview", characterName: "Mai" } } });
    else if (path === "/api/game/state" || path === "/api/game/heartbeat") await route.fulfill({ json: snapshot });
    else if (path === "/api/game/command") {
      expect(route.request().postDataJSON().action).toBe("plant_greenhouse");
      snapshot.stateVersion += 1;
      snapshot.state.greenhouse.planted = true;
      await route.fulfill({ json: snapshot });
    } else if (path === "/api/health") await route.fulfill({ json: { status: "ok", database: { status: "online" } } });
    else await route.fulfill({ status: 404, json: { message: "Not available in test" } });
  });
  await page.goto("/");
  await expect(page.locator(".world-name-layer span").first()).toBeAttached({ timeout: 30_000 });
  const resources = Object.fromEntries(["tree", "palm", "rock", "iron", "bush", "pebbles", "driftwood", "branches"]
    .map((kind) => [kind, `node-${RESOURCE_NODES.find((node) => node.kind === kind)!.id}`]));
  const dimensions = await page.evaluate(async (resourceNames) => {
    const url = performance.getEntriesByType("resource").map((entry) => entry.name).find((name) => name.includes("/@babylonjs_core.js?"));
    if (!url) throw new Error("Babylon scene module was not loaded");
    const core = await import(/* @vite-ignore */ url);
    const scene = core.EngineStore.Instances.flatMap((engine: { scenes: unknown[] }) => engine.scenes)
      .find((candidate: { getTransformNodeByName(name: string): unknown }) => candidate.getTransformNodeByName("player"));
    if (!scene) throw new Error("Island scene was not found");
    const names = ["player", "prop-shelter", "prop-command_post", "prop-fortified_house", "prop-medical_station", "prop-planning-board", "prop-observation-station", "prop-central-outpost", "prop-shipyard", "prop-workshop", "prop-data-reader", "prop-greenhouse", "prop-rescue-raft", "prop-cave-bear", "prop-storage", "prop-campfire", "prop-water_filter", "prop-ravine-bridge", "prop-flood-bridge", "prop-safe-harbor", "prop-patrol-boat", "wild-rabbit", "wild-deer", "shore-bird", "lake-frog", "cave-bat", ...Object.values(resourceNames)];
    return Object.fromEntries(names.map((name) => {
      const node = scene.getTransformNodeByName(name) ?? scene.getMeshByName(name);
      if (!node) return [name, null];
      const bounds = node.getHierarchyBoundingVectors(true, (mesh: { isEnabled(): boolean; isVisible: boolean }) => mesh.isEnabled() && mesh.isVisible);
      return [name, { x: bounds.max.x - bounds.min.x, y: bounds.max.y - bounds.min.y, z: bounds.max.z - bounds.min.z }];
    }));
  }, resources);
  const playerHeight = dimensions.player!.y;
  expect(playerHeight).toBeGreaterThan(1.8);
  expect(dimensions["prop-greenhouse"]!.y / playerHeight).toBeGreaterThan(1.1);
  for (const desk of ["prop-medical_station", "prop-planning-board", "prop-observation-station",
    "prop-central-outpost", "prop-shipyard", "prop-workshop", "prop-data-reader"]) {
    expect(dimensions[desk]!.y / playerHeight).toBeLessThan(0.65);
    expect(dimensions[desk]!.y / playerHeight).toBeGreaterThan(0.45);
  }
  expect(dimensions["prop-rescue-raft"]!.z).toBeGreaterThan(playerHeight * 1.7);
  expect(dimensions["prop-shelter"]!.y).toBeGreaterThan(playerHeight);
  expect(dimensions["prop-command_post"]!.y).toBeGreaterThan(playerHeight);
  expect(dimensions["prop-fortified_house"]!.y).toBeGreaterThan(playerHeight);
  expect(dimensions["wild-rabbit"]!.y).toBeLessThan(playerHeight * 0.5);
  expect(dimensions["wild-deer"]!.y / playerHeight).toBeGreaterThan(0.7);
  expect(dimensions["wild-deer"]!.y / playerHeight).toBeLessThan(1);
  expect(dimensions["prop-cave-bear"]!.z).toBeGreaterThan(playerHeight);
  for (const kind of ["tree", "palm"]) {
    expect(dimensions[resources[kind]]!.y / playerHeight).toBeGreaterThan(2);
    expect(dimensions[resources[kind]]!.y / playerHeight).toBeLessThan(4);
  }
  for (const kind of ["rock", "iron", "bush", "pebbles", "driftwood", "branches"]) {
    expect(dimensions[resources[kind]]!.y).toBeLessThan(playerHeight * 1.5);
  }
  for (const name of ["shore-bird", "lake-frog", "cave-bat"]) {
    expect(dimensions[name]!.y).toBeLessThan(playerHeight * 0.35);
  }
  for (const name of ["prop-storage", "prop-campfire", "prop-water_filter"]) {
    expect(dimensions[name]!.y).toBeLessThan(playerHeight);
  }
  for (const name of ["prop-ravine-bridge", "prop-flood-bridge", "prop-safe-harbor"]) {
    expect(Math.max(dimensions[name]!.x, dimensions[name]!.z)).toBeGreaterThan(playerHeight * 2);
  }
  expect(Math.max(dimensions["prop-patrol-boat"]!.x, dimensions["prop-patrol-boat"]!.z)).toBeGreaterThan(playerHeight);
  snapshot.state.position = { x: 6, z: -5 };
  await page.reload();
  await expect(page.locator(".world-name-layer span").first()).toBeAttached({ timeout: 30_000 });
  const plant = page.getByRole("button", { name: /Plant greenhouse seeds/ });
  await expect(plant).toBeEnabled();
  await plant.click();
  await expect(plant).toHaveClass(/is-near/, { timeout: 20_000 });
  const response = page.waitForResponse((result) => result.url().endsWith("/api/game/command"));
  await plant.click();
  expect((await response).status()).toBe(200);
});
