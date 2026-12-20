import { expect, test } from "@playwright/test";
import { campSitePosition, LATER_QUEST_POINTS } from "../src/shared/game-data/world-layout";

for (const kind of ["equip", "unequip", "deposit-one", "deposit-all", "withdraw-one", "withdraw-all", "rest"] as const) {
  const scenarios = kind === "deposit-all"
    ? ["unchanged", "changed", "storage-full", "second-conflict"] as const
    : ["unchanged", "changed"] as const;
  for (const scenario of scenarios) {
    test(`${kind} ${scenario} after conflict`, async ({ page }) => {
      const storage = kind.startsWith("deposit") || kind.startsWith("withdraw");
      const action = kind === "equip" ? "equip_item"
        : kind === "unequip" ? "unequip_item"
        : kind.startsWith("deposit") ? "waystation_deposit"
        : kind.startsWith("withdraw") ? "waystation_withdraw" : "rest_at_camp";
      const point = storage ? LATER_QUEST_POINTS.flood : campSitePosition("west", "shelter");
      const initial = {
        stateVersion: 1, islandLevel: kind === "rest" ? 1 : 15,
        state: {
          schemaVersion: 1,
          profile: { gender: "female", landingRegion: "west" },
          position: { x: point.x, z: point.z },
          islandLevel: kind === "rest" ? 1 : 15,
          inventory: { wood: 5, stone_axe: 1 },
          equipment: { head: null, body: "life_vest", legs: "cloth_pants", feet: "cloth_shoes", hand: kind === "unequip" ? "stone_pickaxe" : null, back: "small_bag" },
          waystationStorage: { wood: 5 },
          structures: ["shelter", "campfire", "waystation"],
          flags: {
            starterCacheOpened: true, campChosen: true, campRegion: "west",
            axeCrafted: true, shelterBuilt: true, campfireLit: true,
          },
          quests: {
            Q01: { status: kind === "rest" ? "ACTIVE" : "COMPLETED", objectiveStep: 5, data: {} },
            Q02: { status: "AVAILABLE", objectiveStep: 0, data: {} },
          },
          projectEscrow: {},
          storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
        },
      };
      const fresh = structuredClone(initial);
      fresh.stateVersion = 2;
      if (scenario === "changed") {
        if (kind === "equip") fresh.state.inventory.stone_axe = 0;
        if (kind === "unequip") fresh.state.equipment.hand = "stone_axe";
        if (kind.startsWith("deposit")) fresh.state.inventory.wood = 4;
        if (kind.startsWith("withdraw")) fresh.state.waystationStorage.wood = 4;
        if (kind === "rest") fresh.state.quests.Q01.objectiveStep = 6;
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
          if (commands.length === 1 || scenario === "second-conflict") {
            await route.fulfill({ status: 409, json: { code: "STATE_CONFLICT", message: "State changed" } });
          } else if (scenario === "storage-full") {
            await route.fulfill({ status: 409, json: { code: "STORAGE_FULL", message: "Storage is full" } });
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
      if (kind === "rest") {
        await page.getByRole("button", { name: /Rest at camp/ }).click();
      } else {
        await page.getByRole("button", { name: /Backpack Tab/ }).click();
        if (kind === "unequip") {
          await page.locator(".equipment-slot.area-hand").click();
        } else if (kind.startsWith("withdraw")) {
          await page.getByRole("button", { name: kind === "withdraw-one" ? "Withdraw 1" : "Withdraw all" }).click();
        } else {
          await page.locator(`.bag-slot[title='${kind === "equip" ? "Stone axe" : "Wood"}']`).first().click();
          await page.getByRole("button", { name: kind === "equip" ? "Equip to Hand" : kind === "deposit-one" ? "Deposit 1" : "Deposit all" }).click();
        }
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
