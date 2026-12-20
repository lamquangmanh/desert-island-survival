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

describe('output and recovery conflict retries', () => {
  let testApp: TestApp;
  let player: Awaited<ReturnType<typeof registerPlayer>>;

  beforeAll(async () => {
    testApp = await createTestApp();
    player = await registerPlayer(testApp, 'retry_output');
  });

  afterAll(async () => {
    await testApp.app.close();
  });

  for (const kind of [
    'recovery',
    'medical',
    'villager',
    'helper',
    'garden',
    'native',
  ] as const) {
    it(`applies ${kind} only once after a heartbeat conflict`, async () => {
      const repo = testApp.app.get(DataSource).getRepository(IslandStateEntity);
      const island = await repo.findOneByOrFail({
        accountId: player.accountId,
      });
      const state = island.state;
      island.islandLevel = 14;
      state.islandLevel = 14;
      state.profile = { gender: 'female', landingRegion: 'west' };
      state.flags.campChosen = true;
      state.flags.campRegion = 'west';
      state.flags.ex04_start = true;
      state.flags.ex04_complete = false;
      state.flags.ex05_start = true;
      state.flags.ex05_complete = false;
      state.flags.ex09_plot_choice = 'west';
      state.structures = [
        'shelter',
        'storage',
        'garden_bed',
        'medical_station',
      ];
      state.inventory = { bandage: 2 };
      state.vitals.health = 50;
      state.villager.stored = { farm: 1, gather: 2 };
      state.helper = null;
      state.gardener = null;
      state.nativeFarm = { planted: true, watered: true, growthSeconds: 0 };
      if (kind === 'helper') {
        state.helper = {
          job: 'wood',
          tool: 'stone_axe',
          nodeId: 'tree',
          progressSeconds: 60,
          status: 'finished',
        };
      }
      if (kind === 'garden' || kind === 'native') {
        state.gardener = {
          person: 'an',
          plot: kind === 'native' ? 'native' : 'camp',
          travelSeconds: 0,
          preparationSeconds: 0,
          status: 'finished',
        };
      }
      const action =
        kind === 'recovery'
          ? 'use_recovery_item'
          : kind === 'medical'
            ? 'treat_at_medical_station'
            : kind === 'villager'
              ? 'collect_villager_output'
              : kind === 'helper'
                ? 'collect_helper_output'
                : 'collect_gardener_output';
      const target =
        kind === 'recovery'
          ? 'bandage'
          : kind === 'native'
            ? 'native'
            : undefined;
      const point =
        getInteractionPoint(state, action, target) ??
        campSitePosition('west', 'storage');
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
      if (kind === 'recovery' || kind === 'medical') {
        expect(saved.state.vitals.health).toBe(kind === 'recovery' ? 85 : 100);
        expect(saved.state.inventory.bandage).toBe(1);
      } else if (kind === 'villager') {
        expect(saved.state.villager.stored).toEqual({ farm: 0, gather: 0 });
        expect(saved.state.inventory).toMatchObject({ raw_food: 3, wood: 6 });
      } else if (kind === 'helper') {
        expect(saved.state.helper).toBeNull();
        expect(saved.state.inventory).toMatchObject({ wood: 5, stone_axe: 1 });
      } else {
        expect(saved.state.gardener).toBeNull();
        expect(saved.state.inventory).toMatchObject({
          raw_food: 3,
          garden_hoe: 1,
          [kind === 'native' ? 'native_seed' : 'seed']: 2,
        });
      }
    });
  }
});
