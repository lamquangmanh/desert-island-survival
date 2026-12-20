import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { expect, test } from "@playwright/test";
import type { IslandState } from "../../server/src/game/island-state";

interface DatabaseClient {
  connect(): Promise<void>;
  query(sql: string, values: unknown[]): Promise<{ rowCount: number | null; rows: { state: IslandState }[] }>;
  end(): Promise<void>;
}

test("Q30 tower load test trips and restores the circuit after reload", async ({ page }) => {
  test.setTimeout(90_000);
  test.skip(process.env.ISLAND_LIVE_E2E !== "1", "Requires an isolated test backend.");
  const url = process.env.TEST_DATABASE_URL;
  if (!url || !process.env.ISLAND_API_PROXY_TARGET || !/^\/copilot_[a-f0-9]+_test$/.test(new URL(url).pathname))
    throw new Error("An isolated test backend is required");
  await page.addInitScript(() => localStorage.setItem("island.language", "en"));
  await page.goto("/");
  await page.getByLabel("Username").fill(`power_${randomBytes(8).toString("hex")}`);
  await page.getByLabel("Character name").fill("Power Explorer");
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
    state.position = { x: 22, z: -14 };
    state.islandLevel = 29;
    state.structures.push("generator");
    Object.assign(state.flags, {
      starterCacheOpened: true, campChosen: true, campRegion: "west",
      q26_power: true, q26_isolate: true, q29_policy: true, q29_rescue: true,
      q29_policy_choice: "RESCUE", q30_warning: true, q30_policy: true,
      q30_connect: true, q30_activate: true,
    });
    state.power = {
      generatorOn: true, campSwitch: true, outpostSwitch: true, fault: false,
      tower: "testing", readings: [],
    };
    for (let level = 1; level < 30; level++) state.quests[`Q${String(level).padStart(2, "0")}`].status = "COMPLETED";
    state.quests.Q30.status = "ACTIVE";
    await client.query("UPDATE island_states SET state = $1, island_level = 29 WHERE account_id = $2", [state, account.id]);
  } finally { await client.end(); }
  await page.reload();
  await expect(page.locator(".world-name-layer span").first()).toBeAttached({ timeout: 30_000 });
  const state = async () => (await (await page.request.get("/api/game/state")).json() as { state: IslandState }).state;
  for (const label of ["Check the first reading", "Check the second reading", "Check the third reading"]) {
    const button = page.locator("button.action-button").filter({ has: page.getByText(label, { exact: true }) });
    await expect(button).toContainText("live");
    await expect(button).toHaveClass(/is-near/);
    const response = page.waitForResponse((result) => result.url().endsWith("/api/game/command"));
    await button.click();
    const result = await response;
    expect(result.status(), await result.text()).toBe(201);
  }
  const tripped = (await state()).power;
  expect(tripped.readings).toHaveLength(3);
  expect(tripped.readings[1]).toBeLessThan(90);
  expect(tripped.readings[2]).toBeGreaterThanOrEqual(90);
  expect(tripped).toMatchObject({ outpostSwitch: false, tower: "tripped" });
  await page.reload();
  const safety = page.locator("button.action-button").filter({
    has: page.getByText("Check the safety shutdown", { exact: true }),
  });
  await expect(safety).toHaveClass(/is-near/, { timeout: 30_000 });
  const response = page.waitForResponse((result) => result.url().endsWith("/api/game/command"));
  await safety.click();
  const result = await response;
  expect(result.status(), await result.text()).toBe(201);
  expect((await state()).power).toMatchObject({ outpostSwitch: true, tower: "monitoring" });
});

