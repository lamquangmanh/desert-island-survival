import { randomUUID } from 'node:crypto';
import type { GameSnapshot } from '../../src/game/island-state';
import { RECIPES } from '../../src/game/items';
import {
  CHAPTER_QUESTS,
  chapterStepApplies,
} from '../../src/game/chapter-quests';
import {
  distance,
  getInteractionPoint,
  WALK_SPEED,
  RESOURCE_KINDS,
  RESOURCE_NODES,
  type Point,
  type ResourceKind,
} from '../../src/game/world-layout';
import {
  createTestApp,
  registerPlayer,
  sessionCookie,
  type TestApp,
} from './test-app';

interface ActionInput {
  target?: string;
  choice?: string;
  gender?: string;
  landingRegion?: string;
}

describe.each([
  {
    name: 'balanced and crafted coat',
    rescue: 'an',
    weather: 'low_load',
    transport: 'carry',
    ecosystem: 'propagate',
    policy: 'BALANCED',
    coat: 'warm_coat',
  },
  {
    name: 'rescue and loaned coat',
    rescue: 'battery',
    weather: 'disconnect',
    transport: 'cart',
    ecosystem: 'limited',
    policy: 'RESCUE',
    coat: 'loaned_coat',
  },
  {
    name: 'preservation and loaned coat',
    rescue: 'an',
    weather: 'low_load',
    transport: 'cart',
    ecosystem: 'propagate',
    policy: 'PRESERVE',
    coat: 'loaned_coat',
  },
])('Q01–Q30 journey against PostgreSQL: $name', (scenario) => {
  let testApp: TestApp;
  let cookie: string;
  let snapshot: GameSnapshot;
  let position: Point;
  const economyAudit = new Map<
    string,
    {
      commands: number;
      gathers: Record<string, number>;
      crafts: Record<string, number>;
    }
  >();

  beforeAll(async () => {
    testApp = await createTestApp();
    ({ cookie } = await registerPlayer(testApp, 'journey_player'));
    snapshot = await getState();
  });

  afterAll(async () => {
    await testApp.app.close();
  });

  async function getState(sessionCookieValue = cookie): Promise<GameSnapshot> {
    const response = await testApp
      .http()
      .get('/api/game/state')
      .set('Cookie', sessionCookieValue)
      .expect(200);
    return response.body as GameSnapshot;
  }

  /** Walks to the action's interaction point, then acts. */
  async function act(
    action: string,
    input: ActionInput = {},
    requestId = randomUUID(),
  ): Promise<GameSnapshot> {
    const activeQuest = Object.entries(snapshot.state.quests).find(
      ([id, quest]) => /^Q\d\d$/.test(id) && quest.status === 'ACTIVE',
    )?.[0];
    const point = getInteractionPoint(
      snapshot.state,
      action,
      input.target,
      input.choice,
    );
    if (
      point &&
      snapshot.state.flags.q14OnRaft === true &&
      (input.target === 'q14_evacuate_first' ||
        input.target === 'q14_evacuate_second')
    ) {
      point.x = 39.5;
      point.z = 22.5;
    }
    const body: Record<string, unknown> = {
      requestId,
      expectedVersion: snapshot.stateVersion,
      action,
      ...input,
    };
    if (point) {
      testApp.clock.advance(
        (distance(position, point) / WALK_SPEED) * 1000 + 100,
      );
      position = { x: point.x, z: point.z };
      body.x = point.x;
      body.z = point.z;
    }
    const response = await testApp
      .http()
      .post('/api/game/command')
      .set('Cookie', cookie)
      .send(body);
    if (response.status !== 201) {
      throw new Error(
        `${action} failed with ${response.status}: ${JSON.stringify(response.body)}`,
      );
    }
    if (process.env.ECONOMY_AUDIT === '1' && activeQuest) {
      const stats = economyAudit.get(activeQuest) ?? {
        commands: 0,
        gathers: {},
        crafts: {},
      };
      stats.commands += 1;
      if (action === 'gather_resource') {
        const node = RESOURCE_NODES.find(
          (candidate) => candidate.id === input.target,
        );
        if (!node) throw new Error(`Unknown resource node: ${input.target}`);
        stats.gathers[node.kind] = (stats.gathers[node.kind] ?? 0) + 1;
      } else if (action === 'craft_item' && input.target) {
        stats.crafts[input.target] = (stats.crafts[input.target] ?? 0) + 1;
      }
      economyAudit.set(activeQuest, stats);
    }
    snapshot = response.body as GameSnapshot;
    return snapshot;
  }

  const SOURCES: Record<string, ResourceKind> = {
    wood: 'tree',
    leaf: 'palm',
    fiber: 'bush',
    branch: 'branches',
    iron_ore: 'iron',
  };
  let gathers = 0;

  const have = (item: string) => snapshot.state.inventory[item] ?? 0;

  async function hold(tool: string): Promise<void> {
    if (snapshot.state.equipment.hand !== tool) {
      await act('equip_item', { target: tool });
    }
  }

  async function gatherFrom(kind: ResourceKind): Promise<void> {
    const definition = RESOURCE_KINDS[kind];
    if (definition.tool) await hold(definition.tool);
    const node = RESOURCE_NODES.filter((candidate) => {
      if (candidate.kind !== kind) return false;
      const entry = snapshot.state.nodes[candidate.id];
      return entry?.respawnAt == null;
    }).sort(
      (left, right) => distance(left, position) - distance(right, position),
    )[0];
    if (!node) throw new Error(`No ${kind} node is available.`);
    testApp.clock.advance(definition.gatherMs);
    gathers += 1;
    await act('gather_resource', { target: node.id });
  }

  /** Gathers or crafts until the inventory holds `amount` of `item`. */
  async function acquire(item: string, amount: number): Promise<void> {
    while (have(item) < amount) {
      if (item === 'raw_food') {
        await act('collect_villager_output');
      } else if (
        item === 'rope' ||
        item === 'plank' ||
        item === 'cloth' ||
        item === 'meal'
      ) {
        const recipe = RECIPES[item];
        for (const [input, count] of Object.entries(recipe.inputs)) {
          await acquire(input, count);
        }
        await act('craft_item', { target: item });
      } else if (item === 'stone') {
        await gatherFrom(
          snapshot.state.flags.pickaxeCrafted ? 'rock' : 'pebbles',
        );
      } else {
        await gatherFrom(SOURCES[item]);
      }
    }
  }

  async function acquireAll(items: Record<string, number>): Promise<void> {
    for (const [item, amount] of Object.entries(items)) {
      await acquire(item, amount);
    }
    for (const [item, amount] of Object.entries(items)) {
      if (have(item) < amount) await acquire(item, amount);
    }
  }

  it('creates the character at the selected landing region', async () => {
    await act('choose_profile', { gender: 'male', landingRegion: 'west' });
    expect(snapshot.state.position).toEqual({ x: -80, z: 0 });
    position = { x: -80, z: 0 };
  });

  it('rejects interactions away from the marked location and teleports', async () => {
    testApp.clock.advance(2_000);
    const far = await testApp
      .http()
      .post('/api/game/command')
      .set('Cookie', cookie)
      .send({
        requestId: randomUUID(),
        expectedVersion: snapshot.stateVersion,
        action: 'open_cache',
        x: -74,
        z: 0,
      });
    expect(far.status).toBe(422);
    expect(far.body).toMatchObject({
      statusCode: 422,
      code: 'OUT_OF_RANGE',
      params: { place: 'starter_cache' },
    });

    testApp.clock.advance(1_000);
    const teleport = await testApp
      .http()
      .post('/api/game/command')
      .set('Cookie', cookie)
      .send({
        requestId: randomUUID(),
        expectedVersion: snapshot.stateVersion,
        action: 'open_cache',
        x: 20,
        z: 0,
      });
    expect(teleport.status).toBe(422);
    expect((await getState()).stateVersion).toBe(snapshot.stateVersion);
  });

  it('returns coded validation errors for malformed commands', async () => {
    const response = await testApp
      .http()
      .post('/api/game/command')
      .set('Cookie', cookie)
      .send({ requestId: 'not-a-uuid', expectedVersion: 0, action: 'nope' })
      .expect(400);
    const body = response.body as {
      statusCode: number;
      code: string;
      params: { details?: unknown };
    };
    expect(body).toMatchObject({ statusCode: 400, code: 'VALIDATION_FAILED' });
    expect(Array.isArray(body.params.details)).toBe(true);
    expect((body.params.details as unknown[]).length).toBeGreaterThan(0);
  });

  it('replays a duplicate request without granting the reward twice', async () => {
    const requestId = randomUUID();
    const first = await act('open_cache', {}, requestId);
    const replay = await testApp
      .http()
      .post('/api/game/command')
      .set('Cookie', cookie)
      .send({
        requestId,
        expectedVersion: first.stateVersion - 1,
        action: 'open_cache',
        x: position.x,
        z: position.z,
      })
      .expect(201);
    expect((replay.body as GameSnapshot).stateVersion).toBe(first.stateVersion);
    expect((await getState()).state.inventory.branch).toBe(6);
  });

  it('completes the rewritten Q01–Q05 economy and reaches island level 5', async () => {
    const startedAt = testApp.clock.now();
    await act('choose_camp', { target: 'west' });
    await expect(act('build_shelter')).rejects.toThrow(
      '"code":"PREREQUISITE_REQUIRED"',
    );
    await acquireAll({ fiber: 2 });
    await act('craft_item', { target: 'stone_axe' });
    expect(snapshot.state.equipment.hand).toBe('stone_axe');
    await acquireAll({ wood: 12, leaf: 10, rope: 6 });
    await act('build_shelter');
    await acquireAll({ branch: 6, stone: 4 });
    await act('light_campfire');
    await act('rest_at_camp');
    expect(snapshot.state.quests.Q01.status).toBe('COMPLETED');

    await act('mark_water_source');
    await act('collect_raw_water');
    await acquire('branch', 1);
    await act('boil_water');
    await act('drink_clean_water');
    await act('mark_map');
    await act('turn_in_level', { target: '2' });

    for (const signal of ['north', 'east', 'west']) {
      await act('scan_signal', { target: signal });
    }
    await act('gather_node', { target: 'rescue_line' });
    await act('gather_node', { target: 'rescue_scrap' });
    await act('collect_rescue_gear');
    await expect(act('rescue_linh')).rejects.toThrow(
      '"requirement":"linhPathCleared"',
    );
    await hold('stone_axe');
    for (let chop = 0; chop < 3; chop += 1) {
      testApp.clock.advance(1_500);
      await act('clear_linh_path');
    }
    await act('rescue_linh');
    await act('choose_linh_priority', { choice: 'safety' });
    await act('turn_in_level', { target: '3' });

    await acquireAll({ branch: 3, stone: 3, rope: 2 });
    await act('craft_item', { target: 'stone_pickaxe' });
    for (const node of ['level4_scrap_a', 'level4_scrap_b', 'level4_scrap_c']) {
      await act('gather_node', { target: node });
    }
    await acquireAll({ iron_ore: 2, rope: 2 });
    await act('craft_receiver');
    for (const signal of ['north', 'east', 'west']) {
      await act('calibrate_signal', { target: signal });
    }
    await act('record_warning', { choice: 'do_not_overload' });
    await act('turn_in_level', { target: '4' });
    expect(snapshot.islandLevel).toBe(4);

    await act('start_level5_project');
    await acquireAll({ wood: 12, stone: 6, rope: 3, iron_ore: 1 });
    await act('fund_level5_project');
    await acquireAll({ wood: 10, rope: 4 });
    await act('build_storage');
    await act('collect_raw_water');
    await acquire('branch', 1);
    await act('boil_water');
    await act('store_supplies');
    await act('warn_storm');
    for (const structure of ['shelter', 'campfire']) {
      await acquireAll({ wood: 4, rope: 1 });
      await act('reinforce_structure', { target: structure });
    }
    for (let beat = 0; beat < 13; beat += 1) {
      testApp.clock.advance(10_000);
      const response = await testApp
        .http()
        .post('/api/game/heartbeat')
        .set('Cookie', cookie)
        .expect(201);
      snapshot = response.body as GameSnapshot;
    }
    await act('start_storm');
    expect(snapshot.state.storm.damaged).toEqual(['storage']);
    await act('repair_storm_damage');
    await act('turn_in_level', { target: '5' });
    await acquireAll({ plank: 20, stone: 10, rope: 6 });
    await act('build_command_post');

    expect(snapshot.islandLevel).toBe(5);
    expect(snapshot.state.quests.Q05.status).toBe('COMPLETED');
    expect(snapshot.state.clock.activeSeconds).toBeGreaterThan(0);
    const minutes = (testApp.clock.now() - startedAt) / 60_000;
    console.info(
      `Q01–Q05 simulated route: ${gathers} gathers, ${minutes.toFixed(1)} min`,
    );
    expect(gathers).toBeGreaterThan(60);
  });

  it('restores the confirmed Level 5 state after logout and login', async () => {
    await testApp
      .http()
      .post('/api/auth/logout')
      .set('Cookie', cookie)
      .expect(201);
    const expired = await testApp
      .http()
      .get('/api/game/state')
      .set('Cookie', cookie)
      .expect(401);
    expect(expired.body).toMatchObject({ code: 'SESSION_EXPIRED' });

    const login = await testApp
      .http()
      .post('/api/auth/login')
      .send({
        username: 'journey_player',
        password: 'correct horse battery staple',
      })
      .expect(201);
    const restored = await getState(sessionCookie(login.headers['set-cookie']));
    expect(restored.islandLevel).toBe(5);
    expect(restored.stateVersion).toBe(snapshot.stateVersion);
    expect(restored.state.position).toEqual(position);
    expect(restored.state.inventory).toEqual(snapshot.state.inventory);
    cookie = sessionCookie(login.headers['set-cookie']);
    snapshot = restored;
  });

  it('completes Q06–Q10 using the guaranteed supplies and spatial interactions', async () => {
    const missingPosition = await testApp
      .http()
      .post('/api/game/command')
      .set('Cookie', cookie)
      .send({
        requestId: randomUUID(),
        expectedVersion: snapshot.stateVersion,
        action: 'start_stream_route',
      })
      .expect(400);
    expect(missingPosition.body).toMatchObject({ code: 'POSITION_REQUIRED' });

    await act('start_stream_route');
    await act('mark_stream_bank', { target: 'near' });
    await act('mark_stream_bank', { target: 'far' });
    for (const target of [
      'q06_wood_cache',
      'q06_stone_cache',
      'q06_fiber_a',
      'q06_fiber_b',
      'q06_branch_cache',
    ])
      await act('gather_node', { target });
    await act('craft_handrail_rope');
    await act('build_handrail');
    await act('collect_far_water');
    await act('boil_far_water');
    await act('turn_in_level', { target: '6' });

    await act('survey_garden');
    for (const target of [
      'q07_seed_a',
      'q07_seed_b',
      'q07_seed_c',
      'q07_wood_cache',
      'q07_rope_cache',
      'q07_water_cache',
      'q07_food_cache',
    ])
      await act('gather_node', { target });
    await act('record_field_notes');
    await act('build_garden_bed');
    await act('sow_garden_seeds');
    await act('water_garden');
    await act('store_garden_food');
    await act('turn_in_level', { target: '7' });

    for (const target of ['first', 'second', 'third'])
      await act('scan_duy_track', { target });
    await act('choose_duy_route', { choice: 'safe' });
    await act('gather_node', { target: 'q08_medical_cache' });
    await act('rescue_duy');
    await act('escort_duy');
    await act('report_duy_route');
    await act('turn_in_level', { target: '8' });

    for (const target of ['camp', 'stream', 'garden', 'duy'])
      await act('mark_region_point', { target });
    await act('travel_safe_route');
    await act('gather_node', { target: 'q09_marker_wood' });
    await act('gather_node', { target: 'q09_marker_rope' });
    await act('build_trail_marker');
    await act('report_trail');
    await act('turn_in_level', { target: '9' });
    await act('set_map_marker', { target: '10:10' });
    expect(snapshot.state.flags.userMapMarkers).toEqual(['10:10']);

    for (const target of [
      'q10_project_wood',
      'q10_project_stone',
      'q10_project_rope',
      'q10_food_cache',
      'q10_fuel_cache',
      'q10_seed_cache',
    ])
      await act('gather_node', { target });
    await act('start_level10_project');
    expect(snapshot.state.projectEscrow.Q10).toEqual({
      plank: 42,
      stone: 21,
      rope: 14,
      cloth: 9,
    });
    await acquireAll({ plank: 18, stone: 9, rope: 6, cloth: 3 });
    await act('fund_level10_project');
    expect(snapshot.state.projectEscrow.Q10).toEqual({
      plank: 60,
      stone: 30,
      rope: 20,
      cloth: 12,
    });
    await acquireAll({ plank: 30, stone: 12, rope: 10 });
    await act('build_fortified_house');
    await acquireAll({ wood: 12, leaf: 8, seed: 4 });
    await act('expand_garden');
    await act('cook_community_meal');
    await act('store_community_meal');
    await act('resolve_animal_threat', { choice: 'secure_food' });
    await act('assign_villager', { choice: 'farm' });
    const turnInId = randomUUID();
    await act('turn_in_level', { target: '10' }, turnInId);
    const completedVersion = snapshot.stateVersion;
    await act('turn_in_level', { target: '10' }, turnInId);

    expect(snapshot.islandLevel).toBe(10);
    expect(snapshot.state.quests.Q10.status).toBe('COMPLETED');
    expect(snapshot.stateVersion).toBe(completedVersion);
    await testApp
      .http()
      .post('/api/game/heartbeat')
      .set('Cookie', cookie)
      .expect(201);
    for (let tick = 0; tick < 61; tick += 1) {
      testApp.clock.advance(10_000);
      const response = await testApp
        .http()
        .post('/api/game/heartbeat')
        .set('Cookie', cookie)
        .expect(201);
      snapshot = response.body as GameSnapshot;
    }
    expect(snapshot.state.villager.stored.farm).toBe(1);
    await testApp
      .http()
      .post('/api/auth/logout')
      .set('Cookie', cookie)
      .expect(201);
    const login = await testApp
      .http()
      .post('/api/auth/login')
      .send({
        username: 'journey_player',
        password: 'correct horse battery staple',
      })
      .expect(201);
    const restored = await getState(sessionCookie(login.headers['set-cookie']));
    expect(restored.state.flags.villagerAssignment).toBe('farm');
    expect(restored.state.villager.stored.farm).toBe(1);
    expect(restored.state.flags.userMapMarkers).toEqual(['10:10']);
    expect(restored.stateVersion).toBe(snapshot.stateVersion);
    expect(restored.state.quests.Q11.status).toBe('ACTIVE');
    cookie = sessionCookie(login.headers['set-cookie']);
    snapshot = restored;
  });

  it('opens the western cliff and completes Q11', async () => {
    await hold('stone_pickaxe');
    await act('clear_cliff_rock');
    for (const target of [
      'q11_rock_a',
      'q11_rock_b',
      'q11_rock_c',
      'q11_rope_cache',
    ]) {
      await act('gather_node', { target });
    }
    await act('secure_cliff_route');
    await act('return_from_cliff');
    await act('turn_in_level', { target: '11' });
    expect(snapshot.islandLevel).toBe(11);
    expect(snapshot.state.quests.Q11.status).toBe('COMPLETED');
    expect(snapshot.state.structures).toContain('cliff_safety_rope');
  });

  it('completes Q12–Q15 with quest supplies and project escrow', async () => {
    for (let level = 12; level <= 15; level += 1) {
      expect(snapshot.state.quests[`Q${level}`].status).toBe('ACTIVE');
      for (const step of CHAPTER_QUESTS[level]) {
        if (!chapterStepApplies(step, snapshot.state.flags)) continue;
        if (step.cost) await acquireAll(step.cost);
        const choice =
          step.id === 'q14_choice'
            ? scenario.rescue
            : step.id === 'q15_weather'
              ? scenario.weather
              : undefined;
        await act('advance_chapter', { target: step.id, choice });
        if (step.id === 'q14_board') {
          expect((await getState()).state.flags.q14OnRaft).toBe(true);
          await act('leave_raft');
          expect((await getState()).state.flags.q14OnRaft).toBe(false);
          await act('board_raft');
          expect((await getState()).state.flags.q14OnRaft).toBe(true);
        }
        if (step.id === 'q14_second') {
          expect((await getState()).state.questItems.rescue_battery).toBe(1);
        }
        if (step.id === 'q14_deliver') {
          expect(snapshot.state.questItems.rescue_battery).toBeUndefined();
        }
        if (step.id === 'q13_page_c') {
          expect((await getState()).state.questItems).toMatchObject({
            journal_page_a: 1,
            journal_page_b: 1,
            journal_page_c: 1,
          });
        }
        if (step.id === 'q15_supply') {
          expect(snapshot.state.projectEscrow.Q15).toEqual({
            plank: 49,
            iron_ore: 17,
            scrap: 9,
          });
        }
        if (step.id === 'q15_fund') {
          expect(snapshot.state.projectEscrow.Q15).toEqual({
            plank: 70,
            iron_ore: 24,
            scrap: 12,
          });
        }
      }
      await act('turn_in_level', { target: String(level) });
      expect(snapshot.islandLevel).toBe(level);
      expect(snapshot.state.quests[`Q${level}`].status).toBe('COMPLETED');
    }
    expect(snapshot.state.flags).toMatchObject({
      an_rescue_priority: scenario.rescue,
      anRescued: true,
      batteryRecovered: true,
      anJoined: true,
      generatorWeatherChoice: scenario.weather,
    });
    expect(snapshot.state.projectEscrow.Q15).toEqual({});
    const restored = await getState();
    expect(restored.state.flags.anJoined).toBe(true);
    expect(restored.islandLevel).toBe(15);
  });

  it('completes the Q16–Q20 prototype and persists its project accounting', async () => {
    for (let level = 16; level <= 20; level += 1) {
      expect(snapshot.state.quests[`Q${level}`].status).toBe('ACTIVE');
      for (const step of CHAPTER_QUESTS[level]) {
        if (step.cost) await acquireAll(step.cost);
        if (step.id === 'q16_mark') {
          await act('set_map_marker', { target: '-7:20' });
        }
        if (step.id === 'q19_prepare') {
          if (scenario.coat === 'warm_coat') {
            await acquireAll(RECIPES.warm_coat.inputs);
            await act('craft_item', { target: 'warm_coat' });
          }
          await act('equip_item', { target: scenario.coat });
          expect((await getState()).state.equipment.body).toBe(scenario.coat);
        }
        const requestId = randomUUID();
        await act('advance_chapter', { target: step.id }, requestId);
        if (step.id === 'q19_prepare') {
          expect(snapshot.state.equipment.body).toBe(scenario.coat);
          expect(snapshot.state.questItems).toMatchObject({
            plateau_meal: 1,
            plateau_rope: 1,
          });
        }
        if (step.id === 'q19_return') {
          expect(snapshot.state.questItems.calibrated_sensor).toBe(1);
          expect(snapshot.state.questItems.plateau_meal).toBeUndefined();
          expect(snapshot.state.questItems.plateau_rope).toBeUndefined();
        }
        if (step.id === 'q19_sensor') {
          expect(snapshot.state.questItems.calibrated_sensor).toBe(1);
        }
        if (step.id === 'q20_reader') {
          expect(snapshot.state.questItems.calibrated_sensor).toBeUndefined();
        }
        if (step.id === 'q18_record') {
          expect(snapshot.state.questItems.shelter_record).toBe(1);
          await act('advance_chapter', { target: step.id }, requestId);
          expect(snapshot.state.questItems.shelter_record).toBe(1);
        }
        if (step.id.startsWith('q20_record_')) {
          const item = step.id.replace('q20_record_', 'operator_record_');
          expect(snapshot.state.questItems[item]).toBe(1);
        }
        if (step.id === 'q17_store') {
          expect(snapshot.state.waystationStorage.wood).toBe(3);
          await act('waystation_withdraw', { target: 'wood', choice: 'one' });
          expect(snapshot.state.waystationStorage.wood).toBe(2);
          await act('waystation_deposit', { target: 'wood', choice: 'all' });
          expect(snapshot.state.waystationStorage.wood).toBeGreaterThan(2);
        }
        if (step.id === 'q17_check') {
          expect((await getState()).state.questItems.bridge_repair_kit).toBe(1);
          await act('advance_chapter', { target: step.id }, requestId);
          expect(snapshot.state.questItems.bridge_repair_kit).toBe(1);
        }
        if (step.id === 'q17_repair') {
          expect(snapshot.state.questItems.bridge_repair_kit).toBeUndefined();
        }
        if (step.id === 'q20_smelt') {
          const bars = have('iron_bar');
          await act('advance_chapter', { target: step.id }, requestId);
          expect(have('iron_bar')).toBe(bars);
        }
        if (step.id === 'q20_supply') {
          expect(snapshot.state.projectEscrow.Q20).toEqual({
            plank: 56,
            iron_bar: 21,
            herb: 12,
          });
        }
        if (step.id === 'q20_fund') {
          expect(snapshot.state.projectEscrow.Q20).toEqual({
            plank: 80,
            iron_bar: 30,
            herb: 16,
          });
        }
      }
      await act('turn_in_level', { target: String(level) });
      expect(snapshot.islandLevel).toBe(level);
      expect(snapshot.state.quests[`Q${level}`].status).toBe('COMPLETED');
      if (level === 18) {
        expect((await getState()).state.structures).toContain(
          'medical_station',
        );
        await acquire('cloth', 1);
        if (have('clean_water') === 0) {
          await acquire('branch', 1);
          testApp.clock.advance(2_000);
          await act('collect_raw_water');
          await act('boil_water');
        }
        const bandages = have('bandage');
        await act('craft_item', { target: 'bandage' });
        expect(snapshot.state.inventory.bandage).toBe(bandages + 1);
      }
    }
    const restored = await getState();
    expect(restored.islandLevel).toBe(20);
    expect(restored.state.flags.maiJoined).toBe(true);
    expect(restored.state.questItems).toMatchObject({
      shelter_record: 1,
      operator_record_a: 1,
      operator_record_b: 1,
      operator_record_c: 1,
    });
    expect(restored.state.projectEscrow.Q20).toEqual({});
  });

  it('completes the Q21–Q29 prototype without trading', async () => {
    for (let level = 21; level <= 29; level += 1) {
      expect(snapshot.state.quests[`Q${level}`].status).toBe('ACTIVE');
      for (const step of CHAPTER_QUESTS[level]) {
        if (!chapterStepApplies(step, snapshot.state.flags)) continue;
        if (step.cost) await acquireAll(step.cost);
        if (step.id === 'q22_route') await act('board_raft');
        if (step.id === 'q22_deliver') await act('leave_raft');
        if (step.id === 'q23_entrance') {
          await act('assign_villager', { choice: 'patrol' });
          await testApp
            .http()
            .post('/api/game/heartbeat')
            .set('Cookie', cookie)
            .expect(201);
          testApp.clock.advance(10_000);
          await testApp
            .http()
            .post('/api/game/heartbeat')
            .set('Cookie', cookie)
            .expect(201);
          snapshot = await getState();
          expect(snapshot.state.villager.assignment).toBe('patrol');
        }
        if (step.id === 'q28_assign') {
          await act('set_drill_assignment', {
            target: 'linh',
            choice: 'shelter',
          });
          await act('set_drill_assignment', {
            target: 'mai',
            choice: 'medical',
          });
          expect((await getState()).state.flags.q28Assignments).toEqual([
            'linh:shelter',
            'mai:medical',
          ]);
        }
        const choice =
          step.id === 'q23_recover'
            ? scenario.transport
            : step.id === 'q24_choice'
              ? scenario.ecosystem
              : step.id === 'q28_repair'
                ? 'shelter'
                : step.id === 'q29_policy'
                  ? scenario.policy
                  : undefined;
        await act('advance_chapter', { target: step.id, choice });
        if (step.id === 'q22_navigate')
          expect(snapshot.state.questItems.navigation_unit).toBe(1);
        if (step.id === 'q23_support_a') {
          const wrongSite = await testApp
            .http()
            .post('/api/game/command')
            .set('Cookie', cookie)
            .send({
              requestId: randomUUID(),
              expectedVersion: snapshot.stateVersion,
              action: 'advance_chapter',
              target: 'q23_support_b',
              x: position.x,
              z: position.z,
            });
          expect(wrongSite.status).toBe(422);
          expect(wrongSite.body).toMatchObject({ code: 'OUT_OF_RANGE' });
        }
        if (step.id === 'q23_recover')
          expect(snapshot.state.questItems.power_core).toBe(1);
        if (step.id === 'q25_navigation')
          expect(snapshot.state.questItems.navigation_unit).toBeUndefined();
        if (step.id === 'q25_core')
          expect(snapshot.state.questItems.power_core).toBeUndefined();
        if (step.id === 'q26_insulators')
          expect(snapshot.state.questItems.power_insulator).toBe(3);
        if (step.id === 'q26_pole_a')
          expect(snapshot.state.questItems.power_insulator).toBe(2);
        if (step.id === 'q26_pole_b')
          expect(snapshot.state.questItems.power_insulator).toBe(1);
        if (step.id === 'q26_pole_c')
          expect(snapshot.state.questItems.power_insulator).toBeUndefined();
        if (step.id === 'q28_supplies')
          expect(snapshot.state.questItems.drill_repair_kit).toBe(1);
        if (step.id === 'q28_repair') {
          expect(snapshot.state.questItems.drill_repair_kit).toBeUndefined();
          expect(snapshot.state.flags.q28DrillRepairTarget).toBe('shelter');
        }
        if (step.id === 'q24_sow') {
          const point = getInteractionPoint(
            snapshot.state,
            'advance_chapter',
            'q24_bio',
          )!;
          const early = await testApp
            .http()
            .post('/api/game/command')
            .set('Cookie', cookie)
            .send({
              requestId: randomUUID(),
              expectedVersion: snapshot.stateVersion,
              action: 'advance_chapter',
              target: 'q24_bio',
              x: point.x,
              z: point.z,
            });
          expect(early.status).toBe(409);
          expect(early.body).toMatchObject({ code: 'CROP_NOT_READY' });
          await testApp
            .http()
            .post('/api/game/heartbeat')
            .set('Cookie', cookie)
            .expect(201);
          for (let beat = 0; beat < 12; beat += 1) {
            testApp.clock.advance(10_000);
            const response = await testApp
              .http()
              .post('/api/game/heartbeat')
              .set('Cookie', cookie)
              .expect(201);
            snapshot = response.body as GameSnapshot;
          }
        }
        if (step.id === 'q24_bio')
          expect(snapshot.state.questItems.bio_sample).toBe(1);
        if (step.id === 'q24_damper')
          expect(snapshot.state.questItems.damping_module).toBe(1);
        if (step.id === 'q25_damper')
          expect(snapshot.state.questItems.damping_module).toBeUndefined();
        if (step.id === 'q26_power')
          expect(snapshot.state.power).toMatchObject({
            generatorOn: true,
            fault: true,
            outpostSwitch: true,
          });
        if (step.id === 'q26_isolate')
          expect(snapshot.state.power).toMatchObject({
            fault: false,
            outpostSwitch: false,
          });
        if (step.id === 'q28_drill') {
          const point = getInteractionPoint(
            snapshot.state,
            'advance_chapter',
            'q28_repair',
            'shelter',
          )!;
          testApp.clock.advance(
            (distance(position, point) / WALK_SPEED) * 1000 + 100,
          );
          position = { x: point.x, z: point.z };
          const early = await testApp
            .http()
            .post('/api/game/command')
            .set('Cookie', cookie)
            .send({
              requestId: randomUUID(),
              expectedVersion: snapshot.stateVersion,
              action: 'advance_chapter',
              target: 'q28_repair',
              choice: 'shelter',
              x: point.x,
              z: point.z,
            });
          expect(early.status).toBe(409);
          expect(early.body).toMatchObject({ code: 'STORM_NOT_READY' });
          await testApp
            .http()
            .post('/api/game/heartbeat')
            .set('Cookie', cookie)
            .expect(201);
          for (let beat = 0; beat < 12; beat += 1) {
            testApp.clock.advance(10_000);
            const response = await testApp
              .http()
              .post('/api/game/heartbeat')
              .set('Cookie', cookie)
              .expect(201);
            snapshot = response.body as GameSnapshot;
          }
        }
        if (step.id === 'q25_supply') {
          expect(snapshot.state.projectEscrow.Q25).toEqual({
            plank: 70,
            refined_metal: 28,
            scrap: 14,
          });
        }
        if (step.id === 'q25_fund') {
          expect(snapshot.state.projectEscrow.Q25).toEqual({
            plank: 100,
            refined_metal: 40,
            scrap: 20,
          });
        }
      }
      await act('turn_in_level', { target: String(level) });
      expect(snapshot.islandLevel).toBe(level);
      expect(snapshot.state.quests[`Q${level}`].status).toBe('COMPLETED');
    }
    const restored = await getState();
    expect(restored.state.flags).toMatchObject({
      coreTransport: scenario.transport,
      ecosystem_method: scenario.ecosystem,
      tower_policy: scenario.policy,
    });
    expect(restored.state.projectEscrow.Q25).toEqual({});
    expect(restored.islandLevel).toBe(29);
    if (process.env.ECONOMY_AUDIT === '1') {
      for (const [quest, stats] of economyAudit) {
        console.info(`ECONOMY ${quest} ${JSON.stringify(stats)}`);
      }
    }
  });

  it('requires the Q30 warning and project before the Level 30 upgrade', async () => {
    expect(snapshot.state.quests.Q30.status).toBe('ACTIVE');
    for (const step of CHAPTER_QUESTS[30].filter(
      (entry) => !entry.afterLevelUp,
    )) {
      if (step.cost) await acquireAll(step.cost);
      const choice =
        step.id === 'q30_warning'
          ? 'acknowledge'
          : step.id === 'q30_policy'
            ? 'RESCUE'
            : undefined;
      await act('advance_chapter', { target: step.id, choice });
      if (step.id === 'q30_policy') {
        expect((await getState()).state.flags).toMatchObject({
          q29_policy_choice: 'RESCUE',
          tower_policy: 'RESCUE',
        });
        await act('set_tower_policy', { choice: 'BALANCED' });
        expect((await getState()).state.flags).toMatchObject({
          q29_policy_choice: 'BALANCED',
          tower_policy: 'BALANCED',
        });
        for (const target of ['q29_rescue', 'q29_preserve']) {
          if (snapshot.state.flags[target] !== true)
            await act('advance_chapter', { target });
        }
      }
      if (step.id === 'q30_connect')
        expect(snapshot.state.power.outpostSwitch).toBe(true);
      if (step.id === 'q30_read_c')
        expect(snapshot.state.power).toMatchObject({
          tower: 'tripped',
          outpostSwitch: false,
          readings: [35, 60, 95],
        });
      if (step.id === 'q30_safety')
        expect(snapshot.state.power).toMatchObject({
          tower: 'monitoring',
          outpostSwitch: true,
        });
      if (step.id === 'q30_supply') {
        expect(snapshot.state.projectEscrow.Q30).toEqual({
          plank: 84,
          metal_nail: 21,
          sailcloth: 14,
          electrical_part: 9,
        });
      }
      if (step.id === 'q30_fund') {
        expect(snapshot.state.projectEscrow.Q30).toEqual({
          plank: 120,
          metal_nail: 30,
          sailcloth: 20,
          electrical_part: 12,
        });
      }
    }
    await act('turn_in_level', { target: '30' });
    const restored = await getState();
    expect(restored.islandLevel).toBe(30);
    expect(restored.state.flags.level30TurnedIn).toBe(true);
    expect(restored.state.flags.mvp_campaign_complete).toBeUndefined();
    expect(restored.state.projectEscrow.Q30).toEqual({});
    expect(restored.state.quests.Q30.status).toBe('ACTIVE');
    for (const step of CHAPTER_QUESTS[30].filter(
      (entry) => entry.afterLevelUp && entry.id !== 'q30_voyage',
    )) {
      if (step.cost) await acquireAll(step.cost);
      if (step.id === 'q30_crew_b') {
        const duplicate = await testApp
          .http()
          .post('/api/game/command')
          .set('Cookie', cookie)
          .send({
            requestId: randomUUID(),
            expectedVersion: snapshot.stateVersion,
            action: 'advance_chapter',
            target: step.id,
            choice: 'linh',
            ...position,
          });
        expect(duplicate.status).toBe(400);
        expect(duplicate.body).toMatchObject({ code: 'INVALID_CHOICE' });
      }
      if (step.id === 'q30_depart') {
        await acquire('wood', 2);
        const depositId = randomUUID();
        const loaded = await act(
          'cargo_deposit',
          { target: 'wood', choice: 'one' },
          depositId,
        );
        const replay = await testApp
          .http()
          .post('/api/game/command')
          .set('Cookie', cookie)
          .send({
            requestId: depositId,
            expectedVersion: loaded.stateVersion - 1,
            action: 'cargo_deposit',
            target: 'wood',
            choice: 'one',
            ...position,
          })
          .expect(201);
        expect((replay.body as GameSnapshot).state.cargoStorage.wood).toBe(1);
        expect((await getState()).state.cargoStorage.wood).toBe(1);
      }
      const choice =
        step.id === 'q30_crew_a'
          ? 'linh'
          : step.id === 'q30_crew_b'
            ? 'duy'
            : undefined;
      await act('advance_chapter', { target: step.id, choice });
    }
    expect(snapshot.state.structures).toEqual(
      expect.arrayContaining([
        'shipyard',
        'safe_harbor',
        'cargo_boat',
        'patrol_boat',
      ]),
    );
    const cargoAtSea = await testApp
      .http()
      .post('/api/game/command')
      .set('Cookie', cookie)
      .send({
        requestId: randomUUID(),
        expectedVersion: snapshot.stateVersion,
        action: 'cargo_withdraw',
        target: 'wood',
        choice: 'all',
        ...position,
      });
    expect(cargoAtSea.status).toBe(409);
    expect(cargoAtSea.body).toMatchObject({ code: 'CARGO_UNAVAILABLE' });
    expect((await getState()).state.cargoStorage.wood).toBe(1);
    const bypass = await testApp
      .http()
      .post('/api/game/command')
      .set('Cookie', cookie)
      .send({
        requestId: randomUUID(),
        expectedVersion: snapshot.stateVersion,
        action: 'advance_chapter',
        target: 'q30_voyage',
        ...position,
      });
    expect(bypass.status).toBe(409);
    expect(bypass.body).toMatchObject({ code: 'VOYAGE_AT_SEA' });
    const cargo = { ...snapshot.state.inventory };
    const steerRequest = randomUUID();
    const steered = await act(
      'sail_move',
      { choice: 'northeast' },
      steerRequest,
    );
    expect(steered.state.voyage.x).toBeCloseTo(Math.SQRT1_2 / 4, 5);
    expect(steered.state.voyage.y).toBeCloseTo(2 - Math.SQRT1_2 / 4, 5);
    expect((await getState()).state.voyage).toEqual(steered.state.voyage);
    const steerReplay = await testApp
      .http()
      .post('/api/game/command')
      .set('Cookie', cookie)
      .send({
        requestId: steerRequest,
        expectedVersion: steered.stateVersion - 1,
        action: 'sail_move',
        choice: 'northeast',
      })
      .expect(201);
    expect((steerReplay.body as GameSnapshot).state.voyage).toEqual(
      steered.state.voyage,
    );
    const tooFast = await testApp
      .http()
      .post('/api/game/command')
      .set('Cookie', cookie)
      .send({
        requestId: randomUUID(),
        expectedVersion: snapshot.stateVersion,
        action: 'sail_move',
        choice: 'southwest',
      });
    expect(tooFast.status).toBe(409);
    expect(tooFast.body).toMatchObject({ code: 'MOVE_TOO_FAST' });
    testApp.clock.advance(200);
    await act('sail_move', { choice: 'southwest' });
    expect(snapshot.state.voyage).toMatchObject({ x: 0, y: 2 });
    const dockId = randomUUID();
    const docked = await act('sail_dock', {}, dockId);
    expect(docked.state.voyage.phase).toBe('idle');
    expect(docked.state.flags.q30_depart).toBeUndefined();
    expect(docked.state.flags.q30_provisions).toBe(true);
    expect(docked.state.inventory).toEqual(cargo);
    const dockReplay = await testApp
      .http()
      .post('/api/game/command')
      .set('Cookie', cookie)
      .send({
        requestId: dockId,
        expectedVersion: docked.stateVersion - 1,
        action: 'sail_dock',
      })
      .expect(201);
    expect((dockReplay.body as GameSnapshot).state.voyage.phase).toBe('idle');
    await act('advance_chapter', { target: 'q30_depart' });
    expect(snapshot.state.voyage).toEqual({ phase: 'outbound', x: 0, y: 2 });
    expect(snapshot.state.inventory).toEqual(cargo);
    await act('sail_move', { choice: 'north' });
    testApp.clock.advance(200);
    await act('sail_move', { choice: 'south' });
    const fastLegacy = await testApp
      .http()
      .post('/api/game/command')
      .set('Cookie', cookie)
      .send({
        requestId: randomUUID(),
        expectedVersion: snapshot.stateVersion,
        action: 'sail_step',
        choice: 'north',
      });
    expect(fastLegacy.body).toMatchObject({ code: 'MOVE_TOO_FAST' });
    const blocked = await testApp
      .http()
      .post('/api/game/command')
      .set('Cookie', cookie)
      .send({
        requestId: randomUUID(),
        expectedVersion: snapshot.stateVersion,
        action: 'sail_step',
        choice: 'west',
      });
    expect(blocked.status).toBe(409);
    expect(blocked.body).toMatchObject({ code: 'VOYAGE_BLOCKED' });
    const requestId = randomUUID();
    testApp.clock.advance(800);
    const first = await act('sail_step', { choice: 'north' }, requestId);
    const replay = await testApp
      .http()
      .post('/api/game/command')
      .set('Cookie', cookie)
      .send({
        requestId,
        expectedVersion: first.stateVersion - 1,
        action: 'sail_step',
        choice: 'north',
      })
      .expect(201);
    expect(replay.body).toMatchObject({
      state: { voyage: { phase: 'outbound', x: 0, y: 1 } },
    });
    testApp.clock.advance(800);
    await act('sail_step', { choice: 'east' });
    const reef = await testApp
      .http()
      .post('/api/game/command')
      .set('Cookie', cookie)
      .send({
        requestId: randomUUID(),
        expectedVersion: snapshot.stateVersion,
        action: 'sail_step',
        choice: 'east',
      });
    expect(reef.status).toBe(409);
    expect(reef.body).toMatchObject({
      code: 'VOYAGE_BLOCKED',
      params: { hazard: 'reef' },
    });
    for (const direction of [
      'north',
      'east',
      'east',
      'east',
      'east',
      'east',
      'south',
      'south',
    ]) {
      testApp.clock.advance(800);
      await act('sail_step', { choice: direction });
    }
    expect((await getState()).state.voyage).toEqual({
      phase: 'returning',
      x: 6,
      y: 2,
    });
    for (const direction of [
      'north',
      'north',
      'west',
      'west',
      'west',
      'west',
      'west',
      'west',
      'south',
      'south',
    ]) {
      testApp.clock.advance(800);
      await act('sail_step', { choice: direction });
    }
    expect(snapshot.state.voyage.phase).toBe('completed');
    expect(snapshot.state.flags.q30_voyage).toBe(true);
    expect(snapshot.state.inventory).toEqual(cargo);
    expect((await getState()).state.voyage.phase).toBe('completed');
    expect((await getState()).state.cargoStorage.wood).toBe(1);
    await act('cargo_withdraw', { target: 'wood', choice: 'all' });
    expect(snapshot.state.cargoStorage.wood).toBe(0);
    expect(snapshot.state.inventory.wood).toBe((cargo.wood ?? 0) + 1);
    expect(snapshot.state.quests.Q30.status).toBe('COMPLETED');
    expect(snapshot.state.flags.campaignCompleted).toBe(true);
    await acquire('wood', 1);
    const listing = await testApp
      .http()
      .post('/api/market/listings')
      .set('Cookie', cookie)
      .send({
        requestId: randomUUID(),
        item: 'wood',
        quantity: 1,
        price: 2,
        hours: 1,
      })
      .expect(201);
    const { listingId } = listing.body as { listingId: string };
    await testApp
      .http()
      .post(`/api/market/listings/${listingId}/cancel`)
      .set('Cookie', cookie)
      .send({ requestId: randomUUID() })
      .expect(201);
    snapshot = await getState();
    expect(snapshot.state.flags.q30_market_tutorial).toBe(true);
    expect(snapshot.state.flags.mvp_campaign_complete).not.toBe(true);
  });
});
