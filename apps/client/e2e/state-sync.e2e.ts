import { expect, test } from "@playwright/test";

for (const changed of [false, true]) {
  test(`voyage button ${changed ? "does not retry after another move" : "retries an unchanged voyage"}`, async ({ page }) => {
    const original = snapshot(1, 1);
    const initial = {
      ...original, islandLevel: 30,
      state: {
        ...original.state, islandLevel: 30,
        flags: { q30_depart: true, q30SailAt: 123 },
        quests: { Q30: { status: "ACTIVE", objectiveStep: 22, data: {} } },
        voyage: { phase: "returning", x: 4, y: 1 },
      },
    };
    const refreshed = {
      ...initial, stateVersion: 2,
      state: { ...initial.state, voyage: { ...initial.state.voyage, x: changed ? 3.75 : 4 } },
    };
    const commands: Array<{ requestId: string; expectedVersion: number }> = [];
    let stateRequests = 0;
    await page.addInitScript(() => localStorage.setItem("island.language", "en"));
    await page.routeWebSocket("**/api/socket.io/**", (socket) => socket.close());
    await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/api/auth/me") {
        await route.fulfill({ json: { account: { id: "preview", username: "preview", characterName: "Mai" } } });
      } else if (path === "/api/game/state") {
        await route.fulfill({ json: ++stateRequests === 1 ? initial : refreshed });
      } else if (path === "/api/game/heartbeat") {
        await route.fulfill({ json: initial });
      } else if (path === "/api/game/command") {
        commands.push(route.request().postDataJSON() as { requestId: string; expectedVersion: number });
        if (commands.length === 1) {
          await route.fulfill({ status: 409, json: { code: "STATE_CONFLICT", message: "State changed" } });
        } else {
          await route.fulfill({ status: 201, json: {
            ...refreshed, stateVersion: 3,
            state: { ...refreshed.state, voyage: { ...refreshed.state.voyage, x: 3.75 } },
          } });
        }
      } else if (path === "/api/health") {
        await route.fulfill({ json: { status: "ok", database: { status: "ready" } } });
      } else {
        await route.fulfill({ status: 404, json: { message: "Not available in test" } });
      }
    });
    await page.goto("/");
    await expect(page.locator(".world-name-layer span").first()).toBeAttached({ timeout: 30_000 });
    await page.getByRole("region", { name: "Tutorial voyage" }).getByRole("button", { name: "West", exact: true }).click();
    if (changed) {
      await expect(page.locator(".global-alert")).toBeVisible();
      expect(commands).toHaveLength(1);
    } else {
      await expect.poll(() => commands.length).toBe(2);
      expect(commands[1]).toMatchObject({ requestId: commands[0].requestId, expectedVersion: 2 });
      await expect(page.locator(".global-alert")).toHaveCount(0);
    }
  });
}

function snapshot(version: number, step: number) {
  return {
    stateVersion: version,
    islandLevel: 1,
    state: {
      schemaVersion: 1,
      profile: { gender: "female", landingRegion: "west" },
      position: { x: -78, z: 0 },
      islandLevel: 1,
      inventory: { fiber: 6 },
      structures: [],
      flags: { starterCacheOpened: true, campChosen: step >= 2, campRegion: "west" },
      quests: { Q01: { status: "ACTIVE", objectiveStep: step, data: {} } },
      projectEscrow: {},
      storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
    },
  };
}

