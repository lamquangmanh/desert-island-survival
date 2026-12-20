import { randomBytes } from "node:crypto";
import { expect, test, type Response } from "@playwright/test";

test.use({ actionTimeout: 30_000 });

test("a new account progresses through the main quests via the real server", async ({ page }) => {
  test.setTimeout(14_400_000);
  test.skip(process.env.ISLAND_LIVE_E2E !== "1", "Requires an explicitly configured isolated test backend.");
  if (!process.env.ISLAND_API_PROXY_TARGET) {
    throw new Error("ISLAND_API_PROXY_TARGET must point to an isolated test backend.");
  }
  await page.addInitScript(() => localStorage.setItem("island.language", "en"));
  await page.goto("/");
  await page.getByLabel("Username").fill(`e2e_${randomBytes(8).toString("hex")}`);
  await page.getByLabel("Character name").fill("Test Explorer");
  await page.getByLabel("Password").fill("test password for island");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("Landing region").selectOption("west");
  await page.getByRole("button", { name: "Parachute onto the island" }).click();
  await expect(page.locator(".world-name-layer span").first()).toBeAttached({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: /Open the rescue pack/ })).toBeVisible();
  await page.locator("canvas").focus();
  await page.keyboard.press("e");
  await expect(page.getByRole("button", { name: /Q01 · 1\/6/ })).toBeVisible();
  const camp = page.getByRole("button", { name: /Make camp in the West region/ });
  await camp.click();
  await expect(camp).toHaveClass(/is-near/, { timeout: 40_000 });
  await camp.click();
  await expect(page.getByRole("button", { name: /Q01 · 2\/6/ })).toBeVisible();
  const fire = page.getByRole("button", { name: /Light a campfire/ });
  if ((await fire.getAttribute("class"))?.includes("is-far")) {
    await fire.click();
    await expect(fire).toHaveClass(/is-near/, { timeout: 40_000 });
  }
  await fire.click();
  await expect(page.getByRole("button", { name: /Q01 · 3\/6/ })).toBeVisible();
  const commandWithRetry = async (trigger: () => Promise<void>) => {
    const conflictAlert = page.getByRole("alert").filter({ hasText: "The island just changed" });
    for (let attempt = 0; attempt < 3; attempt += 1) {
      if (await conflictAlert.isVisible()) await conflictAlert.getByRole("button", { name: "Dismiss" }).click();
      const responses: Response[] = [];
      const observe = (response: Response) => {
        if (response.url().endsWith("/api/game/command")) responses.push(response);
      };
      page.on("response", observe);
      try {
        const completed = page.waitForResponse((response) =>
          response.url().endsWith("/api/game/command"), { timeout: 15_000 });
        await trigger();
        const first = await completed;
        if (first.status() !== 409) {
          expect(first.status(), await first.text()).toBe(201);
          return;
        }
        expect(await first.json()).toMatchObject({ code: "STATE_CONFLICT" });
        const requestId = first.request().postDataJSON().requestId;
        await expect.poll(async () =>
          responses.some((response) => response.request().postDataJSON().requestId === requestId &&
            response.status() !== 409) || await conflictAlert.isVisible(),
        { timeout: 15_000 }).toBe(true);
        const retried = responses.find((response) =>
          response.request().postDataJSON().requestId === requestId && response.status() !== 409);
        if (retried) {
          expect(retried.status(), await retried.text()).toBe(201);
          return;
        }
      } finally {
        page.off("response", observe);
      }
    }
    throw new Error("Command still conflicts after three user attempts.");
  };
  const gatherUntilEnabled = async (target: ReturnType<typeof page.getByRole>) => {
    await expect(page.locator(".scene-status")).toBeHidden({ timeout: 30_000 });
    for (let attempt = 0; attempt < 150 && !(await target.isEnabled()); attempt += 1) {
      const targetText = await target.innerText();
      const costs = [...targetText.matchAll(/(\d+)\/(\d+)/g)];
      if (costs.length > 0 && costs.every(([, have, need]) => Number(have) >= Number(need))) {
        await expect(target).toBeEnabled({ timeout: 30_000 });
        continue;
      }
      const plank = targetText.match(/Plank (\d+)\/(\d+)/);
      if (plank && Number(plank[1]) < Number(plank[2])) {
        for (const label of ["Saw planks at the Planning board (2 wood → 1 plank)", "Craft Saw planks"]) {
          const saw = page.locator("button.action-button").filter({
            has: page.getByText(label, { exact: true }),
          });
          if (await saw.isVisible() && await saw.isEnabled()) {
            await perform(label);
            await expect(target).toContainText(`Plank ${Number(plank[1]) + 1}/${plank[2]}`);
            break;
          }
        }
        if ((await target.innerText()).includes(`Plank ${Number(plank[1]) + 1}/${plank[2]}`)) continue;
      }
      const cloth = targetText.match(/Rough cloth (\d+)\/(\d+)/);
      if (cloth && Number(cloth[1]) < Number(cloth[2])) {
        const weave = page.locator("button.action-button").filter({
          has: page.getByText("Craft Weave cloth", { exact: true }),
        });
        if (await weave.isVisible() && await weave.isEnabled()) {
          await perform("Craft Weave cloth");
          await expect(target).toContainText(`Rough cloth ${Number(cloth[1]) + 1}/${cloth[2]}`);
          continue;
        }
      }
      const rope = targetText.match(/Rope (\d+)\/(\d+)/);
      if (rope && Number(rope[1]) < Number(rope[2])) {
        await page.locator(".dock-button").filter({ hasText: "Backpack" }).click();
        await page.getByRole("tab", { name: "Crafting" }).click();
        const craftRope = page.locator("#inventory-crafting li")
          .filter({ hasText: "Twist rope" }).getByRole("button", { name: "Craft", exact: true });
        if (await craftRope.isEnabled()) {
          await commandWithRetry(async () => {
            await expect(craftRope).toBeEnabled();
            await craftRope.click();
          });
          await page.getByRole("button", { name: "Close backpack" }).click();
          await expect(target).toContainText(`Rope ${Number(rope[1]) + 1}/${rope[2]}`);
          continue;
        }
        await page.getByRole("button", { name: "Close backpack" }).click();
      }
      const guide = page.locator(".guide-chip");
      await expect(guide).toBeVisible();
      const currentPrompt = async () => {
        const resource = (await guide.locator("strong").innerText()).split(" · ").at(-1)!;
        return page.locator(".interaction-prompt").filter({ hasText: resource });
      };
      if (!(await (await currentPrompt()).isVisible())) {
        await guide.getByRole("button", { name: /Auto-travel/ }).click();
        await expect.poll(async () => (await currentPrompt()).isVisible(), { timeout: 60_000 }).toBe(true);
      }
      await expect(guide.getByRole("button", { name: /Stop/ })).toBeHidden({ timeout: 60_000 });
      const prompt = await currentPrompt();
      await expect(prompt).toBeVisible();
      const requiredTool = (await prompt.innerText()).match(/Hold a (Stone axe|Stone pickaxe)/)?.[1];
      if (requiredTool) {
        await commandWithRetry(async () => {
          await page.locator("canvas").focus();
          await page.keyboard.press("q");
        });
        await expect(page.locator(".dock-chip").filter({ hasText: requiredTool })).toBeVisible();
      }
      const previousActions = await page.locator(".action-list").innerText();
      await commandWithRetry(async () => {
        await page.locator("canvas").focus();
        await page.keyboard.press("e");
      });
      await expect.poll(() => page.locator(".action-list").innerText()).not.toBe(previousActions);
    }
    await expect(target).toBeEnabled();
  };
  const axe = page.getByRole("button", { name: /Craft a stone axe/ });
  await gatherUntilEnabled(axe);
  await axe.click();
  await expect(page.getByRole("button", { name: /Q01 · 4\/6/ })).toBeVisible();
  const shelter = page.getByRole("button", { name: /Build a shelter/ });
  await gatherUntilEnabled(shelter);
  if ((await shelter.getAttribute("class"))?.includes("is-far")) {
    await shelter.click();
    await expect(shelter).toHaveClass(/is-near/, { timeout: 60_000 });
  }
  await shelter.click();
  await expect(page.getByRole("button", { name: /Q01 · 5\/6/ })).toBeVisible();
  const rest = page.getByRole("button", { name: /Rest at camp/ });
  if ((await rest.getAttribute("class"))?.includes("is-far")) {
    await rest.click();
    await expect(rest).toHaveClass(/is-near/, { timeout: 60_000 });
  }
  await rest.click();
  await expect(page.getByRole("button", { name: /Q02 ·/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: /Q02 ·/ })).toBeVisible();

  const perform = async (name: string) => {
    await expect(page.locator(".scene-status")).toBeHidden({ timeout: 30_000 });
    const action = page.locator("button.action-button").filter({ has: page.getByText(name, { exact: true }) });
    await expect(action).toBeEnabled();
    if ((await action.getAttribute("class"))?.includes("is-far")) {
      await action.click();
      await expect(action).toHaveClass(/is-near/, { timeout: 60_000 });
    }
    await commandWithRetry(async () => {
      await expect(action).toBeEnabled();
      await action.click();
    });
  };
  await perform("Mark the forest-edge spring");
  await perform("Collect raw water");
  const boil = page.locator("button.action-button").filter({
    has: page.getByText("Boil clean water at the campfire", { exact: true }),
  });
  await gatherUntilEnabled(boil);
  await perform("Boil clean water at the campfire");
  await perform("Drink clean water");
  await perform("Mark the Water Source on the map");
  await perform("Confirm the Level 2 project at the Planning board");
  await expect(page.getByRole("button", { name: /Q03 ·/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: /Q03 ·/ })).toBeVisible();

  await perform("Trace signal · North");
  await perform("Trace signal · East");
  await perform("Trace signal · West");
  await perform("Collect the parachute line");
  await perform("Collect the rescue metal scrap");
  await perform("Gather the rescue gear");
  for (let chops = 0; chops < 3; chops += 1) {
    await perform(`Chop the fallen tree (${chops}/3)`);
  }
  await perform("Treat Linh and bring her to camp");
  await perform("Talk to Linh · Prioritize a safe camp");
  await perform("Confirm the Level 3 project at the Planning board");
  await expect(page.getByRole("button", { name: /Q04 ·/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: /Q04 ·/ })).toBeVisible();

  for (let index = 1; index <= 3; index += 1) {
    await perform(`Collect scrap parts · ${index}/3`);
  }
  const pickaxe = page.locator("button.action-button").filter({
    has: page.getByText("Craft a stone pickaxe", { exact: true }),
  });
  await gatherUntilEnabled(pickaxe);
  await perform("Craft a stone pickaxe");
  await expect(page.getByRole("button", { name: /Q04 · 1\/6/ })).toBeVisible();
  if (!(await page.locator(".dock-chip").filter({ hasText: "Stone pickaxe" }).isVisible())) {
    await commandWithRetry(async () => {
      await page.locator("canvas").focus();
      await page.keyboard.press("q");
    });
  }
  await expect(page.locator(".dock-chip").filter({ hasText: "Stone pickaxe" })).toBeVisible();
  const receiver = page.locator("button.action-button").filter({
    has: page.getByText("Build the rescue receiver", { exact: true }),
  });
  await gatherUntilEnabled(receiver);
  await perform("Build the rescue receiver");
  await perform("Calibrate signal · North");
  await perform("Calibrate signal · East");
  await perform("Calibrate signal · West");
  await perform("Record the warning · Do not use high power");
  await perform("Confirm the Level 4 project at the Planning board");
  await expect(page.getByRole("button", { name: /Q05 ·/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: /Q05 ·/ })).toBeVisible();

  await perform("Receive the Level 5 project supplies");
  const project = page.locator("button.action-button").filter({
    has: page.getByText("Deliver the rest of the Level 5 project", { exact: true }),
  });
  await gatherUntilEnabled(project);
  await perform("Deliver the rest of the Level 5 project");
  const storage = page.locator("button.action-button").filter({
    has: page.getByText("Build basic storage", { exact: true }),
  });
  await gatherUntilEnabled(storage);
  await perform("Build basic storage");
  await expect(page.getByRole("button", { name: /Q05 ·/ })).toBeVisible();
  await page.reload();
  await expect(page.getByText("Store food and clean water", { exact: true })).toBeVisible();
  if (await page.getByText("Collect raw water at the spring", { exact: true }).isVisible()) {
    await perform("Collect raw water at the spring");
  }
  if (await boil.isVisible()) {
    await gatherUntilEnabled(boil);
    await perform("Boil clean water at the campfire");
  }
  await perform("Store food and clean water");
  await perform("Talk to Linh and get the storm warning");
  for (const structure of ["shelter", "campfire"]) {
    const reinforce = page.locator("button.action-button").filter({
      has: page.getByText(`Reinforce the ${structure}`, { exact: true }),
    });
    await gatherUntilEnabled(reinforce);
    await perform(`Reinforce the ${structure}`);
  }
  const shelterFromStorm = page.locator("button.action-button").filter({
    has: page.getByText("Shelter from the storm", { exact: true }),
  });
  await expect(shelterFromStorm).toBeVisible({ timeout: 150_000 });
  await perform("Shelter from the storm");
  await perform("Repair storage");
  await perform("Confirm the project and raise the island to Level 5");
  await page.reload();
  await expect(page.getByText("Build the Command Post", { exact: true })).toBeVisible();
  const commandPost = page.locator("button.action-button").filter({
    has: page.getByText("Build the Command Post", { exact: true }),
  });
  await gatherUntilEnabled(commandPost);
  await perform("Build the Command Post");
  await expect(page.getByRole("button", { name: /Q06 ·/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: /Q06 ·/ })).toBeVisible();
  await perform("Follow the stream to the crossing");
  await perform("Mark the near bank");
  await perform("Mark the far bank");
  await perform("Collect handrail wood · 8 wood");
  await perform("Collect handrail anchor stone · 4 stone");
  await perform("Collect plant fiber · 1/2");
  await perform("Collect plant fiber · 2/2");
  await perform("Collect dry branches for fuel");
  await perform("Make 2 handrail ropes");
  await perform("Build the stream handrail");
  await perform("Take a water sample from the far bank");
  await perform("Boil the sample into clean water");
  await perform("Confirm the Level 6 project at the Planning board");
  await expect(page.getByRole("button", { name: /Q07 ·/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: /Q07 ·/ })).toBeVisible();
  await perform("Survey the abandoned garden");
  await perform("Collect garden bed wood · 8 wood");
  await perform("Collect bed rope · 2 rope");
  await perform("Receive clean water for watering");
  await perform("Receive a stored food ration");
  for (let index = 1; index <= 3; index += 1) {
    await perform(`Collect quest seeds · ${index}/3`);
  }
  await perform("Note edible plants in the field journal");
  await perform("Build a garden bed");
  await perform("Sow 3 seeds");
  await perform("Water the bed once");
  await perform("Store the food ration");
  await perform("Confirm the Level 7 project at the Planning board");
  await expect(page.getByRole("button", { name: /Q08 ·/ })).toBeVisible();
  for (const track of ["first", "second", "third"]) {
    await perform(`Follow Duy's ${track} marker`);
  }
  await perform("Take the safe detour");
  await perform("Open the rescue crate for bandages");
  await perform("Treat Duy");
  await perform("Escort Duy to camp");
  await perform("Report the route to Duy");
  await perform("Confirm the Level 8 project at the Planning board");
  await expect(page.getByRole("button", { name: /Q09 ·/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: /Q09 ·/ })).toBeVisible();
  for (const point of ["camp", "stream", "garden", "Duy rescue point"]) {
    await perform(`Mark the ${point} on the map`);
  }
  await perform("Walk the marked route");
  await perform("Collect trail marker wood · 6 wood");
  await perform("Collect trail marker rope · 2 rope");
  await perform("Build a trail marker");
  await perform("Report the safe route to Duy");
  await perform("Confirm the Level 9 project at the Planning board");
  await expect(page.getByRole("button", { name: /Q10 ·/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: /Q10 ·/ })).toBeVisible();
  await perform("Collect project wood · 30 wood");
  await perform("Collect project stone · 14 stone");
  await perform("Collect project rope · 6 rope");
  await perform("Receive cooking ingredients");
  await perform("Receive campfire fuel");
  await perform("Collect 4 seeds for the community garden");
  await perform("Receive Level 10 project supplies");
  await perform("Cook a community meal");
  await perform("Store the meal in community storage");
  await perform("Seal the food in storage");
  await page.reload();
  await expect(page.getByText("Pay the Level 10 project cost", { exact: true })).toBeVisible();
  const project10 = page.locator("button.action-button").filter({
    has: page.getByText("Pay the Level 10 project cost", { exact: true }),
  });
  await gatherUntilEnabled(project10);
  await perform("Pay the Level 10 project cost");
  const house = page.locator("button.action-button").filter({
    has: page.getByText("Build a fortified house", { exact: true }),
  });
  await gatherUntilEnabled(house);
  await perform("Build a fortified house");
  const garden = page.locator("button.action-button").filter({
    has: page.getByText("Expand the community garden", { exact: true }),
  });
  await gatherUntilEnabled(garden);
  await perform("Expand the community garden");
  await page.getByRole("tab", { name: /^NPC jobs/ }).click();
  await perform("Assign Duy to farming");
  await page.getByRole("tab", { name: /^Player/ }).click();
  await perform("Confirm the Level 10 project at the Planning board");
  await expect(page.getByRole("button", { name: /Q11 ·/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: /Q11 ·/ })).toBeVisible();
  if (!(await page.locator(".dock-chip").filter({ hasText: "Stone pickaxe" }).isVisible())) {
    await commandWithRetry(async () => {
      await page.locator("canvas").focus();
      await page.keyboard.press("q");
    });
  }
  await expect(page.locator(".dock-chip").filter({ hasText: "Stone pickaxe" })).toBeVisible();
  await perform("Clear the cracked rock");
  for (let index = 1; index <= 3; index += 1) {
    await perform(`Mine a stone sample · ${index}/3`);
  }
  await perform("Collect 2 safety ropes");
  await perform("Secure the safety rope");
  await perform("Report the cliff trail at camp");
  await perform("Confirm the Level 11 project at the Planning board");
  await page.reload();
  await expect(page.getByRole("button", { name: /Q12 ·/ })).toBeVisible();
  for (const name of [
    "Survey the near anchor",
    "Survey the ravine anchor",
    "Recover the lens",
    "Collect station repair parts",
    "Reinforce the station",
    "Build the ravine bridge",
    "Activate the station",
  ]) {
    const action = page.locator("button.action-button").filter({
      has: page.getByText(name, { exact: true }),
    });
    await gatherUntilEnabled(action);
    await perform(name);
  }
  await perform("Confirm the Level 12 project at the Planning board");
  await page.reload();
  await expect(page.getByRole("button", { name: /Q13 ·/ })).toBeVisible();
  for (const name of [
    "Collect the first journal page",
    "Collect the second journal page",
    "Collect the third journal page",
    "Dry the journal at the campfire",
    "Compare the signal map",
    "Talk to Linh",
    "Talk to Duy",
    "Prepare the rescue plan",
  ]) {
    await perform(name);
  }
  await perform("Confirm the Level 13 project at the Planning board");
  await page.reload();
  await expect(page.getByRole("button", { name: /Q14 ·/ })).toBeVisible();
  for (const name of ["Build a coastal raft", "Prepare a rescue line"]) {
    const action = page.locator("button.action-button").filter({
      has: page.getByText(name, { exact: true }),
    });
    await gatherUntilEnabled(action);
    await perform(name);
  }
  for (const name of [
    "Board the raft at Blue Lagoon",
    "Reach the Blue Lagoon signal",
    "Choose a rescue priority: Rescue An first",
    "Bring An to safety",
    "Escort An to the safe shore",
    "Recover the signal battery",
    "Return the raft to the landing and go ashore",
    "Bring the battery to camp",
    "Talk to An",
    "Confirm the Level 14 project at the Planning board",
  ]) {
    await perform(name);
  }
  await page.reload();
  await expect(page.getByRole("button", { name: /Q15 ·/ })).toBeVisible();
  for (const name of [
    "Receive Level 15 project supplies",
    "Collect quest ore and parts",
    "Pay the Level 15 project cost",
    "Craft the generator repair kit",
    "Build a workshop",
    "Assign Duy as observer",
    "Start the generator",
    "Choose a response to heavy rain: Disconnect power",
    "Repair the fuse",
    "Confirm the generator is stable",
  ]) {
    const action = page.locator("button.action-button").filter({
      has: page.getByText(name, { exact: true }),
    });
    await gatherUntilEnabled(action);
    await perform(name);
  }
  await perform("Confirm the Level 15 project at the Planning board");
  await page.reload();
  await expect(page.getByRole("button", { name: /Q16 ·/ })).toBeVisible();
  for (const name of [
    "Survey the stone tablet",
    "Record the first symbol",
    "Record the second symbol",
    "Record the third symbol",
    "Ask An to interpret the symbols",
  ]) await perform(name);
  await page.getByRole("button", { name: /Map M/ }).click();
  await page.getByRole("button", { name: "Mark the flood crossing", exact: true }).click();
  await page.getByRole("button", { name: "Close map" }).click();
  await perform("Mark the discovery");
  await perform("Visit the first landmark");
  await perform("Confirm the Level 16 project at the Planning board");
  await expect(page.getByRole("button", { name: /Q17 ·/ })).toBeVisible();
  for (const name of [
    "Collect durable bridge wood",
    "Survey the near bank",
    "Survey the far bank",
    "Build the reinforced bridge",
    "Build the waystation",
    "Store 3 wood at the waystation",
    "Check the route in rain and collect a free repair kit",
    "Repair the bridge with the quest kit",
  ]) {
    const action = page.locator("button.action-button").filter({
      has: page.getByText(name, { exact: true }),
    });
    await gatherUntilEnabled(action);
    await perform(name);
  }
  await perform("Confirm the Level 17 project at the Planning board");
  await expect(page.getByRole("button", { name: /Q18 ·/ })).toBeVisible();
  for (const name of [
    "Follow the signal to the shelter",
    "Open the mechanical switch",
    "Collect medical supplies",
    "Recover the dry records",
    "Treat Mai",
    "Lead Mai out of the shelter",
    "Escort Mai to camp",
    "Read the records with Mai",
  ]) await perform(name);
  await perform("Confirm the Level 18 project at the Planning board");
  await expect(page.getByRole("button", { name: /Q19 ·/ })).toBeVisible();
  await perform("Collect plateau supplies and a loaned coat from Mai");
  await page.getByRole("button", { name: /Backpack Tab/ }).click();
  const equipped = page.waitForResponse((response) =>
    response.url().endsWith("/api/game/command") &&
    response.request().postDataJSON()?.action === "equip_item", { timeout: 15_000 });
  await page.getByRole("button", { name: "Equip Mai's warm coat" }).click();
  expect((await equipped).status()).toBe(201);
  await page.getByRole("button", { name: "Close backpack" }).click();
  for (const name of [
    "Prepare for the plateau: mist reduces visibility, but cold causes no damage",
    "Place the first trail marker",
    "Place the second trail marker",
    "Place the third trail marker",
    "Recover the sensor",
    "Collect clay and charcoal for the furnace",
    "Bring the sensor to camp and prepare the furnace",
    "Confirm the Level 19 project at the Planning board",
    "Collect furnace supplies",
    "Smelt 4 iron bars",
    "Build the data reader",
    "Recover the first recording",
    "Recover the second recording",
    "Recover the third recording",
    "Receive Level 20 project supplies",
    "Collect project supplies on the plateau",
    "Pay the Level 20 project cost",
    "Check the plateau route",
  ]) {
    const action = page.locator("button.action-button").filter({
      has: page.getByText(name, { exact: true }),
    });
    await gatherUntilEnabled(action);
    await perform(name);
  }
  await perform("Confirm the Level 20 project at the Planning board");
  await expect(page.getByRole("button", { name: /Q21 ·/ })).toBeVisible();
  for (const name of [
    "Follow the markers to the Center",
    "Survey the subsidence",
    "Find a safe entrance",
    "Build the outpost",
    "Isolate the old power source",
    "Confirm the Level 21 project at the Planning board",
    "Prepare the coastal route",
  ]) {
    const action = page.locator("button.action-button").filter({
      has: page.getByText(name, { exact: true }),
    });
    await gatherUntilEnabled(action);
    await perform(name);
  }
  await perform("Board the raft");
  for (const name of [
    "Reach the reef shore safely",
    "Dive at the reef",
    "Recover the navigation unit",
    "Check reef protection",
  ]) await perform(name);
  await perform("Return the raft to the landing and go ashore");
  for (const name of [
    "Return the navigation unit to the outpost",
    "Confirm the Level 22 project at the Planning board",
    "Open the mine entrance",
    "Inspect the structure",
    "Build the first support",
    "Build the second support",
    "Choose how to move the core: Carry the core",
    "Bring the core to the outpost",
    "Confirm the Level 23 project at the Planning board",
    "Survey the first plant sample",
    "Survey the second plant sample",
    "Survey the third plant sample",
    "Ask An to analyze the samples",
    "Choose a conservation method: Limited sampling",
    "Collect greenhouse supplies",
    "Build the greenhouse",
    "Plant the sample",
  ]) {
    const action = page.locator("button.action-button").filter({
      has: page.getByText(name, { exact: true }),
    });
    await gatherUntilEnabled(action);
    await perform(name);
  }
  const biologicalMaterial = page.locator("button.action-button").filter({
    has: page.getByText("Collect biological material", { exact: true }),
  });
  await expect(biologicalMaterial).toBeEnabled({ timeout: 160_000 });
  for (const name of [
    "Collect biological material",
    "Prepare the damper with An",
    "Confirm the Level 24 project at the Planning board",
    "Receive Level 25 project supplies",
    "Collect project materials",
    "Pay the Level 25 project cost",
    "Install the navigation unit",
    "Install the power core",
    "Install the damper",
    "Test the circuit",
    "Record the offshore signal",
    "Meet to decide on further observation",
    "Confirm the Level 25 project at the Planning board",
  ]) {
    const action = page.locator("button.action-button").filter({
      has: page.getByText(name, { exact: true }),
    });
    await gatherUntilEnabled(action);
    await perform(name);
  }
  await expect(page.getByRole("button", { name: /Q26 ·/ })).toBeVisible();
  for (const name of [
    "Collect electrical supplies",
    "Prepare three insulators",
    "Build the camp power pole",
    "Build the outpost power pole",
    "Build the tower power pole",
    "Install the camp switch",
    "Install the outpost switch",
    "Supply low power",
    "Isolate the warned branch",
    "Confirm the Level 26 project at the Planning board",
    "Follow the sensor data",
    "Open the data archive",
    "Read the final recording",
    "Select passive observation",
    "Confirm the Level 27 project at the Planning board",
    "Open the response board",
    "Check the shelter",
    "Check the storage",
    "Check the garden",
    "Check the medical station",
    "Assign support",
    "Check supplies and the kit",
    "Start the drill",
  ]) {
    const action = page.locator("button.action-button").filter({
      has: page.getByText(name, { exact: true }),
    });
    await gatherUntilEnabled(action);
    await perform(name);
  }
  const repair = page.locator("button.action-button").filter({
    has: page.getByText("Repair a simulated issue: shelter", { exact: true }),
  });
  await expect(repair).toBeEnabled({ timeout: 180_000 });
  for (const name of [
    "Repair a simulated issue: shelter",
    "Confirm safety with Mai",
    "Confirm the Level 28 project at the Planning board",
    "Talk to Linh",
    "Talk to An",
    "Talk to Duy",
    "Talk to Mai",
    "Choose a priority: Balance both",
    "Confirm the choice",
    "Check the antenna and backup battery",
    "Check the cutoff and observation equipment",
    "Confirm the Level 29 project at the Planning board",
    "Review and acknowledge the Level 30 warning: I understand",
    "Choose the tower operating policy: Balance both",
    "Reconnect the safe outpost power branch",
    "Begin testing the tower",
    "Check the first reading",
    "Check the second reading",
    "Check the third reading",
    "Check the safety shutdown",
    "Receive Level 30 project supplies",
    "Collect Level 30 project materials",
    "Pay the Level 30 project cost",
    "Confirm the Level 30 project at the Planning board",
    "Meet Captain Van at the lagoon shore",
    "Collect maritime supplies",
    "Build the shipyard",
    "Build the safe harbor",
    "Build a cargo boat for the tutorial voyage",
    "Build a patrol boat (not yet controllable)",
    "Choose the first crew member: Linh",
    "Choose a different second crew member: Duy",
    "Prepare two meals",
    "Depart on the tutorial voyage",
  ]) {
    const action = page.locator("button.action-button").filter({
      has: page.getByText(name, { exact: true }),
    });
    await gatherUntilEnabled(action);
    await perform(name);
  }
  const sea = page.getByRole("region", { name: "Tutorial voyage" });
  await expect(sea).toBeVisible();
  const getState = async () => (await (await page.request.get("/api/game/state")).json()).state as {
    voyage: { x: number; y: number; phase: string };
    quests: Record<string, { status: string }>;
    flags: Record<string, unknown>;
  };
  const sail = async (direction: string, count: number) => {
    for (let step = 0; step < count; step += 1) {
      const before = (await getState()).voyage;
      const button = sea.getByRole("button", { name: direction, exact: true });
      await expect(button).toBeEnabled();
      await button.click();
      await expect.poll(async () => {
        const after = (await getState()).voyage;
        return after.x !== before.x || after.y !== before.y;
      }, { timeout: 15_000 }).toBe(true);
      await page.waitForTimeout(250);
    }
  };
  await sail("North", 7);
  await sail("East", 24);
  await sail("South", 7);
  await expect.poll(async () => (await getState()).voyage.phase).toBe("returning");
  await sail("North", 7);
  await sail("West", 24);
  await sail("South", 6);
  await expect.poll(async () => (await getState()).quests.Q30.status).toBe("COMPLETED");
  expect((await getState()).flags.campaignCompleted).toBe(true);
  await page.reload();
  await expect.poll(async () => (await getState()).quests.Q30.status).toBe("COMPLETED");
  expect((await getState()).flags.campaignCompleted).toBe(true);
});
