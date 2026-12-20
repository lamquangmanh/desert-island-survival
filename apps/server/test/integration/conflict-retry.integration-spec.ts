import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { IslandStateEntity } from '../../src/database/entities/island-state.entity';
import type { GameSnapshot } from '../../src/game/island-state';
import { PlayerPositionService } from '../../src/game/player-position.service';
import {
  campSitePosition,
  getInteractionPoint,
  LAKE_SHORE,
  RESOURCE_NODES,
} from '../../src/game/world-layout';
import { createTestApp, registerPlayer, type TestApp } from './test-app';

describe('version-conflict retries', () => {
  let testApp: TestApp;
  let cropPlayer: Awaited<ReturnType<typeof registerPlayer>>;

  beforeAll(async () => {
    testApp = await createTestApp();
    cropPlayer = await registerPlayer(testApp, 'retry_crop');
  });

  afterAll(async () => {
    await testApp.app.close();
  });

  for (const action of ['gather_resource', 'craft_item', 'fish'] as const) {
    it(`revalidates and applies ${action} once after a heartbeat conflict`, async () => {
      const player = await registerPlayer(testApp, `retry_${action}`);
      const repo = testApp.app.get(DataSource).getRepository(IslandStateEntity);
      const island = await repo.findOneByOrFail({
        accountId: player.accountId,
      });
      const tree = RESOURCE_NODES.find((node) => node.kind === 'tree')!;
      const position =
        action === 'fish' ? LAKE_SHORE : { x: tree.x, z: tree.z };
      island.islandLevel = 7;
      island.state.islandLevel = 7;
      island.state.profile = { gender: 'female', landingRegion: 'west' };
      island.state.position = position;
      island.state.inventory = { fiber: 6 };
      island.state.equipment.hand =
        action === 'fish' ? 'fishing_rod' : 'stone_axe';
      island.state.quests.Q06.status = 'COMPLETED';
      island.state.quests.EX02 = {
        status: 'COMPLETED',
        objectiveStep: 4,
        data: {},
      };
      island.state.farm.planted = true;
      island.state.farm.watered = true;
      await repo.save(island);
      testApp.app.get(PlayerPositionService).reset(player.accountId, position);
      const initial = await testApp
        .http()
        .get('/api/game/state')
        .set('Cookie', player.cookie)
        .expect(200);
      await testApp
        .http()
        .post('/api/game/heartbeat')
        .set('Cookie', player.cookie)
        .expect(201);
      testApp.clock.advance(10_000);
      const heartbeat = await testApp
        .http()
        .post('/api/game/heartbeat')
        .set('Cookie', player.cookie)
        .expect(201);
      const previous = initial.body as GameSnapshot;
      const current = heartbeat.body as GameSnapshot;
      expect(current.stateVersion).toBeGreaterThan(previous.stateVersion);
      const command = {
        requestId: randomUUID(),
        expectedVersion: previous.stateVersion,
        action,
        target:
          action === 'gather_resource'
            ? tree.id
            : action === 'craft_item'
              ? 'rope'
              : 'lake',
        ...position,
      };
      const conflict = await testApp
        .http()
        .post('/api/game/command')
        .set('Cookie', player.cookie)
        .send(command)
        .expect(409);
      expect(conflict.body).toMatchObject({ code: 'STATE_CONFLICT' });
      const retry = { ...command, expectedVersion: current.stateVersion };
      const accepted = await testApp
        .http()
        .post('/api/game/command')
        .set('Cookie', player.cookie)
        .send(retry)
        .expect(201);
      const replay = await testApp
        .http()
        .post('/api/game/command')
        .set('Cookie', player.cookie)
        .send(retry)
        .expect(201);
      expect(replay.body).toEqual(accepted.body);
      const saved = await repo.findOneByOrFail({ accountId: player.accountId });
      expect(saved.stateVersion).toBe(current.stateVersion + 1);
      const item =
        action === 'gather_resource'
          ? 'wood'
          : action === 'craft_item'
            ? 'rope'
            : 'raw_fish';
      expect(saved.state.inventory[item]).toBeGreaterThan(0);
      if (action === 'craft_item') expect(saved.state.inventory.fiber).toBe(3);
    });
  }

  for (const action of [
    'plant_crop',
    'water_crop',
    'harvest_crop',
    'plant_greenhouse',
    'water_greenhouse',
    'harvest_greenhouse',
  ] as const) {
    it(`revalidates and applies ${action} once after a heartbeat conflict`, async () => {
      const player = cropPlayer;
      const repo = testApp.app.get(DataSource).getRepository(IslandStateEntity);
      const island = await repo.findOneByOrFail({
        accountId: player.accountId,
      });
      const greenhouse = action.endsWith('_greenhouse');
      const planting = action.startsWith('plant_');
      const harvesting = action.startsWith('harvest_');
      const plot = greenhouse ? 'greenhouse' : 'farm';
      island.islandLevel = greenhouse ? 24 : 7;
      island.state.islandLevel = island.islandLevel;
      island.state.profile = { gender: 'female', landingRegion: 'west' };
      island.state.flags.campChosen = true;
      island.state.flags.campRegion = 'west';
      island.state.flags.q24_bio = true;
      island.state.structures = [
        'shelter',
        greenhouse ? 'greenhouse' : 'garden_bed',
      ];
      island.state.inventory = { seed: 6, clean_water: 2 };
      island.state[plot] = {
        planted: !planting,
        watered: harvesting,
        growthSeconds: harvesting ? (greenhouse ? 120 : 1800) : 0,
      };
      island.state.nativeFarm.planted = true;
      island.state.nativeFarm.watered = false;
      const point = getInteractionPoint(island.state, action)!;
      const position = { x: point.x, z: point.z };
      island.state.position = position;
      await repo.save(island);
      testApp.app.get(PlayerPositionService).reset(player.accountId, position);
      const initial = await testApp
        .http()
        .get('/api/game/state')
        .set('Cookie', player.cookie)
        .expect(200);
      await testApp
        .http()
        .post('/api/game/heartbeat')
        .set('Cookie', player.cookie)
        .expect(201);
      testApp.clock.advance(10_000);
      const current = await testApp
        .http()
        .post('/api/game/heartbeat')
        .set('Cookie', player.cookie)
        .expect(201);
      const previous = initial.body as GameSnapshot;
      const latest = current.body as GameSnapshot;
      expect(latest.stateVersion).toBeGreaterThan(previous.stateVersion);
      const command = {
        requestId: randomUUID(),
        expectedVersion: previous.stateVersion,
        action,
        ...position,
      };
      const conflict = await testApp
        .http()
        .post('/api/game/command')
        .set('Cookie', player.cookie)
        .send(command)
        .expect(409);
      expect(conflict.body).toMatchObject({ code: 'STATE_CONFLICT' });
      const retry = { ...command, expectedVersion: latest.stateVersion };
      const accepted = await testApp
        .http()
        .post('/api/game/command')
        .set('Cookie', player.cookie)
        .send(retry)
        .expect(201);
      const replay = await testApp
        .http()
        .post('/api/game/command')
        .set('Cookie', player.cookie)
        .send(retry)
        .expect(201);
      expect(replay.body).toEqual(accepted.body);
      const saved = await repo.findOneByOrFail({ accountId: player.accountId });
      expect(saved.stateVersion).toBe(latest.stateVersion + 1);
      if (planting) {
        expect(saved.state[plot].planted).toBe(true);
        expect(saved.state.inventory.seed).toBe(5);
      } else if (!harvesting) {
        expect(saved.state[plot].watered).toBe(true);
        expect(saved.state.inventory.clean_water).toBe(1);
      } else {
        expect(saved.state[plot].planted).toBe(false);
        expect(
          saved.state.inventory[greenhouse ? 'bio_material' : 'raw_food'],
        ).toBe(greenhouse ? 2 : 3);
        expect(saved.state.inventory.seed).toBe(7);
      }
      const invalid = await testApp
        .http()
        .post('/api/game/command')
        .set('Cookie', player.cookie)
        .send({
          ...command,
          requestId: randomUUID(),
          expectedVersion: saved.stateVersion,
        })
        .expect(409);
      expect(invalid.body).toMatchObject({
        code: harvesting ? 'CROP_NOT_READY' : 'CROP_STATE_INVALID',
      });
      if (greenhouse && !harvesting) {
        saved.state.greenhouse = {
          planted: !planting,
          watered: false,
          growthSeconds: 0,
        };
        saved.state.inventory[planting ? 'seed' : 'clean_water'] = 0;
        await repo.save(saved);
        const missingInput = await testApp
          .http()
          .post('/api/game/command')
          .set('Cookie', player.cookie)
          .send({
            ...command,
            requestId: randomUUID(),
            expectedVersion: saved.stateVersion,
          })
          .expect(409);
        expect(missingInput.body).toMatchObject({ code: 'INSUFFICIENT_ITEMS' });
        const unchanged = await repo.findOneByOrFail({
          accountId: player.accountId,
        });
        expect(unchanged.stateVersion).toBe(saved.stateVersion);
        expect(unchanged.state.greenhouse).toEqual(saved.state.greenhouse);
      }
    });
  }

  for (const action of [
    'collect_raw_water',
    'boil_water',
    'collect_far_water',
    'boil_far_water',
    'filter_water',
  ] as const) {
    it(`revalidates and applies ${action} once after a heartbeat conflict`, async () => {
      const player = cropPlayer;
      const repo = testApp.app.get(DataSource).getRepository(IslandStateEntity);
      const island = await repo.findOneByOrFail({
        accountId: player.accountId,
      });
      const collecting = action.startsWith('collect_');
      island.islandLevel = 7;
      island.state.islandLevel = 7;
      island.state.profile = { gender: 'female', landingRegion: 'west' };
      island.state.flags.campChosen = true;
      island.state.flags.campRegion = 'west';
      island.state.flags.waterSourceMarked = true;
      island.state.flags.campfireLit = true;
      island.state.flags.rawWaterCollected = true;
      island.state.flags.handrailBuilt = true;
      island.state.flags.farWaterCollected = action === 'boil_far_water';
      island.state.flags.farWaterBoiled = false;
      island.state.structures = ['shelter', 'campfire', 'water_filter'];
      island.state.quests.Q06.status = 'ACTIVE';
      island.state.inventory = {
        raw_water: collecting ? 0 : 2,
        branch: 2,
        charcoal: 2,
      };
      island.state.nativeFarm.planted = true;
      island.state.nativeFarm.watered = false;
      const point = getInteractionPoint(island.state, action)!;
      const position = { x: point.x, z: point.z };
      island.state.position = position;
      await repo.save(island);
      testApp.app.get(PlayerPositionService).reset(player.accountId, position);
      const initial = await testApp
        .http()
        .get('/api/game/state')
        .set('Cookie', player.cookie)
        .expect(200);
      await testApp
        .http()
        .post('/api/game/heartbeat')
        .set('Cookie', player.cookie)
        .expect(201);
      testApp.clock.advance(10_000);
      const fresh = await testApp
        .http()
        .post('/api/game/heartbeat')
        .set('Cookie', player.cookie)
        .expect(201);
      const previous = initial.body as GameSnapshot;
      const latest = fresh.body as GameSnapshot;
      expect(latest.stateVersion).toBeGreaterThan(previous.stateVersion);
      const command = {
        requestId: randomUUID(),
        expectedVersion: previous.stateVersion,
        action,
        ...position,
      };
      const conflict = await testApp
        .http()
        .post('/api/game/command')
        .set('Cookie', player.cookie)
        .send(command)
        .expect(409);
      expect(conflict.body).toMatchObject({ code: 'STATE_CONFLICT' });
      const retry = { ...command, expectedVersion: latest.stateVersion };
      const accepted = await testApp
        .http()
        .post('/api/game/command')
        .set('Cookie', player.cookie)
        .send(retry)
        .expect(201);
      const replay = await testApp
        .http()
        .post('/api/game/command')
        .set('Cookie', player.cookie)
        .send(retry)
        .expect(201);
      expect(replay.body).toEqual(accepted.body);
      const saved = await repo.findOneByOrFail({ accountId: player.accountId });
      expect(saved.stateVersion).toBe(latest.stateVersion + 1);
      expect(saved.state.inventory.raw_water).toBe(1);
      if (!collecting) expect(saved.state.inventory.clean_water).toBe(1);
      if (action === 'boil_water' || action === 'boil_far_water')
        expect(saved.state.inventory.branch).toBe(1);
      if (action === 'filter_water')
        expect(saved.state.inventory.charcoal).toBe(1);
      if (action === 'collect_far_water')
        expect(saved.state.flags.farWaterCollected).toBe(true);
      if (action === 'boil_far_water')
        expect(saved.state.flags.farWaterBoiled).toBe(true);
      if (!collecting) {
        saved.state.inventory.raw_water = 0;
        saved.state.flags.farWaterBoiled = false;
        await repo.save(saved);
        const rejected = await testApp
          .http()
          .post('/api/game/command')
          .set('Cookie', player.cookie)
          .send({
            ...command,
            requestId: randomUUID(),
            expectedVersion: saved.stateVersion,
          })
          .expect(409);
        expect(rejected.body).toMatchObject({ code: 'INSUFFICIENT_ITEMS' });
        const unchanged = await repo.findOneByOrFail({
          accountId: player.accountId,
        });
        expect(unchanged.stateVersion).toBe(saved.stateVersion);
        expect(unchanged.state.inventory.clean_water).toBe(1);
      }
      if (action === 'collect_far_water') {
        saved.state.quests.Q06.status = 'COMPLETED';
        await repo.save(saved);
        const rejected = await testApp
          .http()
          .post('/api/game/command')
          .set('Cookie', player.cookie)
          .send({
            ...command,
            requestId: randomUUID(),
            expectedVersion: saved.stateVersion,
          })
          .expect(409);
        expect(rejected.body).toMatchObject({ code: 'QUEST_NOT_ACTIVE' });
        const unchanged = await repo.findOneByOrFail({
          accountId: player.accountId,
        });
        expect(unchanged.stateVersion).toBe(saved.stateVersion);
        expect(unchanged.state.inventory.raw_water).toBe(1);
      }
    });
  }

  for (const item of [
    { action: 'craft_receiver', quest: 'Q04', flag: 'receiverCrafted' },
    {
      action: 'craft_handrail_rope',
      quest: 'Q06',
      flag: 'handrailRopeCrafted',
    },
    {
      action: 'cook_community_meal',
      quest: 'Q10',
      flag: 'communityMealCooked',
    },
    {
      action: 'advance_chapter',
      quest: 'Q15',
      target: 'q15_repair_kit',
      flag: 'q15_repair_kit',
    },
    {
      action: 'advance_chapter',
      quest: 'Q20',
      target: 'q20_smelt',
      flag: 'q20_smelt',
    },
  ] as const) {
    it(`applies ${item.flag} once after a heartbeat conflict`, async () => {
      const player = cropPlayer;
      const repo = testApp.app.get(DataSource).getRepository(IslandStateEntity);
      const island = await repo.findOneByOrFail({
        accountId: player.accountId,
      });
      island.islandLevel = Number(item.quest.slice(1));
      island.state.islandLevel = island.islandLevel;
      island.state.profile = { gender: 'female', landingRegion: 'west' };
      Object.assign(island.state.flags, {
        campChosen: true,
        campRegion: 'west',
        campfireLit: true,
        storageBuilt: true,
        'streamBank:near': true,
        'streamBank:far': true,
        q15_supply: true,
        q15_materials: true,
        q15_fund: true,
        q20_furnace_supplies: true,
        [item.flag]: false,
      });
      island.state.quests[item.quest].status = 'ACTIVE';
      island.state.structures = ['shelter', 'campfire', 'storage', 'furnace'];
      island.state.inventory = {
        scrap: 10,
        rope: 5,
        iron_ore: 12,
        charcoal: 8,
        fiber: 4,
        raw_food: 2,
        branch: 2,
      };
      island.state.nativeFarm.planted = true;
      island.state.nativeFarm.watered = false;
      const target = 'target' in item ? item.target : undefined;
      const point =
        getInteractionPoint(island.state, item.action, target) ??
        campSitePosition('west', 'planning_board');
      const position = { x: point.x, z: point.z };
      island.state.position = position;
      await repo.save(island);
      testApp.app.get(PlayerPositionService).reset(player.accountId, position);
      const initial = await testApp
        .http()
        .get('/api/game/state')
        .set('Cookie', player.cookie)
        .expect(200);
      await testApp
        .http()
        .post('/api/game/heartbeat')
        .set('Cookie', player.cookie)
        .expect(201);
      testApp.clock.advance(10_000);
      const fresh = await testApp
        .http()
        .post('/api/game/heartbeat')
        .set('Cookie', player.cookie)
        .expect(201);
      const previous = initial.body as GameSnapshot;
      const latest = fresh.body as GameSnapshot;
      expect(latest.stateVersion).toBeGreaterThan(previous.stateVersion);
      const command = {
        requestId: randomUUID(),
        expectedVersion: previous.stateVersion,
        action: item.action,
        ...(target ? { target } : {}),
        ...position,
      };
      const conflict = await testApp
        .http()
        .post('/api/game/command')
        .set('Cookie', player.cookie)
        .send(command)
        .expect(409);
      expect(conflict.body).toMatchObject({ code: 'STATE_CONFLICT' });
      const retry = { ...command, expectedVersion: latest.stateVersion };
      const accepted = await testApp
        .http()
        .post('/api/game/command')
        .set('Cookie', player.cookie)
        .send(retry)
        .expect(201);
      const replay = await testApp
        .http()
        .post('/api/game/command')
        .set('Cookie', player.cookie)
        .send(retry)
        .expect(201);
      expect(replay.body).toEqual(accepted.body);
      const saved = await repo.findOneByOrFail({ accountId: player.accountId });
      expect(saved.stateVersion).toBe(latest.stateVersion + 1);
      expect(saved.state.flags[item.flag]).toBe(true);
      if (item.flag === 'receiverCrafted')
        expect(saved.state.inventory.scrap).toBe(7);
      if (item.flag === 'handrailRopeCrafted')
        expect(saved.state.inventory.rope).toBe(7);
      if (item.flag === 'communityMealCooked')
        expect(saved.state.inventory.meal).toBe(1);
      if (item.flag === 'q15_repair_kit')
        expect(saved.state.inventory.scrap).toBe(7);
      if (item.flag === 'q20_smelt')
        expect(saved.state.inventory.iron_bar).toBe(4);
      const duplicate = await testApp
        .http()
        .post('/api/game/command')
        .set('Cookie', player.cookie)
        .send({
          ...command,
          requestId: randomUUID(),
          expectedVersion: saved.stateVersion,
        })
        .expect(409);
      expect(duplicate.body).toMatchObject({ code: 'ALREADY_COMPLETED' });
      if (item.flag === 'q20_smelt') {
        saved.state.flags.q20_smelt = false;
        saved.state.inventory.iron_ore = 0;
        saved.state.inventory.charcoal = 8;
        await repo.save(saved);
        const missingInput = await testApp
          .http()
          .post('/api/game/command')
          .set('Cookie', player.cookie)
          .send({
            ...command,
            requestId: randomUUID(),
            expectedVersion: saved.stateVersion,
          })
          .expect(409);
        expect(missingInput.body).toMatchObject({ code: 'INSUFFICIENT_ITEMS' });
        const unchanged = await repo.findOneByOrFail({
          accountId: player.accountId,
        });
        expect(unchanged.stateVersion).toBe(saved.stateVersion);
        expect(unchanged.state.inventory.iron_bar).toBe(4);
        expect(unchanged.state.inventory.charcoal).toBe(8);
      }
    });
  }
});