for (const trigger of ["conflict", "manual"] as const) {
  test(`${trigger} refresh does not overwrite a newer heartbeat`, async ({ page }) => {
    let releaseHeartbeat!: () => void;
    let releaseRefresh!: () => void;
    let refreshStarted!: () => void;
    const heartbeat = new Promise<void>((resolve) => { releaseHeartbeat = resolve; });
    const refresh = new Promise<void>((resolve) => { releaseRefresh = resolve; });
    const refreshing = new Promise<void>((resolve) => { refreshStarted = resolve; });
    let stateRequests = 0;
    await page.addInitScript(() => localStorage.setItem("island.language", "en"));
    await page.routeWebSocket("**/api/socket.io/**", (socket) => socket.close());
    await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/api/auth/me") {
        await route.fulfill({ json: { account: { id: "preview", username: "preview", characterName: "Mai" } } });
      } else if (path === "/api/game/state") {
        stateRequests += 1;
        if (stateRequests > 1) {
          refreshStarted();
          await refresh;
        }
        await route.fulfill({ json: snapshot(1, 1) });
      } else if (path === "/api/game/heartbeat") {
        await heartbeat;
        await route.fulfill({ json: snapshot(2, 2) });
      } else if (path === "/api/game/command") {
        await route.fulfill({ status: 409, json: { code: "STATE_CONFLICT", message: "State changed" } });
      } else if (path === "/api/health") {
        await route.fulfill({ json: { status: "ok", database: { status: "ready" } } });
      } else {
        await route.fulfill({ status: 404, json: { message: "Not available in test" } });
      }
    });
    await page.goto("/");
    await expect(page.getByRole("button", { name: /Q01 · 1\/6/ })).toBeVisible();
    if (trigger === "conflict") {
      await expect(page.locator(".world-name-layer span").first()).toBeAttached({ timeout: 30_000 });
      await page.getByRole("button", { name: /Backpack Tab/ }).click();
      await page.getByRole("tab", { name: "Crafting" }).click();
      await page.locator("#inventory-crafting li").filter({ hasText: "Twist rope" })
        .getByRole("button", { name: "Craft", exact: true }).click();
    } else {
      await page.getByRole("button", { name: "Reload progress" }).click();
    }
    await refreshing;
    releaseHeartbeat();
    await expect(page.getByRole("button", { name: /Q01 · 2\/6/ })).toBeVisible();
    const refreshed = page.waitForResponse((response) => response.url().endsWith("/api/game/state"));
    releaseRefresh();
    await refreshed;
    await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    if (trigger === "conflict") await expect(page.locator(".global-alert")).toBeVisible();
    else await expect(page.getByRole("button", { name: "Reload progress" })).toBeEnabled();
    await expect(page.getByRole("button", { name: /Q01 · 2\/6/ })).toBeVisible();
  });
}

test("reconnection refreshes progress and reports movement and refresh failures", async ({ page }) => {
  let stateRequests = 0;
  let connections = 0;
  let closeCurrent!: () => void;
  await page.addInitScript(() => localStorage.setItem("island.language", "en"));
  await page.routeWebSocket("**/api/socket.io/**", (socket) => {
    connections += 1;
    closeCurrent = () => socket.close();
    socket.send('0{"sid":"engine","upgrades":[],"pingInterval":25000,"pingTimeout":20000,"maxPayload":1000000}');
    socket.onMessage((message) => {
      if (typeof message !== "string") return;
      if (message === "40") socket.send('40{"sid":"socket"}');
      const command = message.match(/^42(\d+)(\[.*\])$/);
      if (!command) return;
      const [event] = JSON.parse(command[2]) as [string];
      if (event === "player:move") socket.send(`43${command[1]}[{"ok":false,"error":"denied"}]`);
    });
  });
  await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") {
      await route.fulfill({ json: { account: { id: "preview", username: "preview", characterName: "Mai" } } });
    } else if (path === "/api/game/state") {
      stateRequests += 1;
      if (stateRequests > 2) await route.fulfill({ status: 500, json: { message: "Refresh failed" } });
      else await route.fulfill({ json: stateRequests === 1 ? snapshot(1, 1) : snapshot(2, 2) });
    } else if (path === "/api/game/heartbeat") {
      await route.fulfill({ json: snapshot(1, 1) });
    } else if (path === "/api/health") {
      await route.fulfill({ json: { status: "ok", database: { status: "ready" } } });
    } else {
      await route.fulfill({ status: 404, json: { message: "Not available in test" } });
    }
  });
  await page.goto("/");
  await expect(page.getByRole("button", { name: /Q01 · 1\/6/ })).toBeVisible();
  await expect.poll(() => connections).toBe(1);
  const realtime = page.locator(".connection-labels [role=status]");
  await expect(realtime).toHaveText("Real-time connected");
  await page.getByLabel("Language").selectOption("vi");
  await expect(realtime).toHaveText("Đã kết nối thời gian thực");
  await page.setViewportSize({ width: 390, height: 844 });
  const bounds = await realtime.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(390);
  const logoutBounds = await page.getByRole("button", { name: /preview · Thoát/ }).boundingBox();
  expect(logoutBounds).not.toBeNull();
  expect(logoutBounds!.x + logoutBounds!.width).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByLabel("Ngôn ngữ").selectOption("en");
  await expect(page.locator(".world-name-layer span").first()).toBeAttached({ timeout: 30_000 });
  closeCurrent();
  await expect(realtime).toHaveText("Real-time disconnected");
  await expect.poll(() => connections, { timeout: 15_000 }).toBeGreaterThan(1);
  await expect(realtime).toHaveText("Real-time connected");
  await expect(page.getByRole("button", { name: /Q01 · 2\/6/ })).toBeVisible({ timeout: 15_000 });
  expect(stateRequests).toBe(2);
  await page.locator("canvas").focus();
  await page.keyboard.down("w");
  await expect(page.locator(".global-alert")).toContainText("The server did not confirm movement");
  await page.keyboard.up("w");
  await page.getByRole("button", { name: "Dismiss" }).click();
  closeCurrent();
  await expect(page.locator(".global-alert")).toContainText("Refresh failed", { timeout: 15_000 });
  await expect(page.getByRole("button", { name: /Q01 · 2\/6/ })).toBeVisible();
});

