import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { expect, test } from "@playwright/test";
import { LATER_QUEST_POINTS } from "../src/shared/game-data/world-layout";
import type { IslandState } from "../../server/src/game/island-state";

interface DatabaseClient {
  connect(): Promise<void>;
  query(sql: string, values: unknown[]): Promise<{ rowCount: number | null; rows: { state: IslandState }[] }>;
  end(): Promise<void>;
}

test.use({ actionTimeout: 30_000 });

test("a prepared account progresses through later quests via the real server", async ({ page }) => {
  test.setTimeout(2_400_000);
  test.skip(process.env.ISLAND_LIVE_E2E !== "1", "Requires an isolated test backend.");
  const url = process.env.TEST_DATABASE_URL;
  const server = process.env.ISLAND_API_PROXY_TARGET;
  if (!url || !server || !/^\/copilot_[a-f0-9]+_test$/.test(new URL(url).pathname))
    throw new Error("An isolated test backend is required");
  await page.addInitScript(() => localStorage.setItem("island.language", "en"));
  await page.goto("/");
  await page.getByLabel("Username").fill(`q11_${randomBytes(8).toString("hex")}`);
  await page.getByLabel("Character name").fill("Test Explorer");
  await page.getByLabel("Password").fill("test password for island");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByLabel("Landing region")).toBeVisible();
  const me = await page.request.get("/api/auth/me");
  expect(me.ok()).toBe(true);
  const { account } = await me.json() as { account: { id: string } };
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
    state.position = LATER_QUEST_POINTS.western_cliff;
    state.islandLevel = 10;
    state.equipment.hand = "stone_pickaxe";
    state.inventory = { stone_axe: 1, wood: 99, plank: 180, rope: 70, cloth: 40, iron_ore: 50, scrap: 50, stone: 50, herb: 10 };
    Object.assign(state.flags, { starterCacheOpened: true, campChosen: true, campRegion: "west", pickaxeCrafted: true, linhRescued: true, duyJoined: true });
    for (let level = 1; level <= 10; level++) state.quests[`Q${String(level).padStart(2, "0")}`].status = "COMPLETED";
    state.quests.Q11.status = "ACTIVE";
    await client.query("UPDATE island_states SET state = $1, island_level = 10 WHERE account_id = $2", [state, account.id]);
  } finally { await client.end(); }
  await page.reload();
  await expect(page.locator(".world-name-layer span").first()).toBeAttached({ timeout: 30_000 });
  const perform = async (name: string) => {
    const button = page.locator("button.action-button").filter({ has: page.getByText(name, { exact: true }) });
    await expect(button).toBeEnabled({ timeout: 30_000 });
    if ((await button.getAttribute("class"))?.includes("is-far")) {
      await button.click();
      await expect(button).toHaveClass(/is-near/, { timeout: 90_000 });
    }
    const response = page.waitForResponse((response) =>
      response.url().endsWith("/api/game/command"), { timeout: 15_000 });
    await button.click();
    const completed = await response;
    expect(completed.status(), await completed.text()).toBe(201);
  };
  await perform("Clear the cracked rock");
  for (let index = 1; index <= 3; index++) await perform(`Mine a stone sample · ${index}/3`);
  await perform("Collect 2 safety ropes");
  await perform("Secure the safety rope");
  await perform("Report the cliff trail at camp");
  await perform("Confirm the Level 11 project at the Planning board");
  await expect(page.getByRole("button", { name: /Q12 ·/ })).toBeVisible();
  for (const name of ["Survey the near anchor", "Survey the ravine anchor", "Recover the lens",
    "Collect station repair parts", "Reinforce the station", "Build the ravine bridge", "Activate the station",
    "Confirm the Level 12 project at the Planning board", "Collect the first journal page", "Collect the second journal page",
    "Collect the third journal page", "Dry the journal at the campfire", "Compare the signal map", "Talk to Linh",
    "Talk to Duy", "Prepare the rescue plan", "Confirm the Level 13 project at the Planning board",
    "Build a coastal raft", "Prepare a rescue line", "Board the raft at Blue Lagoon", "Reach the Blue Lagoon signal",
    "Choose a rescue priority: Rescue An first", "Bring An to safety", "Escort An to the safe shore",
    "Recover the signal battery", "Return the raft to the landing and go ashore", "Bring the battery to camp", "Talk to An",
    "Confirm the Level 14 project at the Planning board", "Receive Level 15 project supplies",
    "Collect quest ore and parts", "Pay the Level 15 project cost", "Craft the generator repair kit", "Build a workshop",
    "Assign Duy as observer", "Start the generator", "Choose a response to heavy rain: Disconnect power", "Repair the fuse",
    "Confirm the generator is stable", "Confirm the Level 15 project at the Planning board"]) await perform(name);
  await expect(page.getByRole("button", { name: /Q16 ·/ })).toBeVisible();
  for (const name of ["Survey the stone tablet", "Record the first symbol", "Record the second symbol",
    "Record the third symbol", "Ask An to interpret the symbols"]) await perform(name);
  await page.getByRole("button", { name: /Map M/ }).click();
  await page.getByRole("button", { name: "Mark the flood crossing", exact: true }).click();
  await page.getByRole("button", { name: "Close map" }).click();
  await perform("Mark the discovery");
  await perform("Visit the first landmark");
  await perform("Confirm the Level 16 project at the Planning board");
  await expect(page.getByRole("button", { name: /Q17 ·/ })).toBeVisible();
  for (const name of ["Collect durable bridge wood", "Survey the near bank", "Survey the far bank",
    "Build the reinforced bridge", "Build the waystation", "Store 3 wood at the waystation",
    "Check the route in rain and collect a free repair kit", "Repair the bridge with the quest kit",
    "Confirm the Level 17 project at the Planning board", "Follow the signal to the shelter",
    "Open the mechanical switch", "Collect medical supplies", "Recover the dry records", "Treat Mai",
    "Lead Mai out of the shelter", "Escort Mai to camp", "Read the records with Mai",
    "Confirm the Level 18 project at the Planning board"]) await perform(name);
  await expect(page.getByRole("button", { name: /Q19 ·/ })).toBeVisible();
  await perform("Collect plateau supplies and a loaned coat from Mai");
  await page.getByRole("button", { name: /Backpack Tab/ }).click();
  const equipped = page.waitForResponse((response) =>
    response.url().endsWith("/api/game/command") &&
    response.request().postDataJSON()?.action === "equip_item", { timeout: 15_000 });
  await page.getByRole("button", { name: "Equip Mai's warm coat" }).click();
  expect((await equipped).status()).toBe(201);
  await page.getByRole("button", { name: "Close backpack" }).click();
  for (const name of ["Prepare for the plateau: mist reduces visibility, but cold causes no damage",
    "Place the first trail marker", "Place the second trail marker", "Place the third trail marker",
    "Recover the sensor", "Collect clay and charcoal for the furnace", "Bring the sensor to camp and prepare the furnace",
    "Confirm the Level 19 project at the Planning board", "Collect furnace supplies", "Smelt 4 iron bars",
    "Build the data reader", "Recover the first recording", "Recover the second recording", "Recover the third recording",
    "Receive Level 20 project supplies", "Collect project supplies on the plateau", "Pay the Level 20 project cost",
    "Check the plateau route", "Confirm the Level 20 project at the Planning board"]) await perform(name);
  await expect(page.getByRole("button", { name: /Q21 ·/ })).toBeVisible();
  for (const name of ["Follow the markers to the Center", "Survey the subsidence", "Find a safe entrance",
    "Build the outpost", "Isolate the old power source", "Confirm the Level 21 project at the Planning board",
    "Prepare the coastal route", "Board the raft", "Reach the reef shore safely", "Dive at the reef",
    "Recover the navigation unit", "Check reef protection", "Return the raft to the landing and go ashore",
    "Return the navigation unit to the outpost", "Confirm the Level 22 project at the Planning board",
    "Open the mine entrance", "Inspect the structure", "Build the first support", "Build the second support",
    "Choose how to move the core: Carry the core", "Bring the core to the outpost",
    "Confirm the Level 23 project at the Planning board", "Survey the first plant sample", "Survey the second plant sample",
    "Survey the third plant sample", "Ask An to analyze the samples", "Choose a conservation method: Limited sampling",
    "Collect greenhouse supplies", "Build the greenhouse", "Plant the sample"]) await perform(name);
  const biologicalMaterial = page.locator("button.action-button").filter({
    has: page.getByText("Collect biological material", { exact: true }),
  });
  await expect(biologicalMaterial).toBeEnabled({ timeout: 160_000 });
  for (const name of ["Collect biological material", "Prepare the damper with An",
    "Confirm the Level 24 project at the Planning board", "Receive Level 25 project supplies", "Collect project materials",
    "Pay the Level 25 project cost", "Install the navigation unit", "Install the power core", "Install the damper",
    "Test the circuit", "Record the offshore signal", "Meet to decide on further observation",
    "Confirm the Level 25 project at the Planning board"]) await perform(name);
  await expect(page.getByRole("button", { name: /Q26 ·/ })).toBeVisible();
});
