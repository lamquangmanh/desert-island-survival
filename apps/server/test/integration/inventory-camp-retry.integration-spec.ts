import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { IslandStateEntity } from '../../src/database/entities/island-state.entity';
import type { GameSnapshot } from '../../src/game/island-state';
import { PlayerPositionService } from '../../src/game/player-position.service';
import {
  campSitePosition,
  getInteractionPoint,
} from '../../src/game/world-layout';
import { createTestApp, registerPlayer, type TestApp } from './test-app';

describe('inventory and camp conflict retries', () => {
  let testApp: TestApp;
  let player: Awaited<ReturnType<typeof registerPlayer>>;

  beforeAll(async () => {
    testApp = await createTestApp();
    player = await registerPlayer(testApp, 'retry_inventory');
  });

  afterAll(async () => {
    await testApp.app.close();
  });

  for (const kind of [
    'equip',
    'unequip',
    'deposit-one',
    'deposit-all',
    'withdraw-one',
    'withdraw-all',
    'rest',
  ] as const) {
    it(`applies ${kind} only once after a heartbeat conflict`, async () => {
      const repo = testApp.app.get(DataSource).getRepository(IslandStateEntity);
      const island = await repo.findOneByOrFail({
        accountId: player.accountId,
      });
      const state = island.state;
      island.islandLevel = kind === 'rest' ? 1 : 15;
      state.islandLevel = island.islandLevel;
      state.profile = { gender: 'female', landingRegion: 'west' };
      state.flags.campChosen = true;
      state.flags.campRegion = 'west';
      state.flags.shelterBuilt = true;
      state.flags.campfireLit = true;
      state.flags.restedAtCamp = false;
      state.structures = ['shelter', 'campfire', 'waystation'];
      state.inventory = { wood: 5, stone_axe: 1 };
      state.waystationStorage = { wood: 5 };
      state.equipment.hand = kind === 'unequip' ? 'stone_pickaxe' : null;
      state.quests.Q01.status = kind === 'rest' ? 'ACTIVE' : 'COMPLETED';
      state.quests.Q01.objectiveStep = 5;
      state.quests.Q02.status = 'AVAILABLE';
      state.nativeFarm = { planted: true, watered: true, growthSeconds: 0 };
      const action =
        kind === 'equip'
          ? 'equip_item'
          : kind === 'unequip'
            ? 'unequip_item'
            : kind.startsWith('deposit')
              ? 'waystation_deposit'
              : kind.startsWith('withdraw')
                ? 'waystation_withdraw'
                : 'rest_at_camp';
      const target =
        kind === 'equip'
          ? 'stone_axe'
          : kind === 'unequip'
            ? 'hand'
            : kind === 'rest'
              ? undefined
              : 'wood';
      const choice = kind.endsWith('-one')
        ? 'one'
        : kind.endsWith('-all')
          ? 'all'
          : undefined;
      const point =
        getInteractionPoint(state, action, target) ??
        campSitePosition('west', 'shelter');
      const position = { x: point.x, z: point.z };
      state.position = position;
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
      const previousState = initial.body as GameSnapshot;
      const freshState = fresh.body as GameSnapshot;
      expect(freshState.stateVersion).toBeGreaterThan(
        previousState.stateVersion,
      );
      const command = {
        requestId: randomUUID(),
        expectedVersion: previousState.stateVersion,
        action,
        ...(target ? { target } : {}),
        ...(choice ? { choice } : {}),
        ...position,
      };
      const conflict = await testApp
        .http()
        .post('/api/game/command')
        .set('Cookie', player.cookie)
        .send(command)
        .expect(409);
      expect(conflict.body).toMatchObject({ code: 'STATE_CONFLICT' });
      const retry = { ...command, expectedVersion: freshState.stateVersion };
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
      expect(saved.stateVersion).toBe(freshState.stateVersion + 1);
      if (kind === 'equip') {
        expect(saved.state.equipment.hand).toBe('stone_axe');
        expect(saved.state.inventory.stone_axe ?? 0).toBe(0);
      } else if (kind === 'unequip') {
        expect(saved.state.equipment.hand).toBeNull();
        expect(saved.state.inventory.stone_pickaxe).toBe(1);
      } else if (kind.startsWith('deposit')) {
        expect(saved.state.inventory.wood ?? 0).toBe(choice === 'all' ? 0 : 4);
        expect(saved.state.waystationStorage.wood).toBe(
          choice === 'all' ? 10 : 6,
        );
      } else if (kind.startsWith('withdraw')) {
        expect(saved.state.inventory.wood).toBe(choice === 'all' ? 10 : 6);
        expect(saved.state.waystationStorage.wood ?? 0).toBe(
          choice === 'all' ? 0 : 4,
        );
      } else {
        expect(saved.state.flags.restedAtCamp).toBe(true);
        expect(saved.state.quests.Q01.status).toBe('COMPLETED');
        expect(saved.state.quests.Q02.status).toBe('ACTIVE');
      }
    });
  }

  for (const kind of [
    'load-one',
    'load-all',
    'unload-one',
    'unload-all',
    'bag',
    'lost',
    'water',
  ] as const) {
    it(`applies ${kind} only once after a heartbeat conflict`, async () => {
      const repo = testApp.app.get(DataSource).getRepository(IslandStateEntity);
      const island = await repo.findOneByOrFail({
        accountId: player.accountId,
      });
      const state = island.state;
      island.islandLevel = kind === 'water' ? 2 : 30;
      state.islandLevel = island.islandLevel;
      state.profile = { gender: 'female', landingRegion: 'west' };
      state.flags.campChosen = true;
      state.flags.campRegion = 'west';
      state.flags.waterSourceMarked = false;
      state.structures = ['shelter', 'storage', 'cargo_boat'];
      state.inventory = { wood: 5 };
      state.cargoStorage = { wood: 5 };
      state.voyage.phase = 'idle';
      state.quests.Q01.status = 'COMPLETED';
      state.quests.Q02.status = kind === 'water' ? 'ACTIVE' : 'COMPLETED';
      state.quests.Q02.objectiveStep = 1;
      state.nativeFarm = { planted: true, watered: true, growthSeconds: 0 };
      const storage = campSitePosition('west', 'storage');
      state.incapacitation = {
        recoverAt: null,
        bag:
          kind === 'bag'
            ? {
                position: { x: storage.x, z: storage.z },
                items: { wood: 3, stone: 2 },
                returnAt: state.clock.activeSeconds + 900,
              }
            : null,
        lostAndFound: kind === 'lost' ? { wood: 3, stone: 2 } : {},
      };
      const action = kind.startsWith('load')
        ? 'cargo_deposit'
        : kind.startsWith('unload')
          ? 'cargo_withdraw'
          : kind === 'water'
            ? 'mark_water_source'
            : 'recover_dropped_items';
      const target =
        kind === 'bag' || kind === 'lost'
          ? kind
          : kind === 'water'
            ? undefined
            : 'wood';
      const choice = kind.endsWith('-one')
        ? 'one'
        : kind.endsWith('-all')
          ? 'all'
          : undefined;
      const point = getInteractionPoint(state, action, target) ?? storage;
      const position = { x: point.x, z: point.z };
      state.position = position;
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
      const previousState = initial.body as GameSnapshot;
      const freshState = fresh.body as GameSnapshot;
      expect(freshState.stateVersion).toBeGreaterThan(
        previousState.stateVersion,
      );
      const command = {
        requestId: randomUUID(),
        expectedVersion: previousState.stateVersion,
        action,
        ...(target ? { target } : {}),
        ...(choice ? { choice } : {}),
        ...position,
      };
      const conflict = await testApp
        .http()
        .post('/api/game/command')
        .set('Cookie', player.cookie)
        .send(command)
        .expect(409);
      expect(conflict.body).toMatchObject({ code: 'STATE_CONFLICT' });
      const retry = { ...command, expectedVersion: freshState.stateVersion };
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
      expect(saved.stateVersion).toBe(freshState.stateVersion + 1);
      if (kind.startsWith('load')) {
        expect(saved.state.inventory.wood ?? 0).toBe(choice === 'all' ? 0 : 4);
        expect(saved.state.cargoStorage.wood).toBe(choice === 'all' ? 10 : 6);
      } else if (kind.startsWith('unload')) {
        expect(saved.state.inventory.wood).toBe(choice === 'all' ? 10 : 6);
        expect(saved.state.cargoStorage.wood ?? 0).toBe(
          choice === 'all' ? 0 : 4,
        );
      } else if (kind === 'water') {
        expect(saved.state.flags.waterSourceMarked).toBe(true);
      } else {
        expect(saved.state.inventory).toMatchObject({ wood: 8, stone: 2 });
        if (kind === 'bag') expect(saved.state.incapacitation.bag).toBeNull();
        else expect(saved.state.incapacitation.lostAndFound).toEqual({});
      }
    });
  }

  for (const action of [
    'open_cache',
    'build_shelter',
    'light_campfire',
    'collect_rescue_gear',
    'clear_linh_path',
  ] as const) {
    it(`applies ${action} only once after a heartbeat conflict`, async () => {
      const repo = testApp.app.get(DataSource).getRepository(IslandStateEntity);
      const island = await repo.findOneByOrFail({
        accountId: player.accountId,
      });
      const state = island.state;
      const rescue =
        action === 'collect_rescue_gear' || action === 'clear_linh_path';
      island.islandLevel = rescue ? 3 : 1;
      state.islandLevel = island.islandLevel;
      state.profile = { gender: 'female', landingRegion: 'west' };
      Object.assign(state.flags, {
        profileChosen: true,
        starterCacheOpened: action !== 'open_cache',
        campChosen: action !== 'open_cache',
        campRegion: 'west',
        axeCrafted: true,
        shelterBuilt: false,
        campfireLit: false,
        rescueGearCollected: action === 'clear_linh_path',
        linhPathCleared: false,
        'signal:north': true,
        'signal:east': true,
        'signal:west': true,
        'node:rescue_line': true,
        'node:rescue_scrap': true,
      });
      state.structures = [];
      state.inventory = { wood: 12, leaf: 10, rope: 6, branch: 6, stone: 4 };
      state.equipment.hand = 'stone_axe';
      state.quests.Q01.status = rescue ? 'COMPLETED' : 'ACTIVE';
      state.quests.Q01.objectiveStep = 2;
      state.quests.Q03.status = rescue ? 'ACTIVE' : 'AVAILABLE';
      state.quests.Q03.objectiveStep = 2;
      state.quests.Q03.data = { debrisChops: 1 };
      state.clock.lastGatherAt = null;
      state.nativeFarm = { planted: true, watered: true, growthSeconds: 0 };
      const point = getInteractionPoint(state, action);
      expect(point).not.toBeNull();
      if (!point) throw new Error('Missing interaction point');
      const position = { x: point.x, z: point.z };
      state.position = position;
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
      const previousState = initial.body as GameSnapshot;
      const freshState = fresh.body as GameSnapshot;
      expect(freshState.stateVersion).toBeGreaterThan(
        previousState.stateVersion,
      );
      const quest = rescue ? 'Q03' : 'Q01';
      expect(freshState.state.quests[quest].objectiveStep).toBe(
        previousState.state.quests[quest].objectiveStep,
      );
      const command = {
        requestId: randomUUID(),
        expectedVersion: previousState.stateVersion,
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
      const retry = { ...command, expectedVersion: freshState.stateVersion };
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
      expect(saved.stateVersion).toBe(freshState.stateVersion + 1);
      if (action === 'open_cache') {
        expect(saved.state.flags.starterCacheOpened).toBe(true);
        expect(saved.state.inventory.rope).toBe(12);
      } else if (action === 'build_shelter') {
        expect(saved.state.flags.shelterBuilt).toBe(true);
        expect(saved.state.inventory.wood ?? 0).toBe(0);
        expect(
          saved.state.structures.filter((item) => item === 'shelter'),
        ).toHaveLength(1);
        saved.state.flags.shelterBuilt = false;
        saved.state.structures = [];
        await repo.save(saved);
        const missing = await testApp
          .http()
          .post('/api/game/command')
          .set('Cookie', player.cookie)
          .send({
            ...command,
            requestId: randomUUID(),
            expectedVersion: saved.stateVersion,
          })
          .expect(409);
        expect(missing.body).toMatchObject({ code: 'INSUFFICIENT_ITEMS' });
        const unchanged = await repo.findOneByOrFail({
          accountId: player.accountId,
        });
        expect(unchanged.stateVersion).toBe(saved.stateVersion);
        expect(unchanged.state.flags.shelterBuilt).toBe(false);
      } else if (action === 'light_campfire') {
        expect(saved.state.flags.campfireLit).toBe(true);
        expect(saved.state.inventory.branch ?? 0).toBe(0);
        expect(
          saved.state.structures.filter((item) => item === 'campfire'),
        ).toHaveLength(1);
      } else if (action === 'collect_rescue_gear') {
        expect(saved.state.flags.rescueGearCollected).toBe(true);
      } else {
        expect(saved.state.quests.Q03.data.debrisChops).toBe(2);
      }
    });
  }

  for (const kind of [
    'camp',
    'scan-north',
    'scan-east',
    'scan-west',
    'rescue-linh',
    'linh-priority',
  ] as const) {
    it(`applies ${kind} only once after a heartbeat conflict`, async () => {
      const repo = testApp.app.get(DataSource).getRepository(IslandStateEntity);
      const island = await repo.findOneByOrFail({
        accountId: player.accountId,
      });
      const state = island.state;
      const rescue =
        kind.startsWith('scan') ||
        kind === 'rescue-linh' ||
        kind === 'linh-priority';
      island.islandLevel = rescue ? 3 : 1;
      state.islandLevel = island.islandLevel;
      state.profile = { gender: 'female', landingRegion: 'west' };
      state.flags.profileChosen = true;
      state.flags.starterCacheOpened = true;
      state.flags.campChosen = kind !== 'camp';
      state.flags.campRegion = 'west';
      state.flags.rescueGearCollected =
        kind === 'rescue-linh' || kind === 'linh-priority';
      state.flags.linhPathCleared =
        kind === 'rescue-linh' || kind === 'linh-priority';
      state.flags.linhRescued = kind === 'linh-priority';
      state.flags['signal:north'] = kind !== 'scan-north';
      state.flags['signal:east'] = kind !== 'scan-east';
      state.flags['signal:west'] = kind !== 'scan-west';
      state.structures = ['shelter', 'campfire', 'storage'];
      state.inventory = {};
      state.nativeFarm = { planted: true, watered: true, growthSeconds: 0 };
      state.quests.Q01.status = rescue ? 'COMPLETED' : 'ACTIVE';
      state.quests.Q01.objectiveStep = 2;
      state.quests.Q03.status = rescue ? 'ACTIVE' : 'AVAILABLE';
      state.quests.Q03.objectiveStep =
        kind === 'linh-priority' ? 6 : kind === 'rescue-linh' ? 5 : 2;
      state.quests.Q03.data = { debrisChops: 3, scannedSignals: ['north'] };
      const action =
        kind === 'camp'
          ? 'choose_camp'
          : kind.startsWith('scan')
            ? 'scan_signal'
            : kind === 'rescue-linh'
              ? 'rescue_linh'
              : 'choose_linh_priority';
      const target =
        kind === 'camp'
          ? 'west'
          : kind === 'scan-north'
            ? 'north'
            : kind === 'scan-east'
              ? 'east'
              : kind === 'scan-west'
                ? 'west'
                : undefined;
      const choice = kind === 'linh-priority' ? 'safety' : undefined;
      const point = getInteractionPoint(state, action, target);
      expect(point).not.toBeNull();
      if (!point) throw new Error('Missing interaction point');
      const position = { x: point.x, z: point.z };
      state.position = position;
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
      const previousState = initial.body as GameSnapshot;
      const freshState = fresh.body as GameSnapshot;
      expect(freshState.stateVersion).toBeGreaterThan(
        previousState.stateVersion,
      );
      const command = {
        requestId: randomUUID(),
        expectedVersion: previousState.stateVersion,
        action,
        ...(target ? { target } : {}),
        ...(choice ? { choice } : {}),
        ...position,
      };
      const conflict = await testApp
        .http()
        .post('/api/game/command')
        .set('Cookie', player.cookie)
        .send(command)
        .expect(409);
      expect(conflict.body).toMatchObject({ code: 'STATE_CONFLICT' });
      const retry = { ...command, expectedVersion: freshState.stateVersion };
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
      expect(saved.stateVersion).toBe(freshState.stateVersion + 1);
      if (kind === 'camp') expect(saved.state.flags.campChosen).toBe(true);
      else if (kind.startsWith('scan')) {
        expect(saved.state.flags[`signal:${target}`]).toBe(true);
      } else if (kind === 'rescue-linh') {
        expect(saved.state.flags.linhRescued).toBe(true);
      } else {
        expect(saved.state.flags.linhPriorityChosen).toBe(true);
      }
    });
  }

  it('cancels an escrow and refuses to return supplies when the backpack is full', async () => {
    const repo = testApp.app.get(DataSource).getRepository(IslandStateEntity);
    const island = await repo.findOneByOrFail({ accountId: player.accountId });
    island.state.projectEscrow.Q15 = { plank: 49, iron_ore: 17, scrap: 9 };
    island.state.inventory = {};
    island.state.profile = { gender: 'female', landingRegion: 'west' };
    await repo.save(island);

    const command = {
      requestId: randomUUID(),
      expectedVersion: island.stateVersion,
      action: 'cancel_project_escrow',
      target: 'q15',
    };
    const accepted = await testApp
      .http()
      .post('/api/game/command')
      .set('Cookie', player.cookie)
      .send(command)
      .expect(201);
    const acceptedSnapshot = accepted.body as GameSnapshot;
    expect(acceptedSnapshot.state.projectEscrow.Q15).toEqual({});
    expect(acceptedSnapshot.state.inventory).toMatchObject({
      plank: 49,
      iron_ore: 17,
      scrap: 9,
    });

    const replay = await testApp
      .http()
      .post('/api/game/command')
      .set('Cookie', player.cookie)
      .send(command)
      .expect(201);
    expect(replay.body).toEqual(accepted.body);

    const saved = await repo.findOneByOrFail({ accountId: player.accountId });
    saved.state.projectEscrow.Q15 = { plank: 49 };
    saved.state.inventory = Object.fromEntries(
      Array.from({ length: 24 }, (_, index) => [`blocked_${index}`, 99]),
    );
    await repo.save(saved);
    const full = await testApp
      .http()
      .post('/api/game/command')
      .set('Cookie', player.cookie)
      .send({
        ...command,
        requestId: randomUUID(),
        expectedVersion: saved.stateVersion,
      })
      .expect(409);
    expect(full.body).toMatchObject({ code: 'INVENTORY_FULL' });
  });
});
