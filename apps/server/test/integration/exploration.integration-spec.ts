import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { SESSION_COOKIE } from '../../src/auth/auth.constants';
import { AuthService } from '../../src/auth/auth.service';
import { IslandStateEntity } from '../../src/database/entities/island-state.entity';
import type { GameSnapshot, IslandState } from '../../src/game/island-state';
import { GameService } from '../../src/game/game.service';
import {
  CAMP_ANCHORS,
  distance,
  getInteractionPoint,
  RESOURCE_NODES,
  WALK_SPEED,
  type Point,
} from '../../src/game/world-layout';
import {
  createTestApp,
  registerPlayer,
  sessionCookie,
  type TestApp,
} from './test-app';

describe('exploration helper persistence', () => {
  let testApp: TestApp;
  let cookie: string;
  let accountId: string;
  let snapshot: GameSnapshot;
  let position: Point = { x: 6, z: -47 };

  beforeAll(async () => {
    testApp = await createTestApp();
    const player = await registerPlayer(testApp, 'exploration_player');
    cookie = player.cookie;
    accountId = player.accountId;
    const repository = testApp.app
      .get(DataSource)
      .getRepository(IslandStateEntity);
    const island = await repository.findOneByOrFail({
      accountId: player.accountId,
    });
    island.islandLevel = island.state.islandLevel = 10;
    island.state.profile = { gender: 'female', landingRegion: 'north' };
    island.state.position = position;
    island.state.quests.Q08.status = 'COMPLETED';
    Object.assign(island.state.flags, {
      campChosen: true,
      campRegion: 'north',
      duyJoined: true,
      anRescued: true,
    });
    island.state.structures = ['storage', 'garden_bed'];
    island.state.inventory = {
      stone_axe: 1,
      garden_hoe: 1,
      seed: 1,
      clean_water: 1,
    };
    await repository.save(island);
    testApp.clock.advance(10_000);
    snapshot = (
      await testApp
        .http()
        .get('/api/game/state')
        .set('Cookie', cookie)
        .expect(200)
    ).body as GameSnapshot;
  });

  afterAll(async () => {
    await testApp.app.close();
  });

  async function act(
    action: string,
    target?: string,
    choice?: string,
    requestId = randomUUID(),
  ): Promise<GameSnapshot> {
    const point = getInteractionPoint(snapshot.state, action, target, choice);
    const body: Record<string, unknown> = {
      requestId,
      expectedVersion: snapshot.stateVersion,
      action,
      target,
      choice,
    };
    if (point) {
      testApp.clock.advance(
        (distance(position, point) / WALK_SPEED) * 1000 + 100,
      );
      position = { x: point.x, z: point.z };
      Object.assign(body, position);
    }
    const response = await testApp
      .http()
      .post('/api/game/command')
      .set('Cookie', cookie)
      .send(body);
    if (response.status !== 201)
      throw new Error(`${action} failed: ${JSON.stringify(response.body)}`);
    snapshot = response.body as GameSnapshot;
    return snapshot;
  }

  it('enforces a chosen gathering radius and preserves the assignment through login', async () => {
    const repository = testApp.app
      .get(DataSource)
      .getRepository(IslandStateEntity);
    const island = await repository.findOneByOrFail({
      accountId,
    });
    const originalState = structuredClone(island.state);
    island.state.profile = { gender: 'female', landingRegion: 'north' };
    island.state.quests.Q08.status = 'COMPLETED';
    Object.assign(island.state.flags, {
      campChosen: true,
      campRegion: 'north',
      duyJoined: true,
      ex04_start: true,
    });
    island.state.structures = ['storage'];
    island.state.inventory = { stone_axe: 1 };
    const trees = RESOURCE_NODES.filter((node) => node.kind === 'tree');
    const available = trees.find((node) => {
      const gap = distance(node, CAMP_ANCHORS.north);
      return gap > 15 && gap <= 30;
    })!;
    expect(available).toBeDefined();
    for (const tree of trees)
      island.state.nodes[tree.id] = { used: 1, respawnAt: 1000 };
    island.state.nodes[available.id] = { used: 0, respawnAt: null };
    const point = getInteractionPoint(
      island.state,
      'assign_helper',
      'range_15',
      'wood',
    )!;
    island.state.position = { x: point.x, z: point.z };
    position = { x: point.x, z: point.z };
    await repository.save(island);
    const request = (target: string) =>
      testApp.http().post('/api/game/command').set('Cookie', cookie).send({
        requestId: randomUUID(),
        expectedVersion: island.stateVersion,
        action: 'assign_helper',
        target,
        choice: 'wood',
        x: point.x,
        z: point.z,
      });
    const invalid = await request('range_999').expect(400);
    expect(invalid.body).toMatchObject({ code: 'INVALID_TARGET' });
    const tooNarrow = await request('range_15').expect(409);
    expect(tooNarrow.body).toMatchObject({ code: 'NODE_DEPLETED' });
    const unchanged = await repository.findOneByOrFail({
      accountId,
    });
    expect(unchanged.state.inventory.stone_axe).toBe(1);
    expect(unchanged.state.helper).toBeNull();
    const assigned = await request('range_30').expect(201);
    expect((assigned.body as GameSnapshot).state.helper?.nodeId).toBe(
      available.id,
    );
    await testApp
      .http()
      .post('/api/auth/logout')
      .set('Cookie', cookie)
      .expect(201);
    const login = await testApp.app
      .get(AuthService)
      .login('exploration_player', 'correct horse battery staple');
    cookie = `${SESSION_COOKIE}=${login.token}`;
    const restored = await testApp
      .http()
      .get('/api/game/state')
      .set('Cookie', cookie)
      .expect(200);
    expect((restored.body as GameSnapshot).state.helper).toMatchObject({
      nodeId: available.id,
      tool: 'stone_axe',
    });
    const reset = await repository.findOneByOrFail({ accountId });
    reset.state = originalState;
    await repository.save(reset);
    snapshot = (
      await testApp
        .http()
        .get('/api/game/state')
        .set('Cookie', cookie)
        .expect(200)
    ).body as GameSnapshot;
  });

  it('persists assignment pause reasons across login and clears them after the drill', async () => {
    const repository = testApp.app
      .get(DataSource)
      .getRepository(IslandStateEntity);
    const island = await repository.findOneByOrFail({
      accountId,
    });
    const originalState = structuredClone(island.state);
    const node = RESOURCE_NODES.find((candidate) => candidate.kind === 'tree')!;
    island.state.helper = {
      job: 'wood',
      tool: 'stone_axe',
      nodeId: node.id,
      progressSeconds: 5,
      status: 'working',
    };
    island.state.gardener = {
      person: 'an',
      plot: 'camp',
      travelSeconds: 0,
      preparationSeconds: 5,
      status: 'preparing',
    };
    island.state.flags.q28_drill = true;
    island.state.flags.q28Assignments = ['duy:shelter', 'an:storage'];
    await repository.save(island);
    await testApp
      .http()
      .post('/api/game/heartbeat')
      .set('Cookie', cookie)
      .expect(201);
    testApp.clock.advance(5_000);
    const paused = (
      await testApp
        .http()
        .post('/api/game/heartbeat')
        .set('Cookie', cookie)
        .expect(201)
    ).body as GameSnapshot;
    expect(paused.state.helper).toMatchObject({
      status: 'blocked',
      blockedReason: 'drill',
      progressSeconds: 5,
    });
    expect(paused.state.gardener).toMatchObject({
      status: 'blocked',
      blockedReason: 'drill',
      preparationSeconds: 5,
    });

    await testApp
      .http()
      .post('/api/auth/logout')
      .set('Cookie', cookie)
      .expect(201);
    const login = await testApp.app
      .get(AuthService)
      .login('exploration_player', 'correct horse battery staple');
    const resumedCookie = `${SESSION_COOKIE}=${login.token}`;
    cookie = resumedCookie;
    const restored = (
      await testApp
        .http()
        .get('/api/game/state')
        .set('Cookie', resumedCookie)
        .expect(200)
    ).body as GameSnapshot;
    expect(restored.state.helper?.blockedReason).toBe('drill');
    expect(restored.state.gardener?.blockedReason).toBe('drill');

    const saved = await repository.findOneByOrFail({
      accountId,
    });
    saved.state.flags.q28_repair = true;
    await repository.save(saved);
    testApp.clock.advance(5_000);
    const resumed = (
      await testApp
        .http()
        .post('/api/game/heartbeat')
        .set('Cookie', resumedCookie)
        .expect(201)
    ).body as GameSnapshot;
    expect(resumed.state.helper).toMatchObject({
      status: 'working',
      progressSeconds: 10,
    });
    expect(resumed.state.gardener).toMatchObject({
      status: 'preparing',
      preparationSeconds: 10,
    });
    expect(resumed.state.helper).not.toHaveProperty('blockedReason');
    expect(resumed.state.gardener).not.toHaveProperty('blockedReason');
    const reset = await repository.findOneByOrFail({ accountId });
    reset.state = originalState;
    await repository.save(reset);
    snapshot = (
      await testApp
        .http()
        .get('/api/game/state')
        .set('Cookie', cookie)
        .expect(200)
    ).body as GameSnapshot;
  });

  it.each(['avoid', 'defend'] as const)(
    'persists the EX08 %s path, reward, and optional hide across login',
    async (path) => {
      const player = await registerPlayer(testApp, `ex08_${path}`);
      const repository = testApp.app
        .get(DataSource)
        .getRepository(IslandStateEntity);
      const island = await repository.findOneByOrFail({
        accountId: player.accountId,
      });
      island.state.profile = { gender: 'female', landingRegion: 'north' };
      island.state.position = { x: 6, z: -47 };
      island.state.quests.Q11.status = 'COMPLETED';
      island.state.quests.EX06 = {
        status: 'COMPLETED',
        objectiveStep: 5,
        data: {},
      };
      island.state.equipment.hand = 'stone_axe';
      await repository.save(island);
      let state = (
        await testApp
          .http()
          .get('/api/game/state')
          .set('Cookie', player.cookie)
          .expect(200)
      ).body as GameSnapshot;
      const game = testApp.app.get(GameService);
      const run = async (target: string) => {
        const point = getInteractionPoint(
          state.state,
          'advance_exploration',
          target,
        )!;
        testApp.clock.advance(40_000);
        state = (
          await testApp
            .http()
            .post('/api/game/command')
            .set('Cookie', player.cookie)
            .send({
              requestId: randomUUID(),
              expectedVersion: state.stateVersion,
              action: 'advance_exploration',
              target,
              x: point.x,
              z: point.z,
            })
            .expect(201)
        ).body as GameSnapshot;
      };
      const move = async (point: Point) => {
        testApp.clock.advance(30_000);
        expect((await game.trackMove(player.accountId, point)).accepted).toBe(
          true,
        );
      };
      await run('ex08_start');
      await move({ x: -103, z: -39 });
      if (path === 'avoid') {
        await run('ex08_avoid');
      } else {
        await move({ x: -114, z: -39 });
        await move({ x: -114, z: -29 });
        await move({ x: -116, z: -20 });
        const beforeHit = await repository.findOneByOrFail({
          accountId: player.accountId,
        });
        beforeHit.state.wildlife.cave_bear.health = 20;
        await repository.save(beforeHit);
        state = (
          await testApp
            .http()
            .post('/api/game/command')
            .set('Cookie', player.cookie)
            .send({
              requestId: randomUUID(),
              expectedVersion: state.stateVersion,
              action: 'attack_wildlife',
              target: 'cave_bear',
              x: -116,
              z: -20,
            })
            .expect(201)
        ).body as GameSnapshot;
        await move({ x: -114, z: -29 });
        await move({ x: -114, z: -39 });
      }
      await run('ex08_report');
      expect(state.state.quests.EX08.status).toBe('COMPLETED');
      await testApp
        .http()
        .post('/api/auth/logout')
        .set('Cookie', player.cookie)
        .expect(201);
      const login = await testApp.app
        .get(AuthService)
        .login(`ex08_${path}`, 'correct horse battery staple');
      const restored = (
        await testApp
          .http()
          .get('/api/game/state')
          .set('Cookie', `${SESSION_COOKIE}=${login.token}`)
          .expect(200)
      ).body as GameSnapshot;
      expect(restored.state.quests.EX08).toMatchObject({
        status: 'COMPLETED',
        objectiveStep: 3,
      });
      expect(restored.state.flags[`ex08_${path}`]).toBe(true);
      expect(restored.state.inventory).toMatchObject({ cloth: 2, rope: 1 });
      if (path === 'defend') {
        expect(restored.state.flags).toMatchObject({
          ex08_loot_x: -118,
          ex08_loot_z: -19,
        });
        await move({ x: -103, z: -39 });
        await move({ x: -114, z: -39 });
        await move({ x: -114, z: -29 });
        await move({ x: -116, z: -20 });
        const request = {
          requestId: randomUUID(),
          expectedVersion: restored.stateVersion,
          action: 'advance_exploration',
          target: 'ex08_loot',
          x: -116,
          z: -20,
        };
        const collected = await testApp
          .http()
          .post('/api/game/command')
          .set('Cookie', `${SESSION_COOKIE}=${login.token}`)
          .send(request)
          .expect(201);
        const replay = await testApp
          .http()
          .post('/api/game/command')
          .set('Cookie', `${SESSION_COOKIE}=${login.token}`)
          .send(request)
          .expect(201);
        expect(
          (collected.body as GameSnapshot).state.inventory.thick_hide,
        ).toBe(1);
        expect((replay.body as GameSnapshot).state.inventory.thick_hide).toBe(
          1,
        );
      }
    },
  );

  it('saves the EX06 warning checkpoint and does not allow observation to be forged', async () => {
    const player = await registerPlayer(testApp, 'cave_warning_player');
    const repository = testApp.app
      .get(DataSource)
      .getRepository(IslandStateEntity);
    const island = await repository.findOneByOrFail({
      accountId: player.accountId,
    });
    island.state.profile = { gender: 'female', landingRegion: 'north' };
    island.state.position = { x: -103, z: -39 };
    island.state.quests.Q11.status = 'COMPLETED';
    await repository.save(island);
    const warning = await testApp
      .http()
      .post('/api/game/command')
      .set('Cookie', player.cookie)
      .send({
        requestId: randomUUID(),
        expectedVersion: island.stateVersion,
        action: 'advance_exploration',
        target: 'ex06_warning',
        x: -103,
        z: -39,
      })
      .expect(201);
    expect((warning.body as GameSnapshot).state.flags.ex06_warning).toBe(true);

    const restored = await testApp
      .http()
      .get('/api/game/state')
      .set('Cookie', player.cookie)
      .expect(200);
    const saved = restored.body as GameSnapshot;
    expect(saved.state.quests.EX06).toMatchObject({
      status: 'ACTIVE',
      objectiveStep: 1,
    });
    const forged = await testApp
      .http()
      .post('/api/game/command')
      .set('Cookie', player.cookie)
      .send({
        requestId: randomUUID(),
        expectedVersion: saved.stateVersion,
        action: 'advance_exploration',
        target: 'ex06_observe',
      })
      .expect(400);
    expect(forged.body as { code: string }).toMatchObject({
      code: 'POSITION_REQUIRED',
    });
  });

  it('migrates older saves and preserves wildlife and recovery state through login', async () => {
    const player = await registerPlayer(testApp, 'legacy_wildlife_player');
    const repository = testApp.app
      .get(DataSource)
      .getRepository(IslandStateEntity);
    const island = await repository.findOneByOrFail({
      accountId: player.accountId,
    });
    island.state.inventory.wood = 7;
    delete (island.state as Partial<IslandState>).wildlife;
    delete (island.state as Partial<IslandState>).incapacitation;
    await repository.save(island);

    await testApp
      .http()
      .post('/api/game/heartbeat')
      .set('Cookie', player.cookie)
      .expect(201);
    const migrated = await repository.findOneByOrFail({
      accountId: player.accountId,
    });
    expect(migrated.state.inventory.wood).toBe(7);
    expect(migrated.state.wildlife.boar.phase).toBe('patrol');
    expect(migrated.state.incapacitation.bag).toBeNull();

    migrated.state.wildlife.boar.health = 40;
    migrated.state.incapacitation.lostAndFound = { stone: 3 };
    await repository.save(migrated);
    await testApp
      .http()
      .post('/api/auth/logout')
      .set('Cookie', player.cookie)
      .expect(201);
    const login = await testApp
      .http()
      .post('/api/auth/login')
      .send({
        username: 'legacy_wildlife_player',
        password: 'correct horse battery staple',
      })
      .expect(201);
    const restored = await testApp
      .http()
      .get('/api/game/state')
      .set('Cookie', sessionCookie(login.headers['set-cookie']))
      .expect(200);
    expect((restored.body as GameSnapshot).state.wildlife.boar.health).toBe(40);
    expect(
      (restored.body as GameSnapshot).state.incapacitation.lostAndFound,
    ).toEqual({ stone: 3 });
  });

  it('persists a manually paused helper through login and resumes without losing the tool', async () => {
    const repository = testApp.app
      .get(DataSource)
      .getRepository(IslandStateEntity);
    const island = await repository.findOneByOrFail({ accountId });
    const originalState = structuredClone(island.state);
    const node = RESOURCE_NODES.find((candidate) => candidate.kind === 'tree')!;
    island.state.helper = {
      job: 'wood',
      tool: 'stone_axe',
      nodeId: node.id,
      progressSeconds: 12,
      status: 'working',
    };
    delete island.state.inventory.stone_axe;
    await repository.save(island);
    snapshot = (
      await testApp
        .http()
        .get('/api/game/state')
        .set('Cookie', cookie)
        .expect(200)
    ).body as GameSnapshot;
    await act('set_helper_paused', undefined, 'pause');
    await testApp
      .http()
      .post('/api/game/heartbeat')
      .set('Cookie', cookie)
      .expect(201);
    testApp.clock.advance(10_000);
    const paused = (
      await testApp
        .http()
        .post('/api/game/heartbeat')
        .set('Cookie', cookie)
        .expect(201)
    ).body as GameSnapshot;
    expect(paused.state.helper).toMatchObject({
      paused: true,
      progressSeconds: 12,
      tool: 'stone_axe',
    });
    await testApp
      .http()
      .post('/api/auth/logout')
      .set('Cookie', cookie)
      .expect(201);
    const login = await testApp.app
      .get(AuthService)
      .login('exploration_player', 'correct horse battery staple');
    cookie = `${SESSION_COOKIE}=${login.token}`;
    snapshot = (
      await testApp
        .http()
        .get('/api/game/state')
        .set('Cookie', cookie)
        .expect(200)
    ).body as GameSnapshot;
    expect(snapshot.state.helper).toMatchObject({
      paused: true,
      progressSeconds: 12,
      tool: 'stone_axe',
    });
    await act('set_helper_paused', undefined, 'resume');
    testApp.clock.advance(5_000);
    const resumed = (
      await testApp
        .http()
        .post('/api/game/heartbeat')
        .set('Cookie', cookie)
        .expect(201)
    ).body as GameSnapshot;
    expect(resumed.state.helper).toMatchObject({
      paused: false,
      progressSeconds: 17,
      tool: 'stone_axe',
    });
    const reset = await repository.findOneByOrFail({ accountId });
    reset.state = originalState;
    reset.state.position = position;
    await repository.save(reset);
    snapshot = (
      await testApp
        .http()
        .get('/api/game/state')
        .set('Cookie', cookie)
        .expect(200)
    ).body as GameSnapshot;
  });

  it('restores two concurrent assignments after logout and returns their tools and harvests', async () => {
    await act('advance_exploration', 'ex04_start');
    await act('assign_helper', undefined, 'wood');
    await act('advance_exploration', 'ex05_start');
    await act('assign_gardener', undefined, 'an');
    expect(snapshot.state.inventory.stone_axe ?? 0).toBe(0);
    expect(snapshot.state.inventory.garden_hoe ?? 0).toBe(0);
    await testApp
      .http()
      .post('/api/auth/logout')
      .set('Cookie', cookie)
      .expect(201);
    const login = await testApp
      .http()
      .post('/api/auth/login')
      .send({
        username: 'exploration_player',
        password: 'correct horse battery staple',
      })
      .expect(201);
    cookie = sessionCookie(login.headers['set-cookie']);
    snapshot = (
      await testApp
        .http()
        .get('/api/game/state')
        .set('Cookie', cookie)
        .expect(200)
    ).body as GameSnapshot;
    expect(snapshot.state.helper).toMatchObject({
      job: 'wood',
      status: 'working',
    });
    expect(snapshot.state.gardener).toMatchObject({
      person: 'an',
      status: 'preparing',
    });
    await testApp
      .http()
      .post('/api/game/heartbeat')
      .set('Cookie', cookie)
      .expect(201);
    for (let i = 0; i < 91; i++) {
      testApp.clock.advance(20_000);
      const response = await testApp
        .http()
        .post('/api/game/heartbeat')
        .set('Cookie', cookie)
        .expect(201);
      snapshot = response.body as GameSnapshot;
    }
    expect(snapshot.state.helper?.status).toBe('finished');
    expect(snapshot.state.gardener?.status).toBe('finished');
    const repository = testApp.app
      .get(DataSource)
      .getRepository(IslandStateEntity);
    const fullBag = await repository.findOneByOrFail({ accountId });
    const previousInventory = { ...fullBag.state.inventory };
    fullBag.state.inventory = { stone_axe: 24 };
    await repository.save(fullBag);
    const point = getInteractionPoint(snapshot.state, 'collect_helper_output')!;
    testApp.clock.advance(
      (distance(position, point) / WALK_SPEED) * 1000 + 100,
    );
    position = { x: point.x, z: point.z };
    const refused = await testApp
      .http()
      .post('/api/game/command')
      .set('Cookie', cookie)
      .send({
        requestId: randomUUID(),
        expectedVersion: snapshot.stateVersion,
        action: 'collect_helper_output',
        ...position,
      })
      .expect(409);
    expect(refused.body as { code: string }).toMatchObject({
      code: 'INVENTORY_FULL',
    });
    const retained = await repository.findOneByOrFail({ accountId });
    expect(retained.state.inventory).toEqual({ stone_axe: 24 });
    expect(retained.state.helper?.status).toBe('finished');
    expect(retained.state.gardener?.status).toBe('finished');
    retained.state.inventory = previousInventory;
    await repository.save(retained);
    await act('collect_helper_output');
    const result = await act('collect_gardener_output');
    expect(result.state.inventory).toMatchObject({
      stone_axe: 1,
      garden_hoe: 1,
      wood: 5,
      raw_food: 3,
      seed: 2,
      meal: 1,
    });
    expect(result.state.quests.EX04.status).toBe('COMPLETED');
    expect(result.state.quests.EX05.status).toBe('COMPLETED');
  });

  it('persists a native garden assignment and its reward across login', async () => {
    const repository = testApp.app
      .get(DataSource)
      .getRepository(IslandStateEntity);
    const island = await repository.findOneByOrFail({ accountId });
    island.islandLevel = island.state.islandLevel = 15;
    island.state.quests.Q14.status = 'COMPLETED';
    island.state.inventory.clean_water = 1;
    await repository.save(island);
    snapshot = (
      await testApp
        .http()
        .get('/api/game/state')
        .set('Cookie', cookie)
        .expect(200)
    ).body as GameSnapshot;
    await act('advance_exploration', 'ex09_start');
    await act('advance_exploration', 'ex09_sample');
    await act('advance_exploration', 'ex09_plot', 'west');
    await act('assign_gardener', 'native', 'an');
    const travelSeconds = snapshot.state.gardener?.travelSeconds;
    expect(travelSeconds).toBeGreaterThan(0);
    await act('set_gardener_paused', undefined, 'pause');
    await testApp
      .http()
      .post('/api/auth/logout')
      .set('Cookie', cookie)
      .expect(201);
    const login = await testApp
      .http()
      .post('/api/auth/login')
      .send({
        username: 'exploration_player',
        password: 'correct horse battery staple',
      })
      .expect(201);
    cookie = sessionCookie(login.headers['set-cookie']);
    snapshot = (
      await testApp
        .http()
        .get('/api/game/state')
        .set('Cookie', cookie)
        .expect(200)
    ).body as GameSnapshot;
    expect(snapshot.state.gardener).toMatchObject({
      person: 'an',
      plot: 'native',
      status: 'traveling',
      paused: true,
      travelSeconds,
    });
    await testApp
      .http()
      .post('/api/game/heartbeat')
      .set('Cookie', cookie)
      .expect(201);
    testApp.clock.advance(10_000);
    snapshot = (
      await testApp
        .http()
        .post('/api/game/heartbeat')
        .set('Cookie', cookie)
        .expect(201)
    ).body as GameSnapshot;
    expect(snapshot.state.gardener).toMatchObject({
      paused: true,
      travelSeconds,
      preparationSeconds: 0,
    });
    expect(snapshot.state.inventory.garden_hoe ?? 0).toBe(0);
    await act('set_gardener_paused', undefined, 'resume');
    for (let i = 0; i < 100; i++) {
      testApp.clock.advance(20_000);
      snapshot = (
        await testApp
          .http()
          .post('/api/game/heartbeat')
          .set('Cookie', cookie)
          .expect(201)
      ).body as GameSnapshot;
    }
    expect(snapshot.state.gardener?.status).toBe('finished');
    await act('collect_gardener_output', 'native');
    await act('advance_exploration', 'ex09_complete');
    expect(snapshot.state.quests.EX09.status).toBe('COMPLETED');
    expect(snapshot.state.inventory).toMatchObject({
      native_seed: 2,
      garden_hoe: 1,
    });
    const reloaded = (
      await testApp
        .http()
        .get('/api/game/state')
        .set('Cookie', cookie)
        .expect(200)
    ).body as GameSnapshot;
    expect(reloaded.state.quests.EX09.status).toBe('COMPLETED');
    expect(reloaded.state.inventory.native_seed).toBe(2);
  });

  it('persists recovery and does not consume an item on replay', async () => {
    const repository = testApp.app
      .get(DataSource)
      .getRepository(IslandStateEntity);
    const island = await repository.findOneByOrFail({ accountId });
    island.state.vitals.health = 60;
    island.state.inventory.bandage = 2;
    await repository.save(island);
    snapshot = (
      await testApp
        .http()
        .get('/api/game/state')
        .set('Cookie', cookie)
        .expect(200)
    ).body as GameSnapshot;
    const requestId = randomUUID();
    const request = {
      requestId,
      expectedVersion: snapshot.stateVersion,
      action: 'use_recovery_item',
      target: 'bandage',
    };
    const used = await testApp
      .http()
      .post('/api/game/command')
      .set('Cookie', cookie)
      .send(request)
      .expect(201);
    const replay = await testApp
      .http()
      .post('/api/game/command')
      .set('Cookie', cookie)
      .send(request)
      .expect(201);
    expect((used.body as GameSnapshot).state.vitals.health).toBe(95);
    expect((replay.body as GameSnapshot).state.inventory.bandage).toBe(1);
    const reloaded = await testApp
      .http()
      .get('/api/game/state')
      .set('Cookie', cookie)
      .expect(200);
    expect((reloaded.body as GameSnapshot).state.vitals.health).toBe(95);
    expect((reloaded.body as GameSnapshot).state.inventory.bandage).toBe(1);

    const station = await repository.findOneByOrFail({ accountId });
    const previousState = structuredClone(station.state);
    station.state.structures.push('medical_station');
    station.state.vitals.health = 25;
    station.state.inventory.bandage = 2;
    await repository.save(station);
    snapshot = (
      await testApp
        .http()
        .get('/api/game/state')
        .set('Cookie', cookie)
        .expect(200)
    ).body as GameSnapshot;
    const missingPosition = await testApp
      .http()
      .post('/api/game/command')
      .set('Cookie', cookie)
      .send({
        requestId: randomUUID(),
        expectedVersion: snapshot.stateVersion,
        action: 'treat_at_medical_station',
      })
      .expect(400);
    expect(missingPosition.body).toMatchObject({ code: 'POSITION_REQUIRED' });
    const treatmentId = randomUUID();
    const treated = await act(
      'treat_at_medical_station',
      undefined,
      undefined,
      treatmentId,
    );
    expect(treated.state.vitals.health).toBe(85);
    expect(treated.state.inventory.bandage).toBe(1);
    const duplicate = await act(
      'treat_at_medical_station',
      undefined,
      undefined,
      treatmentId,
    );
    expect(duplicate.stateVersion).toBe(treated.stateVersion);
    await testApp
      .http()
      .post('/api/auth/logout')
      .set('Cookie', cookie)
      .expect(201);
    const login = await testApp.app
      .get(AuthService)
      .login('exploration_player', 'correct horse battery staple');
    cookie = `${SESSION_COOKIE}=${login.token}`;
    const restored = await testApp
      .http()
      .get('/api/game/state')
      .set('Cookie', cookie)
      .expect(200);
    expect((restored.body as GameSnapshot).state.vitals.health).toBe(85);
    expect((restored.body as GameSnapshot).state.inventory.bandage).toBe(1);
    const reset = await repository.findOneByOrFail({ accountId });
    reset.state = previousState;
    await repository.save(reset);
    snapshot = (
      await testApp
        .http()
        .get('/api/game/state')
        .set('Cookie', cookie)
        .expect(200)
    ).body as GameSnapshot;
  });

  it('completes EX06 by retreating and persists EX07 across login', async () => {
    const repository = testApp.app
      .get(DataSource)
      .getRepository(IslandStateEntity);
    const island = await repository.findOneByOrFail({ accountId });
    island.islandLevel = island.state.islandLevel = 13;
    island.state.quests.Q11.status = 'COMPLETED';
    island.state.quests.Q13.status = 'COMPLETED';
    island.state.equipment.hand = null;
    Object.assign(island.state.inventory, { wood: 2, fiber: 2, charcoal: 1 });
    await repository.save(island);
    snapshot = (
      await testApp
        .http()
        .get('/api/game/state')
        .set('Cookie', cookie)
        .expect(200)
    ).body as GameSnapshot;
    const move = async (point: Point) => {
      testApp.clock.advance(10_000);
      expect(
        (await testApp.app.get(GameService).trackMove(accountId, point))
          .accepted,
      ).toBe(true);
      position = point;
    };
    await act('advance_exploration', 'ex06_warning');
    await move({ x: -114, z: -39 });
    await act('advance_exploration', 'ex06_observe');
    await move({ x: -114, z: -39 });
    await act('advance_exploration', 'ex06_retreat');
    await act('advance_exploration', 'ex06_survey');
    await act('advance_exploration', 'ex06_report');
    expect(snapshot.state.quests.EX06.status).toBe('COMPLETED');
    expect(snapshot.state.inventory.iron_ore).toBeGreaterThanOrEqual(2);
    await act('craft_item', 'cave_lantern');
    await act('advance_exploration', 'ex07_prepare');
    for (const point of [
      { x: -114, z: -39 },
      { x: -114, z: -29 },
      { x: -114, z: -20 },
    ])
      await move(point);
    await act('advance_exploration', 'ex07_mark_a');
    await act('advance_exploration', 'ex07_mark_b');
    await act('advance_exploration', 'ex07_copy');
    await testApp
      .http()
      .post('/api/auth/logout')
      .set('Cookie', cookie)
      .expect(201);
    const login = await testApp
      .http()
      .post('/api/auth/login')
      .send({
        username: 'exploration_player',
        password: 'correct horse battery staple',
      })
      .expect(201);
    cookie = sessionCookie(login.headers['set-cookie']);
    snapshot = (
      await testApp
        .http()
        .get('/api/game/state')
        .set('Cookie', cookie)
        .expect(200)
    ).body as GameSnapshot;
    expect(snapshot.state.questItems.cave_water_notes).toBe(1);
    expect(snapshot.state.quests.EX07.objectiveStep).toBe(4);
    for (const point of [
      { x: -114, z: -29 },
      { x: -114, z: -39 },
      { x: -103, z: -39 },
    ])
      await move(point);
    await act('advance_exploration', 'ex07_exit');
    expect(snapshot.state.quests.EX07.status).toBe('COMPLETED');
    const oreBefore = snapshot.state.inventory.iron_ore ?? 0;
    await act('advance_exploration', 'ex07_discuss');
    const requestId = randomUUID();
    const rewarded = await act(
      'advance_exploration',
      'ex07_reward',
      undefined,
      requestId,
    );
    expect(rewarded.state.inventory.iron_ore).toBe(oreBefore + 2);
    const replay = await act(
      'advance_exploration',
      'ex07_reward',
      undefined,
      requestId,
    );
    expect(replay.stateVersion).toBe(rewarded.stateVersion);
    const saved = await repository.findOneByOrFail({ accountId });
    expect(saved.state.flags).toMatchObject({
      ex07_discuss: true,
      ex07_reward: true,
    });
    expect(saved.state.inventory.iron_ore).toBe(oreBefore + 2);
    expect(saved.state.quests.EX07.status).toBe('COMPLETED');
  });

  it('saves An’s optional cave discussion without altering the tower choice', async () => {
    const repository = testApp.app
      .get(DataSource)
      .getRepository(IslandStateEntity);
    const island = await repository.findOneByOrFail({ accountId });
    island.state.quests.Q14.status = 'COMPLETED';
    const towerQuest = structuredClone(island.state.quests.Q29);
    const towerFlags = Object.fromEntries(
      Object.entries(island.state.flags).filter(([key]) =>
        key.startsWith('q29'),
      ),
    );
    await repository.save(island);
    snapshot = (
      await testApp
        .http()
        .get('/api/game/state')
        .set('Cookie', cookie)
        .expect(200)
    ).body as GameSnapshot;
    await act('advance_exploration', 'ex07_discuss_an');
    const saved = await repository.findOneByOrFail({ accountId });
    expect(saved.state.flags.ex07_discuss_an).toBe(true);
    expect(saved.state.quests.Q29).toEqual(towerQuest);
    expect(
      Object.fromEntries(
        Object.entries(saved.state.flags).filter(([key]) =>
          key.startsWith('q29'),
        ),
      ),
    ).toEqual(towerFlags);
    expect(saved.state.quests.EX07.status).toBe('COMPLETED');
    expect(saved.state.questItems.cave_water_notes).toBe(1);
  });

  it('resumes the water journal after login when its prerequisites are present', async () => {
    const repository = testApp.app
      .get(DataSource)
      .getRepository(IslandStateEntity);
    const island = await repository.findOneByOrFail({ accountId });
    island.state.quests.Q03.status = 'COMPLETED';
    island.state.quests.Q20.status = 'COMPLETED';
    island.state.quests.EX02 = {
      status: 'COMPLETED',
      objectiveStep: 4,
      data: {},
    };
    expect(island.state.quests.EX07.status).toBe('COMPLETED');
    await repository.save(island);
    snapshot = (
      await testApp
        .http()
        .get('/api/game/state')
        .set('Cookie', cookie)
        .expect(200)
    ).body as GameSnapshot;
    await act('advance_exploration', 'ex10_start');
    await act('advance_exploration', 'ex10_mark_west');
    await testApp
      .http()
      .post('/api/auth/logout')
      .set('Cookie', cookie)
      .expect(201);
    const login = await testApp
      .http()
      .post('/api/auth/login')
      .send({
        username: 'exploration_player',
        password: 'correct horse battery staple',
      })
      .expect(201);
    cookie = sessionCookie(login.headers['set-cookie']);
    snapshot = (
      await testApp
        .http()
        .get('/api/game/state')
        .set('Cookie', cookie)
        .expect(200)
    ).body as GameSnapshot;
    expect(snapshot.state.quests.EX10).toMatchObject({
      status: 'ACTIVE',
      objectiveStep: 2,
    });
    expect(snapshot.state.flags.ex07_discuss_an).toBe(true);
    expect(snapshot.state.flags.ex10_party).toBe(true);
    await act('advance_exploration', 'ex10_leave');
    expect(snapshot.state.flags.ex10_party).toBe(false);
    await act('advance_exploration', 'ex10_join');
    await act('advance_exploration', 'ex10_mark_east');
    await act('advance_exploration', 'ex10_record');
    await act('advance_exploration', 'ex10_share');
    expect(snapshot.state.quests.EX10.status).toBe('COMPLETED');
    expect(snapshot.state.questItems.water_level_journal).toBe(1);
    expect(snapshot.state.flags.ex10_party).toBe(false);
    const reloaded = (
      await testApp
        .http()
        .get('/api/game/state')
        .set('Cookie', cookie)
        .expect(200)
    ).body as GameSnapshot;
    expect(reloaded.state.questItems.water_level_journal).toBe(1);
    expect(reloaded.state.quests.EX10.status).toBe('COMPLETED');
  });

  it('lets an old partly completed survey invite the team without repeating its marker', async () => {
    const repository = testApp.app
      .get(DataSource)
      .getRepository(IslandStateEntity);
    const island = await repository.findOneByOrFail({ accountId });
    for (const key of Object.keys(island.state.flags)) {
      if (key.startsWith('ex10_')) delete island.state.flags[key];
    }
    Object.assign(island.state.flags, {
      ex10_start: true,
      ex10_mark_west: true,
    });
    island.state.quests.EX10 = { status: 'ACTIVE', objectiveStep: 2, data: {} };
    await repository.save(island);
    snapshot = (
      await testApp
        .http()
        .get('/api/game/state')
        .set('Cookie', cookie)
        .expect(200)
    ).body as GameSnapshot;
    await act('advance_exploration', 'ex10_join');
    await act('advance_exploration', 'ex10_mark_east');
    await act('advance_exploration', 'ex10_record');
    await act('advance_exploration', 'ex10_share');
    expect(snapshot.state.flags).toMatchObject({
      ex10_mark_west: true,
      ex10_team_east: true,
    });
    expect(snapshot.state.flags.ex10_team_west).toBeUndefined();
    expect(snapshot.state.quests.EX10.status).toBe('COMPLETED');
  });

  it.each([null, 'RESCUE', 'PRESERVE', 'BALANCED'])(
    'completes both lake observations without changing Q29 policy %s',
    async (policy) => {
      const repository = testApp.app
        .get(DataSource)
        .getRepository(IslandStateEntity);
      const island = await repository.findOneByOrFail({ accountId });
      for (const key of Object.keys(island.state.flags)) {
        if (key.startsWith('ex10_') || key.startsWith('q29_'))
          delete island.state.flags[key];
      }
      delete island.state.questItems.water_level_journal;
      island.state.quests.EX10 = {
        status: 'AVAILABLE',
        objectiveStep: 0,
        data: {},
      };
      island.state.quests.Q29 = policy
        ? {
            status: 'COMPLETED',
            objectiveStep: 2,
            data: { completedObjectiveIds: ['Q29-05', 'Q29-06'] },
          }
        : {
            status: 'AVAILABLE',
            objectiveStep: 0,
            data: { completedObjectiveIds: [] },
          };
      if (policy) {
        island.state.flags.q29_policy = true;
        island.state.flags.q29_confirm = true;
        island.state.flags.q29_policy_choice = policy;
        island.state.flags.tower_policy = policy;
      } else {
        delete island.state.flags.tower_policy;
      }
      await repository.save(island);
      snapshot = (
        await testApp
          .http()
          .get('/api/game/state')
          .set('Cookie', cookie)
          .expect(200)
      ).body as GameSnapshot;
      const q29 = structuredClone(snapshot.state.quests.Q29);
      const q29Flags = Object.fromEntries(
        Object.entries(snapshot.state.flags).filter(
          ([key]) => key.startsWith('q29_') || key === 'tower_policy',
        ),
      );
      for (const step of [
        'ex10_start',
        'ex10_mark_west',
        'ex10_mark_east',
        'ex10_record',
        'ex10_share',
      ])
        await act('advance_exploration', step);
      expect(snapshot.state.quests.EX10.status).toBe('COMPLETED');
      expect(snapshot.state.quests.Q29).toEqual(q29);
      expect(
        Object.fromEntries(
          Object.entries(snapshot.state.flags).filter(
            ([key]) => key.startsWith('q29_') || key === 'tower_policy',
          ),
        ),
      ).toEqual(q29Flags);
    },
  );
});