test("returning to the tab refreshes progress without sending a heartbeat", async ({ page }) => {
  let stateRequests = 0;
  let heartbeatRequests = 0;
  await page.addInitScript(() => localStorage.setItem("island.language", "en"));
  await page.routeWebSocket("**/api/socket.io/**", (socket) => socket.close());
  await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") {
      await route.fulfill({ json: { account: { id: "preview", username: "preview", characterName: "Mai" } } });
    } else if (path === "/api/game/state") {
      stateRequests += 1;
      if (stateRequests > 2) await route.fulfill({ status: 500, json: { message: "Refresh failed" } });
      else await route.fulfill({ json: stateRequests === 1 ? snapshot(1, 1) : snapshot(2, 2) });
    } else if (path === "/api/game/heartbeat") {
      heartbeatRequests += 1;
      await route.fulfill({ json: snapshot(1, 1) });
    } else if (path === "/api/health") {
      await route.fulfill({ json: { status: "ok", database: { status: "ready" } } });
    } else {
      await route.fulfill({ status: 404, json: { message: "Not available in test" } });
    }
  });
  await page.goto("/");
  await expect(page.getByRole("button", { name: /Q01 · 1\/6/ })).toBeVisible();
  await expect.poll(() => heartbeatRequests).toBe(1);
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect(stateRequests).toBe(1);
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.getByRole("button", { name: /Q01 · 2\/6/ })).toBeVisible();
  expect(stateRequests).toBe(2);
  expect(heartbeatRequests).toBe(1);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.locator(".global-alert")).toContainText("Refresh failed");
  await expect(page.getByRole("button", { name: /Q01 · 2\/6/ })).toBeVisible();
});

for (const outcome of ["success", "failure"] as const) {
  test(`ignores an old heartbeat ${outcome} after logout`, async ({ page }) => {
    let releaseHeartbeat!: () => void;
    let heartbeatStarted!: () => void;
    const heartbeat = new Promise<void>((resolve) => { releaseHeartbeat = resolve; });
    const started = new Promise<void>((resolve) => { heartbeatStarted = resolve; });
    await page.addInitScript(() => localStorage.setItem("island.language", "en"));
    await page.routeWebSocket("**/api/socket.io/**", (socket) => socket.close());
    await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/api/auth/me") {
        await route.fulfill({ json: { account: { id: "preview", username: "preview", characterName: "Mai" } } });
      } else if (path === "/api/auth/logout") {
        await route.fulfill({ json: { ok: true } });
      } else if (path === "/api/game/state") {
        await route.fulfill({ json: snapshot(1, 1) });
      } else if (path === "/api/game/heartbeat") {
        heartbeatStarted();
        await heartbeat;
        if (outcome === "failure") await route.fulfill({ status: 500, json: { message: "Old heartbeat failed" } });
        else await route.fulfill({ json: { ...snapshot(2, 2), islandLevel: 9 } });
      } else if (path === "/api/health") {
        await route.fulfill({ json: { status: "ok", database: { status: "ready" } } });
      } else {
        await route.fulfill({ status: 404, json: { message: "Not available in test" } });
      }
    });
    await page.goto("/");
    await started;
    await page.getByRole("button", { name: /preview · Sign out/ }).click();
    await expect(page.getByLabel("Username")).toBeVisible();
    const response = page.waitForResponse((result) => result.url().endsWith("/api/game/heartbeat"));
    releaseHeartbeat();
    await response;
    await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await expect(page.locator(".level-chip")).toHaveText("MVP · Q01–Q30");
    await expect(page.locator(".global-alert")).toHaveCount(0);
    await expect(page.locator(".connection-labels [role=status]")).toHaveCount(0);
  });
}

