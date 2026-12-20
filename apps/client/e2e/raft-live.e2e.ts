import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { expect, test } from "@playwright/test";
import { LAGOON_CENTER, LATER_QUEST_POINTS } from "../src/shared/game-data/world-layout";
import type { IslandState } from "../../server/src/game/island-state";

interface DatabaseClient {
  connect(): Promise<void>;
  query(sql: string, values: unknown[]): Promise<{ rowCount: number | null; rows: { state: IslandState }[] }>;
  end(): Promise<void>;
}

test("Q22 manual raft coasts after releasing movement", async ({ page }) => {
  test.setTimeout(90_000);
  test.skip(process.env.ISLAND_LIVE_E2E !== "1", "Requires an isolated test backend.");
  const url = process.env.TEST_DATABASE_URL;
  if (!url || !process.env.ISLAND_API_PROXY_TARGET || !/^\/copilot_[a-f0-9]+_test$/.test(new URL(url).pathname))
    throw new Error("An isolated test backend is required");
  await page.addInitScript(() => localStorage.setItem("island.language", "en"));
  await page.goto("/");
  await page.getByLabel("Username").fill(`raft_motion_${randomBytes(8).toString("hex")}`);
  await page.getByLabel("Character name").fill("Raft Explorer");
  await page.getByLabel("Password").fill("test password for island");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByLabel("Landing region")).toBeVisible();
  const { account } = await (await page.request.get("/api/auth/me")).json() as { account: { id: string } };
  const { Client } = createRequire(new URL("../../server/package.json", import.meta.url))("pg") as {
    Client: new (options: { connectionString: string }) => DatabaseClient;
  };
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    const result = await client.query("SELECT state FROM island_states WHERE account_id = $1", [account.id]);
    if (result.rowCount !== 1) throw new Error("Test account has no island.");
    const state = result.rows[0].state;
    state.profile = { gender: "female", landingRegion: "west" };
    state.position = LAGOON_CENTER;
    state.islandLevel = 21;
    state.structures.push("coastal_raft");
    Object.assign(state.flags, {
      starterCacheOpened: true, campChosen: true, campRegion: "west",
      q14_board: true, q14RaftInitialized: true, q14OnRaft: true,
      q22_prepare: true, q22TransportInitialized: true,
    });
    for (let level = 1; level <= 21; level++) state.quests[`Q${String(level).padStart(2, "0")}`].status = "COMPLETED";
    state.quests.Q22.status = "ACTIVE";
    await client.query("UPDATE island_states SET state = $1, island_level = 21 WHERE account_id = $2", [state, account.id]);
  } finally { await client.end(); }
  await page.reload();
  await expect(page.locator(".world-name-layer span").first()).toBeAttached({ timeout: 30_000 });
  await expect(page.locator(".scene-status")).toBeHidden({ timeout: 30_000 });
  const position = async () => {
    const result = await (await page.request.get("/api/game/state")).json() as { state: IslandState };
    return result.state.position!;
  };
  const start = await position();
  await page.locator("canvas").first().focus();
  await page.keyboard.down("w");
  await expect.poll(async () => {
    const now = await position();
    return Math.hypot(now.x - start.x, now.z - start.z);
  }, { timeout: 15_000 }).toBeGreaterThan(0.7);
  await page.keyboard.up("w");
  const released = await position();
  await expect.poll(async () => {
    const now = await position();
    return Math.hypot(now.x - released.x, now.z - released.z);
  }, { timeout: 5_000 }).toBeGreaterThan(0.2);
  await page.locator("canvas").first().blur();
  await page.waitForTimeout(500);
  const blurred = await position();
  await page.waitForTimeout(700);
  const stopped = await position();
  expect(Math.hypot(stopped.x - blurred.x, stopped.z - blurred.z)).toBeLessThan(0.05);
});