test("Q30 momentum steering accelerates, brakes and persists", async ({ page }) => {
  test.setTimeout(90_000);
  test.skip(process.env.ISLAND_LIVE_E2E !== "1", "Requires an isolated test backend.");
  const url = process.env.TEST_DATABASE_URL;
  if (!url || !process.env.ISLAND_API_PROXY_TARGET || !/^\/copilot_[a-f0-9]+_test$/.test(new URL(url).pathname))
    throw new Error("An isolated test backend is required");
  await page.addInitScript(() => localStorage.setItem("island.language", "en"));
  await page.goto("/");
  await page.getByLabel("Username").fill(`voyage_${randomBytes(8).toString("hex")}`);
  await page.getByLabel("Character name").fill("Voyage Explorer");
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
    state.islandLevel = 30;
    state.voyage = { phase: "outbound", x: 1, y: 1.8 };
    state.cargoStorage = { wood: 3 };
    Object.assign(state.flags, {
      starterCacheOpened: true, campChosen: true, campRegion: "west",
      level30TurnedIn: true, q30_depart: true,
    });
    for (let level = 1; level < 30; level++) state.quests[`Q${String(level).padStart(2, "0")}`].status = "COMPLETED";
    state.quests.Q30.status = "ACTIVE";
    await client.query("UPDATE island_states SET state = $1, island_level = 30 WHERE account_id = $2", [state, account.id]);
  } finally { await client.end(); }
  await page.reload();
  const sailingActions: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/api/game/command")) {
      const body = request.postDataJSON() as { action?: string };
      if (body.action?.startsWith("sail_")) sailingActions.push(body.action);
    }
  });
  const panel = page.getByRole("region", { name: "Tutorial voyage" });
  await expect(panel).toBeVisible({ timeout: 30_000 });
  await panel.getByRole("button", { name: "Use momentum steering" }).click();
  const canvas = panel.getByLabel("Sea scene, use WASD or arrow keys to steer the boat");
  await expect(canvas).toBeVisible({ timeout: 30_000 });
  await canvas.focus();
  const state = async () => (await (await page.request.get("/api/game/state")).json() as { state: IslandState }).state;
  await page.keyboard.down("w");
  await expect.poll(async () => Number((await state()).flags.q30Speed ?? 0), { timeout: 15_000 }).toBeGreaterThan(0.3);
  await page.keyboard.down("d");
  await expect.poll(async () => Math.abs(Number((await state()).flags.q30Lateral ?? 0)), { timeout: 15_000 }).toBeGreaterThan(0.01);
  await expect(panel.getByText(/Sideways drift:/)).toBeVisible();
  await page.reload();
  await page.keyboard.up("d");
  await page.keyboard.up("w");
  await expect(panel.getByRole("button", { name: "Use directional steering" })).toBeVisible({ timeout: 30_000 });
  await expect(canvas).toBeVisible({ timeout: 30_000 });
  await canvas.focus();
  await page.keyboard.down("Space");
  await expect.poll(async () => Number((await state()).flags.q30Speed ?? -1), { timeout: 15_000 }).toBe(0);
  await expect.poll(async () => Number((await state()).flags.q30Lateral ?? -1), { timeout: 15_000 }).toBe(0);
  await page.keyboard.up("Space");
  const headingBeforeTurn = Number((await state()).flags.q30Heading ?? 0);
  await page.keyboard.down("d");
  await expect.poll(async () => Number((await state()).flags.q30Heading ?? 0), { timeout: 15_000 }).toBeGreaterThan(headingBeforeTurn);
  await page.keyboard.up("d");
  const beforeReverse = (await state()).voyage.x;
  await page.keyboard.down("s");
  await expect.poll(async () => Number((await state()).flags.q30Speed ?? 0), { timeout: 15_000 }).toBeLessThan(0);
  await expect(panel.getByRole("button", { name: "Use directional steering" })).toBeDisabled();
  await page.keyboard.up("s");
  await expect.poll(async () => Number((await state()).flags.q30Speed ?? -1), { timeout: 15_000 }).toBe(0);
  expect((await state()).voyage.x).toBeLessThan(beforeReverse);
  const saved = await state();
  expect(sailingActions).toContain("sail_physics");
  expect(sailingActions).not.toContain("sail_move");
  expect(saved.voyage.x).toBeGreaterThan(1);
  expect(saved.cargoStorage).toEqual({ wood: 3 });
  await page.reload();
  await expect(panel).toBeVisible({ timeout: 30_000 });
  const reloaded = await state();
  expect(reloaded.voyage).toEqual(saved.voyage);
  expect(reloaded.flags.q30Heading).toBe(saved.flags.q30Heading);
  expect(reloaded.flags.q30Lateral).toBe(saved.flags.q30Lateral);
});