for (const source of ["initial", "login", "manual"] as const) {
  for (const outcome of ["success", "failure"] as const) {
    test(`ignores ${source} snapshot ${outcome} from a previous session`, async ({ page }) => {
      let release!: () => void;
      let started!: () => void;
      const delayed = new Promise<void>((resolve) => { release = resolve; });
      const requested = new Promise<void>((resolve) => { started = resolve; });
      let account = "old";
      let stateRequests = 0;
      let newStateRequests = 0;
      await page.addInitScript(() => localStorage.setItem("island.language", "en"));
      await page.routeWebSocket("**/api/socket.io/**", (socket) => socket.close());
      await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
        const path = new URL(route.request().url()).pathname;
        if (path === "/api/auth/me") {
          if (source === "login") await route.fulfill({ status: 401, json: { message: "Not signed in" } });
          else await route.fulfill({ json: { account: { id: "old", username: "old", characterName: "Mai" } } });
        } else if (path === "/api/auth/logout") {
          await route.fulfill({ json: { ok: true } });
        } else if (path === "/api/auth/login") {
          account = (route.request().postDataJSON() as { username: string }).username;
          await route.fulfill({ json: { account: { id: account, username: account, characterName: "An" } } });
        } else if (path === "/api/game/state") {
          stateRequests += 1;
          if (account === "new") newStateRequests += 1;
          if (account === "old" && stateRequests === (source === "manual" ? 2 : 1)) {
            started();
            await delayed;
            if (outcome === "failure") await route.fulfill({ status: 500, json: { message: "Old state failed" } });
            else await route.fulfill({ json: { ...snapshot(99, 5), islandLevel: 9 } });
          } else if (account === "new" && newStateRequests > 1 && source === "manual" && outcome === "success") {
            await route.fulfill({ status: 500, json: { message: "New state failed" } });
          } else {
            await route.fulfill({ json: snapshot(1, account === "old" ? 1 : 2) });
          }
        } else if (path === "/api/game/heartbeat") {
          await route.fulfill({ json: snapshot(1, account === "old" ? 1 : 2) });
        } else if (path === "/api/health") {
          await route.fulfill({ json: { status: "ok", database: { status: "ready" } } });
        } else {
          await route.fulfill({ status: 404, json: { message: "Not available in test" } });
        }
      });
      await page.goto("/");
      if (source === "login") {
        await page.getByRole("button", { name: "Already have an account? Sign in" }).click();
        await page.getByLabel("Username").fill("old");
        await page.getByLabel(/Password/).fill("abcdefghijkl");
        await page.getByRole("button", { name: "Sign in", exact: true }).click();
      }
      if (source === "manual") {
        await expect(page.getByRole("button", { name: /Q01 · 1\/6/ })).toBeVisible();
        await page.getByRole("button", { name: "Reload progress" }).click();
      }
      await requested;
      await page.getByRole("button", { name: /old · Sign out/ }).click();
      await page.getByRole("button", { name: "Already have an account? Sign in" }).click();
      await page.getByLabel("Username").fill("new");
      await page.getByLabel(/Password/).fill("abcdefghijkl");
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await expect(page.getByRole("button", { name: /Q01 · 2\/6/ })).toBeVisible();
      if (source === "manual" && outcome === "success") {
        await page.getByRole("button", { name: "Reload progress" }).click();
        await expect(page.locator(".global-alert")).toContainText("New state failed");
      }
      const response = page.waitForResponse((result) => result.url().endsWith("/api/game/state"));
      release();
      await response;
      await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      await expect(page.getByRole("button", { name: /Q01 · 2\/6/ })).toBeVisible();
      await expect(page.locator(".level-chip")).not.toContainText("9");
      if (source === "manual" && outcome === "success") {
        await expect(page.locator(".global-alert")).toContainText("New state failed");
      } else {
        await expect(page.locator(".global-alert")).toHaveCount(0);
      }
    });
  }
}