test("Q16 auto-travel returns from the tablet to An", async ({ page }) => {
  test.setTimeout(120_000);
  test.skip(process.env.ISLAND_LIVE_E2E !== "1", "Requires an isolated test backend.");
  const url = process.env.TEST_DATABASE_URL;
  if (!url || !process.env.ISLAND_API_PROXY_TARGET || !/^\/copilot_[a-f0-9]+_test$/.test(new URL(url).pathname))
    throw new Error("An isolated test backend is required");
  await page.addInitScript(() => localStorage.setItem("island.language", "en"));
  await page.goto("/");
  await page.getByLabel("Username").fill(`route_${randomBytes(8).toString("hex")}`);
  await page.getByLabel("Character name").fill("Route Explorer");
  await page.getByLabel("Password").fill("test password for island");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByLabel("Landing region")).toBeVisible();
  const { account } = await (await page.request.get("/api/auth/me")).json() as { account: { id: string } };
  const { Client } = createRequire(new URL("../../server/package.json", import.meta.url))("pg") as {
    Client: new (options: { connectionString: string }) => DatabaseClient;
  };
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    const result = await client.query("SELECT state FROM island_states WHERE account_id = $1", [account.id]);
    if (result.rowCount !== 1) throw new Error("Test account has no island.");
    const state = result.rows[0].state;
    state.profile = { gender: "female", landingRegion: "west" };
    state.position = LATER_QUEST_POINTS.tablet;
    state.islandLevel = 15;
    state.structures.push("coastal_raft", "ravine_bridge", "workshop", "generator");
    Object.assign(state.flags, {
      starterCacheOpened: true, campChosen: true, campRegion: "west",
      linhRescued: true, duyJoined: true, anRescued: true,
      q16_survey: true, q16_symbol_a: true, q16_symbol_b: true, q16_symbol_c: true,
    });
    for (let level = 1; level <= 15; level++) state.quests[`Q${String(level).padStart(2, "0")}`].status = "COMPLETED";
    state.quests.Q16.status = "ACTIVE";
    await client.query("UPDATE island_states SET state = $1, island_level = 15 WHERE account_id = $2", [state, account.id]);
  } finally { await client.end(); }
  await page.reload();
  await expect(page.locator(".scene-status")).toBeHidden({ timeout: 30_000 });
  const button = page.locator("button.action-button").filter({
    has: page.getByText("Ask An to interpret the symbols", { exact: true }),
  });
  await expect(button).toBeEnabled();
  await button.click();
  await expect(button).toHaveClass(/is-near/, { timeout: 60_000 });
});

test("Q23 cart follows from the mine to the outpost and survives reload", async ({ page }) => {
  test.setTimeout(180_000);
  test.skip(process.env.ISLAND_LIVE_E2E !== "1", "Requires an isolated test backend.");
  const url = process.env.TEST_DATABASE_URL;
  if (!url || !process.env.ISLAND_API_PROXY_TARGET || !/^\/copilot_[a-f0-9]+_test$/.test(new URL(url).pathname))
    throw new Error("An isolated test backend is required");
  await page.addInitScript(() => localStorage.setItem("island.language", "en"));
  await page.goto("/");
  await page.getByLabel("Username").fill(`cart_${randomBytes(8).toString("hex")}`);
  await page.getByLabel("Character name").fill("Cart Explorer");
  await page.getByLabel("Password").fill("test password for island");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByLabel("Landing region")).toBeVisible();
  const { account } = await (await page.request.get("/api/auth/me")).json() as { account: { id: string } };
  const { Client } = createRequire(new URL("../../server/package.json", import.meta.url))("pg") as {
    Client: new (options: { connectionString: string }) => DatabaseClient;
  };
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    const result = await client.query("SELECT state FROM island_states WHERE account_id = $1", [account.id]);
    if (result.rowCount !== 1) throw new Error("Test account has no island.");
    const state = result.rows[0].state;
    state.profile = { gender: "female", landingRegion: "west" };
    state.position = LATER_QUEST_POINTS.mine;
    state.islandLevel = 22;
    state.structures.push("central_outpost");
    Object.assign(state.flags, {
      starterCacheOpened: true, campChosen: true, campRegion: "west",
      q23_entrance: true, q23_survey: true, q23_support_a: true, q23_support_b: true,
    });
    for (let level = 1; level <= 22; level++) state.quests[`Q${String(level).padStart(2, "0")}`].status = "COMPLETED";
    state.quests.Q23.status = "ACTIVE";
    await client.query("UPDATE island_states SET state = $1, island_level = 22 WHERE account_id = $2", [state, account.id]);
  } finally { await client.end(); }
  await page.reload();
  await expect(page.locator(".world-name-layer span").first()).toBeAttached({ timeout: 30_000 });
  const recover = page.locator("button.action-button").filter({
    has: page.getByText("Choose how to move the core: Use a cart", { exact: true }),
  });
  await expect(recover).toBeEnabled();
  const recoveredResponse = page.waitForResponse((result) => result.url().endsWith("/api/game/command"));
  await recover.click();
  const recovered = await recoveredResponse;
  expect(recovered.status(), await recovered.text()).toBe(201);
  const before = await (await page.request.get("/api/game/state")).json() as { state: IslandState };
  const deliver = page.locator("button.action-button").filter({
    has: page.getByText("Bring the core to the outpost", { exact: true }),
  });
  await expect(deliver).toBeEnabled();
  await deliver.click();
  try {
    await expect(deliver).toHaveClass(/is-near/, { timeout: 60_000 });
  } catch (error) {
    const current = await (await page.request.get("/api/game/state")).json() as { state: IslandState };
    console.log("Cart route state", {
      position: current.state.position,
      cartX: current.state.flags.q23CartX,
      cartZ: current.state.flags.q23CartZ,
      alert: await page.getByRole("alert").allTextContents(),
      guide: await page.locator(".guide-chip").allTextContents(),
    });
    throw error;
  }
  const saved = await (await page.request.get("/api/game/state")).json() as { state: IslandState };
  expect(Number(saved.state.flags.q23CartX)).toBeGreaterThan(Number(before.state.flags.q23CartX) + 10);
  await page.reload();
  await expect(page.locator(".world-name-layer span").first()).toBeAttached({ timeout: 30_000 });
  await expect(deliver).toHaveClass(/is-near/, { timeout: 30_000 });
  const response = page.waitForResponse((result) => result.url().endsWith("/api/game/command"));
  await deliver.click();
  const result = await response;
  expect(result.status(), await result.text()).toBe(201);
  const delivered = await (await page.request.get("/api/game/state")).json() as { state: IslandState };
  expect(delivered.state.flags.q23_deliver).toBe(true);
  expect(delivered.state.questItems.power_core).toBe(1);
});

