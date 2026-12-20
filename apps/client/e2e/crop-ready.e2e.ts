import { expect, test } from "@playwright/test";

test("ripe crop signals animate and disappear when crops are harvested", async ({ page }) => {
  const snapshot = {
    stateVersion: 1,
    islandLevel: 10,
    state: {
      schemaVersion: 1, profile: { gender: "female", landingRegion: "west" },
      position: { x: -74, z: 0 }, islandLevel: 10, inventory: {},
      structures: ["garden_bed", "expanded_garden", "greenhouse"],
      flags: { campChosen: true, campRegion: "west", ex09_plot_choice: "west" },
      farm: { planted: true, watered: true, growthSeconds: 1799 },
      nativeFarm: { planted: true, watered: true, growthSeconds: 1799 },
      greenhouse: { planted: true, watered: true, growthSeconds: 119 },
      quests: { Q07: { status: "COMPLETED", objectiveStep: 6, data: {} } },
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
  await expect(page.locator(".world-name-layer span").first()).toBeAttached({ timeout: 30_000 });

  const signals = () => page.evaluate(async () => {
    const url = performance.getEntriesByType("resource").map((entry) => entry.name)
      .find((name) => name.includes("/@babylonjs_core.js?"));
    if (!url) throw new Error("Babylon scene module was not loaded");
    const core: {
      EngineStore: {
        Instances: Array<{ scenes: Array<{
          getTransformNodeByName(name: string): {
            isEnabled(): boolean; rotation: { y: number };
          } | null;
        }> }>;
      };
    } = await import(/* @vite-ignore */ url);
    const scene = core.EngineStore.Instances.flatMap((engine) => engine.scenes)
      .find((candidate) => candidate.getTransformNodeByName("crop-ready-0"));
    if (!scene) throw new Error("Island scene was not found");
    return [0, 1, 2, 3].map((index) => {
      const signal = scene.getTransformNodeByName(`crop-ready-${index}`);
      if (!signal) throw new Error(`Crop signal ${index} was not found`);
      return { enabled: signal.isEnabled(), rotation: signal.rotation.y };
    });
  });
  expect((await signals()).map((signal) => signal.enabled)).toEqual([false, false, false, false]);
  snapshot.stateVersion += 1;
  snapshot.state.farm.growthSeconds = 1800;
  snapshot.state.nativeFarm.growthSeconds = 1800;
  snapshot.state.greenhouse.growthSeconds = 120;
  await page.getByRole("button", { name: "Reload progress" }).click();
  await expect.poll(async () => (await signals()).map((signal) => signal.enabled))
    .toEqual([true, true, true, true]);
  const rotation = (await signals())[0].rotation;
  await expect.poll(async () => (await signals())[0].rotation).not.toBe(rotation);

  snapshot.stateVersion += 1;
  snapshot.state.farm.planted = false;
  snapshot.state.nativeFarm.planted = false;
  snapshot.state.greenhouse.planted = false;
  await page.getByRole("button", { name: "Reload progress" }).click();
  await expect.poll(async () => (await signals()).map((signal) => signal.enabled))
    .toEqual([false, false, false, false]);
});