test("ignores an old post-trade refresh after switching accounts", async ({ page }) => {
  let release!: () => void;
  let started!: () => void;
  const delayed = new Promise<void>((resolve) => { release = resolve; });
  const requested = new Promise<void>((resolve) => { started = resolve; });
  let account = "old";
  let stateRequests = 0;
  const marketSnapshot = snapshot(1, 1);
  marketSnapshot.state.flags = { ...marketSnapshot.state.flags, q30_voyage: true };
  await page.addInitScript(() => localStorage.setItem("island.language", "en"));
  await page.routeWebSocket("**/api/socket.io/**", (socket) => socket.close());
  await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") {
      await route.fulfill({ json: { account: { id: "old", username: "old", characterName: "Mai" } } });
    } else if (path === "/api/auth/logout") {
      await route.fulfill({ json: { ok: true } });
    } else if (path === "/api/auth/login") {
      account = "new";
      await route.fulfill({ json: { account: { id: "new", username: "new", characterName: "An" } } });
    } else if (path === "/api/game/state") {
      stateRequests += 1;
      if (account === "old" && stateRequests === 2) {
        started();
        await delayed;
        await route.fulfill({ json: { ...snapshot(99, 5), islandLevel: 9 } });
      } else {
        await route.fulfill({ json: account === "old" ? marketSnapshot : snapshot(1, 2) });
      }
    } else if (path === "/api/game/heartbeat") {
      await route.fulfill({ json: account === "old" ? marketSnapshot : snapshot(1, 2) });
    } else if (path === "/api/market") {
      await route.fulfill({ json: { balance: 0, listings: [], own: [], npcPrices: { fiber: 1 } } });
    } else if (path === "/api/market/npc-sales") {
      await route.fulfill({ json: { status: "sold" } });
    } else if (path === "/api/health") {
      await route.fulfill({ json: { status: "ok", database: { status: "ready" } } });
    } else {
      await route.fulfill({ status: 404, json: { message: "Not available in test" } });
    }
  });
  await page.goto("/");
  await page.getByRole("button", { name: /Harbor market/ }).click();
  await page.getByRole("button", { name: /Sell 1 Plant fiber/ }).click();
  await requested;
  await page.getByRole("button", { name: /old · Sign out/ }).click();
  await page.getByRole("button", { name: "Already have an account? Sign in" }).click();
  await page.getByLabel("Username").fill("new");
  await page.getByLabel(/Password/).fill("abcdefghijkl");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("button", { name: /Q01 · 2\/6/ })).toBeVisible();
  const response = page.waitForResponse((result) => result.url().endsWith("/api/game/state"));
  release();
  await response;
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await expect(page.getByRole("button", { name: /Q01 · 2\/6/ })).toBeVisible();
  await expect(page.locator(".level-chip")).not.toContainText("9");
});