test("Q23 auto-travel returns from the outpost to the planning board", async ({ page }) => {
  test.setTimeout(120_000);
  test.skip(process.env.ISLAND_LIVE_E2E !== "1", "Requires an isolated test backend.");
  const url = process.env.TEST_DATABASE_URL;
  if (!url || !process.env.ISLAND_API_PROXY_TARGET || !/^\/copilot_[a-f0-9]+_test$/.test(new URL(url).pathname))
    throw new Error("An isolated test backend is required");
  await page.addInitScript(() => localStorage.setItem("island.language", "en"));
  await page.goto("/");
  await page.getByLabel("Username").fill(`route23_${randomBytes(8).toString("hex")}`);
  await page.getByLabel("Character name").fill("Route Explorer");
  await page.getByLabel("Password").fill("test password for island");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByLabel("Landing region")).toBeVisible();
  const { account } = await (await page.request.get("/api/auth/me")).json() as { account: { id: string } };
  const { Client } = createRequire(new URL("../../server/package.json", import.meta.url))("pg") as {
    Client: new (options: { connectionString: string }) => DatabaseClient;
  };
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    const result = await client.query("SELECT state FROM island_states WHERE account_id = $1", [account.id]);
    if (result.rowCount !== 1) throw new Error("Test account has no island.");
    const state = result.rows[0].state;
    state.profile = { gender: "female", landingRegion: "west" };
    state.position = LATER_QUEST_POINTS.center;
    state.islandLevel = 22;
    state.structures.push(
      "shelter", "campfire", "storage", "garden_bed", "coastal_raft", "ravine_bridge",
      "workshop", "generator", "flood_bridge", "waystation", "medical_station",
      "furnace", "data_reader", "central_outpost",
    );
    Object.assign(state.flags, {
      starterCacheOpened: true, campChosen: true, campRegion: "west",
      linhRescued: true, duyJoined: true, anRescued: true, maiJoined: true,
      q23_entrance: true, q23_survey: true, q23_support_a: true, q23_support_b: true,
      q23_recover: true, q23_deliver: true, q23CoreInitialized: true, coreTransport: "carry",
    });
    state.questItems.power_core = 1;
    for (let level = 1; level <= 22; level++) state.quests[`Q${String(level).padStart(2, "0")}`].status = "COMPLETED";
    state.quests.Q23.status = "ACTIVE";
    await client.query("UPDATE island_states SET state = $1, island_level = 22 WHERE account_id = $2", [state, account.id]);
  } finally { await client.end(); }
  await page.reload();
  await expect(page.locator(".scene-status")).toBeHidden({ timeout: 30_000 });
  const button = page.locator("button.action-button").filter({
    has: page.getByText("Confirm the Level 23 project at the Planning board", { exact: true }),
  });
  await expect(button).toBeEnabled();
  await button.click();
  await expect(button).toHaveClass(/is-near/, { timeout: 60_000 });
});

