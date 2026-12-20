import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { expect, test } from "@playwright/test";
import { campSitePosition } from "../src/shared/game-data/world-layout";
import type { IslandState } from "../../server/src/game/island-state";

interface DatabaseClient {
  connect(): Promise<void>;
  query(sql: string, values: unknown[]): Promise<{ rowCount: number | null; rows: { state: IslandState }[] }>;
  end(): Promise<void>;
}

test.describe.configure({ mode: "serial" });
for (const policy of [null, "RESCUE", "PRESERVE", "BALANCED"] as const) {
test(`the survey team completes both markers with tower policy ${policy ?? "not chosen"}`, async ({ page }) => {
  test.setTimeout(300_000);
  test.skip(process.env.ISLAND_LIVE_E2E !== "1", "Requires an isolated test backend.");
  const databaseUrl = process.env.TEST_DATABASE_URL;
  if (!databaseUrl || !/^\/copilot_[a-f0-9]+_test$/.test(new URL(databaseUrl).pathname))
    throw new Error("The live survey test requires an isolated copilot test database.");
  const requireServer = createRequire(new URL("../../server/package.json", import.meta.url));
  const { Client } = requireServer("pg") as { Client: new (options: { connectionString: string }) => DatabaseClient };
  await page.addInitScript(() => localStorage.setItem("island.language", "en"));
  await page.goto("/");
  await page.getByLabel("Username").fill(`survey_${randomBytes(8).toString("hex")}`);
  await page.getByLabel("Character name").fill("Test Explorer");
  await page.getByLabel("Password").fill("test password for island");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByLabel("Landing region")).toBeVisible();
  const me = await page.request.get("/api/auth/me");
  expect(me.ok()).toBe(true);
  const { account } = await me.json() as { account: { id: string } };
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const result = await client.query("SELECT state FROM island_states WHERE account_id = $1", [account.id]);
    if (result.rowCount !== 1) throw new Error("Test account has no island.");
    const state = result.rows[0].state;
    state.profile = { gender: "female", landingRegion: "north" };
    state.position = campSitePosition("north", "planning_board");
    state.islandLevel = 20;
    Object.assign(state.flags, { campChosen: true, campRegion: "north", linhRescued: true, anRescued: true, anJoined: true });
    for (const id of ["Q03", "Q14", "Q20", "EX02", "EX07"])
      state.quests[id] = { status: "COMPLETED", objectiveStep: 1, data: {} };
    if (policy) {
      state.quests.Q29 = { status: "COMPLETED", objectiveStep: 2, data: { completedObjectiveIds: ["Q29-05", "Q29-06"] } };
      Object.assign(state.flags, { q29_policy: true, q29_confirm: true, q29_policy_choice: policy, tower_policy: policy });
    }
    await client.query("UPDATE island_states SET state = $1, island_level = 20 WHERE account_id = $2", [state, account.id]);
  } finally {
    await client.end();
  }
  await page.reload();
  await expect(page.locator(".world-name-layer span").first()).toBeAttached({ timeout: 30_000 });
  const action = (name: string) => page.locator("button.action-button").filter({ has: page.getByText(name, { exact: true }) });
  const perform = async (name: string) => {
    const button = action(name);
    await expect(button).toBeEnabled({ timeout: 30_000 });
    if ((await button.getAttribute("class"))?.includes("is-far")) {
      await button.click();
      await expect(button).toHaveClass(/is-near/, { timeout: 100_000 });
    }
    await expect(button).toBeEnabled({ timeout: 30_000 });
    if (name.includes("water marker"))
      await expect(button).not.toContainText("Wait for Linh and An", { timeout: 30_000 });
    const response = page.waitForResponse((response) =>
      response.url().endsWith("/api/game/command") &&
      response.request().postDataJSON()?.action === "advance_exploration", { timeout: 15_000 });
    await button.click();
    const completed = await response;
    expect(completed.status(), await completed.text()).toBe(201);
  };
  await perform("EX10 · Compare notes with Linh and An");
  await perform("EX10 · Check the western water marker");
  await expect(page.locator(".toast-stack")).toContainText("western marker");
  await page.reload();
  await perform("EX10 · Check the eastern water marker");
  await expect(page.locator(".toast-stack")).toContainText("eastern marker");
  await perform("EX10 · Save the water-level journal");
  await perform("EX10 · Share the journal with the community");
  const result = await page.request.get("/api/game/state");
  const snapshot = await result.json() as { state: { flags: Record<string, unknown>; quests: Record<string, { status: string }> } };
  expect(snapshot.state.flags).toMatchObject({ ex10_team_west: true, ex10_team_east: true, ex10_party: false });
  expect(snapshot.state.quests.EX10.status).toBe("COMPLETED");
  if (policy) {
    expect(snapshot.state.flags).toMatchObject({ q29_policy_choice: policy, tower_policy: policy });
    expect(snapshot.state.quests.Q29.status).toBe("COMPLETED");
  } else {
    expect(snapshot.state.flags.q29_policy_choice).toBeUndefined();
    expect(snapshot.state.quests.Q29.status).not.toBe("COMPLETED");
  }
});
}