test("ignores a late wildlife activity failure after leaving the island", async ({ page }) => {
  let releaseActivity!: () => void;
  let activityStarted!: () => void;
  const started = new Promise<void>((resolve) => { activityStarted = resolve; });
  let stateRequests = 0;
  let activeRequests = 0;
  const onIsland = snapshot(1, 1);
  onIsland.state.quests = {
    ...onIsland.state.quests,
    Q11: { status: "COMPLETED", objectiveStep: 1, data: {} },
  };
  await page.addInitScript(() => localStorage.setItem("island.language", "en"));
  await page.routeWebSocket("**/api/socket.io/**", (socket) => {
    socket.send('0{"sid":"engine","upgrades":[],"pingInterval":25000,"pingTimeout":20000,"maxPayload":1000000}');
    socket.onMessage((message) => {
      if (typeof message !== "string") return;
      if (message === "40") socket.send('40{"sid":"socket"}');
      const command = message.match(/^42(\d+)(\[.*\])$/);
      if (!command) return;
      const [event, payload] = JSON.parse(command[2]) as [string, { active?: boolean }];
      if (event !== "wildlife:activity") return;
      if (payload.active && ++activeRequests === 1) {
        socket.send(`43${command[1]}[{"ok":false,"error":"Activity failed"}]`);
      } else if (payload.active && !releaseActivity) {
        releaseActivity = () => socket.send(`43${command[1]}[{"ok":false,"error":"Old activity failed"}]`);
        activityStarted();
      } else {
        socket.send(`43${command[1]}[{"ok":true,"data":null}]`);
      }
    });
  });
  await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") {
      await route.fulfill({ json: { account: { id: "preview", username: "preview", characterName: "Mai" } } });
    } else if (path === "/api/game/state") {
      stateRequests += 1;
      await route.fulfill({ json: stateRequests === 1 ? onIsland : {
        ...onIsland, stateVersion: 2,
        state: { ...onIsland.state, voyage: { phase: "outbound", x: 0, y: 0 } },
      } });
    } else if (path === "/api/game/heartbeat") {
      await route.fulfill({ json: onIsland });
    } else if (path === "/api/health") {
      await route.fulfill({ json: { status: "ok", database: { status: "ready" } } });
    } else {
      await route.fulfill({ status: 404, json: { message: "Not available in test" } });
    }
  });
  await page.goto("/");
  await expect(page.locator(".global-alert")).toContainText("Activity failed");
  await page.getByRole("button", { name: "Dismiss" }).click();
  await started;
  await page.getByRole("button", { name: "Reload progress" }).click();
  await expect(page.getByText("Tutorial voyage", { exact: true })).toBeVisible();
  releaseActivity();
  await page.evaluate(() => new Promise<void>((resolve) => setTimeout(resolve, 200)));
  await expect(page.locator(".global-alert")).toHaveCount(0);
});

test("applies newer realtime snapshots and ignores stale or equal versions", async ({ page }) => {
  let sendState!: (value: unknown) => void;
  await page.addInitScript(() => localStorage.setItem("island.language", "en"));
  await page.routeWebSocket("**/api/socket.io/**", (socket) => {
    sendState = (value) => socket.send(`42${JSON.stringify(["game:state", value])}`);
    socket.send('0{"sid":"engine","upgrades":[],"pingInterval":25000,"pingTimeout":20000,"maxPayload":1000000}');
    socket.onMessage((message) => {
      if (message === "40") socket.send('40{"sid":"socket"}');
    });
  });
  await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") {
      await route.fulfill({ json: { account: { id: "preview", username: "preview", characterName: "Mai" } } });
    } else if (path === "/api/game/state" || path === "/api/game/heartbeat") {
      await route.fulfill({ json: snapshot(1, 1) });
    } else if (path === "/api/health") {
      await route.fulfill({ json: { status: "ok", database: { status: "ready" } } });
    } else {
      await route.fulfill({ status: 404, json: { message: "Not available in test" } });
    }
  });
  await page.goto("/");
  await expect(page.getByRole("button", { name: /Q01 · 1\/6/ })).toBeVisible();
  await expect(page.locator(".connection-labels [role=status]")).toHaveText("Real-time connected");
  sendState(snapshot(2, 2));
  await expect(page.getByRole("button", { name: /Q01 · 2\/6/ })).toBeVisible();
  sendState(snapshot(1, 1));
  sendState(snapshot(2, 1));
  sendState({ invalid: true });
  await expect(page.locator(".global-alert")).toContainText("invalid island state");
  await expect(page.getByRole("button", { name: /Q01 · 2\/6/ })).toBeVisible();
  await page.getByRole("button", { name: "Dismiss" }).click();
  sendState({ ...snapshot(3, 3), islandLevel: 3 });
  await expect(page.locator(".level-chip")).toHaveText("ISLAND LEVEL 3");
});