for (const priority of ["an", "battery"] as const) {
  test(`Q14 raft reaches the shore and returns with ${priority} first`, async ({ page }) => {
    test.setTimeout(180_000);
    test.skip(process.env.ISLAND_LIVE_E2E !== "1", "Requires an isolated test backend.");
    const url = process.env.TEST_DATABASE_URL;
    if (!url || !process.env.ISLAND_API_PROXY_TARGET || !/^\/copilot_[a-f0-9]+_test$/.test(new URL(url).pathname))
      throw new Error("An isolated test backend is required");
    await page.addInitScript(() => localStorage.setItem("island.language", "en"));
    await page.goto("/");
    await page.getByLabel("Username").fill(`raft_${randomBytes(8).toString("hex")}`);
    await page.getByLabel("Character name").fill("Test Explorer");
    await page.getByLabel("Password").fill("test password for island");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByLabel("Landing region")).toBeVisible();
    const { account } = await (await page.request.get("/api/auth/me")).json() as { account: { id: string } };
    const { Client } = createRequire(new URL("../../server/package.json", import.meta.url))("pg") as {
      Client: new (options: { connectionString: string }) => DatabaseClient;
    };
    const client = new Client({ connectionString: url });
    await client.connect();
    try {
      const result = await client.query("SELECT state FROM island_states WHERE account_id = $1", [account.id]);
      if (result.rowCount !== 1) throw new Error("Test account has no island.");
      const state = result.rows[0].state;
      state.profile = { gender: "female", landingRegion: "west" };
      state.position = LATER_QUEST_POINTS.lagoon_board;
      state.islandLevel = 13;
      state.structures.push("coastal_raft");
      Object.assign(state.flags, {
        starterCacheOpened: true, campChosen: true, campRegion: "west",
        linhRescued: true, duyJoined: true, q14_raft: true, q14_lifeline: true,
      });
      for (let level = 1; level <= 13; level++) state.quests[`Q${String(level).padStart(2, "0")}`].status = "COMPLETED";
      state.quests.Q14.status = "ACTIVE";
      await client.query("UPDATE island_states SET state = $1, island_level = 13 WHERE account_id = $2", [state, account.id]);
    } finally { await client.end(); }
    await page.reload();
    await expect(page.locator(".world-name-layer span").first()).toBeAttached({ timeout: 30_000 });
    const perform = async (name: string) => {
      const button = page.locator("button.action-button").filter({ has: page.getByText(name, { exact: true }) });
      await expect(button).toBeEnabled({ timeout: 30_000 });
      if ((await button.getAttribute("class"))?.includes("is-far")) {
        await button.click();
        await expect(button).toHaveClass(/is-near/, { timeout: 40_000 });
      }

      const response = page.waitForResponse((result) => result.url().endsWith("/api/game/command"), { timeout: 15_000 });
      await button.click();
      const result = await response;
      expect(result.status(), await result.text()).toBe(201);
    };
    await perform("Board the raft at Blue Lagoon");
    await page.reload();
    await expect(page.locator(".world-name-layer span").first()).toBeAttached({ timeout: 30_000 });
    await perform("Reach the Blue Lagoon signal");
    await perform(`Choose a rescue priority: ${priority === "an" ? "Rescue An first" : "Recover the battery first"}`);
    if (priority === "an") {
      await perform("Bring An to safety");
      await perform("Escort An to the safe shore");
      await perform("Recover the signal battery");
    } else {
      await perform("Recover the signal battery");
      await perform("Bring An to safety");
      await perform("Escort An to the safe shore");
    }
    await perform("Return the raft to the landing and go ashore");
    const saved = await (await page.request.get("/api/game/state")).json() as { state: IslandState };
    expect(saved.state.flags.q14OnRaft).toBe(false);
    expect(saved.state.questItems.rescue_battery).toBe(1);
  });
}

