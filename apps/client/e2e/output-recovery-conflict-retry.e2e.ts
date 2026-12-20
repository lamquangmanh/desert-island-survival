import { expect, test } from "@playwright/test";
import { campSitePosition, NATIVE_PLOTS } from "../src/shared/game-data/world-layout";

for (const kind of ["recovery", "medical", "villager", "helper", "garden", "native"] as const) {
  const scenarios = kind === "medical"
    ? ["unchanged", "changed", "missing-input", "second-conflict"] as const
    : ["unchanged", "changed"] as const;
  for (const scenario of scenarios) {
    test(`${kind} ${scenario} after conflict`, async ({ page }) => {
      const action = kind === "recovery" ? "use_recovery_item"
        : kind === "medical" ? "treat_at_medical_station"
        : kind === "villager" ? "collect_villager_output"
        : kind === "helper" ? "collect_helper_output" : "collect_gardener_output";
      const point = kind === "native" ? NATIVE_PLOTS.west
        : campSitePosition("west", kind === "medical" ? "medical_station"
          : kind === "garden" ? "garden" : "storage");
      const initial = {
        stateVersion: 1,
        islandLevel: 14,
        state: {
          schemaVersion: 1,
          profile: { gender: "female", landingRegion: "west" },
          position: { x: point.x, z: point.z },
          islandLevel: 14,
          vitals: { health: 50, stamina: 100, staminaRevision: 0 },
          inventory: { bandage: 2 },
          structures: ["shelter", "storage", "garden_bed", "medical_station"],
          flags: {
            campChosen: true, campRegion: "west", duyJoined: true,
            ex04_start: true, ex05_start: true, ex09_start: true,
            ex09_plot: true, ex09_sample: true, ex09_plot_choice: "west",
          },
          quests: {
            Q08: { status: "COMPLETED", objectiveStep: 6, data: {} },
            Q14: { status: "COMPLETED", objectiveStep: 6, data: {} },
            EX05: { status: "COMPLETED", objectiveStep: 4, data: {} },
          },
          villager: { assignment: "farm", pending: null, changeAt: null, workSeconds: 0, stored: { farm: 1, gather: 2 } },
          helper: kind === "helper"
            ? { job: "wood", tool: "stone_axe", nodeId: "tree", progressSeconds: 60, status: "finished" }
            : null,
          gardener: kind === "garden" || kind === "native"
            ? { person: "an", plot: kind === "native" ? "native" : "camp", travelSeconds: 0, preparationSeconds: 0, status: "finished" }
            : null,
          projectEscrow: {},
          storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
        },
      };
      const fresh = structuredClone(initial);
      fresh.stateVersion = 2;
      if (scenario === "missing-input") fresh.state.inventory.bandage = 0;
      if (scenario === "changed") {
        if (kind === "recovery" || kind === "medical") fresh.state.vitals.health = 75;
        if (kind === "villager") fresh.state.villager.stored.farm = 2;
        if (kind === "helper" && fresh.state.helper) fresh.state.helper.nodeId = "other";
        if ((kind === "garden" || kind === "native") && fresh.state.gardener) fresh.state.gardener.status = "growing";
      }
      let stateRequests = 0;
      const commands: Array<Record<string, unknown>> = [];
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
          } else if (scenario === "missing-input" || scenario === "second-conflict") {
            await route.fulfill({ status: 409, json: {
              code: scenario === "missing-input" ? "INSUFFICIENT_ITEMS" : "STATE_CONFLICT",
              message: "Command failed",
            } });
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
      if (kind === "recovery") {
        await page.getByRole("button", { name: /Backpack Tab/ }).click();
        await page.locator(".bag-slot[title='Bandage']").first().click();
        await page.getByRole("button", { name: "Use Bandage" }).click();
      } else {
        if (kind !== "medical") await page.getByRole("tab", { name: /NPC jobs/ }).click();
        const label = kind === "medical" ? "Treat injuries at the medical station"
          : kind === "villager" ? "Collect Duy's output from storage"
          : kind === "helper" ? "Collect materials and tool at storage"
          : kind === "garden" ? "Collect the harvest and hoe"
          : "Harvest the native plot and retrieve the hoe";
        await page.getByRole("button", { name: new RegExp(label) }).click();
      }
      if (scenario !== "changed") {
        await expect.poll(() => commands.length).toBe(2);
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
        await expect(page.locator(".global-alert")).toBeVisible();
        expect(commands).toHaveLength(1);
        await expect(page.locator(".toast-stack")).toHaveCount(0);
      }
    });
  }
}