test("an initial snapshot cannot overwrite newer realtime progress", async ({ page }) => {
  let sendState!: (value: unknown) => void;
  let releaseState!: () => void;
  let stateStarted!: () => void;
  const delayed = new Promise<void>((resolve) => { releaseState = resolve; });
  const started = new Promise<void>((resolve) => { stateStarted = resolve; });
  await page.addInitScript(() => localStorage.setItem("island.language", "en"));
  await page.routeWebSocket("**/api/socket.io/**", (socket) => {
    sendState = (value) => socket.send(`42${JSON.stringify(["game:state", value])}`);
    socket.send('0{"sid":"engine","upgrades":[],"pingInterval":25000,"pingTimeout":20000,"maxPayload":1000000}');
    socket.onMessage((message) => {
      if (message === "40") socket.send('40{"sid":"socket"}');
    });
  });
  await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") {
      await route.fulfill({ json: { account: { id: "preview", username: "preview", characterName: "Mai" } } });
    } else if (path === "/api/game/state") {
      stateStarted();
      await delayed;
      await route.fulfill({ json: snapshot(1, 1) });
    } else if (path === "/api/game/heartbeat") {
      await route.fulfill({ json: snapshot(1, 1) });
    } else if (path === "/api/health") {
      await route.fulfill({ json: { status: "ok", database: { status: "ready" } } });
    } else {
      await route.fulfill({ status: 404, json: { message: "Not available in test" } });
    }
  });
  await page.goto("/");
  await started;
  await expect(page.locator(".connection-labels [role=status]")).toHaveText("Real-time connected");
  sendState(snapshot(2, 2));
  await expect(page.getByRole("button", { name: /Q01 · 2\/6/ })).toBeVisible();
  const response = page.waitForResponse((result) => result.url().endsWith("/api/game/state"));
  releaseState();
  await response;
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await expect(page.getByRole("button", { name: /Q01 · 2\/6/ })).toBeVisible();
});

test("market changes and reconnection refresh the overview without stale overwrites", async ({ page }) => {
  let sendChange!: () => void;
  let disconnect!: () => void;
  let releaseOld!: () => void;
  let oldStarted!: () => void;
  const delayed = new Promise<void>((resolve) => { releaseOld = resolve; });
  const started = new Promise<void>((resolve) => { oldStarted = resolve; });
  let phase: "initial" | "old" | "new" | "failure" | "reconnected" = "initial";
  const marketSnapshot = snapshot(1, 1);
  marketSnapshot.state.flags = { ...marketSnapshot.state.flags, q30_voyage: true };
  await page.addInitScript(() => localStorage.setItem("island.language", "en"));
  await page.routeWebSocket("**/api/socket.io/**", (socket) => {
    sendChange = () => socket.send('42["market:changed",{}]');
    disconnect = () => socket.close();
    socket.send('0{"sid":"engine","upgrades":[],"pingInterval":25000,"pingTimeout":20000,"maxPayload":1000000}');
    socket.onMessage((message) => {
      if (typeof message !== "string") return;
      if (message === "40") socket.send('40{"sid":"socket"}');
      const command = message.match(/^42(\d+)(\[.*\])$/);
      if (!command) return;
      const [event] = JSON.parse(command[2]) as [string];
      if (event === "harbor:join") socket.send(`43${command[1]}[{"ok":true,"data":{"joined":true,"x":0,"z":0,"revision":0}}]`);
      else if (event === "harbor:list") socket.send(`43${command[1]}[{"ok":true,"data":[]}]`);
      else if (event === "market:subscribe") socket.send(`43${command[1]}[{"ok":true,"data":{"subscribed":true}}]`);
      else socket.send(`43${command[1]}[{"ok":true,"data":null}]`);
    });
  });
  await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") {
      await route.fulfill({ json: { account: { id: "preview", username: "preview", characterName: "Mai" } } });
    } else if (path === "/api/game/state" || path === "/api/game/heartbeat") {
      await route.fulfill({ json: marketSnapshot });
    } else if (path === "/api/market") {
      const current = phase;
      if (current === "old") {
        oldStarted();
        await delayed;
      }
      if (current === "failure") {
        await route.fulfill({ status: 500, json: { message: "Market refresh failed" } });
      } else {
        const balance = current === "initial" ? 0 : current === "old" ? 10 : current === "new" ? 20 : 30;
        await route.fulfill({ json: { balance, listings: [], own: [], npcPrices: {} } });
      }
    } else if (path === "/api/health") {
      await route.fulfill({ json: { status: "ok", database: { status: "ready" } } });
    } else {
      await route.fulfill({ status: 404, json: { message: "Not available in test" } });
    }
  });
  await page.goto("/");
  await expect(page.locator(".connection-labels [role=status]")).toHaveText("Real-time connected");
  await page.getByRole("button", { name: /Harbor market/ }).click();
  await expect(page.getByText("Harbor coins: 0")).toBeVisible();
  phase = "old";
  sendChange();
  await started;
  phase = "new";
  sendChange();
  await expect(page.getByText("Harbor coins: 20")).toBeVisible();
  const response = page.waitForResponse((result) => result.url().endsWith("/api/market"));
  releaseOld();
  await response;
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await expect(page.getByText("Harbor coins: 20")).toBeVisible();
  phase = "failure";
  sendChange();
  await expect(page.getByText("Market refresh failed")).toBeVisible();
  phase = "reconnected";
  disconnect();
  await expect(page.getByText("Harbor coins: 30")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Market refresh failed")).toHaveCount(0);
});