test("Q22 uses the raft, supports a shallow dive and can tow back to shore", async ({ page }) => {
  test.setTimeout(240_000);
  test.skip(process.env.ISLAND_LIVE_E2E !== "1", "Requires an isolated test backend.");
  const url = process.env.TEST_DATABASE_URL;
  if (!url || !process.env.ISLAND_API_PROXY_TARGET || !/^\/copilot_[a-f0-9]+_test$/.test(new URL(url).pathname))
    throw new Error("An isolated test backend is required");
  await page.addInitScript(() => localStorage.setItem("island.language", "en"));
  await page.goto("/");
  await page.getByLabel("Username").fill(`reef_${randomBytes(8).toString("hex")}`);
  await page.getByLabel("Character name").fill("Reef Explorer");
  await page.getByLabel("Password").fill("test password for island");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByLabel("Landing region")).toBeVisible();
  const { account } = await (await page.request.get("/api/auth/me")).json() as { account: { id: string } };
  const { Client } = createRequire(new URL("../../server/package.json", import.meta.url))("pg") as {
    Client: new (options: { connectionString: string }) => DatabaseClient;
  };
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    const result = await client.query("SELECT state FROM island_states WHERE account_id = $1", [account.id]);
    if (result.rowCount !== 1) throw new Error("Test account has no island.");
    const state = result.rows[0].state;
    state.profile = { gender: "female", landingRegion: "west" };
    state.position = LATER_QUEST_POINTS.lagoon_board;
    state.islandLevel = 21;
    state.structures.push("coastal_raft");
    Object.assign(state.flags, {
      starterCacheOpened: true, campChosen: true, campRegion: "west",
      q14_board: true, q14RaftInitialized: true, q22_prepare: true,
      q22TransportInitialized: true,
    });
    for (let level = 1; level <= 21; level++) state.quests[`Q${String(level).padStart(2, "0")}`].status = "COMPLETED";
    state.quests.Q22.status = "ACTIVE";
    await client.query("UPDATE island_states SET state = $1, island_level = 21 WHERE account_id = $2", [state, account.id]);
  } finally { await client.end(); }
  await page.reload();
  await expect(page.locator(".world-name-layer span").first()).toBeAttached({ timeout: 30_000 });
  const perform = async (name: string) => {
    const button = page.locator("button.action-button").filter({ has: page.getByText(name, { exact: true }) });
    await expect(button).toBeEnabled({ timeout: 30_000 });
    if ((await button.getAttribute("class"))?.includes("is-far")) {
      await button.click();
      await expect(button).toHaveClass(/is-near/, { timeout: 60_000 });
    }
    const response = page.waitForResponse((result) => result.url().endsWith("/api/game/command"), { timeout: 15_000 });
    await button.click();
    const result = await response;
    expect(result.status(), await result.text()).toBe(201);
  };
  await expect(page.getByText("Reach the reef shore safely", { exact: true })).toBeVisible();
  await perform("Board the raft");
  await perform("Reach the reef shore safely");
  await perform("Dive at the reef");
  await perform("Tow the raft back to shore");
  let saved = await (await page.request.get("/api/game/state")).json() as { state: IslandState };
  expect(saved.state.position).toEqual({ x: 40, z: 25 });
  expect(saved.state.flags.q14OnRaft).toBe(false);
  expect(saved.state.flags.q22_route).toBe(true);
  await perform("Board the raft");
  await perform("Dive at the reef");
  await perform("Recover the navigation unit");
  await perform("Check reef protection");
  await perform("Return the raft to the landing and go ashore");
  saved = await (await page.request.get("/api/game/state")).json() as { state: IslandState };
  expect(saved.state.questItems.navigation_unit).toBe(1);
  expect(saved.state.flags.q14OnRaft).toBe(false);
  await perform("Return the navigation unit to the outpost");
  saved = await (await page.request.get("/api/game/state")).json() as { state: IslandState };
  expect(saved.state.flags.q22_deliver).toBe(true);
  expect(saved.state.questItems.navigation_unit).toBe(1);
});