test("market subscriptions report failures, retry, and refresh after joining", async ({ page }) => {
  let releaseJoin!: () => void;
  let sendChange!: () => void;
  let subscriptions = 0;
  let unsubscriptions = 0;
  let rejectSubscriptions = true;
  let balance = 0;
  const marketSnapshot = snapshot(1, 1);
  marketSnapshot.state.flags = { ...marketSnapshot.state.flags, q30_voyage: true };
  await page.addInitScript(() => localStorage.setItem("island.language", "en"));
  await page.routeWebSocket("**/api/socket.io/**", (socket) => {
    sendChange = () => socket.send('42["market:changed",{}]');
    socket.send('0{"sid":"engine","upgrades":[],"pingInterval":25000,"pingTimeout":20000,"maxPayload":1000000}');
    socket.onMessage((message) => {
      if (typeof message !== "string") return;
      if (message === "40") socket.send('40{"sid":"socket"}');
      const command = message.match(/^42(\d+)(\[.*\])$/);
      if (!command) {
        if (message.includes('"market:unsubscribe"')) unsubscriptions += 1;
        return;
      }
      const [event] = JSON.parse(command[2]) as [string];
      if (event === "market:subscribe") {
        subscriptions += 1;
        if (rejectSubscriptions) {
          socket.send(`43${command[1]}[{"ok":false,"error":"Subscription denied","code":"MARKET_UNAVAILABLE","params":{}}]`);
        } else {
          releaseJoin = () => socket.send(`43${command[1]}[{"ok":true,"data":{"subscribed":true}}]`);
        }
      } else if (event === "harbor:join") {
        socket.send(`43${command[1]}[{"ok":true,"data":{"joined":true,"x":0,"z":0,"revision":0}}]`);
      } else if (event === "harbor:list") {
        socket.send(`43${command[1]}[{"ok":true,"data":[]}]`);
      } else {
        socket.send(`43${command[1]}[{"ok":true,"data":null}]`);
      }
    });
  });
  await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") {
      await route.fulfill({ json: { account: { id: "preview", username: "preview", characterName: "Mai" } } });
    } else if (path === "/api/game/state" || path === "/api/game/heartbeat") {
      await route.fulfill({ json: marketSnapshot });
    } else if (path === "/api/market") {
      await route.fulfill({ json: { balance, listings: [], own: [], npcPrices: {} } });
    } else if (path === "/api/health") {
      await route.fulfill({ json: { status: "ok", database: { status: "ready" } } });
    } else {
      await route.fulfill({ status: 404, json: { message: "Not available in test" } });
    }
  });
  await page.goto("/");
  await expect(page.locator(".connection-labels [role=status]")).toHaveText("Real-time connected");
  await page.getByRole("button", { name: /Harbor market/ }).click();
  await expect(page.getByText("Harbor coins: 0")).toBeVisible();
  await expect(page.getByText(/Live market updates unavailable/)).toBeVisible();
  const previousSubscriptions = subscriptions;
  rejectSubscriptions = false;
  await page.getByRole("button", { name: "Retry market updates" }).click();
  await expect.poll(() => subscriptions).toBeGreaterThan(previousSubscriptions);
  balance = 10;
  releaseJoin();
  await expect(page.getByText("Harbor coins: 10")).toBeVisible();
  await expect(page.getByText(/Live market updates unavailable/)).toHaveCount(0);
  balance = 20;
  sendChange();
  await expect(page.getByText("Harbor coins: 20")).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect.poll(() => unsubscriptions).toBeGreaterThanOrEqual(2);
});
