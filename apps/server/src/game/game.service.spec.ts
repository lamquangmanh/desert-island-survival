import { Test, TestingModule } from '@nestjs/testing';
import { createHash, randomUUID } from 'node:crypto';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';
import { GameCommandEntity } from '../database/entities/game-command.entity';
import { IslandStateEntity } from '../database/entities/island-state.entity';
import { GameCommandDto } from './dto/game-command.dto';
import { GameAction } from './game-action';
import { CHAPTER_QUESTS } from './chapter-quests';
import {
  createInitialIslandState,
  normalizeIslandState,
  type IslandState,
} from './island-state';
import { GameService } from './game.service';
import { GameClock } from './game-clock';
import { PlayerPositionService } from './player-position.service';
import {
  CAMP_ANCHORS,
  LANDING_POSITIONS,
  RESOURCE_NODES,
  coastalFishingPosition,
  distance,
  getInteractionPoint,
  isInsideIsland,
  islandShape,
  starterCachePosition,
} from './world-layout';
import { VOYAGE_HEIGHT, VOYAGE_WIDTH, voyageWorldPosition } from './voyage';

describe('GameService', () => {
  let service: GameService;
  let island: IslandStateEntity;
  let now = 1_000_000;
  const clock = { now: () => now };
  const savedCommands = new Map<string, GameCommandEntity>();
  const commandRepository = {
    create: (command: Partial<GameCommandEntity>) =>
      Object.assign(new GameCommandEntity(), command),
    findOneBy: (criteria: { requestId: string }) =>
      savedCommands.get(criteria.requestId) ?? null,
    save: (command: GameCommandEntity) => {
      savedCommands.set(command.requestId, command);
      return command;
    },
  };
  const islandRepository = {
    findOne: () => island,
    findOneBy: () => island,
    save: (nextIsland: IslandStateEntity) => {
      island = nextIsland;
      return nextIsland;
    },
  };
  const manager = {
    getRepository: (entity: unknown): unknown =>
      entity === IslandStateEntity ? islandRepository : commandRepository,
  };
  const dataSource = {
    transaction: (
      callback: (transactionManager: unknown) => Promise<unknown>,
    ) => callback(manager),
  };

  beforeEach(async () => {
    savedCommands.clear();
    now = 1_000_000;
    island = Object.assign(new IslandStateEntity(), {
      accountId: 'account-1',
      stateVersion: 0,
      islandLevel: 1,
      state: createInitialIslandState(),
      updatedAt: new Date(),
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GameService,
        {
          provide: getRepositoryToken(IslandStateEntity),
          useValue: islandRepository,
        },
        { provide: getDataSourceToken(), useValue: dataSource },
        { provide: GameClock, useValue: clock },
        PlayerPositionService,
      ],
    }).compile();
    service = module.get(GameService);
  });

  it('saves account-scoped commands and replays duplicate request IDs once', async () => {
    const profileCommand = command({
      requestId: '11111111-1111-4111-8111-111111111111',
      expectedVersion: 0,
      action: GameAction.CHOOSE_PROFILE,
      gender: 'female',
      landingRegion: 'north',
    });
    const profile = await service.execute('account-1', profileCommand);
    expect(profile.state.profile).toEqual({
      gender: 'female',
      landingRegion: 'north',
    });

    now += 1_000;
    const cacheCommand = command({
      requestId: '22222222-2222-4222-8222-222222222222',
      expectedVersion: 1,
      action: GameAction.OPEN_CACHE,
      ...starterCachePosition('north'),
    });
    const opened = await service.execute('account-1', cacheCommand);
    const replay = await service.execute('account-1', cacheCommand);

    expect(opened.stateVersion).toBe(2);
    expect(replay.stateVersion).toBe(2);
    expect(replay.state.inventory.branch).toBe(6);
    expect(opened.state.quests.Q01.data.completedObjectiveIds).toEqual([
      'Q01-01',
    ]);
    expect(island.stateVersion).toBe(2);
  });

  it('rejects building before its quest prerequisites without saving state', async () => {
    const buildCommand = command({
      requestId: '33333333-3333-4333-8333-333333333333',
      expectedVersion: 0,
      action: GameAction.BUILD_SHELTER,
    });

    await expect(
      service.execute('account-1', buildCommand),
    ).rejects.toMatchObject({ code: 'PROFILE_REQUIRED' });
    expect(island.stateVersion).toBe(0);
    expect(savedCommands.size).toBe(0);
  });
});

describe('GameService spatial validation', () => {
  it('charges sprint movement, enforces exhaustion, and does not recover offline', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    advance(1_000);
    const sprint = await service.trackMove('account-1', { x: 0, z: -50 });
    expect(sprint.accepted).toBe(true);
    expect(island().state.vitals.stamina).toBeLessThan(100);
    const revision = island().state.vitals.staminaRevision;
    expect(revision).toBeGreaterThan(0);
    island().state.vitals.stamina = 0;
    advance(1_000);
    expect(
      await service.trackMove('account-1', { x: 0, z: -42 }),
    ).toMatchObject({
      accepted: false,
      reason: 'STAMINA_EXHAUSTED',
    });
    const walking = await service.trackMove('account-1', { x: 0, z: -45 });
    expect(walking.accepted).toBe(true);
    expect(island().state.vitals.stamina).toBeGreaterThan(0);
    await service.heartbeat('account-1');
    const beforeGap = island().state.vitals.stamina;
    advance(60_000);
    await service.heartbeat('account-1');
    expect(island().state.vitals.stamina).toBe(beforeGap);
    advance(10_000);
    await service.heartbeat('account-1');
    expect(island().state.vitals.stamina).toBeGreaterThan(beforeGap);
  });

  it('allows the cave route but rejects crossing its walls', async () => {
    const { service, advance } = await createService();
    await service.execute('account-1', profileCommand());
    for (const point of [
      { x: -103, z: -39 },
      { x: -114, z: -39 },
      { x: -114, z: -29 },
      { x: -114, z: -20 },
    ]) {
      advance(40_000);
      expect(await service.trackMove('account-1', point)).toMatchObject({
        accepted: true,
      });
    }
    advance(10_000);
    expect(
      await service.trackMove('account-1', { x: -125, z: -20 }),
    ).toMatchObject({
      accepted: false,
      reason: 'PATH_BLOCKED',
      position: { x: -114, z: -20 },
    });
  });

  it('lets an old save inside a new cave wall move out', () => {
    let now = 0;
    const positions = new PlayerPositionService({ now: () => now });
    positions.reset('old-save', { x: -129, z: -39 });
    now += 1_000;
    expect(positions.move('old-save', { x: -126, z: -39 }, 100).accepted).toBe(
      true,
    );
  });

  it('lets an old save escape overlapping cave-wall colliders without crossing other walls', () => {
    let now = 0;
    const positions = new PlayerPositionService({ now: () => now });
    positions.reset('old-save', { x: -129, z: -39 });
    now += 1_000;
    expect(
      positions.move('old-save', { x: -128.8, z: -38.7 }, 100).accepted,
    ).toBe(true);
    now += 1_000;
    expect(positions.move('old-save', { x: -129, z: -39 }, 100)).toMatchObject({
      accepted: false,
      reason: 'PATH_BLOCKED',
    });
    now += 10_000;
    expect(positions.move('old-save', { x: -125, z: -30 }, 100)).toMatchObject({
      accepted: false,
      reason: 'PATH_BLOCKED',
    });
  });

  it('requires the player to stand near the interaction point', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    advance(2_000);

    await expect(
      service.execute(
        'account-1',
        command({
          requestId: '44444444-4444-4444-8444-444444444444',
          expectedVersion: 1,
          action: GameAction.OPEN_CACHE,
        }),
      ),
    ).rejects.toMatchObject({ code: 'POSITION_REQUIRED' });

    await expect(
      service.execute(
        'account-1',
        command({
          requestId: '55555555-5555-4555-8555-555555555555',
          expectedVersion: 1,
          action: GameAction.OPEN_CACHE,
          x: 0,
          z: -52,
        }),
      ),
    ).rejects.toMatchObject({
      code: 'OUT_OF_RANGE',
      params: { place: 'starter_cache' },
    });
    expect(island().stateVersion).toBe(1);
  });

  it('accepts resting outside the resized shelter within its interaction area', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.flags.campChosen = true;
    island().state.flags.campRegion = 'north';
    island().state.flags.shelterBuilt = true;
    island().state.flags.campfireLit = true;
    island().state.structures.push('shelter', 'campfire');
    const point = getInteractionPoint(island().state, 'rest_at_camp')!;
    advance(30_000);
    await expect(
      service.execute(
        'account-1',
        command({
          requestId: randomUUID(),
          expectedVersion: 1,
          action: GameAction.REST_AT_CAMP,
          x: point.x + 3.8,
          z: point.z,
        }),
      ),
    ).rejects.toMatchObject({ code: 'OUT_OF_RANGE' });
    const result = await service.execute(
      'account-1',
      command({
        requestId: randomUUID(),
        expectedVersion: 1,
        action: GameAction.REST_AT_CAMP,
        x: point.x + 2.5,
        z: point.z,
      }),
    );
    expect(result.state.flags.restedAtCamp).toBe(true);
    expect(result.state.quests.Q01.status).toBe('COMPLETED');
  });

  it('incapacitates an unsecured Q11 player who enters the western cliff fall zone', async () => {
    const { service, island } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.quests.Q11.status = 'ACTIVE';
    island().state.inventory = { wood: 10 };
    const result = await service.trackMove('account-1', { x: -55, z: -45 });
    expect(result).toMatchObject({
      accepted: false,
      reason: 'PLAYER_INCAPACITATED',
      stamina: 100,
    });
    expect(island().state.incapacitation.recoverAt).not.toBeNull();
    expect(island().state.incapacitation.bag?.position).toEqual({
      x: -55,
      z: -45,
    });
  });

  it('lets an existing Q11 save inside the relocated fall zone leave safely', async () => {
    const { service, island, advance, positions } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.quests.Q11.status = 'ACTIVE';
    island().state.position = { x: -55, z: -45 };
    positions.reset('account-1', island().state.position!);
    advance(1_000);
    const result = await service.trackMove('account-1', { x: -54, z: -45 });
    expect(result.accepted).toBe(true);
    expect(island().state.incapacitation.recoverAt).toBeNull();
  });

  describe('recovery items', () => {
    it('treats injuries at the unlocked station once per request and preserves items on rejection', async () => {
      const { service, island, advance } = await createService(true);
      await service.execute('account-1', profileCommand());
      const point = getInteractionPoint(
        island().state,
        'treat_at_medical_station',
      )!;
      const requestId = randomUUID();
      const treatment = () =>
        command({
          requestId,
          expectedVersion: island().stateVersion,
          action: GameAction.TREAT_AT_MEDICAL_STATION,
          x: point.x,
          z: point.z,
        });
      advance(30_000);
      await expect(
        service.execute('account-1', {
          ...treatment(),
          x: undefined,
          z: undefined,
        }),
      ).rejects.toMatchObject({ code: 'POSITION_REQUIRED' });
      await expect(
        service.execute('account-1', { ...treatment(), x: point.x + 10 }),
      ).rejects.toMatchObject({ code: 'OUT_OF_RANGE' });
      await expect(
        service.execute('account-1', treatment()),
      ).rejects.toMatchObject({
        code: 'STRUCTURE_NOT_BUILT',
      });
      island().state.structures.push('medical_station');
      island().state.inventory.bandage = 2;
      await expect(
        service.execute('account-1', treatment()),
      ).rejects.toMatchObject({
        code: 'PREREQUISITE_REQUIRED',
      });
      expect(island().state.inventory.bandage).toBe(2);
      island().state.vitals.health = 25;
      island().state.inventory.bandage = 0;
      await expect(
        service.execute('account-1', treatment()),
      ).rejects.toMatchObject({
        code: 'INSUFFICIENT_ITEMS',
      });
      expect(island().state.vitals.health).toBe(25);
      island().state.inventory.bandage = 2;
      const treatmentCommand = treatment();
      const treated = await service.execute('account-1', treatmentCommand);
      expect(treated.state.vitals.health).toBe(85);
      expect(treated.state.inventory.bandage).toBe(1);
      const replay = await service.execute('account-1', treatmentCommand);
      expect(replay.stateVersion).toBe(treated.stateVersion);
      expect(island().state.inventory.bandage).toBe(1);
      const capped = await service.execute('account-1', {
        ...treatment(),
        requestId: randomUUID(),
      });
      expect(capped.state.vitals.health).toBe(100);
      expect(capped.state.inventory.bandage).toBe(0);
    });

    it('initializes wildlife and recovery state for old saves without changing existing progress', async () => {
      const { service, island } = await createService();
      await service.execute('account-1', profileCommand());
      delete (island().state as Partial<IslandState>).wildlife;
      delete (island().state as Partial<IslandState>).incapacitation;
      island().state.inventory.wood = 7;
      const restored = await service.getSnapshot('account-1');
      expect(restored.state.inventory.wood).toBe(7);
      expect(restored.state.wildlife.boar.phase).toBe('patrol');
      expect(restored.state.wildlife.cave_bear.health).toBe(90);
      expect(restored.state.incapacitation).toEqual({
        recoverAt: null,
        bag: null,
        lostAndFound: {},
      });
    });

    it('restores legacy vitals and consumes a recovery item only once', async () => {
      const { service, island } = await createService(true);
      await service.execute('account-1', profileCommand());
      delete (island().state as Partial<IslandState>).vitals;
      expect((await service.getSnapshot('account-1')).state.vitals).toEqual({
        health: 100,
        stamina: 100,
        staminaRevision: 0,
      });
      island().state.vitals.health = 80;
      island().state.inventory = { bandage: 1 };
      const use = command({
        requestId: randomUUID(),
        expectedVersion: island().stateVersion,
        action: GameAction.USE_RECOVERY_ITEM,
        target: 'bandage',
      });
      const result = await service.execute('account-1', use);
      expect(result.state.vitals.health).toBe(100);
      expect(result.state.inventory.bandage).toBe(0);
      expect(
        (await service.execute('account-1', use)).state.vitals.health,
      ).toBe(100);
      island().state.inventory.bandage = 1;
      await expect(
        service.execute('account-1', {
          ...use,
          requestId: randomUUID(),
          expectedVersion: island().stateVersion,
        }),
      ).rejects.toMatchObject({ code: 'PREREQUISITE_REQUIRED' });
      expect(island().state.inventory.bandage).toBe(1);
      await expect(
        service.execute('account-1', {
          ...use,
          requestId: randomUUID(),
          expectedVersion: island().stateVersion,
          target: 'constructor',
        }),
      ).rejects.toMatchObject({ code: 'INVALID_TARGET' });
    });
  });

  it('rejects positions the player could not have reached in time', async () => {
    const { service, advance } = await createService();
    await service.execute('account-1', profileCommand());

    await expect(
      service.trackMove('account-1', { x: 0, z: -30 }),
    ).resolves.toMatchObject({ accepted: false, position: { x: 0, z: -58 } });

    advance(4_000);
    await expect(
      service.trackMove('account-1', { x: 0, z: -30 }),
    ).resolves.toMatchObject({ accepted: true });
    expect((await service.getSnapshot('account-1')).state.position).toEqual({
      x: 0,
      z: -30,
    });
  });
});

describe('GameService resource gathering', () => {
  it('requires the right tool, depletes nodes, and regrows on active time', async () => {
    const { service, island, advance } = await createService();
    let version = (await service.execute('account-1', profileCommand()))
      .stateVersion;
    const tree = [...RESOURCE_NODES]
      .filter((node) => node.kind === 'tree')
      .sort(
        (left, right) =>
          distance(left, LANDING_POSITIONS.north) -
          distance(right, LANDING_POSITIONS.north),
      )[0];
    advance((distance(tree, LANDING_POSITIONS.north) / 8) * 1000 + 500);
    let request = 0;
    const chop = () =>
      service.execute(
        'account-1',
        command({
          requestId: `00000000-0000-4000-8000-${String(++request).padStart(12, '0')}`,
          expectedVersion: version,
          action: GameAction.GATHER_RESOURCE,
          target: tree.id,
          x: tree.x,
          z: tree.z,
        }),
      );

    await expect(chop()).rejects.toMatchObject({
      code: 'TOOL_REQUIRED',
      params: { tool: 'stone_axe', resource: 'tree' },
    });
    island().state.equipment.hand = 'stone_axe';
    for (let swing = 0; swing < 3; swing += 1) {
      advance(1_500);
      version = (await chop()).stateVersion;
    }
    expect(island().state.inventory.wood).toBe(9);

    advance(1_500);
    await expect(chop()).rejects.toMatchObject({ code: 'NODE_DEPLETED' });
    island().state.clock.activeSeconds += 1_200;
    version = (await chop()).stateVersion;
    expect(island().state.inventory.wood).toBe(12);
    await expect(chop()).rejects.toMatchObject({
      code: 'GATHER_IN_PROGRESS',
    });
    expect(island().state.nodes[tree.id]).toEqual({ used: 1, respawnAt: null });
  });

  it('keeps quest supplies available when the backpack is full', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.quests.Q06.status = 'ACTIVE';
    island().state.flags.starterCacheOpened = true;
    island().state.inventory = { wood: 24 * 99 };
    const point = getInteractionPoint(
      island().state,
      'gather_node',
      'q06_branch_cache',
    )!;
    advance(30_000);
    const gather = command({
      requestId: '66666666-6666-4666-8666-666666666666',
      expectedVersion: 1,
      action: GameAction.GATHER_NODE,
      target: 'q06_branch_cache',
      x: point.x,
      z: point.z,
    });
    await expect(service.execute('account-1', gather)).rejects.toMatchObject({
      code: 'INVENTORY_FULL',
    });
    expect(island().state.flags['node:q06_branch_cache']).toBeUndefined();
    island().state.inventory.wood -= 99;
    const result = await service.execute('account-1', gather);
    expect(result.state.inventory.branch).toBe(1);
    expect(result.state.flags['node:q06_branch_cache']).toBe(true);
  });

  it('accepts an existing bandage to rescue Duy without opening the cache', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.quests.Q08.status = 'ACTIVE';
    island().state.flags.duyRouteChosen = true;
    island().state.inventory.bandage = 1;
    const point = getInteractionPoint(island().state, 'rescue_duy')!;
    advance(30_000);
    const result = await service.execute(
      'account-1',
      command({
        requestId: '77777777-7777-4777-8777-777777777777',
        expectedVersion: 1,
        action: GameAction.RESCUE_DUY,
        x: point.x,
        z: point.z,
      }),
    );
    expect(result.state.flags.duyRescued).toBe(true);
    expect(result.state.inventory.bandage).toBe(0);
  });
});

describe('active-time farming and villagers', () => {
  it('pauses crop growth while inactive and harvests only after 30 active minutes', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.islandLevel = 7;
    island().state.structures.push('garden_bed');
    island().state.farm = { planted: true, watered: true, growthSeconds: 0 };
    await service.heartbeat('account-1');
    advance(60_000);
    await service.heartbeat('account-1');
    expect(island().state.farm.growthSeconds).toBe(0);
    for (let tick = 0; tick < 180; tick += 1) {
      advance(10_000);
      await service.heartbeat('account-1');
    }
    expect(island().state.farm.growthSeconds).toBe(1_800);
    const point = getInteractionPoint(island().state, 'harvest_crop')!;
    advance(30_000);
    const harvested = await service.execute(
      'account-1',
      command({
        requestId: '88888888-8888-4888-8888-888888888888',
        expectedVersion: island().stateVersion,
        action: GameAction.HARVEST_CROP,
        x: point.x,
        z: point.z,
      }),
    );
    expect(harvested.state.inventory).toMatchObject({ raw_food: 3, seed: 1 });
    expect(harvested.state.farm.planted).toBe(false);
  });

  it('switches jobs after active time, caps batches, and retains them on a full bag', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.islandLevel = 10;
    island().state.flags.duyJoined = true;
    island().state.flags.gardenExpanded = true;
    island().state.structures.push(
      'storage',
      'expanded_garden',
      'command_post',
    );
    const assignPoint = getInteractionPoint(island().state, 'assign_villager')!;
    advance(30_000);
    const assign = (choice: string, id: string) =>
      service.execute(
        'account-1',
        command({
          requestId: id,
          expectedVersion: island().stateVersion,
          action: GameAction.ASSIGN_VILLAGER,
          choice,
          x: assignPoint.x,
          z: assignPoint.z,
        }),
      );
    await assign('farm', '99999999-9999-4999-8999-999999999999');
    await service.heartbeat('account-1');
    for (let tick = 0; tick < 241; tick += 1) {
      advance(10_000);
      await service.heartbeat('account-1');
    }
    expect(island().state.villager.stored.farm).toBe(3);
    await assign('gather', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    expect(island().state.villager.assignment).toBe('farm');
    advance(10_000);
    await service.heartbeat('account-1');
    expect(island().state.villager.assignment).toBe('gather');
    expect(island().state.villager.stored.farm).toBe(3);
    const point = getInteractionPoint(
      island().state,
      'collect_villager_output',
    )!;
    advance(30_000);
    island().state.inventory = { stone: 24 * 99 };
    const collect = () =>
      service.execute(
        'account-1',
        command({
          requestId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
          expectedVersion: island().stateVersion,
          action: GameAction.COLLECT_VILLAGER_OUTPUT,
          x: point.x,
          z: point.z,
        }),
      );
    await expect(collect()).rejects.toMatchObject({ code: 'INVENTORY_FULL' });
    expect(island().state.villager.stored.farm).toBe(3);
    island().state.inventory.stone -= 99;
    expect((await collect()).state.inventory.raw_food).toBe(9);
    expect(island().state.villager.stored.farm).toBe(0);
  });
});

describe('later-slice utilities', () => {
  it('unlocks Duy patrol at level 20 without producing farm or gathering output', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.islandLevel = 19;
    island().state.flags.duyJoined = true;
    island().state.flags.gardenExpanded = true;
    const point = getInteractionPoint(island().state, 'assign_villager')!;
    const assign = command({
      requestId: '66666666-6666-4666-8666-666666666645',
      expectedVersion: 1,
      action: GameAction.ASSIGN_VILLAGER,
      choice: 'patrol',
      x: point.x,
      z: point.z,
    });
    advance(30_000);
    await expect(service.execute('account-1', assign)).rejects.toMatchObject({
      code: 'LEVEL_LOCKED',
    });
    island().state.islandLevel = 20;
    await service.execute('account-1', assign);
    expect(island().state.villager.pending).toBe('patrol');
    await service.heartbeat('account-1');
    advance(10_000);
    await service.heartbeat('account-1');
    expect(island().state.villager.assignment).toBe('patrol');
    for (let tick = 0; tick < 60; tick += 1) {
      advance(10_000);
      await service.heartbeat('account-1');
    }
    expect(island().state.villager.stored).toEqual({ farm: 0, gather: 0 });
    expect(
      (await service.getSnapshot('account-1')).state.villager.assignment,
    ).toBe('patrol');
  });

  it('unlocks Q12 for a save completed before Q12 was added', async () => {
    const { service, island } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.islandLevel = 11;
    island().state.quests.Q11.status = 'COMPLETED';
    delete island().state.quests.Q12;
    expect(
      (await service.getSnapshot('account-1')).state.quests.Q12.status,
    ).toBe('ACTIVE');
  });

  it('retains the level 15 quest supplies if the backpack is full', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.quests.Q15.status = 'ACTIVE';
    island().state.flags.q15_supply = true;
    island().state.inventory = { wood: 24 * 99 };
    const point = getInteractionPoint(
      island().state,
      'advance_chapter',
      'q15_materials',
    )!;
    advance(30_000);
    const collect = command({
      requestId: '55555555-5555-4555-8555-555555555556',
      expectedVersion: 1,
      action: GameAction.ADVANCE_CHAPTER,
      target: 'q15_materials',
      x: point.x,
      z: point.z,
    });

    await expect(service.execute('account-1', collect)).rejects.toMatchObject({
      code: 'INVENTORY_FULL',
    });
    expect(island().state.flags.q15_materials).toBeUndefined();
    island().state.inventory.wood -= 2 * 99;
    expect(
      (await service.execute('account-1', collect)).state.inventory,
    ).toMatchObject({
      iron_ore: 7,
      scrap: 12,
    });
  });

  it('keeps Q20 smelting inputs when the output will not fit and allows retry', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.quests.Q20.status = 'ACTIVE';
    island().state.flags.q20_furnace_supplies = true;
    island().state.inventory = { wood: 22 * 99, iron_ore: 13, charcoal: 9 };
    const point = getInteractionPoint(
      island().state,
      'advance_chapter',
      'q20_smelt',
    )!;
    advance(30_000);
    const smelt = command({
      requestId: '55555555-5555-4555-8555-555555555557',
      expectedVersion: 1,
      action: GameAction.ADVANCE_CHAPTER,
      target: 'q20_smelt',
      x: point.x,
      z: point.z,
    });
    await expect(service.execute('account-1', smelt)).rejects.toMatchObject({
      code: 'INVENTORY_FULL',
    });
    expect(island().state.inventory).toMatchObject({
      iron_ore: 13,
      charcoal: 9,
    });
    expect(island().state.flags.q20_smelt).toBeUndefined();
    island().state.inventory.wood -= 99;
    const result = await service.execute('account-1', smelt);
    expect(result.state.inventory).toMatchObject({
      iron_ore: 1,
      charcoal: 1,
      iron_bar: 4,
    });
  });

  it.each(['an', 'battery'])(
    'keeps both rescue outcomes when choosing %s first',
    async (choice) => {
      const { service, island, advance } = await createService();
      await service.execute('account-1', profileCommand());
      island().state.quests.Q14.status = 'ACTIVE';
      Object.assign(island().state.flags, {
        q14_raft: true,
        q14_lifeline: true,
        q14_signal: true,
      });
      const point = getInteractionPoint(
        island().state,
        'advance_chapter',
        'q14_choice',
      )!;
      advance(30_000);
      let request = 0;
      const act = (target: string, selected?: string, at = point) => {
        advance(30_000);
        return service.execute(
          'account-1',
          command({
            requestId: `22222222-2222-4222-8222-${String(++request).padStart(12, '0')}`,
            expectedVersion: island().stateVersion,
            action: GameAction.ADVANCE_CHAPTER,
            target,
            choice: selected,
            x: at.x,
            z: at.z,
          }),
        );
      };
      await expect(act('q14_choice', 'invalid')).rejects.toMatchObject({
        code: 'INVALID_CHOICE',
      });
      await act('q14_choice', choice);
      await expect(act('q14_second')).rejects.toMatchObject({
        code: 'PREREQUISITE_REQUIRED',
      });
      await act('q14_first');
      expect(
        island().state.flags[
          choice === 'an' ? 'anRescued' : 'batteryRecovered'
        ],
      ).toBe(true);
      expect(
        island().state.flags[
          choice === 'an' ? 'batteryRecovered' : 'anRescued'
        ],
      ).toBeUndefined();
      expect(island().state.questItems.rescue_battery).toBe(
        choice === 'battery' ? 1 : undefined,
      );
      const safe = getInteractionPoint(
        island().state,
        'advance_chapter',
        choice === 'an' ? 'q14_evacuate_first' : 'q14_evacuate_second',
      )!;
      if (choice === 'an') {
        await expect(act('q14_second')).rejects.toMatchObject({
          code: 'PREREQUISITE_REQUIRED',
        });
        await expect(act('q14_evacuate_first')).rejects.toMatchObject({
          code: 'OUT_OF_RANGE',
        });
        await act('q14_evacuate_first', undefined, safe);
      }
      await act('q14_second');
      expect(island().state.flags).toMatchObject({
        anRescued: true,
        batteryRecovered: true,
      });
      expect(island().state.questItems.rescue_battery).toBe(1);
      const camp = getInteractionPoint(
        island().state,
        'advance_chapter',
        'q14_deliver',
      )!;
      if (choice === 'battery') {
        await expect(act('q14_deliver', undefined, camp)).rejects.toMatchObject(
          {
            code: 'PREREQUISITE_REQUIRED',
          },
        );
        await act('q14_evacuate_second', undefined, safe);
      }
      advance(30_000);
      const delivery = command({
        requestId: randomUUID(),
        expectedVersion: island().stateVersion,
        action: GameAction.ADVANCE_CHAPTER,
        target: 'q14_deliver',
        x: camp.x,
        z: camp.z,
      });
      delete island().state.questItems.rescue_battery;
      await expect(
        service.execute('account-1', delivery),
      ).rejects.toMatchObject({ code: 'PREREQUISITE_REQUIRED' });
      island().state.questItems.rescue_battery = 1;
      const delivered = await service.execute('account-1', delivery);
      expect(delivered.state.questItems.rescue_battery).toBeUndefined();
      expect(delivered.state.flags.q14_deliver).toBe(true);
      expect(delivered.state.quests.Q14.data.completedObjectiveIds).toEqual(
        expect.arrayContaining(['Q14-06', 'Q14-07']),
      );
    },
  );

  it('boards the raft, constrains movement to the lagoon and saves the trip', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.quests.Q14.status = 'ACTIVE';
    Object.assign(island().state.flags, { q14_raft: true, q14_lifeline: true });
    island().state.structures.push('coastal_raft');
    await expect(
      service.trackMove('account-1', { x: 44, z: 28 }),
    ).resolves.toMatchObject({ accepted: false, reason: 'RAFT_REQUIRED' });
    const landing = getInteractionPoint(
      island().state,
      'advance_chapter',
      'q14_board',
    )!;
    advance(30_000);
    const boarded = await service.execute(
      'account-1',
      command({
        requestId: randomUUID(),
        expectedVersion: 1,
        action: GameAction.ADVANCE_CHAPTER,
        target: 'q14_board',
        x: landing.x,
        z: landing.z,
      }),
    );
    expect(boarded.state.flags.q14OnRaft).toBe(true);
    advance(2_000);
    await expect(
      service.trackMove('account-1', { x: 45, z: 28 }),
    ).resolves.toMatchObject({ accepted: true });
    await expect(
      service.trackMove('account-1', { x: 60, z: 28 }),
    ).resolves.toMatchObject({ accepted: false, reason: 'RAFT_OUT_OF_RANGE' });
    await expect(
      service.execute(
        'account-1',
        command({
          requestId: randomUUID(),
          expectedVersion: boarded.stateVersion,
          action: GameAction.ADVANCE_CHAPTER,
          target: 'q14_signal',
          x: 60,
          z: 28,
        }),
      ),
    ).rejects.toMatchObject({ code: 'RAFT_OUT_OF_RANGE' });
    expect((await service.getSnapshot('account-1')).state.flags.q14OnRaft).toBe(
      true,
    );
    advance(2_000);
    const leave = command({
      requestId: randomUUID(),
      expectedVersion: boarded.stateVersion,
      action: GameAction.LEAVE_RAFT,
      x: landing.x,
      z: landing.z,
    });
    const ashore = await service.execute('account-1', leave);
    expect(ashore.state.flags.q14OnRaft).toBe(false);
    const resumed = await service.execute(
      'account-1',
      command({
        requestId: randomUUID(),
        expectedVersion: ashore.stateVersion,
        action: GameAction.BOARD_RAFT,
        x: landing.x,
        z: landing.z,
      }),
    );
    expect(resumed.state.flags.q14OnRaft).toBe(true);
  });

  it('allows the shore approach to the Q14 raft without allowing a walk across the lagoon', async () => {
    const { service, island, advance, positions } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.quests.Q14.status = 'ACTIVE';
    Object.assign(island().state.flags, { q14_raft: true, q14_lifeline: true });
    island().state.structures.push('coastal_raft');
    positions.reset('account-1', { x: 37.7, z: 23.6 });
    advance(2_000);
    await expect(
      service.trackMove('account-1', { x: 39.5, z: 24.7 }),
    ).resolves.toMatchObject({ accepted: true });
    const boarded = await service.execute(
      'account-1',
      command({
        requestId: randomUUID(),
        expectedVersion: 1,
        action: GameAction.ADVANCE_CHAPTER,
        target: 'q14_board',
        x: 39.5,
        z: 24.7,
      }),
    );
    expect(boarded.state.flags.q14OnRaft).toBe(true);
    island().state.flags.q14OnRaft = false;
    advance(2_000);
    await expect(
      service.trackMove('account-1', { x: 44, z: 28 }),
    ).resolves.toMatchObject({ accepted: false, reason: 'RAFT_REQUIRED' });
  });

  it('lets an old Q14 save leave the restricted lagoon but not walk farther in', async () => {
    const { service, island, advance, positions } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.quests.Q14.status = 'ACTIVE';
    positions.reset('account-1', { x: 45, z: 28 });
    advance(2_000);
    await expect(
      service.trackMove('account-1', { x: 46, z: 28 }),
    ).resolves.toMatchObject({ accepted: true });
    advance(2_000);
    await expect(
      service.trackMove('account-1', { x: 45, z: 28 }),
    ).resolves.toMatchObject({ accepted: false, reason: 'RAFT_REQUIRED' });
    advance(5_000);
    await expect(
      service.trackMove('account-1', { x: 54, z: 28 }),
    ).resolves.toMatchObject({ accepted: true });
  });

  it('requires the raft to visit the Q22 reef and return the navigation unit', async () => {
    const { service, island, advance, positions } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.islandLevel = 21;
    island().islandLevel = 21;
    island().state.quests.Q14.status = 'COMPLETED';
    island().state.quests.Q22.status = 'ACTIVE';
    island().state.flags.q22_prepare = true;
    positions.reset('account-1', { x: 48, z: 31 });
    await expect(
      service.execute(
        'account-1',
        command({
          requestId: randomUUID(),
          expectedVersion: 1,
          action: GameAction.ADVANCE_CHAPTER,
          target: 'q22_route',
          x: 48,
          z: 31,
        }),
      ),
    ).rejects.toMatchObject({ response: { code: 'PREREQUISITE_REQUIRED' } });
    expect(island().state.structures).toContain('coastal_raft');
    positions.reset('account-1', { x: 40, z: 25 });
    await service.execute(
      'account-1',
      command({
        requestId: randomUUID(),
        expectedVersion: 1,
        action: GameAction.BOARD_RAFT,
        x: 40,
        z: 25,
      }),
    );
    advance(3_000);
    await expect(
      service.trackMove('account-1', { x: 48, z: 31 }),
    ).resolves.toMatchObject({ accepted: true });
    for (const [index, target] of [
      'q22_route',
      'q22_dive',
      'q22_navigate',
      'q22_preserve',
    ].entries()) {
      await service.execute(
        'account-1',
        command({
          requestId: randomUUID(),
          expectedVersion: 2 + index,
          action: GameAction.ADVANCE_CHAPTER,
          target,
          x: 48,
          z: 31,
        }),
      );
    }
    expect(island().state.questItems.navigation_unit).toBe(1);
    advance(3_000);
    await expect(
      service.trackMove('account-1', { x: 40, z: 25 }),
    ).resolves.toMatchObject({ accepted: true });
    await service.execute(
      'account-1',
      command({
        requestId: randomUUID(),
        expectedVersion: 6,
        action: GameAction.LEAVE_RAFT,
        x: 40,
        z: 25,
      }),
    );
    advance(15_000);
    await service.execute(
      'account-1',
      command({
        requestId: randomUUID(),
        expectedVersion: 7,
        action: GameAction.ADVANCE_CHAPTER,
        target: 'q22_deliver',
        x: 12,
        z: -5,
      }),
    );
    expect(island().state.flags.q22_deliver).toBe(true);
  });

  it('lets a Q22 diver surface and retry when the air limit expires', async () => {
    const { service, island, positions } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.islandLevel = 21;
    island().state.quests.Q22.status = 'ACTIVE';
    Object.assign(island().state.flags, {
      q22TransportInitialized: true,
      q22_prepare: true,
      q22_route: true,
      q14_board: true,
      q14OnRaft: true,
    });
    island().state.structures.push('coastal_raft');
    positions.reset('account-1', { x: 48, z: 31 });
    const dive = (version: number) =>
      command({
        requestId: randomUUID(),
        expectedVersion: version,
        action: GameAction.ADVANCE_CHAPTER,
        target: 'q22_dive',
        x: 48,
        z: 31,
      });
    await service.execute('account-1', dive(1));
    await expect(
      service.trackMove('account-1', { x: 48.5, z: 31 }),
    ).resolves.toMatchObject({
      accepted: false,
      reason: 'PATH_BLOCKED',
    });
    island().state.clock.activeSeconds += 30;
    await expect(
      service.execute(
        'account-1',
        command({
          requestId: randomUUID(),
          expectedVersion: 2,
          action: GameAction.ADVANCE_CHAPTER,
          target: 'q22_navigate',
          x: 48,
          z: 31,
        }),
      ),
    ).rejects.toMatchObject({ response: { code: 'PREREQUISITE_REQUIRED' } });
    await service.execute('account-1', dive(2));
    const recovered = await service.execute(
      'account-1',
      command({
        requestId: randomUUID(),
        expectedVersion: 3,
        action: GameAction.ADVANCE_CHAPTER,
        target: 'q22_navigate',
        x: 48,
        z: 31,
      }),
    );
    expect(recovered.state.questItems.navigation_unit).toBe(1);
  });

  it('tows a Q22 raft to shore without losing reef progress', async () => {
    const { service, island, positions } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.islandLevel = 21;
    island().state.quests.Q22.status = 'ACTIVE';
    Object.assign(island().state.flags, {
      q22TransportInitialized: true,
      q22_prepare: true,
      q22_route: true,
      q22_dive: true,
      q22DiveStartedAt: 0,
      q14_board: true,
      q14OnRaft: true,
    });
    island().state.structures.push('coastal_raft');
    positions.reset('account-1', { x: 48, z: 31 });
    const result = await service.execute(
      'account-1',
      command({
        requestId: randomUUID(),
        expectedVersion: 1,
        action: GameAction.TOW_RAFT,
        x: 48,
        z: 31,
      }),
    );
    expect(result.state.position).toEqual({ x: 40, z: 25 });
    expect(positions.current('account-1')).toEqual({ x: 40, z: 25 });
    expect(result.state.flags).toMatchObject({
      q22_route: true,
      q22_dive: true,
      q14OnRaft: false,
    });
    expect(result.state.flags.q22DiveStartedAt).toBeUndefined();
    await expect(
      service.execute(
        'account-1',
        command({
          requestId: randomUUID(),
          expectedVersion: 2,
          action: GameAction.TOW_RAFT,
        }),
      ),
    ).rejects.toMatchObject({ response: { code: 'PREREQUISITE_REQUIRED' } });
  });

  it('preserves an old Q22 save that already reached the reef on foot', async () => {
    const { service, island, positions } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.islandLevel = 21;
    island().state.quests.Q22.status = 'ACTIVE';
    Object.assign(island().state.flags, { q22_prepare: true, q22_route: true });
    positions.reset('account-1', { x: 48, z: 31 });
    const result = await service.execute(
      'account-1',
      command({
        requestId: randomUUID(),
        expectedVersion: 1,
        action: GameAction.ADVANCE_CHAPTER,
        target: 'q22_navigate',
        x: 48,
        z: 31,
      }),
    );
    expect(result.state.flags.q22LegacyRaft).toBe(true);
    expect(result.state.questItems.navigation_unit).toBe(1);
  });

  it('restores a recovered battery for old saves only until delivery', () => {
    const pending = createInitialIslandState();
    pending.flags.batteryRecovered = true;
    normalizeIslandState(pending);
    expect(pending.questItems.rescue_battery).toBe(1);
    delete pending.questItems.rescue_battery;
    normalizeIslandState(pending);
    expect(pending.questItems.rescue_battery).toBeUndefined();

    const completed = createInitialIslandState();
    completed.flags.batteryRecovered = true;
    completed.flags.q14_deliver = true;
    normalizeIslandState(completed);
    expect(completed.questItems.rescue_battery).toBeUndefined();
  });

  it('preserves old rescue progress without skipping new evacuation steps', () => {
    const old = createInitialIslandState();
    Object.assign(old.flags, {
      q14_choice: true,
      an_rescue_priority: 'an',
      q14_first: true,
    });
    normalizeIslandState(old);
    expect(old.flags.q14_evacuate_first).toBe(true);

    const beforeRescue = createInitialIslandState();
    Object.assign(beforeRescue.flags, {
      q14_choice: true,
      an_rescue_priority: 'battery',
      q14_first: true,
    });
    normalizeIslandState(beforeRescue);
    expect(beforeRescue.flags.q14_evacuate_second).toBeUndefined();
  });

  it.each(['disconnect', 'low_load'])(
    'accepts the safe generator choice %s',
    async (choice) => {
      const { service, island, advance } = await createService();
      await service.execute('account-1', profileCommand());
      island().state.quests.Q15.status = 'ACTIVE';
      for (const id of [
        'q15_supply',
        'q15_materials',
        'q15_fund',
        'q15_repair_kit',
        'q15_workshop',
        'q15_observer',
        'q15_start',
      ]) {
        island().state.flags[id] = true;
      }
      const point = getInteractionPoint(
        island().state,
        'advance_chapter',
        'q15_weather',
      )!;
      advance(30_000);
      const result = await service.execute(
        'account-1',
        command({
          requestId: '33333333-3333-4333-8333-333333333334',
          expectedVersion: 1,
          action: GameAction.ADVANCE_CHAPTER,
          target: 'q15_weather',
          choice,
          x: point.x,
          z: point.z,
        }),
      );
      expect(result.state.flags.generatorWeatherChoice).toBe(choice);
    },
  );

  it('unlocks Q11 for old level 10 saves and requires a pickaxe at the cliff', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.islandLevel = 10;
    island().state.quests.Q10.status = 'COMPLETED';
    delete island().state.quests.Q11;
    expect(
      (await service.getSnapshot('account-1')).state.quests.Q11.status,
    ).toBe('ACTIVE');
    const point = getInteractionPoint(island().state, 'clear_cliff_rock')!;
    advance(30_000);
    const clear = command({
      requestId: '66666666-6666-4666-8666-666666666667',
      expectedVersion: 1,
      action: GameAction.CLEAR_CLIFF_ROCK,
      x: point.x,
      z: point.z,
    });

    await expect(service.execute('account-1', clear)).rejects.toMatchObject({
      code: 'TOOL_REQUIRED',
    });
    expect(island().state.flags.cliffRockCleared).toBeUndefined();
    island().state.equipment.hand = 'stone_pickaxe';
    expect(
      (await service.execute('account-1', clear)).state.flags.cliffRockCleared,
    ).toBe(true);
  });

  it('restores legacy Q17 wood to a usable waystation once', async () => {
    const { service, island } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.flags.q17_store = true;
    island().state.flags.waystationWood = 3;
    delete (island().state as Partial<IslandState>).waystationStorage;
    const first = await service.getSnapshot('account-1');
    expect(first.state.waystationStorage).toEqual({ wood: 3 });
    island().state.waystationStorage.wood = 0;
    expect(
      (await service.getSnapshot('account-1')).state.waystationStorage.wood,
    ).toBe(0);
  });

  it('requires mine supports before recovering the power core', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.islandLevel = 23;
    island().state.quests.Q23.status = 'ACTIVE';
    for (const step of CHAPTER_QUESTS[23]) {
      if (
        step.id === 'q23_support_a' ||
        step.id === 'q23_support_b' ||
        step.id === 'q23_recover'
      )
        break;
      island().state.flags[step.id] = true;
    }
    const point = getInteractionPoint(
      island().state,
      'advance_chapter',
      'q23_recover',
    )!;
    advance(30_000);
    await expect(
      service.execute(
        'account-1',
        command({
          requestId: '66666666-6666-4666-8666-666666666660',
          expectedVersion: 1,
          action: GameAction.ADVANCE_CHAPTER,
          target: 'q23_recover',
          choice: 'carry',
          x: point.x,
          z: point.z,
        }),
      ),
    ).rejects.toMatchObject({ code: 'PREREQUISITE_REQUIRED' });
  });

  it('blocks crossing opened mine walls but lets an overlapping old save escape', async () => {
    const { service, island, positions, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.islandLevel = 23;
    island().state.quests.Q23.status = 'ACTIVE';
    for (const step of CHAPTER_QUESTS[23]) {
      if (step.id === 'q23_recover') break;
      island().state.flags[step.id] = true;
    }
    positions.reset('account-1', { x: -40, z: -37.5 });
    advance(1_000);
    expect(
      await service.trackMove('account-1', { x: -40, z: -34.5 }),
    ).toMatchObject({ accepted: false, reason: 'PATH_BLOCKED' });
    await expect(
      service.execute(
        'account-1',
        command({
          requestId: randomUUID(),
          expectedVersion: island().stateVersion,
          action: GameAction.ADVANCE_CHAPTER,
          target: 'q23_recover',
          choice: 'carry',
          x: -40,
          z: -34.5,
        }),
      ),
    ).rejects.toMatchObject({ code: 'PATH_BLOCKED' });
    positions.reset('account-1', { x: -40, z: -36 });
    advance(1_000);
    expect(
      await service.trackMove('account-1', { x: -40, z: -34.5 }),
    ).toMatchObject({ accepted: true });
  });

  it('saves the core cart during movement and supports switching transport', async () => {
    const { service, island, positions, advance } = await createService();
    await service.execute('account-1', profileCommand());
    const state = island().state;
    state.islandLevel = 22;
    state.quests.Q23.status = 'ACTIVE';
    state.questItems.power_core = 1;
    Object.assign(state.flags, {
      q23_recover: true,
      q23CoreInitialized: true,
      coreTransport: 'cart',
      q23CartX: 0,
      q23CartZ: 0,
    });
    for (const node of RESOURCE_NODES)
      state.nodes[node.id] = { used: 1, respawnAt: 9999 };
    positions.reset('account-1', { x: 0, z: 0 });
    advance(2_000);
    const moved = await service.trackMove('account-1', { x: 2.5, z: 0 });
    expect(moved).toMatchObject({ accepted: true, coreCart: { x: 0.7, z: 0 } });
    const saved = await service.getSnapshot('account-1');
    expect(saved.state.flags.q23CartX).toBeCloseTo(0.7);
    expect(saved.state.position).toEqual({ x: 2.5, z: 0 });
    const carried = await service.execute(
      'account-1',
      command({
        requestId: randomUUID(),
        expectedVersion: 1,
        action: GameAction.SET_CORE_TRANSPORT,
        choice: 'carry',
        x: 2.5,
        z: 0,
      }),
    );
    expect(carried.state.flags.coreTransport).toBe('carry');
    expect(carried.state.questItems.power_core).toBe(1);
    const cart = await service.execute(
      'account-1',
      command({
        requestId: randomUUID(),
        expectedVersion: carried.stateVersion,
        action: GameAction.SET_CORE_TRANSPORT,
        choice: 'cart',
        x: 2.5,
        z: 0,
      }),
    );
    expect(cart.state.flags).toMatchObject({
      coreTransport: 'cart',
      q23CartX: 2.5,
      q23CartZ: 0,
    });
  });

  it('blocks pulling the core cart through a tree on realtime and commands', async () => {
    const { service, island, positions, advance } = await createService();
    await service.execute('account-1', profileCommand());
    const state = island().state;
    const tree = RESOURCE_NODES.find(
      (node) =>
        node.kind === 'tree' && Math.abs(node.x) < 30 && Math.abs(node.z) < 30,
    )!;
    const start = { x: tree.x - 2, z: tree.z };
    state.islandLevel = 22;
    state.quests.Q23.status = 'ACTIVE';
    state.questItems.power_core = 1;
    Object.assign(state.flags, {
      q23_recover: true,
      q23CoreInitialized: true,
      coreTransport: 'cart',
      q23CartX: start.x,
      q23CartZ: start.z,
    });
    for (const node of RESOURCE_NODES) {
      if (node.id !== tree.id)
        state.nodes[node.id] = { used: 1, respawnAt: 9999 };
    }
    positions.reset('account-1', start);
    advance(2_000);
    expect(
      await service.trackMove('account-1', { x: start.x + 3, z: start.z }),
    ).toMatchObject({
      accepted: true,
    });
    advance(1_000);
    const blocked = { x: start.x + 4, z: start.z };
    expect(await service.trackMove('account-1', blocked)).toMatchObject({
      accepted: false,
      reason: 'PATH_BLOCKED',
    });
    await expect(
      service.execute(
        'account-1',
        command({
          requestId: randomUUID(),
          expectedVersion: 1,
          action: GameAction.MARK_MAP,
          ...blocked,
        }),
      ),
    ).rejects.toMatchObject({ code: 'PATH_BLOCKED' });
    const carry = await service.execute(
      'account-1',
      command({
        requestId: randomUUID(),
        expectedVersion: 1,
        action: GameAction.SET_CORE_TRANSPORT,
        choice: 'carry',
        x: start.x + 3,
        z: start.z,
      }),
    );
    expect(carry.state.flags.coreTransport).toBe('carry');
  });

  it('initializes cart position from the player for a legacy Q23 save', async () => {
    const { service, island, positions, advance } = await createService();
    await service.execute('account-1', profileCommand());
    const state = island().state;
    state.quests.Q23.status = 'ACTIVE';
    state.questItems.power_core = 1;
    Object.assign(state.flags, {
      q23_recover: true,
      q23CoreInitialized: true,
      coreTransport: 'cart',
    });
    for (const node of RESOURCE_NODES)
      state.nodes[node.id] = { used: 1, respawnAt: 9999 };
    positions.reset('account-1', { x: 0, z: 0 });
    advance(2_000);
    const move = await service.trackMove('account-1', { x: 2.5, z: 0 });
    expect(move).toMatchObject({
      accepted: true,
      coreCart: { x: 0.7, z: 0 },
      coreCartRevision: 1,
    });
    expect((await service.getSnapshot('account-1')).state.flags).toMatchObject({
      q23CartX: 0.7,
      q23CartZ: 0,
      q23CartRevision: 1,
    });
  });

  it('does not deliver a core cart left far from the player', async () => {
    const { service, island, positions } = await createService();
    await service.execute('account-1', profileCommand());
    const state = island().state;
    state.islandLevel = 22;
    state.quests.Q23.status = 'ACTIVE';
    state.questItems.power_core = 1;
    Object.assign(state.flags, {
      q23_entrance: true,
      q23_survey: true,
      q23_support_a: true,
      q23_support_b: true,
      q23_recover: true,
      q23CoreInitialized: true,
      coreTransport: 'cart',
      q23CartX: -40,
      q23CartZ: -32,
    });
    positions.reset('account-1', { x: 12, z: -5 });
    await expect(
      service.execute(
        'account-1',
        command({
          requestId: randomUUID(),
          expectedVersion: 1,
          action: GameAction.ADVANCE_CHAPTER,
          target: 'q23_deliver',
          x: 12,
          z: -5,
        }),
      ),
    ).rejects.toMatchObject({ code: 'PATH_BLOCKED' });
    expect(island().state.flags.q23_deliver).not.toBe(true);
    expect(island().state.questItems.power_core).toBe(1);
  });

  it('recovers the protected core in carry mode after the cart owner respawns', async () => {
    const { service, island, positions, advance } = await createService();
    await service.execute('account-1', profileCommand());
    const state = island().state;
    state.quests.Q23.status = 'ACTIVE';
    state.questItems.power_core = 1;
    state.incapacitation.recoverAt = 1;
    Object.assign(state.flags, {
      q23_recover: true,
      q23CoreInitialized: true,
      coreTransport: 'cart',
      q23CartX: -40,
      q23CartZ: -32,
    });
    await service.heartbeat('account-1');
    advance(1_000);
    const recovered = await service.heartbeat('account-1');
    expect(recovered.state.flags.coreTransport).toBe('carry');
    expect(recovered.state.questItems.power_core).toBe(1);
    expect(recovered.state.position).not.toEqual({ x: -40, z: -32 });
    const position = positions.current('account-1')!;
    advance(1_000);
    expect(
      await service.trackMove('account-1', {
        x: position.x + 1,
        z: position.z,
      }),
    ).toMatchObject({ accepted: true });
  });

  it('locks a completed choice and rejects a conflicting value', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.islandLevel = 24;
    island().state.quests.Q24.status = 'ACTIVE';
    for (const step of CHAPTER_QUESTS[24]) {
      if (step.id === 'q24_choice') break;
      island().state.flags[step.id] = true;
    }
    Object.assign(island().state.flags, {
      ecosystem_method: 'limited',
    });
    const point = getInteractionPoint(
      island().state,
      'advance_chapter',
      'q24_choice',
    )!;
    advance(30_000);
    await expect(
      service.execute(
        'account-1',
        command({
          requestId: '66666666-6666-4666-8666-666666666661',
          expectedVersion: 1,
          action: GameAction.ADVANCE_CHAPTER,
          target: 'q24_choice',
          choice: 'propagate',
          x: point.x,
          z: point.z,
        }),
      ),
    ).rejects.toMatchObject({ code: 'POLICY_LOCKED' });
  });

  it('requires the shipyard before building patrol or cargo boats', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.islandLevel = 30;
    island().state.quests.Q30.status = 'ACTIVE';
    island().state.flags.level30TurnedIn = true;
    for (const step of CHAPTER_QUESTS[30]) {
      if (step.id === 'q30_supply' || step.id === 'q30_patrol') break;
      island().state.flags[step.id] = true;
    }
    const point = getInteractionPoint(
      island().state,
      'advance_chapter',
      'q30_patrol',
    )!;
    advance(30_000);
    await expect(
      service.execute(
        'account-1',
        command({
          requestId: '66666666-6666-4666-8666-666666666662',
          expectedVersion: 1,
          action: GameAction.ADVANCE_CHAPTER,
          target: 'q30_patrol',
          x: point.x,
          z: point.z,
        }),
      ),
    ).rejects.toMatchObject({ code: 'PREREQUISITE_REQUIRED' });
  });

  it('blocks after-level-up shipyard work before Level 30', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.islandLevel = 29;
    island().state.quests.Q30.status = 'ACTIVE';
    for (const step of CHAPTER_QUESTS[30]) {
      if (step.id === 'q30_shipyard') break;
      island().state.flags[step.id] = true;
    }
    const point = getInteractionPoint(
      island().state,
      'advance_chapter',
      'q30_shipyard',
    )!;
    advance(30_000);
    await expect(
      service.execute(
        'account-1',
        command({
          requestId: '66666666-6666-4666-8666-666666666663',
          expectedVersion: 1,
          action: GameAction.ADVANCE_CHAPTER,
          target: 'q30_shipyard',
          x: point.x,
          z: point.z,
        }),
      ),
    ).rejects.toMatchObject({ code: 'PREREQUISITE_REQUIRED' });
  });

  it.each([
    [23, 'q23_recover', 'carry', 'coreTransport'],
    [23, 'q23_recover', 'cart', 'coreTransport'],
    [24, 'q24_choice', 'limited', 'ecosystem_method'],
    [24, 'q24_choice', 'propagate', 'ecosystem_method'],
    [29, 'q29_policy', 'RESCUE', 'tower_policy'],
    [29, 'q29_policy', 'PRESERVE', 'tower_policy'],
    [29, 'q29_policy', 'BALANCED', 'tower_policy'],
  ] as const)(
    'records Q%i choice %s / %s',
    async (level, target, choice, flag) => {
      const { service, island, positions, advance } = await createService();
      await service.execute('account-1', profileCommand());
      island().state.quests[`Q${level}`].status = 'ACTIVE';
      const steps = CHAPTER_QUESTS[level];
      for (const step of steps.slice(
        0,
        steps.findIndex((entry) => entry.id === target),
      )) {
        island().state.flags[step.id] = true;
      }
      if (level === 23) {
        island().state.flags.q23_support_a = true;
        island().state.flags.q23_support_b = true;
      }
      const point = getInteractionPoint(
        island().state,
        'advance_chapter',
        target,
      )!;
      if (level === 23) positions.reset('account-1', point);
      advance(30_000);
      const result = await service.execute(
        'account-1',
        command({
          requestId: '66666666-6666-4666-8666-666666666668',
          expectedVersion: 1,
          action: GameAction.ADVANCE_CHAPTER,
          target,
          choice,
          x: point.x,
          z: point.z,
        }),
      );
      expect(result.state.flags[flag]).toBe(choice);
    },
  );

  it.each([
    ['RESCUE', 'q29_rescue', 'q29_preserve'],
    ['PRESERVE', 'q29_preserve', 'q29_rescue'],
  ] as const)(
    'enforces only the %s policy preparation',
    async (policy, required, skipped) => {
      const { service, island, advance } = await createService();
      await service.execute('account-1', profileCommand());
      island().state.quests.Q29.status = 'ACTIVE';
      island().state.flags.tower_policy = policy;
      island().state.flags.q29_policy_choice = policy;
      for (const step of CHAPTER_QUESTS[29].slice(0, -2)) {
        island().state.flags[step.id] = true;
      }
      const point = getInteractionPoint(
        island().state,
        'advance_chapter',
        required,
      )!;
      advance(30_000);
      const act = (target: string, version: number) =>
        service.execute(
          'account-1',
          command({
            requestId:
              target === required
                ? '66666666-6666-4666-8666-666666666673'
                : '66666666-6666-4666-8666-666666666674',
            expectedVersion: version,
            action: GameAction.ADVANCE_CHAPTER,
            target,
            x: point.x,
            z: point.z,
          }),
        );
      await expect(act(skipped, 1)).rejects.toMatchObject({
        code: 'INVALID_TARGET',
      });
      const result = await act(required, 1);
      expect(result.state.flags[required]).toBe(true);
      expect(result.state.flags[skipped]).toBeUndefined();
    },
  );

  it('counts only active time toward the two-minute storm drill', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.quests.Q28.status = 'ACTIVE';
    Object.assign(island().state.flags, {
      q28_plan: true,
      q28_assign: true,
      q28_supplies: true,
    });
    const point = getInteractionPoint(
      island().state,
      'advance_chapter',
      'q28_drill',
    )!;
    advance(30_000);
    await service.execute(
      'account-1',
      command({
        requestId: '66666666-6666-4666-8666-666666666676',
        expectedVersion: 1,
        action: GameAction.ADVANCE_CHAPTER,
        target: 'q28_drill',
        x: point.x,
        z: point.z,
      }),
    );
    await service.heartbeat('account-1');
    for (let i = 0; i < 5; i += 1) {
      advance(20_000);
      await service.heartbeat('account-1');
    }
    advance(19_000);
    await service.heartbeat('account-1');
    advance(300_000);
    await service.heartbeat('account-1');
    const repairPoint = getInteractionPoint(
      island().state,
      'advance_chapter',
      'q28_repair',
      'garden',
    )!;
    const repair = command({
      requestId: '66666666-6666-4666-8666-666666666677',
      expectedVersion: island().stateVersion,
      action: GameAction.ADVANCE_CHAPTER,
      target: 'q28_repair',
      choice: 'garden',
      x: repairPoint.x,
      z: repairPoint.z,
    });
    await expect(service.execute('account-1', repair)).rejects.toMatchObject({
      code: 'STORM_NOT_READY',
      params: { seconds: 1 },
    });
    expect(island().state.questItems.drill_repair_kit).toBe(1);
    advance(1_000);
    await service.heartbeat('account-1');
    advance(30_000);
    await expect(
      service.execute('account-1', { ...repair, x: point.x, z: point.z }),
    ).rejects.toMatchObject({ code: 'OUT_OF_RANGE' });
    expect(island().state.questItems.drill_repair_kit).toBe(1);
    advance(30_000);
    const repaired = await service.execute('account-1', repair);
    expect(repaired.state.flags).toMatchObject({
      q28_repair: true,
      q28DrillRepairTarget: 'garden',
    });
    expect(repaired.state.questItems.drill_repair_kit).toBeUndefined();
  });

  it('does not allow harbor construction before the Level 30 upgrade', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.islandLevel = 29;
    island().state.quests.Q30.status = 'ACTIVE';
    const point = getInteractionPoint(
      island().state,
      'advance_chapter',
      'q30_van',
    )!;
    advance(30_000);
    await expect(
      service.execute(
        'account-1',
        command({
          requestId: '66666666-6666-4666-8666-666666666675',
          expectedVersion: 1,
          action: GameAction.ADVANCE_CHAPTER,
          target: 'q30_van',
          x: point.x,
          z: point.z,
        }),
      ),
    ).rejects.toMatchObject({ code: 'PREREQUISITE_REQUIRED' });
    expect(island().state.flags.q30_van).toBeUndefined();
  });

  it('keeps Q30 active after the Level 30 upgrade until the voyage is complete', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.islandLevel = 29;
    island().state.quests.Q30.status = 'ACTIVE';
    for (const step of CHAPTER_QUESTS[30].filter(
      (entry) => !entry.afterLevelUp,
    )) {
      island().state.flags[step.id] = true;
    }
    island().state.flags.q29_policy_choice = 'BALANCED';
    island().state.flags.level29TurnedIn = true;
    const point = getInteractionPoint(island().state, 'turn_in_level', '30')!;
    advance(30_000);
    const result = await service.execute(
      'account-1',
      command({
        requestId: '66666666-6666-4666-8666-666666666670',
        expectedVersion: 1,
        action: GameAction.TURN_IN_LEVEL,
        target: '30',
        x: point.x,
        z: point.z,
      }),
    );
    expect(result.state.islandLevel).toBe(30);
    expect(result.state.quests.Q30.status).toBe('ACTIVE');
    expect(result.state.flags.campaignCompleted).toBeUndefined();
  });

  it('does not allow Level 30 without acknowledging the warning', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.islandLevel = 29;
    island().state.quests.Q30.status = 'ACTIVE';
    for (const step of CHAPTER_QUESTS[30].slice(1)) {
      island().state.flags[step.id] = true;
    }
    const point = getInteractionPoint(island().state, 'turn_in_level', '30')!;
    advance(30_000);
    await expect(
      service.execute(
        'account-1',
        command({
          requestId: '66666666-6666-4666-8666-666666666669',
          expectedVersion: 1,
          action: GameAction.TURN_IN_LEVEL,
          target: '30',
          x: point.x,
          z: point.z,
        }),
      ),
    ).rejects.toMatchObject({ code: 'PREREQUISITE_REQUIRED' });
    expect(island().state.islandLevel).toBe(29);
  });

  it('rejects invalid sailing directions and pirates without moving or consuming cargo', async () => {
    const { service, island } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.islandLevel = 30;
    island().state.quests.Q30.status = 'ACTIVE';
    island().state.flags.level30TurnedIn = true;
    island().state.flags.q30_depart = true;
    island().state.voyage = { phase: 'outbound', x: 2, y: 2 };
    island().state.inventory = { wood: 3 };
    const move = command({
      requestId: '66666666-6666-4666-8666-666666666679',
      expectedVersion: 1,
      action: GameAction.SAIL_STEP,
      choice: 'east',
    });
    await expect(service.execute('account-1', move)).rejects.toMatchObject({
      code: 'VOYAGE_BLOCKED',
      params: { hazard: 'pirate' },
    });
    await expect(
      service.execute('account-1', { ...move, choice: 'jump' }),
    ).rejects.toMatchObject({ code: 'INVALID_CHOICE' });
    await expect(
      service.execute('account-1', { ...move, action: GameAction.SAIL_DOCK }),
    ).rejects.toMatchObject({ code: 'OUT_OF_RANGE' });
    expect(island().state.voyage).toEqual({ phase: 'outbound', x: 2, y: 2 });
    expect(island().state.inventory).toEqual({ wood: 3 });
    expect(island().stateVersion).toBe(1);
  });

  it('prevents island movement and actions at sea without trusting boat coordinates', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.islandLevel = 30;
    island().state.quests.Q30.status = 'ACTIVE';
    island().state.flags.level30TurnedIn = true;
    island().state.flags.q30_depart = true;
    island().state.voyage = { phase: 'outbound', x: 0, y: 2 };
    const original = (await service.getSnapshot('account-1')).state.position;
    advance(30_000);
    await expect(
      service.trackMove('account-1', { x: 0, z: -30 }),
    ).resolves.toMatchObject({
      accepted: false,
      reason: 'VOYAGE_AT_SEA',
      position: original,
    });
    await expect(
      service.execute(
        'account-1',
        command({
          requestId: randomUUID(),
          expectedVersion: 1,
          action: GameAction.OPEN_CACHE,
          x: 0,
          z: -30,
        }),
      ),
    ).rejects.toMatchObject({ code: 'VOYAGE_AT_SEA' });
    const result = await service.execute(
      'account-1',
      command({
        requestId: randomUUID(),
        expectedVersion: 1,
        action: GameAction.SAIL_MOVE,
        choice: 'north',
        x: 0,
        z: -30,
      }),
    );
    expect(result.state.position).toEqual(original);
    expect((await service.getSnapshot('account-1')).state.position).toEqual(
      original,
    );
    expect(result.state.voyage.y).toBe(1.75);
  });

  it('maps every navigable sea position outside the island', () => {
    for (let x = 0; x <= VOYAGE_WIDTH - 1; x += 0.25) {
      for (let y = 0; y <= VOYAGE_HEIGHT - 1; y += 0.25) {
        const point = voyageWorldPosition({ x, y });
        expect(isInsideIsland(point.x, point.z, 1)).toBe(false);
      }
    }
  });

  it('sails the continuous route out and back while preserving cargo', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.islandLevel = 30;
    island().state.quests.Q30.status = 'ACTIVE';
    island().state.flags.level30TurnedIn = true;
    island().state.flags.q30_depart = true;
    island().state.voyage = { phase: 'outbound', x: 0, y: 2 };
    island().state.inventory = { wood: 3 };
    let version = 1;
    async function sail(choice: string, count: number) {
      for (let index = 0; index < count; index += 1) {
        advance(250);
        const result = await service.execute(
          'account-1',
          command({
            requestId: randomUUID(),
            expectedVersion: version,
            action: GameAction.SAIL_MOVE,
            choice,
          }),
        );
        version = result.stateVersion;
      }
    }
    await sail('north', 8);
    await sail('east', 24);
    await sail('south', 8);
    expect(island().state.voyage.phase).toBe('returning');
    await sail('north', 8);
    await sail('west', 24);
    await sail('south', 7);
    expect(island().state.voyage.phase).toBe('completed');
    expect(island().state.flags.q30_voyage).toBe(true);
    expect(island().state.inventory).toEqual({ wood: 3 });
  });

  it('accelerates, turns and brakes the physical boat without moving offline', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    const state = island().state;
    state.islandLevel = 30;
    state.quests.Q30.status = 'ACTIVE';
    Object.assign(state.flags, { level30TurnedIn: true, q30_depart: true });
    state.voyage = { phase: 'outbound', x: 1, y: 1.8 };
    let version = 1;
    const steer = async (choice: string, elapsed = 250) => {
      advance(elapsed);
      const result = await service.execute(
        'account-1',
        command({
          requestId: randomUUID(),
          expectedVersion: version,
          action: GameAction.SAIL_PHYSICS,
          choice,
        }),
      );
      version = result.stateVersion;
      return result.state;
    };
    const first = await steer('1,0,0,0');
    const second = await steer('1,0,0,0');
    expect(second.flags.q30Speed).toBeGreaterThan(
      first.flags.q30Speed as number,
    );
    expect(second.voyage.x - first.voyage.x).toBeGreaterThan(
      first.voyage.x - 1,
    );
    const turned = await steer('1,1,1,0');
    expect(turned.flags.q30Heading).toBeGreaterThan(0);
    expect(turned.voyage.y).toBeGreaterThan(second.voyage.y);
    const braked = await steer('0,0,0,1');
    expect(braked.flags.q30Speed).toBeLessThan(turned.flags.q30Speed as number);
    const resumed = await steer('0,0,0,0', 2_000);
    expect(resumed.flags.q30Speed).toBe(0);
    expect(resumed.voyage).toEqual(braked.voyage);
  });

  it('stops at physical voyage hazards and rejects invalid or excessively fast input', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    const state = island().state;
    state.islandLevel = 30;
    state.quests.Q30.status = 'ACTIVE';
    Object.assign(state.flags, { level30TurnedIn: true, q30_depart: true });
    state.voyage = { phase: 'outbound', x: 2.4, y: 2 };
    state.cargoStorage = { wood: 3 };
    await expect(
      service.execute(
        'account-1',
        command({
          requestId: randomUUID(),
          expectedVersion: 1,
          action: GameAction.SAIL_PHYSICS,
          choice: 'invalid',
        }),
      ),
    ).rejects.toMatchObject({ code: 'INVALID_CHOICE' });
    const commandToSail = command({
      requestId: randomUUID(),
      expectedVersion: 1,
      action: GameAction.SAIL_PHYSICS,
      choice: '1,0,1,0',
    });
    advance(250);
    const first = await service.execute('account-1', commandToSail);
    await expect(
      service.execute('account-1', {
        ...commandToSail,
        requestId: randomUUID(),
        expectedVersion: first.stateVersion,
      }),
    ).rejects.toMatchObject({ code: 'MOVE_TOO_FAST' });
    advance(250);
    const collision = await service.execute('account-1', {
      ...commandToSail,
      requestId: randomUUID(),
      expectedVersion: first.stateVersion,
    });
    expect(collision.state.flags).toMatchObject({
      q30SailCollision: 'pirate',
      q30Speed: 0,
    });
    expect(collision.state.voyage).toEqual(first.state.voyage);
    expect(collision.state.cargoStorage).toEqual({ wood: 3 });
  });

  it('reverses, coasts and brakes without crossing hazards', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    const state = island().state;
    state.islandLevel = 30;
    state.quests.Q30.status = 'ACTIVE';
    Object.assign(state.flags, { level30TurnedIn: true, q30_depart: true });
    state.voyage = { phase: 'outbound', x: 1.5, y: 1.8 };
    let version = 1;
    const steer = async (choice: string) => {
      advance(250);
      const result = await service.execute(
        'account-1',
        command({
          requestId: randomUUID(),
          expectedVersion: version,
          action: GameAction.SAIL_PHYSICS,
          choice,
        }),
      );
      version = result.stateVersion;
      return result.state;
    };
    const reversed = await steer('-1,0,0,0');
    expect(reversed.flags.q30Speed).toBeLessThan(0);
    expect(reversed.voyage.x).toBeLessThan(1.5);
    const coasting = await steer('0,0,0,0');
    expect(coasting.flags.q30Speed).toBeGreaterThan(
      reversed.flags.q30Speed as number,
    );
    expect(coasting.voyage.x).toBeLessThan(reversed.voyage.x);
    const stopped = await steer('0,0,0,1');
    expect(stopped.flags.q30Speed).toBe(0);
    await steer('-1,0,0,0');
    await steer('-1,0,0,0');
    const reverseLimit = await steer('-1,0,0,0');
    expect(reverseLimit.flags.q30Speed).toBe(-0.5);
    const forwardThrust = await steer('1,0,0,0');
    expect(forwardThrust.flags.q30Speed).toBeGreaterThan(-0.5);

    const hazardState = island().state;
    hazardState.voyage = { phase: 'outbound', x: 3.6, y: 2 };
    hazardState.flags.q30Heading = 0;
    hazardState.flags.q30Speed = 0;
    await steer('-1,0,0,0');
    const blocked = await steer('-1,0,0,0');
    expect(blocked.flags.q30SailCollision).toBe('pirate');
    expect(blocked.flags.q30Speed).toBe(0);
    expect(blocked.voyage.x).toBeGreaterThan(3.55);
  });

  it('completes the tutorial round trip using physical steering', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    const state = island().state;
    state.islandLevel = 30;
    state.quests.Q30.status = 'ACTIVE';
    Object.assign(state.flags, { level30TurnedIn: true, q30_depart: true });
    state.voyage = { phase: 'outbound', x: 0, y: 2 };
    state.cargoStorage = { wood: 3 };
    const route = [
      { x: 0.6, y: 0.2 },
      { x: 5.4, y: 0.2 },
      { x: 6, y: 2 },
      { x: 5.4, y: 0.2 },
      { x: 0.6, y: 0.2 },
      { x: 0, y: 2 },
    ];
    let version = 1;
    for (const [index, target] of route.entries()) {
      let reached = false;
      for (let tick = 0; tick < 500; tick++) {
        const current = island().state;
        const { x, y, phase } = current.voyage;
        const heading =
          typeof current.flags.q30Heading === 'number'
            ? current.flags.q30Heading
            : 0;
        const speed =
          typeof current.flags.q30Speed === 'number'
            ? current.flags.q30Speed
            : 0;
        const dx = target.x - x;
        const dy = target.y - y;
        const distance = Math.hypot(dx, dy);
        if (
          (index === 2 && phase === 'returning') ||
          (index === 5 && phase === 'completed') ||
          (index !== 2 && index !== 5 && distance < 0.23 && speed < 0.05)
        ) {
          reached = true;
          break;
        }
        const error = Math.atan2(
          Math.sin(Math.atan2(dy, dx) - heading),
          Math.cos(Math.atan2(dy, dx) - heading),
        );
        const rudder = Math.abs(error) > 0.125 ? Math.sign(error) : 0;
        const brake =
          distance < (speed * speed) / 4 + speed * 0.25 + 0.13 ||
          (Math.abs(error) > 0.3 && speed > 0.08);
        const throttle = brake || Math.abs(error) > 0.3 ? 0 : 1;
        advance(250);
        const result = await service.execute(
          'account-1',
          command({
            requestId: randomUUID(),
            expectedVersion: version,
            action: GameAction.SAIL_PHYSICS,
            choice: `${throttle},${rudder},0,${Number(brake)}`,
          }),
        );
        version = result.stateVersion;
        expect(result.state.flags.q30SailCollision).toBeUndefined();
      }
      expect(reached).toBe(true);
    }
    expect(island().state.quests.Q30.status).toBe('COMPLETED');
    expect(island().state.flags.campaignCompleted).toBe(true);
    expect(island().state.cargoStorage).toEqual({ wood: 3 });
  });

  it('only assigns joined villagers to the tutorial boat', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    const state = island().state;
    state.islandLevel = 30;
    state.quests.Q30.status = 'ACTIVE';
    state.flags.level30TurnedIn = true;
    for (const step of CHAPTER_QUESTS[30]) {
      if (step.id === 'q30_crew_a') break;
      state.flags[step.id] = true;
    }
    const point = getInteractionPoint(state, 'advance_chapter', 'q30_crew_a')!;
    const assignment = command({
      requestId: '66666666-6666-4666-8666-666666666700',
      expectedVersion: 1,
      action: GameAction.ADVANCE_CHAPTER,
      target: 'q30_crew_a',
      choice: 'an',
      x: point.x,
      z: point.z,
    });
    advance(30_000);
    await expect(
      service.execute('account-1', assignment),
    ).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
    });
    expect(island().stateVersion).toBe(1);
    state.quests.Q14.status = 'COMPLETED';
    const saved = await service.execute('account-1', assignment);
    expect(saved.state.flags.q30CrewA).toBe('an');
  });

  it('validates, saves and locks up to three optional drill assignments', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    const state = island().state;
    state.quests.Q28.status = 'ACTIVE';
    Object.assign(state.flags, {
      q28_plan: true,
      linhRescued: true,
      duyJoined: true,
      anJoined: true,
    });
    const point = getInteractionPoint(state, 'set_drill_assignment')!;
    const assign = (target: string, choice: string, version: number) =>
      command({
        requestId: '66666666-6666-4666-8666-666666666694',
        expectedVersion: version,
        action: GameAction.SET_DRILL_ASSIGNMENT,
        target,
        choice,
        x: point.x,
        z: point.z,
      });
    advance(30_000);
    await expect(
      service.execute('account-1', assign('mai', 'medical', 1)),
    ).rejects.toMatchObject({ code: 'PREREQUISITE_REQUIRED' });
    await expect(
      service.execute('account-1', assign('constructor', 'medical', 1)),
    ).rejects.toMatchObject({ code: 'INVALID_CHOICE' });
    await service.execute('account-1', assign('linh', 'shelter', 1));
    await service.execute('account-1', assign('duy', 'supplies', 2));
    await service.execute('account-1', assign('an', 'medical', 3));
    island().state.flags.maiJoined = true;
    await expect(
      service.execute('account-1', assign('mai', 'medical', 4)),
    ).rejects.toMatchObject({ code: 'INVALID_CHOICE' });
    await service.execute('account-1', assign('linh', 'none', 4));
    await service.execute('account-1', assign('mai', 'medical', 5));
    expect(island().state.flags.q28Assignments).toEqual([
      'duy:supplies',
      'an:medical',
      'mai:medical',
    ]);
    await service.execute(
      'account-1',
      command({
        requestId: '66666666-6666-4666-8666-666666666695',
        expectedVersion: 6,
        action: GameAction.ADVANCE_CHAPTER,
        target: 'q28_assign',
        x: point.x,
        z: point.z,
      }),
    );
    await expect(
      service.execute('account-1', assign('duy', 'none', 7)),
    ).rejects.toMatchObject({ code: 'ALREADY_COMPLETED' });
  });

  it('requires all four drill locations on new saves and preserves old progress', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.quests.Q28.status = 'ACTIVE';
    const state = island().state;
    state.structures.push(
      'shelter',
      'storage',
      'garden_bed',
      'medical_station',
    );
    const board = getInteractionPoint(state, 'advance_chapter', 'q28_plan')!;
    advance(30_000);
    await service.execute(
      'account-1',
      command({
        requestId: '66666666-6666-4666-8666-666666666697',
        expectedVersion: 1,
        action: GameAction.ADVANCE_CHAPTER,
        target: 'q28_plan',
        x: board.x,
        z: board.z,
      }),
    );
    advance(30_000);
    await expect(
      service.execute(
        'account-1',
        command({
          requestId: '66666666-6666-4666-8666-666666666698',
          expectedVersion: 2,
          action: GameAction.SET_DRILL_ASSIGNMENT,
          target: 'linh',
          choice: 'shelter',
          x: board.x,
          z: board.z,
        }),
      ),
    ).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
      params: { requirement: 'q28_plan_medical' },
    });
    const old = createInitialIslandState();
    old.flags.q28_plan = true;
    normalizeIslandState(old);
    expect(old.flags).toMatchObject({
      q28PlanV2: true,
      q28_plan_shelter: true,
      q28_plan_storage: true,
      q28_plan_garden: true,
      q28_plan_medical: true,
    });
  });

  it('restores a pending drill kit once without recreating a consumed one', () => {
    const pending = createInitialIslandState();
    pending.flags.q28_supplies = true;
    normalizeIslandState(pending);
    expect(pending.questItems.drill_repair_kit).toBe(1);
    delete pending.questItems.drill_repair_kit;
    normalizeIslandState(pending);
    expect(pending.questItems.drill_repair_kit).toBeUndefined();
    const finished = createInitialIslandState();
    Object.assign(finished.flags, { q28_supplies: true, q28_repair: true });
    normalizeIslandState(finished);
    expect(finished.questItems.drill_repair_kit).toBeUndefined();
  });

  it('restores a pending bridge kit once without recreating a consumed one', () => {
    const pending = createInitialIslandState();
    pending.flags.q17_check = true;
    pending.flags.protectedRecordsInitialized = true;
    normalizeIslandState(pending);
    expect(pending.questItems.bridge_repair_kit).toBe(1);
    delete pending.questItems.bridge_repair_kit;
    normalizeIslandState(pending);
    expect(pending.questItems.bridge_repair_kit).toBeUndefined();
    const repaired = createInitialIslandState();
    Object.assign(repaired.flags, { q17_check: true, q17_repair: true });
    normalizeIslandState(repaired);
    expect(repaired.questItems.bridge_repair_kit).toBeUndefined();
  });

  it('requires and consumes the free bridge repair kit', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    const state = island().state;
    state.quests.Q17.status = 'ACTIVE';
    Object.assign(state.flags, {
      q17BridgeKitInitialized: true,
      q17_wood: true,
      q17_near: true,
      q17_far: true,
      q17_bridge: true,
      q17_storage: true,
      q17_store: true,
      q17_check: true,
    });
    const point = getInteractionPoint(state, 'advance_chapter', 'q17_repair')!;
    const repair = command({
      requestId: '66666666-6666-4666-8666-666666666677',
      expectedVersion: 1,
      action: GameAction.ADVANCE_CHAPTER,
      target: 'q17_repair',
      x: point.x,
      z: point.z,
    });
    advance(30_000);
    await expect(service.execute('account-1', repair)).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
      params: { requirement: 'q17_check' },
    });
    island().state.questItems.bridge_repair_kit = 1;
    const result = await service.execute('account-1', repair);
    expect(result.state.flags.q17_repair).toBe(true);
    expect(result.state.questItems.bridge_repair_kit).toBeUndefined();
  });

  it('restores a loaned coat only for old saves still preparing for the plateau', () => {
    const pending = createInitialIslandState();
    pending.flags.q19_coat = true;
    pending.flags.protectedRecordsInitialized = true;
    normalizeIslandState(pending);
    expect(pending.questItems).toMatchObject({
      loaned_coat: 1,
      plateau_meal: 1,
      plateau_rope: 1,
    });
    delete pending.questItems.loaned_coat;
    normalizeIslandState(pending);
    expect(pending.questItems.loaned_coat).toBeUndefined();
    const completed = createInitialIslandState();
    Object.assign(completed.flags, { q19_coat: true, q19_sensor: true });
    normalizeIslandState(completed);
    expect(completed.questItems.loaned_coat).toBeUndefined();
    const alreadyTraveling = createInitialIslandState();
    Object.assign(alreadyTraveling.flags, {
      q19_coat: true,
      q19_prepare: true,
      protectedRecordsInitialized: true,
    });
    normalizeIslandState(alreadyTraveling);
    expect(alreadyTraveling.questItems.loaned_coat).toBe(1);
  });

  it('restores the sensor only until the reader has been built', () => {
    const pending = createInitialIslandState();
    pending.flags.q19_sensor = true;
    pending.flags.protectedRecordsInitialized = true;
    normalizeIslandState(pending);
    expect(pending.questItems.calibrated_sensor).toBe(1);
    delete pending.questItems.calibrated_sensor;
    normalizeIslandState(pending);
    expect(pending.questItems.calibrated_sensor).toBeUndefined();
    const installed = createInitialIslandState();
    Object.assign(installed.flags, { q19_sensor: true, q20_reader: true });
    normalizeIslandState(installed);
    expect(installed.questItems.calibrated_sensor).toBeUndefined();
  });

  it('restores only uninstalled insulators in legacy saves', () => {
    const state = createInitialIslandState();
    Object.assign(state.flags, {
      q26_insulators: true,
      q26_pole_a: true,
      protectedRecordsInitialized: true,
    });
    normalizeIslandState(state);
    expect(state.questItems.power_insulator).toBe(2);
    delete state.questItems.power_insulator;
    normalizeIslandState(state);
    expect(state.questItems.power_insulator).toBeUndefined();
    const installed = createInitialIslandState();
    Object.assign(installed.flags, {
      q26_insulators: true,
      q26_pole_a: true,
      q26_pole_b: true,
      q26_pole_c: true,
    });
    normalizeIslandState(installed);
    expect(installed.questItems.power_insulator).toBeUndefined();
  });

  it('requires and installs an insulator when building each pole', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    const state = island().state;
    state.quests.Q26.status = 'ACTIVE';
    Object.assign(state.flags, {
      q26_supply: true,
      q26_insulators: true,
      q26InsulatorsInitialized: true,
    });
    Object.assign(state.inventory, { plank: 2, rope: 1, scrap: 1 });
    const point = getInteractionPoint(state, 'advance_chapter', 'q26_pole_a')!;
    const build = command({
      requestId: '66666666-6666-4666-8666-666666666666',
      expectedVersion: 1,
      action: GameAction.ADVANCE_CHAPTER,
      target: 'q26_pole_a',
      x: point.x,
      z: point.z,
    });
    advance(30_000);
    await expect(service.execute('account-1', build)).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
      params: { requirement: 'q26_insulators' },
    });
    island().state.questItems.power_insulator = 3;
    const result = await service.execute('account-1', build);
    expect(result.state.questItems.power_insulator).toBe(2);
  });

  it('requires the protected sensor to construct the reader', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    const state = island().state;
    state.quests.Q20.status = 'ACTIVE';
    Object.assign(state.flags, {
      q19_sensor: true,
      q19SensorInitialized: true,
      q20_furnace_supplies: true,
      q20_smelt: true,
    });
    state.inventory.plank = 8;
    state.inventory.scrap = 2;
    state.inventory.iron_bar = 4;
    const point = getInteractionPoint(state, 'advance_chapter', 'q20_reader')!;
    const build = command({
      requestId: '66666666-6666-4666-8666-666666666671',
      expectedVersion: 1,
      action: GameAction.ADVANCE_CHAPTER,
      target: 'q20_reader',
      x: point.x,
      z: point.z,
    });
    advance(30_000);
    await expect(service.execute('account-1', build)).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
      params: { requirement: 'q19_sensor' },
    });
    island().state.questItems.calibrated_sensor = 1;
    const result = await service.execute('account-1', build);
    expect(result.state.questItems.calibrated_sensor).toBeUndefined();
    expect(result.state.structures).toContain('data_reader');
  });

  it('requires the loaned coat and protected plateau provisions', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    const state = island().state;
    state.quests.Q19.status = 'ACTIVE';
    Object.assign(state.flags, { q19_coat: true, q19LoanInitialized: true });
    state.questItems = { loaned_coat: 1, plateau_meal: 1, plateau_rope: 1 };
    const point = getInteractionPoint(state, 'advance_chapter', 'q19_prepare')!;
    const prepare = command({
      requestId: '66666666-6666-4666-8666-666666666676',
      expectedVersion: 1,
      action: GameAction.ADVANCE_CHAPTER,
      target: 'q19_prepare',
      x: point.x,
      z: point.z,
    });
    advance(30_000);
    await expect(service.execute('account-1', prepare)).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
    });
    await service.execute(
      'account-1',
      command({
        requestId: '66666666-6666-4666-8666-666666666675',
        expectedVersion: 1,
        action: GameAction.EQUIP_ITEM,
        target: 'loaned_coat',
      }),
    );
    expect(island().state.equipment.body).toBe('loaned_coat');
    expect(island().state.questItems.loaned_coat).toBeUndefined();
    delete island().state.questItems.plateau_meal;
    prepare.expectedVersion = 2;
    await expect(service.execute('account-1', prepare)).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
    });
    island().state.questItems.plateau_meal = 1;
    const result = await service.execute('account-1', prepare);
    expect(result.state.questItems).toMatchObject({
      plateau_meal: 1,
      plateau_rope: 1,
    });
    const unequipped = await service.execute(
      'account-1',
      command({
        requestId: '66666666-6666-4666-8666-666666666674',
        expectedVersion: 3,
        action: GameAction.UNEQUIP_ITEM,
        target: 'body',
      }),
    );
    expect(unequipped.state.questItems.loaned_coat).toBe(1);
    expect(unequipped.state.equipment.body).toBe('life_vest');
    expect(unequipped.state.inventory.loaned_coat).toBeUndefined();
    const marker = getInteractionPoint(
      unequipped.state,
      'advance_chapter',
      'q19_marker_a',
    )!;
    advance(30_000);
    await expect(
      service.execute(
        'account-1',
        command({
          requestId: '66666666-6666-4666-8666-666666666668',
          expectedVersion: 4,
          action: GameAction.ADVANCE_CHAPTER,
          target: 'q19_marker_a',
          x: marker.x,
          z: marker.z,
        }),
      ),
    ).rejects.toMatchObject({ code: 'PREREQUISITE_REQUIRED' });
  });

  it('crafts a coat at the workshop and accepts it for the plateau', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    const state = island().state;
    state.islandLevel = 17;
    state.quests.Q19.status = 'ACTIVE';
    Object.assign(state.flags, { q19_coat: true, q19LoanInitialized: true });
    state.questItems = { loaned_coat: 1, plateau_meal: 1, plateau_rope: 1 };
    state.inventory = { cloth: 4, rope: 2, leaf: 6 };
    const point = getInteractionPoint(state, 'craft_item', 'warm_coat')!;
    const craft = command({
      requestId: '66666666-6666-4666-8666-666666666660',
      expectedVersion: 1,
      action: GameAction.CRAFT_ITEM,
      target: 'warm_coat',
      x: point.x,
      z: point.z,
    });
    advance(30_000);
    await expect(service.execute('account-1', craft)).rejects.toMatchObject({
      code: 'LEVEL_LOCKED',
    });
    island().state.islandLevel = 18;
    await expect(service.execute('account-1', craft)).rejects.toMatchObject({
      code: 'STRUCTURE_NOT_BUILT',
    });
    expect(island().state.inventory).toMatchObject({
      cloth: 4,
      rope: 2,
      leaf: 6,
    });
    island().state.structures.push('workshop');
    const crafted = await service.execute('account-1', craft);
    expect(crafted.state.inventory.warm_coat).toBe(1);
    const equipped = await service.execute(
      'account-1',
      command({
        requestId: '66666666-6666-4666-8666-666666666661',
        expectedVersion: 2,
        action: GameAction.EQUIP_ITEM,
        target: 'warm_coat',
      }),
    );
    expect(equipped.state.equipment.body).toBe('warm_coat');
    const preparePoint = getInteractionPoint(
      equipped.state,
      'advance_chapter',
      'q19_prepare',
    )!;
    advance(30_000);
    const prepared = await service.execute(
      'account-1',
      command({
        requestId: '66666666-6666-4666-8666-666666666662',
        expectedVersion: 3,
        action: GameAction.ADVANCE_CHAPTER,
        target: 'q19_prepare',
        x: preparePoint.x,
        z: preparePoint.z,
      }),
    );
    expect(prepared.state.flags.q19_prepare).toBe(true);
    expect(prepared.state.questItems.loaned_coat).toBe(1);
  });

  it('can borrow and return the coat with a full bag without losing body equipment', async () => {
    const { service, island } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.inventory = { stone_axe: 24 };
    island().state.questItems.loaned_coat = 1;
    const equipped = await service.execute(
      'account-1',
      command({
        requestId: '66666666-6666-4666-8666-666666666673',
        expectedVersion: 1,
        action: GameAction.EQUIP_ITEM,
        target: 'loaned_coat',
      }),
    );
    expect(equipped.state.flags.q19PreviousBody).toBe('life_vest');
    expect(equipped.state.inventory).toEqual({ stone_axe: 24 });
    const removed = await service.execute(
      'account-1',
      command({
        requestId: '66666666-6666-4666-8666-666666666672',
        expectedVersion: 2,
        action: GameAction.UNEQUIP_ITEM,
        target: 'body',
      }),
    );
    expect(removed.state.equipment.body).toBe('life_vest');
    expect(removed.state.questItems.loaned_coat).toBe(1);
    expect(removed.state.inventory).toEqual({ stone_axe: 24 });
  });

  it('restores legacy milestones and reopens Q30 when the voyage is unfinished', () => {
    const state = createInitialIslandState();
    state.islandLevel = 30;
    Object.assign(state.flags, {
      level18TurnedIn: true,
      level30TurnedIn: true,
      q30_supply: true,
      q30_shipyard: true,
      q30_depart: true,
    });
    state.quests.Q30.status = 'COMPLETED';
    normalizeIslandState(state);
    expect(state.flags.centralRegionUnlocked).toBe(true);
    expect(state.flags.campaignCompleted).toBeUndefined();
    expect(state.quests.Q30.status).toBe('ACTIVE');
    expect(state.structures).toEqual(
      expect.arrayContaining(['medical_station', 'shipyard', 'patrol_boat']),
    );
  });

  it('restores uninstalled legacy tower components without recreating installed ones', () => {
    const pending = createInitialIslandState();
    Object.assign(pending.flags, { q22_navigate: true, q23_recover: true });
    normalizeIslandState(pending);
    expect(pending.questItems).toMatchObject({
      navigation_unit: 1,
      power_core: 1,
    });
    delete pending.questItems.navigation_unit;
    normalizeIslandState(pending);
    expect(pending.questItems.navigation_unit).toBeUndefined();
    const installed = createInitialIslandState();
    Object.assign(installed.flags, {
      q22_navigate: true,
      q23_recover: true,
      q25_navigation: true,
      q25_core: true,
    });
    normalizeIslandState(installed);
    expect(installed.questItems.navigation_unit).toBeUndefined();
    expect(installed.questItems.power_core).toBeUndefined();
  });

  it('restores only records already recovered in an older save', () => {
    const state = createInitialIslandState();
    Object.assign(state.flags, {
      q18_record: true,
      q20_record_a: true,
      q20_record_b: true,
    });
    normalizeIslandState(state);
    expect(state.questItems).toMatchObject({
      shelter_record: 1,
      operator_record_a: 1,
      operator_record_b: 1,
    });
    expect(state.questItems.operator_record_c).toBeUndefined();
    delete state.questItems.shelter_record;
    normalizeIslandState(state);
    expect(state.questItems.shelter_record).toBeUndefined();
  });

  it('restores only previously collected journal pages once', () => {
    const state = createInitialIslandState();
    Object.assign(state.flags, {
      q13_page_a: true,
      q13_page_b: true,
      protectedRecordsInitialized: true,
    });
    normalizeIslandState(state);
    expect(state.questItems).toMatchObject({
      journal_page_a: 1,
      journal_page_b: 1,
    });
    expect(state.questItems.journal_page_c).toBeUndefined();
    delete state.questItems.journal_page_a;
    normalizeIslandState(state);
    expect(state.questItems.journal_page_a).toBeUndefined();
  });

  it('requires all recovered pages before drying the journal', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    const state = island().state;
    state.quests.Q13.status = 'ACTIVE';
    Object.assign(state.flags, {
      q13JournalInitialized: true,
      q13_page_a: true,
      q13_page_b: true,
      q13_page_c: true,
    });
    Object.assign(state.questItems, { journal_page_a: 1, journal_page_b: 1 });
    const point = getInteractionPoint(state, 'advance_chapter', 'q13_dry')!;
    const dry = command({
      requestId: '66666666-6666-4666-8666-666666666670',
      expectedVersion: 1,
      action: GameAction.ADVANCE_CHAPTER,
      target: 'q13_dry',
      x: point.x,
      z: point.z,
    });
    advance(30_000);
    await expect(service.execute('account-1', dry)).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
    });
    island().state.questItems.journal_page_c = 1;
    const result = await service.execute('account-1', dry);
    expect(result.state.flags.q13_dry).toBe(true);
    expect(result.state.questItems.journal_page_c).toBe(1);
  });

  it('requires a marker near the flood lead before confirming the Q16 plan', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    const state = island().state;
    state.quests.Q16.status = 'ACTIVE';
    Object.assign(state.flags, {
      q16_survey: true,
      q16_symbol_a: true,
      q16_symbol_b: true,
      q16_symbol_c: true,
      q16_an: true,
      userMapMarkers: ['0:0'],
    });
    const point = getInteractionPoint(state, 'advance_chapter', 'q16_mark')!;
    const mark = command({
      requestId: '66666666-6666-4666-8666-666666666667',
      expectedVersion: 1,
      action: GameAction.ADVANCE_CHAPTER,
      target: 'q16_mark',
      x: point.x,
      z: point.z,
    });
    advance(30_000);
    await expect(service.execute('account-1', mark)).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
    });
    island().state.flags.userMapMarkers = ['-7:20'];
    const result = await service.execute('account-1', mark);
    expect(result.state.flags.q16_mark).toBe(true);
  });

  it('requires the three archive evidence sources or completed legacy quests', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    const state = island().state;
    state.quests.Q27.status = 'ACTIVE';
    state.flags.q27_sensor = true;
    const point = getInteractionPoint(state, 'advance_chapter', 'q27_archive')!;
    const archive = command({
      requestId: '66666666-6666-4666-8666-666666666669',
      expectedVersion: 1,
      action: GameAction.ADVANCE_CHAPTER,
      target: 'q27_archive',
      x: point.x,
      z: point.z,
    });
    advance(30_000);
    for (const flag of ['q13_linh', 'q20_record_c', 'q25_circuit']) {
      await expect(service.execute('account-1', archive)).rejects.toMatchObject(
        {
          code: 'PREREQUISITE_REQUIRED',
          params: { requirement: flag },
        },
      );
      if (flag === 'q25_circuit') {
        island().state.quests.Q25.status = 'COMPLETED';
      } else {
        island().state.flags[flag] = true;
      }
    }
    const result = await service.execute('account-1', archive);
    expect(result.state.flags.q27_archive).toBe(true);
  });

  it('requires the protected shelter record when reading with Mai', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    const state = island().state;
    state.quests.Q18.status = 'ACTIVE';
    Object.assign(state.flags, {
      protectedRecordsInitialized: true,
      q18_signal: true,
      q18_door: true,
      q18_medical: true,
      q18_record: true,
      q18_rescue: true,
      q18_exit: true,
      q18_return: true,
    });
    const point = getInteractionPoint(state, 'advance_chapter', 'q18_read')!;
    const read = command({
      requestId: '66666666-6666-4666-8666-666666666688',
      expectedVersion: 1,
      action: GameAction.ADVANCE_CHAPTER,
      target: 'q18_read',
      x: point.x,
      z: point.z,
    });
    advance(30_000);
    await expect(service.execute('account-1', read)).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
      params: { requirement: 'q18_record' },
    });
    island().state.questItems.shelter_record = 1;
    const result = await service.execute('account-1', read);
    expect(result.state.flags.q18_read).toBe(true);
    expect(result.state.questItems.shelter_record).toBe(1);
  });

  it('requires the protected navigation unit before installing it', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    const state = island().state;
    state.quests.Q25.status = 'ACTIVE';
    Object.assign(state.flags, {
      q22_navigate: true,
      q22NavigatorInitialized: true,
      q25_supply: true,
      q25_materials: true,
      q25_fund: true,
    });
    const point = getInteractionPoint(
      state,
      'advance_chapter',
      'q25_navigation',
    )!;
    const install = command({
      requestId: '66666666-6666-4666-8666-666666666699',
      expectedVersion: 1,
      action: GameAction.ADVANCE_CHAPTER,
      target: 'q25_navigation',
      x: point.x,
      z: point.z,
    });
    advance(30_000);
    await expect(service.execute('account-1', install)).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
      params: { requirement: 'q22_navigate' },
    });
    island().state.questItems.navigation_unit = 1;
    const result = await service.execute('account-1', install);
    expect(result.state.flags.q25_navigation).toBe(true);
    expect(result.state.questItems.navigation_unit).toBeUndefined();
  });

  it('requires connected power and locks switches during the tower test', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    const state = island().state;
    state.islandLevel = 29;
    state.quests.Q30.status = 'ACTIVE';
    state.flags.q26_isolate = true;
    state.flags.q29_policy = true;
    state.flags.q29_policy_choice = 'RESCUE';
    state.flags.q29_rescue = true;
    state.flags.q30_warning = true;
    state.flags.q30_policy = true;
    state.flags.q30_connect = true;
    state.power = {
      generatorOn: true,
      campSwitch: true,
      outpostSwitch: false,
      fault: false,
      tower: 'idle',
      readings: [],
    };
    const tower = getInteractionPoint(
      state,
      'advance_chapter',
      'q30_activate',
    )!;
    const outpost = getInteractionPoint(state, 'set_power', 'outpost')!;
    advance(30_000);
    await expect(
      service.execute(
        'account-1',
        command({
          requestId: '66666666-6666-4666-8666-666666666684',
          expectedVersion: 1,
          action: GameAction.ADVANCE_CHAPTER,
          target: 'q30_activate',
          x: tower.x,
          z: tower.z,
        }),
      ),
    ).rejects.toMatchObject({ code: 'POWER_UNAVAILABLE' });
    advance(30_000);
    await service.execute(
      'account-1',
      command({
        requestId: '66666666-6666-4666-8666-666666666685',
        expectedVersion: 1,
        action: GameAction.SET_POWER,
        target: 'outpost',
        choice: 'on',
        x: outpost.x,
        z: outpost.z,
      }),
    );
    advance(30_000);
    await service.execute(
      'account-1',
      command({
        requestId: '66666666-6666-4666-8666-666666666686',
        expectedVersion: 2,
        action: GameAction.ADVANCE_CHAPTER,
        target: 'q30_activate',
        x: tower.x,
        z: tower.z,
      }),
    );
    advance(30_000);
    await expect(
      service.execute(
        'account-1',
        command({
          requestId: '66666666-6666-4666-8666-666666666687',
          expectedVersion: 3,
          action: GameAction.SET_POWER,
          target: 'outpost',
          choice: 'off',
          x: outpost.x,
          z: outpost.z,
        }),
      ),
    ).rejects.toMatchObject({ code: 'POWER_TEST_ACTIVE' });
    expect(island().state.power).toMatchObject({
      outpostSwitch: true,
      tower: 'testing',
    });
    for (const target of ['q30_read_a', 'q30_read_b', 'q30_read_c']) {
      await service.execute(
        'account-1',
        command({
          requestId: randomUUID(),
          expectedVersion: island().stateVersion,
          action: GameAction.ADVANCE_CHAPTER,
          target,
          x: tower.x,
          z: tower.z,
        }),
      );
    }
    const readings = island().state.power.readings;
    expect(readings).toHaveLength(3);
    expect(readings[0]).toBeLessThan(readings[1]);
    expect(readings[1]).toBeLessThan(90);
    expect(readings[2]).toBeGreaterThanOrEqual(90);
    expect(island().state.power).toMatchObject({
      outpostSwitch: false,
      tower: 'tripped',
    });
    await service.execute(
      'account-1',
      command({
        requestId: randomUUID(),
        expectedVersion: island().stateVersion,
        action: GameAction.ADVANCE_CHAPTER,
        target: 'q30_safety',
        x: tower.x,
        z: tower.z,
      }),
    );
    expect(island().state.power).toMatchObject({
      outpostSwitch: true,
      tower: 'monitoring',
    });
  });

  it.each([
    ['RESCUE', 'q29_rescue', 'q29_preserve'],
    ['PRESERVE', 'q29_preserve', 'q29_rescue'],
  ])(
    'requires missing preparations when changing %s to balanced and locks after activation',
    async (initial, completed, missing) => {
      const { service, island, advance } = await createService();
      await service.execute('account-1', profileCommand());
      const state = island().state;
      state.islandLevel = 29;
      state.quests.Q29.status = 'COMPLETED';
      state.quests.Q30.status = 'ACTIVE';
      Object.assign(state.flags, {
        q29_linh: true,
        q29_an: true,
        q29_duy: true,
        q29_mai: true,
        q29_policy: true,
        q29_confirm: true,
        [completed]: true,
        q29_policy_choice: initial,
        tower_policy: initial,
        q30_warning: true,
        q30_policy: true,
        q30_connect: true,
      });
      state.power = {
        generatorOn: true,
        campSwitch: true,
        outpostSwitch: true,
        fault: false,
        tower: 'idle',
        readings: [],
      };
      const camp = getInteractionPoint(state, 'set_tower_policy')!;
      const tower = getInteractionPoint(state, 'advance_chapter', missing)!;
      advance(30_000);
      await service.execute(
        'account-1',
        command({
          requestId: '66666666-6666-4666-8666-666666666690',
          expectedVersion: 1,
          action: GameAction.SET_TOWER_POLICY,
          choice: 'BALANCED',
          x: camp.x,
          z: camp.z,
        }),
      );
      expect(island().state.flags).toMatchObject({
        q29_policy_choice: 'BALANCED',
        tower_policy: 'BALANCED',
      });
      advance(30_000);
      const activate = command({
        requestId: '66666666-6666-4666-8666-666666666691',
        expectedVersion: 2,
        action: GameAction.ADVANCE_CHAPTER,
        target: 'q30_activate',
        x: tower.x,
        z: tower.z,
      });
      await expect(
        service.execute('account-1', activate),
      ).rejects.toMatchObject({
        code: 'PREREQUISITE_REQUIRED',
        params: { requirement: missing },
      });
      await service.execute(
        'account-1',
        command({
          requestId: '66666666-6666-4666-8666-666666666692',
          expectedVersion: 2,
          action: GameAction.ADVANCE_CHAPTER,
          target: missing,
          x: tower.x,
          z: tower.z,
        }),
      );
      await service.execute('account-1', { ...activate, expectedVersion: 3 });
      advance(30_000);
      await expect(
        service.execute(
          'account-1',
          command({
            requestId: '66666666-6666-4666-8666-666666666693',
            expectedVersion: 4,
            action: GameAction.SET_TOWER_POLICY,
            choice: initial,
            x: camp.x,
            z: camp.z,
          }),
        ),
      ).rejects.toMatchObject({ code: 'POLICY_LOCKED' });
      expect(island().state.flags.q29_policy_choice).toBe('BALANCED');
    },
  );

  it('restores a legacy in-progress tower test', () => {
    const state = createInitialIslandState();
    Reflect.deleteProperty(state, 'power');
    Object.assign(state.flags, {
      q26_power: true,
      q26_isolate: true,
      q30_activate: true,
      q30_read_a: true,
    });

    normalizeIslandState(state);
    expect(state.flags.q30_connect).toBe(true);
    expect(state.power).toMatchObject({
      tower: 'testing',
      outpostSwitch: true,
      readings: [35],
    });
  });

  it('restores the selected policy from a legacy save', () => {
    const state = createInitialIslandState();
    Object.assign(state.flags, {
      q29_policy: true,
      tower_policy: 'PRESERVE',
    });
    normalizeIslandState(state);
    expect(state.flags.q29_policy_choice).toBe('PRESERVE');
    expect(state.flags.tower_policy).toBe('PRESERVE');
  });

  it('grows greenhouse crops only during active play and harvests them once', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.islandLevel = 24;
    island().state.structures.push('greenhouse');
    island().state.flags.q24_bio = true;
    island().state.inventory = { seed: 1, clean_water: 1 };
    const point = getInteractionPoint(island().state, 'plant_greenhouse')!;
    advance(30_000);
    await service.execute(
      'account-1',
      command({
        requestId: '66666666-6666-4666-8666-666666666680',
        expectedVersion: 1,
        action: GameAction.PLANT_GREENHOUSE,
        x: point.x,
        z: point.z,
      }),
    );
    await service.execute(
      'account-1',
      command({
        requestId: '66666666-6666-4666-8666-666666666681',
        expectedVersion: 2,
        action: GameAction.WATER_GREENHOUSE,
        x: point.x,
        z: point.z,
      }),
    );
    await service.heartbeat('account-1');
    for (let beat = 0; beat < 5; beat += 1) {
      advance(20_000);
      await service.heartbeat('account-1');
    }
    advance(19_000);
    await service.heartbeat('account-1');
    advance(300_000);
    await service.heartbeat('account-1');
    expect(island().state.greenhouse.growthSeconds).toBe(119);
    const harvest = command({
      requestId: '66666666-6666-4666-8666-666666666682',
      expectedVersion: island().stateVersion,
      action: GameAction.HARVEST_GREENHOUSE,
      x: point.x,
      z: point.z,
    });
    await expect(service.execute('account-1', harvest)).rejects.toMatchObject({
      code: 'CROP_NOT_READY',
    });
    advance(1_000);
    await service.heartbeat('account-1');
    harvest.expectedVersion = island().stateVersion;
    island().state.inventory = { stone: 24 * 99 };
    await expect(service.execute('account-1', harvest)).rejects.toMatchObject({
      code: 'INVENTORY_FULL',
    });
    expect(island().state.greenhouse.planted).toBe(true);
    island().state.inventory = {};
    const result = await service.execute('account-1', harvest);
    expect(result.state.inventory).toMatchObject({
      bio_material: 2,
      seed: 1,
    });
    await expect(
      service.execute('account-1', {
        ...harvest,
        requestId: '66666666-6666-4666-8666-666666666683',
        expectedVersion: result.stateVersion,
      }),
    ).rejects.toMatchObject({ code: 'CROP_NOT_READY' });
  });

  it('restores legacy greenhouse quest items without duplicating them after consumption', () => {
    const state = createInitialIslandState();
    Reflect.deleteProperty(state, 'questItems');
    Reflect.deleteProperty(state, 'greenhouse');
    state.flags.q24_bio = true;
    normalizeIslandState(state);
    expect(state.questItems.bio_sample).toBe(1);
    delete state.questItems.bio_sample;
    state.flags.q24_damper = true;
    normalizeIslandState(state);
    expect(state.questItems.bio_sample).toBeUndefined();
    const oldModule = createInitialIslandState();
    Reflect.deleteProperty(oldModule, 'questItems');
    oldModule.flags.q24_damper = true;
    normalizeIslandState(oldModule);
    expect(oldModule.questItems.damping_module).toBe(1);
    const oldSample = createInitialIslandState();
    Reflect.deleteProperty(oldSample, 'greenhouse');
    oldSample.flags.q24_sow = true;
    normalizeIslandState(oldSample);
    expect(oldSample.greenhouse.growthSeconds).toBe(120);
  });
  it('validates waystation withdrawals and preserves contents when the bag is full', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.structures.push('waystation');
    island().state.waystationStorage = { stone: 3 };
    island().state.inventory = { wood: 24 * 99 };
    const point = getInteractionPoint(island().state, 'waystation_withdraw')!;
    advance(30_000);
    const withdraw = command({
      requestId: '66666666-6666-4666-8666-666666666670',
      expectedVersion: 1,
      action: GameAction.WAYSTATION_WITHDRAW,
      target: 'stone',
      choice: 'one',
      x: point.x,
      z: point.z,
    });
    await expect(service.execute('account-1', withdraw)).rejects.toMatchObject({
      code: 'INVENTORY_FULL',
    });
    expect(island().state.waystationStorage.stone).toBe(3);
    island().state.inventory.wood -= 99;
    const result = await service.execute('account-1', withdraw);
    expect(result.state.waystationStorage.stone).toBe(2);
    expect(result.state.inventory.stone).toBe(1);
  });

  it('rejects quest items and unknown keys in the waystation', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.structures.push('waystation');
    island().state.inventory.parachute_line = 1;
    const point = getInteractionPoint(island().state, 'waystation_deposit')!;
    advance(30_000);
    for (const target of ['parachute_line', 'constructor']) {
      await expect(
        service.execute(
          'account-1',
          command({
            requestId: '66666666-6666-4666-8666-666666666671',
            expectedVersion: 1,
            action: GameAction.WAYSTATION_DEPOSIT,
            target,
            choice: 'all',
            x: point.x,
            z: point.z,
          }),
        ),
      ).rejects.toMatchObject({ code: 'INVALID_TARGET' });
    }
    expect(island().state.inventory.parachute_line).toBe(1);
    expect(island().state.waystationStorage).toEqual({});
  });

  it('keeps cargo safe across full holds, undocked voyages, and full bags', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    const state = island().state;
    delete (state as Partial<IslandState>).cargoStorage;
    expect((await service.getSnapshot('account-1')).state.cargoStorage).toEqual(
      {},
    );
    island().state.structures.push('cargo_boat');
    island().state.inventory = { stone: 3 };
    island().state.cargoStorage = { wood: 12 * 99 };
    const point = getInteractionPoint(island().state, 'cargo_deposit')!;
    const transfer = command({
      requestId: '66666666-6666-4666-8666-666666666650',
      expectedVersion: 1,
      action: GameAction.CARGO_DEPOSIT,
      target: 'stone',
      choice: 'all',
      x: point.x,
      z: point.z,
    });
    advance(30_000);
    await expect(service.execute('account-1', transfer)).rejects.toMatchObject({
      code: 'CARGO_FULL',
    });
    expect(island().state.inventory.stone).toBe(3);
    island().state.cargoStorage = { wood: 2 };
    island().state.voyage.phase = 'outbound';
    await expect(service.execute('account-1', transfer)).rejects.toMatchObject({
      code: 'CARGO_UNAVAILABLE',
    });
    island().state.voyage.phase = 'idle';
    await expect(
      service.execute('account-1', { ...transfer, target: 'parachute_line' }),
    ).rejects.toMatchObject({ code: 'INVALID_TARGET' });
    await expect(
      service.execute('account-1', { ...transfer, target: 'constructor' }),
    ).rejects.toMatchObject({ code: 'INVALID_TARGET' });
    const deposited = await service.execute('account-1', transfer);
    expect(deposited.state.cargoStorage).toEqual({ wood: 2, stone: 3 });
    expect(deposited.state.inventory.stone).toBe(0);
    island().state.inventory = { stone_axe: 24 };
    const withdraw = command({
      requestId: '66666666-6666-4666-8666-666666666651',
      expectedVersion: 2,
      action: GameAction.CARGO_WITHDRAW,
      target: 'stone',
      choice: 'all',
      x: point.x,
      z: point.z,
    });
    await expect(service.execute('account-1', withdraw)).rejects.toMatchObject({
      code: 'INVENTORY_FULL',
    });
    expect(island().state.cargoStorage.stone).toBe(3);
    island().state.inventory.stone_axe = 23;
    const unloaded = await service.execute('account-1', withdraw);
    expect(unloaded.state.inventory.stone).toBe(3);
    expect(unloaded.state.cargoStorage.stone).toBe(0);
  });

  it('restores the medical station for old saves and crafts bandages without losing inputs on failure', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.islandLevel = 18;
    island().state.inventory = { wood: 22 * 99, cloth: 2, clean_water: 2 };
    const point = getInteractionPoint(island().state, 'craft_item', 'bandage')!;
    const craft = command({
      requestId: '66666666-6666-4666-8666-666666666696',
      expectedVersion: 1,
      action: GameAction.CRAFT_ITEM,
      target: 'bandage',
      x: point.x,
      z: point.z,
    });
    advance(30_000);
    await expect(service.execute('account-1', craft)).rejects.toMatchObject({
      code: 'STRUCTURE_NOT_BUILT',
    });
    island().state.quests.Q18.status = 'COMPLETED';
    await expect(service.execute('account-1', craft)).rejects.toMatchObject({
      code: 'INVENTORY_FULL',
    });
    expect(island().state.inventory).toMatchObject({
      cloth: 2,
      clean_water: 2,
    });
    island().state.inventory.wood -= 99;
    const result = await service.execute('account-1', craft);
    expect(result.state.structures).toContain('medical_station');
    expect(result.state.inventory).toMatchObject({
      cloth: 1,
      clean_water: 1,
      bandage: 1,
    });
  });

  it('requires a furnace for repeatable smelting and consumes its ingredients', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.islandLevel = 19;
    island().state.inventory = { iron_ore: 3, charcoal: 2 };
    const point = getInteractionPoint(
      island().state,
      'craft_item',
      'iron_bar',
    )!;
    advance(30_000);
    const smelt = command({
      requestId: '66666666-6666-4666-8666-666666666672',
      expectedVersion: 1,
      action: GameAction.CRAFT_ITEM,
      target: 'iron_bar',
      x: point.x,
      z: point.z,
    });
    await expect(service.execute('account-1', smelt)).rejects.toMatchObject({
      code: 'STRUCTURE_NOT_BUILT',
    });
    island().state.structures.push('furnace');
    const result = await service.execute('account-1', smelt);
    expect(result.state.inventory).toMatchObject({
      iron_ore: 0,
      charcoal: 0,
      iron_bar: 1,
    });
  });

  it('keeps already-built furnaces compatible with the new construction objective', async () => {
    const { service, island } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.flags.q19_return = true;
    island().state.structures.push('furnace');
    const restored = await service.getSnapshot('account-1');
    expect(restored.state.flags.q19_furnace_materials).toBe(true);
    expect(restored.state.structures).toContain('furnace');
  });

  it('unlocks Q16 for old level 15 saves without changing existing progress', async () => {
    const { service, island } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.islandLevel = 15;
    island().state.quests.Q15.status = 'COMPLETED';
    island().state.flags.anJoined = true;
    for (let level = 16; level <= 20; level += 1) {
      delete island().state.quests[`Q${level}`];
    }
    const restored = await service.getSnapshot('account-1');
    expect(restored.state.quests.Q16.status).toBe('ACTIVE');
    expect(restored.state.quests.Q17.status).toBe('AVAILABLE');
    expect(restored.state.flags.anJoined).toBe(true);
  });

  it('lets a lost stream sample be collected again', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.quests.Q06.status = 'ACTIVE';
    island().state.flags.handrailBuilt = true;
    island().state.flags.farWaterCollected = true;
    const point = getInteractionPoint(island().state, 'collect_far_water')!;
    advance(30_000);
    const result = await service.execute(
      'account-1',
      command({
        requestId: '44444444-5555-4444-8444-444444444444',
        expectedVersion: island().stateVersion,
        action: GameAction.COLLECT_FAR_WATER,
        x: point.x,
        z: point.z,
      }),
    );
    expect(result.state.inventory.raw_water).toBe(1);
  });

  it('reserves the guaranteed seeds until the community garden is expanded', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.islandLevel = 9;
    island().state.quests.Q10.status = 'ACTIVE';
    island().state.structures.push('garden_bed');
    island().state.inventory.seed = 4;
    const point = getInteractionPoint(island().state, 'plant_crop')!;
    advance(30_000);
    const plant = () =>
      service.execute(
        'account-1',
        command({
          requestId: '55555555-6666-4555-8555-555555555555',
          expectedVersion: island().stateVersion,
          action: GameAction.PLANT_CROP,
          x: point.x,
          z: point.z,
        }),
      );
    await expect(plant()).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
    });
    expect(island().state.inventory.seed).toBe(4);
    island().state.flags.gardenExpanded = true;
    expect((await plant()).state.inventory.seed).toBe(3);
  });

  it.each(['safe', 'short'])('allows the %s route to Duy', async (choice) => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.quests.Q08.status = 'ACTIVE';
    for (const track of ['first', 'second', 'third'])
      island().state.flags[`duyTrack:${track}`] = true;
    const point = getInteractionPoint(island().state, 'choose_duy_route')!;
    advance(30_000);
    const result = await service.execute(
      'account-1',
      command({
        requestId: '22222222-3333-4222-8222-222222222222',
        expectedVersion: island().stateVersion,
        action: GameAction.CHOOSE_DUY_ROUTE,
        choice,
        x: point.x,
        z: point.z,
      }),
    );
    expect(result.state.flags.duyRouteChoice).toBe(choice);
  });

  it.each(['secure_food', 'perimeter_fire'])(
    'resolves the animal event using %s without combat',
    async (choice) => {
      const { service, island, advance } = await createService();
      await service.execute('account-1', profileCommand());
      island().state.quests.Q10.status = 'ACTIVE';
      island().state.flags.animalThreatStarted = true;
      island().state.inventory.branch = 1;
      const point = getInteractionPoint(
        island().state,
        'resolve_animal_threat',
      )!;
      advance(30_000);
      const result = await service.execute(
        'account-1',
        command({
          requestId: '33333333-4444-4333-8333-333333333333',
          expectedVersion: island().stateVersion,
          action: GameAction.RESOLVE_ANIMAL_THREAT,
          choice,
          x: point.x,
          z: point.z,
        }),
      );
      expect(result.state.flags.animalThreatResolution).toBe(choice);
      expect(result.state.inventory.branch).toBe(
        choice === 'perimeter_fire' ? 0 : 1,
      );
    },
  );

  it('builds a filter and consumes raw water and charcoal to produce clean water', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.islandLevel = 5;
    island().state.inventory = { wood: 6, charcoal: 5, cloth: 2, raw_water: 1 };
    const point = getInteractionPoint(island().state, 'build_water_filter')!;
    advance(30_000);
    await service.execute(
      'account-1',
      command({
        requestId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        expectedVersion: island().stateVersion,
        action: GameAction.BUILD_WATER_FILTER,
        x: point.x,
        z: point.z,
      }),
    );
    const result = await service.execute(
      'account-1',
      command({
        requestId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
        expectedVersion: island().stateVersion,
        action: GameAction.FILTER_WATER,
        x: point.x,
        z: point.z,
      }),
    );
    expect(result.state.inventory).toMatchObject({
      raw_water: 0,
      charcoal: 0,
      clean_water: 1,
    });
    expect(result.state.structures).toContain('water_filter');
  });

  it('rejects invalid map markers and toggles valid ones after unlocking the map', async () => {
    const { service, island } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.quests.Q09.status = 'ACTIVE';
    const marker = (target: string, requestId: string) =>
      service.execute(
        'account-1',
        command({
          requestId,
          expectedVersion: island().stateVersion,
          action: GameAction.SET_MAP_MARKER,
          target,
        }),
      );
    await expect(
      marker('89:64', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'),
    ).rejects.toMatchObject({ code: 'INVALID_TARGET' });
    await marker('10:10', 'ffffffff-ffff-4fff-8fff-ffffffffffff');
    expect(island().state.flags.userMapMarkers).toEqual(['10:10']);
    await marker('10:10', '11111111-2222-4111-8111-111111111111');
    expect(island().state.flags.userMapMarkers).toEqual([]);
    await marker('120:-70', '22222222-2222-4222-8222-222222222222');
    expect(island().state.flags.userMapMarkers).toEqual(['120:-70']);
  });
});

describe('EX06 cave exploration', () => {
  it('advances wildlife only during bounded active ticks and records a lethal hit atomically', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.quests.Q11.status = 'COMPLETED';
    const route = [
      { x: -103, z: -39 },
      { x: -114, z: -39 },
      { x: -114, z: -29 },
      { x: -118, z: -19 },
    ];
    for (const point of route) {
      advance(30_000);
      expect((await service.trackMove('account-1', point)).accepted).toBe(true);
    }
    island().state.vitals.health = 10;
    island().state.inventory = { wood: 10, stone_axe: 1 };
    island().state.wildlife.cave_bear.phase = 'windup';
    island().state.wildlife.cave_bear.phaseSeconds = 0;
    await service.heartbeat('account-1');
    await service.tickWildlife('account-1');
    expect(island().state.wildlife.cave_bear.phase).toBe('return');
    advance(30_000);
    await service.heartbeat('account-1');
    await service.tickWildlife('account-1');
    expect(island().state.vitals.health).toBe(10);
    island().state.wildlife.cave_bear.phase = 'windup';
    island().state.wildlife.cave_bear.phaseSeconds = 0;
    advance(1_000);
    const hit = await service.tickWildlife('account-1');
    expect(hit.state.vitals.health).toBe(0);
    expect(hit.state.inventory).toEqual({ stone_axe: 1 });
    expect(hit.state.incapacitation.bag).toMatchObject({
      position: { x: -118, z: -19 },
      items: { wood: 9 },
    });
    expect(hit.state.incapacitation.recoverAt).toBe(60);
    advance(1_000);
    await service.tickWildlife('account-1');
    expect(island().state.vitals.health).toBe(0);
    expect(island().state.incapacitation.bag?.items.wood).toBe(9);
    expect(
      await service.trackMove('account-1', { x: -117, z: -19 }),
    ).toMatchObject({
      accepted: false,
      reason: 'PLAYER_INCAPACITATED',
    });
    await expect(
      service.execute(
        'account-1',
        command({
          requestId: randomUUID(),
          expectedVersion: island().stateVersion,
          action: GameAction.USE_RECOVERY_ITEM,
          target: 'meal',
        }),
      ),
    ).rejects.toMatchObject({ code: 'PLAYER_INCAPACITATED' });
    for (let i = 0; i < 3; i += 1) {
      advance(i === 0 ? 18_000 : 20_000);
      await service.heartbeat('account-1');
    }
    expect(island().state.vitals.health).toBe(50);
    expect(island().state.position).toEqual({ x: 9, z: -55 });
    expect(island().state.incapacitation.recoverAt).toBeNull();
    expect(island().state.incapacitation.bag?.items.wood).toBe(9);
    const recover = () =>
      command({
        requestId: randomUUID(),
        expectedVersion: island().stateVersion,
        action: GameAction.RECOVER_DROPPED_ITEMS,
        target: 'bag',
        x: -118,
        z: -19,
      });
    await expect(
      service.execute('account-1', { ...recover(), x: 9, z: -55 }),
    ).rejects.toMatchObject({ code: 'OUT_OF_RANGE' });
    for (const point of route) {
      advance(30_000);
      expect((await service.trackMove('account-1', point)).accepted).toBe(true);
    }
    island().state.inventory = { stone_axe: 24 };
    await expect(service.execute('account-1', recover())).rejects.toMatchObject(
      {
        code: 'INVENTORY_FULL',
      },
    );
    expect(island().state.incapacitation.bag?.items.wood).toBe(9);
    island().state.inventory = { stone_axe: 1 };
    const retrieved = await service.execute('account-1', recover());
    expect(retrieved.state.inventory).toEqual({ stone_axe: 1, wood: 9 });
    expect(retrieved.state.incapacitation.bag).toBeNull();
  });

  it('enforces checkpoints and rewards once after a safe observation', async () => {
    const { service, island, advance } = await createService(true);
    await service.execute('account-1', profileCommand());
    const run = async (target: string) => {
      const point = getInteractionPoint(
        island().state,
        'advance_exploration',
        target,
      );
      advance(40_000);
      return service.execute(
        'account-1',
        command({
          requestId: randomUUID(),
          expectedVersion: island().stateVersion,
          action: GameAction.ADVANCE_EXPLORATION,
          target,
          ...(point ? { x: point.x, z: point.z } : {}),
        }),
      );
    };
    await expect(run('ex06_warning')).rejects.toMatchObject({
      code: 'QUEST_NOT_ACTIVE',
    });
    island().state.quests.Q11.status = 'COMPLETED';
    await expect(run('ex06_survey')).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
    });
    await run('ex06_warning');
    await expect(run('ex06_warning')).rejects.toMatchObject({
      code: 'ALREADY_COMPLETED',
    });
    await expect(run('ex06_survey')).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
    });
    advance(10_000);
    expect(
      (await service.trackMove('account-1', { x: -114, z: -39 })).accepted,
    ).toBe(true);
    await run('ex06_observe');
    await expect(run('ex06_survey')).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
    });
    advance(10_000);
    expect(
      (await service.trackMove('account-1', { x: -114, z: -39 })).accepted,
    ).toBe(true);
    await run('ex06_retreat');
    const survey = await run('ex06_survey');
    expect(survey.state.quests.EX06).toMatchObject({
      status: 'ACTIVE',
      objectiveStep: 4,
      data: {
        completedObjectiveIds: [
          'ex06_warning',
          'ex06_observe',
          'ex06_retreat',
          'ex06_survey',
        ],
      },
    });
    await expect(run('ex06_observe')).rejects.toMatchObject({
      code: 'ALREADY_COMPLETED',
    });
    expect(
      (await service.getSnapshot('account-1')).state.quests.EX06.status,
    ).toBe('ACTIVE');
    island().state.quests.Q13.status = 'COMPLETED';
    await expect(run('ex07_prepare')).rejects.toMatchObject({
      code: 'QUEST_NOT_ACTIVE',
    });
    island().state.inventory = { stone_axe: 24 };
    await expect(run('ex06_report')).rejects.toMatchObject({
      code: 'INVENTORY_FULL',
    });
    expect(island().state.flags.ex06_report).not.toBe(true);
    island().state.inventory = {};
    const report = await run('ex06_report');
    expect(report.state.inventory.iron_ore).toBe(2);
    expect(report.state.quests.EX06).toMatchObject({
      status: 'COMPLETED',
      objectiveStep: 5,
    });
    await expect(run('ex06_report')).rejects.toMatchObject({
      code: 'ALREADY_COMPLETED',
    });
    expect(island().state.inventory.iron_ore).toBe(2);
    await expect(run('ex07_prepare')).rejects.toMatchObject({
      code: 'TOOL_REQUIRED',
    });
  });

  it('records a real defensive strike and prevents attack spam', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.quests.Q11.status = 'COMPLETED';
    island().state.equipment.hand = 'stone_axe';
    const act = async (target: string) => {
      const point = getInteractionPoint(
        island().state,
        'advance_exploration',
        target,
      )!;
      advance(30_000);
      return service.execute(
        'account-1',
        command({
          requestId: randomUUID(),
          expectedVersion: island().stateVersion,
          action: GameAction.ADVANCE_EXPLORATION,
          target,
          x: point.x,
          z: point.z,
        }),
      );
    };
    const move = async (point: { x: number; z: number }) => {
      advance(10_000);
      expect((await service.trackMove('account-1', point)).accepted).toBe(true);
    };
    await act('ex06_warning');
    await move({ x: -114, z: -39 });
    await act('ex06_observe');
    await move({ x: -114, z: -24 });
    await move({ x: -116, z: -20 });
    const attack = () =>
      command({
        requestId: randomUUID(),
        expectedVersion: island().stateVersion,
        action: GameAction.ATTACK_WILDLIFE,
        target: 'cave_bear',
        x: -116,
        z: -20,
      });
    const hit = await service.execute('account-1', attack());
    expect(hit.state.wildlife.cave_bear.health).toBe(70);
    expect(hit.state.vitals.stamina).toBe(88);
    expect(hit.state.flags.ex06_defend).toBe(true);
    expect(hit.state.quests.EX06.objectiveStep).toBe(3);
    await expect(service.execute('account-1', attack())).rejects.toMatchObject({
      code: 'ATTACK_COOLDOWN',
    });
    await service.heartbeat('account-1');
    await service.tickWildlife('account-1');
    advance(1_000);
    await service.tickWildlife('account-1');
    expect(island().state.wildlifeClock.attackCooldown).toBe(0);
    expect(
      (await service.execute('account-1', attack())).state.wildlife.cave_bear
        .health,
    ).toBe(50);
    await move({ x: -114, z: -29 });
    await move({ x: -114, z: -39 });
    await expect(act('ex06_retreat')).rejects.toMatchObject({
      code: 'ALREADY_COMPLETED',
    });
    const survey = await act('ex06_survey');
    expect(survey.state.flags.ex06_survey).toBe(true);
    const report = await act('ex06_report');
    expect(report.state.quests.EX06.status).toBe('COMPLETED');
    expect(report.state.inventory.iron_ore).toBe(2);
    await expect(act('ex06_report')).rejects.toMatchObject({
      code: 'ALREADY_COMPLETED',
    });
    expect(island().state.inventory.iron_ore).toBe(2);
  });
});

describe('EX08 wildlife territory', () => {
  it('unlocks after EX06 and completes the safe detour without attacking', async () => {
    const { service, island, advance } = await createService(true);
    await service.execute('account-1', profileCommand());
    const act = async (target: string) => {
      const point = getInteractionPoint(
        island().state,
        'advance_exploration',
        target,
      )!;
      advance(40_000);
      return service.execute(
        'account-1',
        command({
          requestId: randomUUID(),
          expectedVersion: island().stateVersion,
          action: GameAction.ADVANCE_EXPLORATION,
          target,
          x: point.x,
          z: point.z,
        }),
      );
    };
    await expect(act('ex08_start')).rejects.toMatchObject({
      code: 'QUEST_NOT_ACTIVE',
    });
    island().state.quests.EX06 = {
      status: 'COMPLETED',
      objectiveStep: 5,
      data: {},
    };
    await expect(act('ex08_report')).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
    });
    await act('ex08_start');
    await expect(act('ex08_report')).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
    });
    advance(30_000);
    expect(
      (await service.trackMove('account-1', { x: -103, z: -39 })).accepted,
    ).toBe(true);
    await act('ex08_avoid');
    island().state.inventory = { stone_axe: 24 };
    await expect(act('ex08_report')).rejects.toMatchObject({
      code: 'INVENTORY_FULL',
    });
    expect(island().state.flags.ex08_report).not.toBe(true);
    island().state.inventory = {};
    const result = await act('ex08_report');
    expect(result.state.quests.EX08).toMatchObject({
      status: 'COMPLETED',
      objectiveStep: 3,
      data: {
        completedObjectiveIds: ['ex08_start', 'ex08_avoid', 'ex08_report'],
      },
    });
    expect(result.state.inventory).toMatchObject({ cloth: 2, rope: 1 });
    await expect(act('ex08_report')).rejects.toMatchObject({
      code: 'ALREADY_COMPLETED',
    });
    expect(island().state.inventory).toEqual({ cloth: 2, rope: 1 });
  });

  it('records a real defensive strike and preserves unclaimed hide across respawn and a full bag', async () => {
    const { service, island, advance } = await createService(true);
    await service.execute('account-1', profileCommand());
    island().state.quests.Q11.status = 'COMPLETED';
    island().state.quests.EX06 = {
      status: 'COMPLETED',
      objectiveStep: 5,
      data: {},
    };
    island().state.equipment.hand = 'stone_axe';
    const act = async (target: string) => {
      const point = getInteractionPoint(
        island().state,
        'advance_exploration',
        target,
      )!;
      advance(40_000);
      return service.execute(
        'account-1',
        command({
          requestId: randomUUID(),
          expectedVersion: island().stateVersion,
          action: GameAction.ADVANCE_EXPLORATION,
          target,
          x: point.x,
          z: point.z,
        }),
      );
    };
    await act('ex08_start');
    for (const point of [
      { x: -103, z: -39 },
      { x: -114, z: -39 },
      { x: -114, z: -29 },
      { x: -116, z: -20 },
    ]) {
      advance(30_000);
      expect((await service.trackMove('account-1', point)).accepted).toBe(true);
    }
    island().state.wildlife.cave_bear.health = 20;
    const hit = await service.execute(
      'account-1',
      command({
        requestId: randomUUID(),
        expectedVersion: island().stateVersion,
        action: GameAction.ATTACK_WILDLIFE,
        target: 'cave_bear',
        x: -116,
        z: -20,
      }),
    );
    expect(hit.state.flags.ex08_defend).toBe(true);
    expect(hit.state.quests.EX08.objectiveStep).toBe(2);
    expect(hit.state.wildlife.cave_bear.phase).toBe('defeated');
    island().state.inventory = { stone_axe: 24 };
    await expect(act('ex08_loot')).rejects.toMatchObject({
      code: 'INVENTORY_FULL',
    });
    island().state.wildlife.cave_bear.phase = 'patrol';
    island().state.wildlife.cave_bear.health = 90;
    island().state.inventory = {};
    expect((await act('ex08_loot')).state.inventory.thick_hide).toBe(1);
    await expect(act('ex08_loot')).rejects.toMatchObject({
      code: 'ALREADY_COMPLETED',
    });
    advance(30_000);
    expect(
      (await service.trackMove('account-1', { x: -114, z: -29 })).accepted,
    ).toBe(true);
    advance(30_000);
    expect(
      (await service.trackMove('account-1', { x: -114, z: -39 })).accepted,
    ).toBe(true);
    await expect(act('ex08_avoid')).rejects.toMatchObject({
      code: 'ALREADY_COMPLETED',
    });
    const report = await act('ex08_report');
    expect(report.state.quests.EX08).toMatchObject({
      status: 'COMPLETED',
      objectiveStep: 3,
    });
    expect(report.state.inventory).toEqual({
      thick_hide: 1,
      cloth: 2,
      rope: 1,
    });
    island().state.islandLevel = 18;
    island().state.structures.push('workshop');
    island().state.inventory.rope = 2;
    const workshop = getInteractionPoint(
      island().state,
      'craft_item',
      'warm_coat_hide',
    )!;
    const craft = (x: number, z: number) =>
      command({
        requestId: randomUUID(),
        expectedVersion: island().stateVersion,
        action: GameAction.CRAFT_ITEM,
        target: 'warm_coat_hide',
        x,
        z,
      });
    await expect(
      service.execute('account-1', craft(0, 0)),
    ).rejects.toMatchObject({
      code: 'OUT_OF_RANGE',
    });
    advance(30_000);
    const crafted = await service.execute(
      'account-1',
      craft(workshop.x, workshop.z),
    );
    expect(crafted.state.inventory.warm_coat).toBe(1);
    expect(crafted.state.inventory.thick_hide).toBe(0);
  });
});

describe('EX07 cave journal', () => {
  it('requires a lantern and saves two cave markers before exit', async () => {
    const { service, island, advance } = await createService(true);
    await service.execute('account-1', profileCommand());
    island().state.quests.Q13.status = 'COMPLETED';
    const run = async (target: string) => {
      const point = getInteractionPoint(
        island().state,
        'advance_exploration',
        target,
      )!;
      advance(40_000);
      return service.execute(
        'account-1',
        command({
          requestId: randomUUID(),
          expectedVersion: island().stateVersion,
          action: GameAction.ADVANCE_EXPLORATION,
          target,
          x: point.x,
          z: point.z,
        }),
      );
    };
    await expect(run('ex07_prepare')).rejects.toMatchObject({
      code: 'QUEST_NOT_ACTIVE',
    });
    island().state.quests.EX06 = {
      status: 'COMPLETED',
      objectiveStep: 1,
      data: {},
    };
    await expect(run('ex07_prepare')).rejects.toMatchObject({
      code: 'TOOL_REQUIRED',
    });
    island().state.islandLevel = 13;
    island().state.inventory = { wood: 2, fiber: 2, charcoal: 1 };
    await service.execute(
      'account-1',
      command({
        requestId: randomUUID(),
        expectedVersion: island().stateVersion,
        action: GameAction.CRAFT_ITEM,
        target: 'cave_lantern',
      }),
    );
    expect(island().state.equipment.hand).toBe('cave_lantern');
    await run('ex07_prepare');
    for (const point of [
      { x: -114, z: -39 },
      { x: -114, z: -29 },
      { x: -114, z: -20 },
    ]) {
      advance(10_000);
      expect((await service.trackMove('account-1', point)).accepted).toBe(true);
    }
    await run('ex07_mark_b');
    await expect(run('ex07_copy')).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
    });
    await run('ex07_mark_a');
    const copied = await run('ex07_copy');
    expect(copied.state.questItems.cave_water_notes).toBe(1);
    delete island().state.questItems.cave_water_notes;
    expect(
      (await service.getSnapshot('account-1')).state.questItems,
    ).toHaveProperty('cave_water_notes', 1);
    for (const point of [
      { x: -114, z: -29 },
      { x: -114, z: -39 },
      { x: -103, z: -39 },
    ]) {
      advance(10_000);
      expect((await service.trackMove('account-1', point)).accepted).toBe(true);
    }
    const exited = await run('ex07_exit');
    expect(exited.state.quests.EX07).toMatchObject({
      status: 'COMPLETED',
      objectiveStep: 5,
    });
    await expect(run('ex07_exit')).rejects.toMatchObject({
      code: 'ALREADY_COMPLETED',
    });
  });

  it('lets old EX07 saves discuss the notes and claim ore once without changing Q29', async () => {
    const { service, island, advance } = await createService(true);
    await service.execute('account-1', profileCommand());
    const run = async (target: string, requestId = randomUUID()) => {
      const point = getInteractionPoint(
        island().state,
        'advance_exploration',
        target,
      )!;
      advance(40_000);
      return service.execute(
        'account-1',
        command({
          requestId,
          expectedVersion: island().stateVersion,
          action: GameAction.ADVANCE_EXPLORATION,
          target,
          x: point.x,
          z: point.z,
        }),
      );
    };
    await expect(run('ex07_discuss')).rejects.toMatchObject({
      code: 'QUEST_NOT_ACTIVE',
    });
    island().state.quests.EX07 = {
      status: 'COMPLETED',
      objectiveStep: 5,
      data: {},
    };
    island().state.quests.Q29.status = 'COMPLETED';
    island().state.flags.q29_policy = 'PRESERVE';
    await expect(run('ex07_reward')).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
    });
    Object.assign(island().state.flags, {
      q28_drill: true,
      q28Assignments: ['linh:shelter'],
    });
    await expect(run('ex07_discuss')).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
    });
    expect(island().state.flags.ex07_discuss).not.toBe(true);
    island().state.flags.q28_repair = true;
    island().state.inventory = { stone_axe: 24 };
    const discussion = await run('ex07_discuss');
    expect(discussion.state.flags.ex07_discuss).toBe(true);
    expect(discussion.state.quests.EX07).toMatchObject({
      status: 'COMPLETED',
      objectiveStep: 5,
    });
    expect(discussion.state.questItems.cave_water_notes).toBe(1);
    await expect(run('ex07_discuss')).rejects.toMatchObject({
      code: 'ALREADY_COMPLETED',
    });
    await expect(run('ex07_reward')).rejects.toMatchObject({
      code: 'INVENTORY_FULL',
    });
    expect(island().state.flags.ex07_reward).not.toBe(true);
    island().state.inventory = { iron_ore: 3 };
    const requestId = randomUUID();
    const reward = await run('ex07_reward', requestId);
    expect(reward.state.inventory.iron_ore).toBe(5);
    expect(reward.state.flags).toMatchObject({
      ex07_reward: true,
      q29_policy: 'PRESERVE',
    });
    const replay = await run('ex07_reward', requestId);
    expect(replay.stateVersion).toBe(reward.stateVersion);
    await expect(run('ex07_reward')).rejects.toMatchObject({
      code: 'ALREADY_COMPLETED',
    });
    expect(island().state.inventory.iron_ore).toBe(5);
    expect(island().state.quests.Q29.status).toBe('COMPLETED');
  });

  it('lets An discuss the notes only when she is available, without changing Q29', async () => {
    const { service, island, advance } = await createService(true);
    await service.execute('account-1', profileCommand());
    const run = async (target: string, requestId = randomUUID()) => {
      const point = getInteractionPoint(
        island().state,
        'advance_exploration',
        target,
      )!;
      advance(40_000);
      return service.execute(
        'account-1',
        command({
          requestId,
          expectedVersion: island().stateVersion,
          action: GameAction.ADVANCE_EXPLORATION,
          target,
          x: point.x,
          z: point.z,
        }),
      );
    };
    island().state.quests.EX07 = {
      status: 'COMPLETED',
      objectiveStep: 5,
      data: {},
    };
    island().state.quests.Q29.status = 'COMPLETED';
    island().state.flags.q29_policy_choice = 'PRESERVE';
    await expect(run('ex07_discuss_an')).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
    });
    island().state.flags.ex07_discuss = true;
    await expect(run('ex07_discuss_an')).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
      params: { requirement: 'q14_talk' },
    });
    island().state.quests.Q14.status = 'COMPLETED';
    Object.assign(island().state.flags, {
      q28_drill: true,
      q28Assignments: ['an:medical'],
    });
    await expect(run('ex07_discuss_an')).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
      params: { requirement: 'an_available' },
    });
    island().state.flags.q28_repair = true;
    island().state.gardener = {
      person: 'an',
      plot: 'camp',
      travelSeconds: 10,
      preparationSeconds: 0,
      status: 'traveling',
    };
    await expect(run('ex07_discuss_an')).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
      params: { requirement: 'an_available' },
    });
    island().state.gardener!.status = 'finished';
    await expect(run('ex07_discuss_an')).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
      params: { requirement: 'an_available' },
    });
    island().state.gardener!.status = 'traveling';
    island().state.gardener!.paused = true;
    const requestId = randomUUID();
    const discussed = await run('ex07_discuss_an', requestId);
    expect(discussed.state.flags).toMatchObject({
      ex07_discuss_an: true,
      q29_policy_choice: 'PRESERVE',
    });
    expect(discussed.state.gardener).toMatchObject({
      person: 'an',
      paused: true,
      travelSeconds: 10,
    });
    expect((await run('ex07_discuss_an', requestId)).stateVersion).toBe(
      discussed.stateVersion,
    );
    await expect(run('ex07_discuss_an')).rejects.toMatchObject({
      code: 'ALREADY_COMPLETED',
    });
  });
});

describe('EX10 water journal', () => {
  it('requires its prerequisites, preserves both observations and keeps the journal protected', async () => {
    const { service, island, advance } = await createService(true);
    await service.execute('account-1', profileCommand());
    const run = async (target: string, requestId = randomUUID()) => {
      const point = getInteractionPoint(
        island().state,
        'advance_exploration',
        target,
      );
      advance(40_000);
      return service.execute(
        'account-1',
        command({
          requestId,
          expectedVersion: island().stateVersion,
          action: GameAction.ADVANCE_EXPLORATION,
          target,
          x: point?.x,
          z: point?.z,
        }),
      );
    };
    island().state.quests.Q20.status = 'COMPLETED';
    island().state.quests.EX02 = {
      status: 'COMPLETED',
      objectiveStep: 4,
      data: {},
    };
    await expect(run('ex10_start')).rejects.toMatchObject({
      code: 'QUEST_NOT_ACTIVE',
    });
    island().state.quests.EX07 = {
      status: 'COMPLETED',
      objectiveStep: 1,
      data: {},
    };
    island().state.quests.Q29.status = 'COMPLETED';
    await run('ex10_start');
    await expect(run('ex10_mark_east')).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
      params: { requirement: 'survey_linh_missing' },
    });
    island().state.quests.Q03.status = 'COMPLETED';
    island().state.quests.Q14.status = 'COMPLETED';
    await run('ex10_leave');
    await expect(run('ex10_mark_east')).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
      params: { requirement: 'survey_team' },
    });
    await run('ex10_join');
    island().state.flags.q28_drill = true;
    island().state.flags.q28Assignments = ['linh:shelter'];
    await expect(run('ex10_mark_east')).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
      params: { requirement: 'survey_linh_drill' },
    });
    island().state.flags.q28_repair = true;
    island().state.gardener = {
      person: 'an',
      plot: 'camp',
      status: 'traveling',
      travelSeconds: 10,
      preparationSeconds: 0,
    };
    await expect(run('ex10_mark_east')).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
      params: { requirement: 'survey_an_busy' },
    });
    island().state.gardener!.paused = true;
    await run('ex10_mark_east');
    await expect(run('ex10_record')).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
    });
    await run('ex10_mark_west');
    const recorded = await run('ex10_record');
    expect(recorded.state.questItems).toMatchObject({
      cave_water_notes: 1,
      water_level_journal: 1,
    });
    delete island().state.questItems.water_level_journal;
    expect(
      (await service.getSnapshot('account-1')).state.questItems,
    ).toHaveProperty('water_level_journal', 1);
    const requestId = randomUUID();
    const shared = await run('ex10_share', requestId);
    expect(shared.state.quests.EX10).toMatchObject({
      status: 'COMPLETED',
      objectiveStep: 5,
    });
    const replay = await run('ex10_share', requestId);
    expect(replay.stateVersion).toBe(shared.stateVersion);
    await expect(run('ex10_share')).rejects.toMatchObject({
      code: 'ALREADY_COMPLETED',
    });
  });
});

describe('EX01 exploration', () => {
  it('unlocks after Q03, saves each step and awards the reward only once', async () => {
    const { service, island, advance } = await createService(true);
    await service.execute('account-1', profileCommand());
    const run = async (target: string) => {
      const state = island().state;
      const point = getInteractionPoint(state, 'advance_exploration', target)!;
      advance(30_000);
      return service.execute(
        'account-1',
        command({
          requestId: randomUUID(),
          expectedVersion: island().stateVersion,
          action: GameAction.ADVANCE_EXPLORATION,
          target,
          x: point.x,
          z: point.z,
        }),
      );
    };
    await expect(run('ex01_start')).rejects.toMatchObject({
      code: 'QUEST_NOT_ACTIVE',
    });
    island().state.quests.Q03.status = 'COMPLETED';
    await run('ex01_start');
    await expect(run('ex01_mark')).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
    });
    await run('ex01_track_b');
    const checkpoint = await service.getSnapshot('account-1');
    expect(checkpoint.state.quests.EX01).toMatchObject({
      status: 'ACTIVE',
      objectiveStep: 2,
    });
    await run('ex01_track_a');
    await run('ex01_mark');
    island().state.inventory = { stone_axe: 24 };
    await expect(run('ex01_complete')).rejects.toMatchObject({
      code: 'INVENTORY_FULL',
    });
    expect(island().state.flags.ex01_complete).toBeUndefined();
    island().state.inventory = {};
    const point = getInteractionPoint(
      island().state,
      'advance_exploration',
      'ex01_complete',
    )!;
    const completionCommand = command({
      requestId: randomUUID(),
      expectedVersion: island().stateVersion,
      action: GameAction.ADVANCE_EXPLORATION,
      target: 'ex01_complete',
      x: point.x,
      z: point.z,
    });
    advance(30_000);
    const completed = await service.execute('account-1', completionCommand);
    expect(completed.state.quests.EX01).toMatchObject({
      status: 'COMPLETED',
      objectiveStep: 5,
    });
    expect(completed.state.inventory).toMatchObject({ wood: 2, stone: 2 });
    const replay = await service.execute('account-1', completionCommand);
    expect(replay.stateVersion).toBe(completed.stateVersion);
    expect(replay.state.inventory).toMatchObject({ wood: 2, stone: 2 });
    await expect(run('ex01_complete')).rejects.toMatchObject({
      code: 'ALREADY_COMPLETED',
    });
    expect(island().state.inventory).toMatchObject({ wood: 2, stone: 2 });
  });

  it('places both observations inside the island near every rescue bag', () => {
    for (const region of [
      'north',
      'south',
      'east',
      'west',
      'center',
    ] as const) {
      const state = createInitialIslandState();
      state.profile = { gender: 'female', landingRegion: region };
      const a = getInteractionPoint(
        state,
        'advance_exploration',
        'ex01_track_a',
      )!;
      const b = getInteractionPoint(
        state,
        'advance_exploration',
        'ex01_track_b',
      )!;
      expect(isInsideIsland(a.x, a.z)).toBe(true);
      expect(isInsideIsland(b.x, b.z)).toBe(true);
      expect(distance(a, b)).toBeGreaterThan(5);
      expect(distance(a, starterCachePosition(region))).toBeLessThan(5);
    }
  });
});

describe('expanded island compatibility', () => {
  it('retains existing resource IDs and positions outside the lagoon', () => {
    const relocated = new Set([
      'tree-144',
      'tree-145',
      'tree-146',
      'tree-150',
      'tree-155',
      'tree-156',
      'tree-165',
      'tree-167',
      'tree-168',
      'tree-171',
      'tree-174',
      'tree-176',
      'tree-178',
    ]);
    const fingerprint = createHash('sha256')
      .update(
        JSON.stringify(
          RESOURCE_NODES.slice(0, 318).filter(
            (node) => !relocated.has(node.id),
          ),
        ),
      )
      .digest('hex');
    expect(fingerprint).toBe(
      'd5425f50a070f3028764e13f3f23cdb43701c279468dc8b02f09ab7cbbfe5d9f',
    );
    expect(
      RESOURCE_NODES.filter((node) => relocated.has(node.id)),
    ).toHaveLength(13);
  });
});

describe('EX02 lake discovery', () => {
  it('unlocks after Q06 without Duy and persists each step in order', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    const run = async (target: string) => {
      const point = getInteractionPoint(
        island().state,
        'advance_exploration',
        target,
      )!;
      advance(30_000);
      return service.execute(
        'account-1',
        command({
          requestId: randomUUID(),
          expectedVersion: island().stateVersion,
          action: GameAction.ADVANCE_EXPLORATION,
          target,
          x: point.x,
          z: point.z,
        }),
      );
    };
    await expect(run('ex02_start')).rejects.toMatchObject({
      code: 'QUEST_NOT_ACTIVE',
    });
    island().state.quests.Q06.status = 'COMPLETED';
    await run('ex02_start');
    await expect(run('ex02_mark')).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
    });
    await run('ex02_lake');
    expect(
      (await service.getSnapshot('account-1')).state.quests.EX02,
    ).toMatchObject({
      status: 'ACTIVE',
      objectiveStep: 2,
    });
    await run('ex02_mark');
    const finished = await run('ex02_sample');
    expect(finished.state.quests.EX02).toMatchObject({
      status: 'COMPLETED',
      objectiveStep: 4,
    });
    expect(finished.state.flags.duyJoined).not.toBe(true);
    await expect(run('ex02_sample')).rejects.toMatchObject({
      code: 'ALREADY_COMPLETED',
    });
  });
});

describe('EX09 native garden', () => {
  it.each(['west', 'east'] as const)(
    'supports the %s plot and recovers a lost seed',
    async (plot) => {
      const { service, island, advance } = await createService();
      await service.execute('account-1', profileCommand());
      const state = island().state;
      state.islandLevel = 15;
      state.quests.Q14.status = 'COMPLETED';
      state.quests.EX05 = { status: 'COMPLETED', objectiveStep: 4, data: {} };
      Object.assign(state.flags, {
        campChosen: true,
        campRegion: 'north',
        duyJoined: true,
        anRescued: true,
        ex05_start: true,
        ex05_complete: true,
      });
      state.inventory = { garden_hoe: 1, clean_water: 1 };
      const run = async (
        action: GameAction,
        target?: string,
        choice?: string,
      ) => {
        const point = getInteractionPoint(
          island().state,
          action,
          target,
          choice,
        );
        advance(40_000);
        return service.execute(
          'account-1',
          command({
            requestId: randomUUID(),
            expectedVersion: island().stateVersion,
            action,
            target,
            choice,
            ...(point ? { x: point.x, z: point.z } : {}),
          }),
        );
      };
      await run(GameAction.ADVANCE_EXPLORATION, 'ex09_start');
      await run(GameAction.ADVANCE_EXPLORATION, 'ex09_sample');
      delete island().state.inventory.native_seed;
      await run(GameAction.ADVANCE_EXPLORATION, 'ex09_sample');
      delete island().state.inventory.garden_hoe;
      island().state.gardener = {
        person: 'duy',
        plot: 'camp',
        travelSeconds: 0,
        preparationSeconds: 0,
        status: 'preparing',
      };
      await expect(
        run(GameAction.ADVANCE_EXPLORATION, 'ex09_plot', plot),
      ).rejects.toMatchObject({ code: 'TOOL_REQUIRED' });
      island().state.gardener = null;
      island().state.inventory.garden_hoe = 1;
      await run(GameAction.ADVANCE_EXPLORATION, 'ex09_plot', plot);
      await run(GameAction.ASSIGN_GARDENER, 'native', 'an');
      expect(island().state.flags.ex09_plot_choice).toBe(plot);
      expect(island().state.gardener).toMatchObject({
        plot: 'native',
        status: 'traveling',
      });
      await service.heartbeat('account-1');
      advance(300_000);
      await service.heartbeat('account-1');
      expect(island().state.nativeFarm.planted).toBe(false);
      for (let i = 0; i < 100; i++) {
        advance(20_000);
        await service.heartbeat('account-1');
      }
      expect(island().state.gardener?.status).toBe('finished');
      await expect(
        run(GameAction.COLLECT_GARDENER_OUTPUT),
      ).rejects.toMatchObject({ code: 'INVALID_TARGET' });
      const harvest = await run(GameAction.COLLECT_GARDENER_OUTPUT, 'native');
      expect(harvest.state.inventory).toMatchObject({
        garden_hoe: 1,
        native_seed: 2,
        raw_food: 3,
      });
      const completed = await run(
        GameAction.ADVANCE_EXPLORATION,
        'ex09_complete',
      );
      expect(completed.state.quests.EX09.status).toBe('COMPLETED');
      expect(completed.state.inventory).toMatchObject({ seed: 1, meal: 1 });
      await expect(
        run(GameAction.ADVANCE_EXPLORATION, 'ex09_complete'),
      ).rejects.toMatchObject({ code: 'ALREADY_COMPLETED' });
    },
  );
});

describe('EX05 garden care', () => {
  it.each([
    ['duy', 'camp'],
    ['an', 'native'],
  ] as const)(
    'pauses %s on the %s plot without consuming progress or overriding drills',
    async (person, plot) => {
      const { service, island, advance } = await createService(true);
      await service.execute('account-1', profileCommand());
      const state = island().state;
      Object.assign(state.flags, {
        campChosen: true,
        campRegion: 'north',
        duyJoined: true,
        anRescued: true,
      });
      state.gardener = {
        person,
        plot,
        travelSeconds: plot === 'native' ? 8 : 0,
        preparationSeconds: 5,
        status: plot === 'native' ? 'traveling' : 'preparing',
      };
      const point = getInteractionPoint(state, 'set_gardener_paused')!;
      advance(40_000);
      const run = (choice: string, requestId = randomUUID()) =>
        service.execute(
          'account-1',
          command({
            requestId,
            expectedVersion: island().stateVersion,
            action: GameAction.SET_GARDENER_PAUSED,
            choice,
            x: point.x,
            z: point.z,
          }),
        );
      await expect(run('invalid')).rejects.toMatchObject({
        code: 'INVALID_CHOICE',
      });
      await service.heartbeat('account-1');
      const pauseId = randomUUID();
      const paused = await run('pause', pauseId);
      expect((await run('pause', pauseId)).stateVersion).toBe(
        paused.stateVersion,
      );
      await expect(run('pause')).rejects.toMatchObject({
        code: 'PREREQUISITE_REQUIRED',
      });
      advance(10_000);
      await service.heartbeat('account-1');
      expect(island().state.gardener).toMatchObject({
        paused: true,
        travelSeconds: plot === 'native' ? 8 : 0,
        preparationSeconds: 5,
      });
      advance(7_000);
      await run('resume');
      advance(3_000);
      await service.heartbeat('account-1');
      expect(island().state.gardener).toMatchObject({
        paused: false,
        travelSeconds: plot === 'native' ? 5 : 0,
        preparationSeconds: plot === 'native' ? 5 : 8,
      });
      Object.assign(island().state.flags, {
        q28_drill: true,
        q28Assignments: [`${person}:shelter`],
      });
      await run('pause');
      await run('resume');
      expect(island().state.gardener).toMatchObject({
        paused: false,
        status: 'blocked',
        blockedReason: 'drill',
      });
      advance(5_000);
      await service.heartbeat('account-1');
      expect(island().state.gardener?.preparationSeconds).toBe(
        plot === 'native' ? 5 : 8,
      );
      island().state.gardener!.status = 'finished';
      await expect(run('pause')).rejects.toMatchObject({
        code: 'PREREQUISITE_REQUIRED',
      });
    },
  );

  it('lets watered crops grow while paused but waits to finish until resumed', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    const state = island().state;
    state.flags.campRegion = 'north';
    state.farm = { planted: true, watered: true, growthSeconds: 1795 };
    state.gardener = {
      person: 'an',
      plot: 'camp',
      travelSeconds: 0,
      preparationSeconds: 20,
      status: 'growing',
    };
    const point = getInteractionPoint(state, 'set_gardener_paused')!;
    advance(40_000);
    const run = (choice: string) =>
      service.execute(
        'account-1',
        command({
          requestId: randomUUID(),
          expectedVersion: island().stateVersion,
          action: GameAction.SET_GARDENER_PAUSED,
          choice,
          x: point.x,
          z: point.z,
        }),
      );
    await service.heartbeat('account-1');
    await run('pause');
    advance(10_000);
    await service.heartbeat('account-1');
    expect(island().state.farm).toMatchObject({
      planted: true,
      watered: true,
      growthSeconds: 1800,
    });
    expect(island().state.gardener).toMatchObject({
      paused: true,
      status: 'growing',
    });
    const resumed = await run('resume');
    expect(resumed.state.gardener?.status).toBe('finished');
    expect(resumed.state.farm.planted).toBe(false);
  });

  it.each(['camp', 'native'] as const)(
    'does not consume supplies for completed %s garden steps',
    async (plot) => {
      const { service, island, advance } = await createService();
      await service.execute('account-1', profileCommand());
      const state = island().state;
      state.quests.Q08.status = 'COMPLETED';
      Object.assign(state.flags, {
        campChosen: true,
        campRegion: 'north',
        anRescued: true,
        ex05_start: true,
        ex09_plot: true,
        ex09_plot_choice: 'west',
      });
      state.structures.push('garden_bed');
      state.inventory = plot === 'camp' ? { seed: 1 } : {};
      state.equipment.hand = 'garden_hoe';
      state.farm.watered = true;
      state.nativeFarm.planted = true;
      state.nativeFarm.watered = true;
      const point = getInteractionPoint(state, 'assign_gardener', plot, 'an')!;
      advance(40_000);
      const result = await service.execute(
        'account-1',
        command({
          expectedVersion: island().stateVersion,
          action: GameAction.ASSIGN_GARDENER,
          target: plot,
          choice: 'an',
          x: point.x,
          z: point.z,
        }),
      );
      expect(result.state.gardener).toMatchObject({ person: 'an', plot });
      expect(result.state.inventory.clean_water ?? 0).toBe(0);
      expect(result.state.inventory.native_seed ?? 0).toBe(0);
    },
  );

  it.each(['duy', 'an'] as const)(
    'grows and harvests with %s while preserving inputs and the loan',
    async (person) => {
      const { service, island, advance } = await createService();
      await service.execute('account-1', profileCommand());
      const state = island().state;
      state.islandLevel = 10;
      state.quests.Q08.status = 'COMPLETED';
      Object.assign(state.flags, {
        duyJoined: true,
        anRescued: true,
        campChosen: true,
        campRegion: 'north',
      });
      state.structures.push('garden_bed');
      state.inventory = { garden_hoe: 1, seed: 1, clean_water: 1 };
      const run = async (
        action: GameAction,
        target?: string,
        choice?: string,
      ) => {
        const point = getInteractionPoint(
          island().state,
          action,
          target,
          choice,
        );
        advance(30_000);
        return service.execute(
          'account-1',
          command({
            requestId: randomUUID(),
            expectedVersion: island().stateVersion,
            action,
            target,
            choice,
            ...(point ? { x: point.x, z: point.z } : {}),
          }),
        );
      };
      await run(GameAction.ADVANCE_EXPLORATION, 'ex05_start');
      await run(GameAction.ASSIGN_GARDENER, undefined, person);
      expect(island().state.inventory.garden_hoe ?? 0).toBe(0);
      Object.assign(island().state.inventory, {
        branch: 2,
        stone: 2,
        fiber: 1,
      });
      const extraTool = await run(GameAction.CRAFT_ITEM, 'garden_hoe');
      expect(extraTool.state.equipment.hand).toBe('garden_hoe');
      await expect(run(GameAction.PLANT_CROP)).rejects.toMatchObject({
        code: 'CROP_STATE_INVALID',
      });
      await service.heartbeat('account-1');
      advance(300_000);
      await service.heartbeat('account-1');
      expect(island().state.gardener?.preparationSeconds).toBe(0);
      for (let i = 0; i < 91; i++) {
        advance(20_000);
        await service.heartbeat('account-1');
      }
      expect(island().state.gardener?.status).toBe('finished');
      const inventory = island().state.inventory;
      island().state.inventory = { stone_axe: 24 };
      await expect(
        run(GameAction.COLLECT_GARDENER_OUTPUT),
      ).rejects.toMatchObject({ code: 'INVENTORY_FULL' });
      expect(island().state.gardener?.status).toBe('finished');
      island().state.inventory = inventory;
      const collected = await run(GameAction.COLLECT_GARDENER_OUTPUT);
      expect(collected.state.inventory).toMatchObject({
        garden_hoe: 1,
        raw_food: 3,
        seed: 2,
        meal: 1,
      });
      expect(collected.state.quests.EX05.status).toBe('COMPLETED');
      await expect(
        run(GameAction.COLLECT_GARDENER_OUTPUT),
      ).rejects.toMatchObject({ code: 'NO_VILLAGER_OUTPUT' });
    },
  );

  it.each(['duy', 'an'] as const)(
    'reports why %s is blocked, prioritizes drills, and resumes preparation',
    async (person) => {
      const { service, island, advance } = await createService();
      await service.execute('account-1', profileCommand());
      const state = island().state;
      state.gardener = {
        person,
        plot: 'camp',
        travelSeconds: 0,
        preparationSeconds: 5,
        status: 'preparing',
      };
      if (person === 'duy') {
        state.quests.Q23.status = 'ACTIVE';
        state.villager.assignment = 'patrol';
      } else {
        state.quests.Q14.status = 'ACTIVE';
      }
      await service.heartbeat('account-1');
      advance(5_000);
      await service.heartbeat('account-1');
      expect(state.gardener).toMatchObject({
        status: 'blocked',
        blockedReason: person === 'duy' ? 'patrol' : 'rescue',
        preparationSeconds: 5,
      });
      state.flags.q28_drill = true;
      state.flags.q28Assignments = [`${person}:shelter`];
      advance(5_000);
      await service.heartbeat('account-1');
      expect(state.gardener).toMatchObject({
        status: 'blocked',
        blockedReason: 'drill',
        preparationSeconds: 5,
      });
      state.flags.q28_repair = true;
      if (person === 'duy') state.quests.Q23.status = 'COMPLETED';
      else state.flags.q14_deliver = true;
      advance(5_000);
      await service.heartbeat('account-1');
      expect(state.gardener).toMatchObject({
        status: 'preparing',
        preparationSeconds: 10,
      });
      expect(state.gardener).not.toHaveProperty('blockedReason');
    },
  );

  it('refunds reserved supplies and the tool when cancelled before planting', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    const state = island().state;
    state.quests.Q08.status = 'COMPLETED';
    Object.assign(state.flags, {
      duyJoined: true,
      campChosen: true,
      campRegion: 'north',
    });
    state.structures.push('garden_bed');
    state.inventory = { garden_hoe: 1, seed: 1, clean_water: 1 };
    const run = async (
      action: GameAction,
      target?: string,
      choice?: string,
    ) => {
      const point = getInteractionPoint(island().state, action, target, choice);
      advance(30_000);
      return service.execute(
        'account-1',
        command({
          requestId: randomUUID(),
          expectedVersion: island().stateVersion,
          action,
          target,
          choice,
          ...(point ? { x: point.x, z: point.z } : {}),
        }),
      );
    };
    await run(GameAction.ADVANCE_EXPLORATION, 'ex05_start');
    await run(GameAction.ASSIGN_GARDENER, undefined, 'duy');
    await run(GameAction.SET_GARDENER_PAUSED, undefined, 'pause');
    island().state.inventory = { stone_axe: 24 };
    await expect(run(GameAction.STOP_GARDENER)).rejects.toMatchObject({
      code: 'INVENTORY_FULL',
    });
    expect(island().state.gardener).toMatchObject({
      person: 'duy',
      status: 'preparing',
      paused: true,
    });
    expect(island().state.farm.planted).toBe(false);
    expect(island().state.inventory).toEqual({ stone_axe: 24 });
    island().state.inventory = {};
    const stopped = await run(GameAction.STOP_GARDENER);
    expect(stopped.state.inventory).toMatchObject({
      garden_hoe: 1,
      seed: 1,
      clean_water: 1,
    });
    expect(stopped.state.farm.planted).toBe(false);
  });

  it('returns unused water if stopped after sowing but before watering', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    const state = island().state;
    state.quests.Q08.status = 'COMPLETED';
    Object.assign(state.flags, {
      duyJoined: true,
      campChosen: true,
      campRegion: 'north',
    });
    state.structures.push('garden_bed');
    state.inventory = { garden_hoe: 1, seed: 1, clean_water: 1 };
    const run = async (
      action: GameAction,
      target?: string,
      choice?: string,
    ) => {
      const point = getInteractionPoint(island().state, action, target, choice);
      advance(30_000);
      return service.execute(
        'account-1',
        command({
          requestId: randomUUID(),
          expectedVersion: island().stateVersion,
          action,
          target,
          choice,
          ...(point ? { x: point.x, z: point.z } : {}),
        }),
      );
    };
    await run(GameAction.ADVANCE_EXPLORATION, 'ex05_start');
    await run(GameAction.ASSIGN_GARDENER, undefined, 'duy');
    await service.heartbeat('account-1');
    advance(10_000);
    await service.heartbeat('account-1');
    expect(island().state.farm).toMatchObject({
      planted: true,
      watered: false,
    });
    const stopped = await run(GameAction.STOP_GARDENER);
    expect(stopped.state.inventory).toMatchObject({
      garden_hoe: 1,
      clean_water: 1,
    });
    expect(stopped.state.inventory.seed ?? 0).toBe(0);
    expect(stopped.state.farm).toMatchObject({ planted: true, watered: false });
  });
});

describe('EX04 helper assignments', () => {
  it.each([
    ['stone_axe', { branch: 2, stone: 2, fiber: 2 }],
    ['stone_pickaxe', { branch: 3, stone: 3, rope: 2 }],
  ] as const)(
    'crafts an extra %s only after helper work is unlocked and consumes materials once',
    async (tool, inputs) => {
      const { service, island } = await createService(true);
      await service.execute('account-1', profileCommand());
      island().state.islandLevel = 10;
      island().state.equipment.hand = tool;
      island().state.inventory = { ...inputs };
      const craft = command({
        requestId: randomUUID(),
        expectedVersion: 1,
        action: GameAction.CRAFT_ITEM,
        target: tool,
      });
      await expect(service.execute('account-1', craft)).rejects.toMatchObject({
        code: 'TOOL_ALREADY_OWNED',
      });
      island().state.flags.ex04_start = true;
      const crafted = await service.execute('account-1', craft);
      expect(crafted.state.equipment.hand).toBe(tool);
      expect(crafted.state.inventory[tool]).toBe(1);
      for (const item of Object.keys(inputs))
        expect(crafted.state.inventory[item] ?? 0).toBe(0);
      const replay = await service.execute('account-1', craft);
      expect(replay.state.inventory[tool]).toBe(1);
      await expect(
        service.execute(
          'account-1',
          command({
            requestId: randomUUID(),
            expectedVersion: crafted.stateVersion,
            action: GameAction.CRAFT_ITEM,
            target: tool,
          }),
        ),
      ).rejects.toMatchObject({ code: 'INSUFFICIENT_ITEMS' });
      expect(island().state.inventory[tool]).toBe(1);
    },
  );

  it('validates the chosen radius and only assigns a resource inside it', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    const state = island().state;
    state.quests.Q08.status = 'COMPLETED';
    Object.assign(state.flags, {
      duyJoined: true,
      campChosen: true,
      campRegion: 'north',
      ex04_start: true,
    });
    state.structures.push('storage');
    state.inventory.stone_axe = 1;
    const trees = RESOURCE_NODES.filter((node) => node.kind === 'tree');
    const available = trees.find((node) => {
      const gap = distance(node, CAMP_ANCHORS.north);
      return gap > 15 && gap <= 30;
    })!;
    expect(available).toBeDefined();
    for (const tree of trees)
      state.nodes[tree.id] = { used: 1, respawnAt: 100 };
    state.nodes[available.id] = { used: 0, respawnAt: null };
    const run = async (target: string) => {
      const point = getInteractionPoint(
        state,
        'assign_helper',
        target,
        'wood',
      )!;
      advance(30_000);
      return service.execute(
        'account-1',
        command({
          requestId: randomUUID(),
          expectedVersion: island().stateVersion,
          action: GameAction.ASSIGN_HELPER,
          choice: 'wood',
          target,
          x: point.x,
          z: point.z,
        }),
      );
    };
    await expect(run('range_999')).rejects.toMatchObject({
      code: 'INVALID_TARGET',
    });
    await expect(run('range_15')).rejects.toMatchObject({
      code: 'NODE_DEPLETED',
    });
    expect(island().state.inventory.stone_axe).toBe(1);
    expect(island().state.helper).toBeNull();
    const assigned = await run('range_30');
    expect(assigned.state.helper).toMatchObject({
      job: 'wood',
      nodeId: available.id,
    });
    expect(assigned.state.inventory.stone_axe ?? 0).toBe(0);
  });

  it('pauses and resumes without advancing paused time or overriding drill priority', async () => {
    const { service, island, advance } = await createService(true);
    await service.execute('account-1', profileCommand());
    const state = island().state;
    state.quests.Q08.status = 'COMPLETED';
    Object.assign(state.flags, {
      campChosen: true,
      campRegion: 'north',
      duyJoined: true,
      ex04_start: true,
    });
    const node = RESOURCE_NODES.find((candidate) => candidate.kind === 'tree')!;
    state.helper = {
      job: 'wood',
      tool: 'stone_axe',
      nodeId: node.id,
      progressSeconds: 5,
      status: 'working',
    };
    const point = getInteractionPoint(state, 'set_helper_paused')!;
    advance(40_000);
    const run = (choice: string, requestId = randomUUID()) =>
      service.execute(
        'account-1',
        command({
          requestId,
          expectedVersion: island().stateVersion,
          action: GameAction.SET_HELPER_PAUSED,
          choice,
          x: point.x,
          z: point.z,
        }),
      );
    await expect(run('invalid')).rejects.toMatchObject({
      code: 'INVALID_CHOICE',
    });
    await service.heartbeat('account-1');
    const pauseId = randomUUID();
    const paused = await run('pause', pauseId);
    expect(paused.state.helper).toMatchObject({
      paused: true,
      progressSeconds: 5,
      tool: 'stone_axe',
    });
    expect((await run('pause', pauseId)).stateVersion).toBe(
      paused.stateVersion,
    );
    await expect(run('pause')).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
    });
    advance(10_000);
    await service.heartbeat('account-1');
    expect(island().state.helper?.progressSeconds).toBe(5);
    advance(7_000);
    await run('resume');
    advance(3_000);
    await service.heartbeat('account-1');
    expect(island().state.helper).toMatchObject({
      paused: false,
      progressSeconds: 8,
      status: 'working',
    });
    Object.assign(island().state.flags, {
      q28_drill: true,
      q28Assignments: ['duy:shelter'],
    });
    await run('pause');
    await run('resume');
    expect(island().state.helper).toMatchObject({
      paused: false,
      status: 'blocked',
      blockedReason: 'drill',
      progressSeconds: 8,
    });
    advance(5_000);
    await service.heartbeat('account-1');
    expect(island().state.helper?.progressSeconds).toBe(8);
    island().state.flags.q28_repair = true;
    advance(5_000);
    await service.heartbeat('account-1');
    expect(island().state.helper?.progressSeconds).toBe(13);
    island().state.helper!.status = 'finished';
    await expect(run('pause')).rejects.toMatchObject({
      code: 'PREREQUISITE_REQUIRED',
    });
  });

  it('rejects depleted resources without consuming the tool and accepts a regrown nearby node', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    const state = island().state;
    state.quests.Q08.status = 'COMPLETED';
    Object.assign(state.flags, {
      duyJoined: true,
      campChosen: true,
      campRegion: 'north',
      ex04_start: true,
    });
    state.structures.push('storage');
    state.inventory.stone_axe = 1;
    const trees = RESOURCE_NODES.filter((node) => node.kind === 'tree');
    const nearby = trees.find(
      (node) => distance(node, CAMP_ANCHORS.north) <= 60,
    )!;
    for (const tree of trees) {
      state.nodes[tree.id] = { used: 1, respawnAt: 100 };
    }
    const run = async () => {
      const point = getInteractionPoint(
        island().state,
        'assign_helper',
        undefined,
        'wood',
      )!;
      advance(30_000);
      return service.execute(
        'account-1',
        command({
          requestId: randomUUID(),
          expectedVersion: island().stateVersion,
          action: GameAction.ASSIGN_HELPER,
          choice: 'wood',
          x: point.x,
          z: point.z,
        }),
      );
    };
    await expect(run()).rejects.toMatchObject({ code: 'NODE_DEPLETED' });
    expect(island().state.inventory.stone_axe).toBe(1);
    expect(island().state.helper).toBeNull();
    island().state.nodes[nearby.id].respawnAt =
      island().state.clock.activeSeconds;
    const assigned = await run();
    expect(assigned.state.helper).toMatchObject({
      job: 'wood',
      nodeId: nearby.id,
    });
    expect(assigned.state.inventory.stone_axe ?? 0).toBe(0);
  });

  it('reports the current reason for waiting and clears it on resumption', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    const state = island().state;
    const node = RESOURCE_NODES.find((candidate) => candidate.kind === 'tree')!;
    state.helper = {
      job: 'wood',
      tool: 'stone_axe',
      nodeId: node.id,
      progressSeconds: 7,
      status: 'working',
    };
    await service.heartbeat('account-1');
    state.nodes[node.id] = {
      used: 1,
      respawnAt: state.clock.activeSeconds + 40,
    };
    advance(10_000);
    await service.heartbeat('account-1');
    expect(state.helper).toMatchObject({
      status: 'blocked',
      blockedReason: 'node_regrowing',
      progressSeconds: 7,
    });
    state.quests.Q23.status = 'ACTIVE';
    state.villager.assignment = 'patrol';
    advance(10_000);
    await service.heartbeat('account-1');
    expect(state.helper).toMatchObject({
      status: 'blocked',
      blockedReason: 'patrol',
      progressSeconds: 7,
    });
    state.quests.Q23.status = 'COMPLETED';
    advance(20_000);
    await service.heartbeat('account-1');
    expect(state.helper).toMatchObject({
      status: 'working',
      progressSeconds: 27,
    });
    expect(state.helper).not.toHaveProperty('blockedReason');
  });

  it('pauses during Duy’s drill and returns the tool when cancelled', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    const state = island().state;
    state.quests.Q08.status = 'COMPLETED';
    Object.assign(state.flags, {
      duyJoined: true,
      campChosen: true,
      campRegion: 'north',
    });
    state.structures.push('storage');
    state.inventory.stone_axe = 1;
    const run = async (
      action: GameAction,
      target?: string,
      choice?: string,
    ) => {
      const point = getInteractionPoint(island().state, action, target, choice);
      advance(30_000);
      return service.execute(
        'account-1',
        command({
          requestId: randomUUID(),
          expectedVersion: island().stateVersion,
          action,
          target,
          choice,
          ...(point ? { x: point.x, z: point.z } : {}),
        }),
      );
    };
    await run(GameAction.ADVANCE_EXPLORATION, 'ex04_start');
    await run(GameAction.ASSIGN_HELPER, undefined, 'wood');
    Object.assign(island().state.flags, {
      q28_drill: true,
      q28Assignments: ['duy:shelter'],
    });
    await service.heartbeat('account-1');
    advance(10_000);
    await service.heartbeat('account-1');
    expect(island().state.helper).toMatchObject({
      status: 'blocked',
      blockedReason: 'drill',
      progressSeconds: 0,
    });
    island().state.flags.q28_repair = true;
    advance(10_000);
    await service.heartbeat('account-1');
    expect(island().state.helper).toMatchObject({
      status: 'working',
      progressSeconds: 10,
    });
    expect(island().state.helper).not.toHaveProperty('blockedReason');
    island().state.inventory = { stone_axe: 24 };
    await expect(run(GameAction.STOP_HELPER)).rejects.toMatchObject({
      code: 'INVENTORY_FULL',
    });
    expect(island().state.helper).toMatchObject({
      status: 'working',
      progressSeconds: 10,
    });
    expect(island().state.inventory).toEqual({ stone_axe: 24 });
    island().state.inventory = {};
    const stopped = await run(GameAction.STOP_HELPER);
    expect(stopped.state.helper).toBeNull();
    expect(stopped.state.inventory.stone_axe).toBe(1);
    expect(stopped.state.quests.EX04.status).toBe('ACTIVE');
  });

  it.each([
    ['wood', 'stone_axe'],
    ['stone', 'stone_pickaxe'],
  ] as const)(
    'loans and returns the tool for %s without offline progress',
    async (job, tool) => {
      const { service, island, advance } = await createService();
      await service.execute('account-1', profileCommand());
      const state = island().state;
      state.quests.Q08.status = 'COMPLETED';
      state.flags.duyJoined = true;
      state.flags.campChosen = true;
      state.flags.campRegion = 'north';
      state.structures.push('storage');
      state.equipment.hand = tool;
      state.villager.assignment = 'gather';
      state.villager.workSeconds = 12;
      const run = async (
        action: GameAction,
        target?: string,
        choice?: string,
      ) => {
        const point = getInteractionPoint(
          island().state,
          action,
          target,
          choice,
        );
        advance(30_000);
        return service.execute(
          'account-1',
          command({
            requestId: randomUUID(),
            expectedVersion: island().stateVersion,
            action,
            target,
            choice,
            ...(point ? { x: point.x, z: point.z } : {}),
          }),
        );
      };
      await run(GameAction.ADVANCE_EXPLORATION, 'ex04_start');
      await run(GameAction.ASSIGN_HELPER, undefined, job);
      expect(island().state.equipment.hand).toBeNull();
      await expect(
        run(GameAction.ASSIGN_VILLAGER, undefined, 'farm'),
      ).rejects.toMatchObject({ code: 'PREREQUISITE_REQUIRED' });
      await service.heartbeat('account-1');
      advance(300_000);
      await service.heartbeat('account-1');
      expect(island().state.helper?.progressSeconds).toBe(0);
      for (let i = 0; i < 9; i++) {
        advance(10_000);
        await service.heartbeat('account-1');
      }
      expect(island().state.helper?.status).toBe('finished');
      expect(island().state.villager.workSeconds).toBe(12);
      const inventory = island().state.inventory;
      island().state.inventory = { stone_axe: 24 };
      await expect(run(GameAction.COLLECT_HELPER_OUTPUT)).rejects.toMatchObject(
        { code: 'INVENTORY_FULL' },
      );
      expect(island().state.helper?.status).toBe('finished');
      island().state.inventory = inventory;
      const result = await run(GameAction.COLLECT_HELPER_OUTPUT);
      expect(result.state.inventory[tool]).toBe(1);
      expect(result.state.inventory[job]).toBe(5);
      expect(result.state.quests.EX04.status).toBe('COMPLETED');
      expect(result.state.villager.assignment).toBe('gather');
      await expect(run(GameAction.COLLECT_HELPER_OUTPUT)).rejects.toMatchObject(
        { code: 'NO_VILLAGER_OUTPUT' },
      );
    },
  );
});

describe('EX03 fishing', () => {
  it('supports coastal fishing with an independent renewable source', async () => {
    const { service, island, advance } = await createService();
    await service.execute('account-1', profileCommand());
    island().state.quests.EX02 = {
      status: 'COMPLETED',
      objectiveStep: 4,
      data: {},
    };
    island().state.equipment.hand = 'fishing_rod';
    const run = async (target: string) => {
      const point = getInteractionPoint(
        island().state,
        GameAction.FISH,
        target,
      );
      advance(30_000);
      return service.execute(
        'account-1',
        command({
          requestId: randomUUID(),
          expectedVersion: island().stateVersion,
          action: GameAction.FISH,
          target,
          ...(point ? { x: point.x, z: point.z } : {}),
        }),
      );
    };
    await run('lake');
    await run('sea');
    expect(island().state.inventory.raw_fish).toBe(2);
    await expect(run('sea')).rejects.toMatchObject({ code: 'NODE_DEPLETED' });
    for (const region of [
      'north',
      'south',
      'east',
      'west',
      'center',
    ] as const) {
      const point = coastalFishingPosition(region);
      expect(isInsideIsland(point.x, point.z)).toBe(true);
      expect(islandShape(point.x, point.z)).toBeCloseTo(0.89);
    }
  });

  it.each(['share', 'keep'] as const)(
    'supports the %s choice and a renewable fish source',
    async (choice) => {
      const { service, island, advance } = await createService();
      await service.execute('account-1', profileCommand());
      island().state.islandLevel = 6;
      island().state.quests.Q06.status = 'COMPLETED';
      island().state.quests.EX02 = {
        status: 'COMPLETED',
        objectiveStep: 4,
        data: {},
      };
      island().state.flags.campfireLit = true;
      island().state.inventory = { branch: 5, rope: 1 };
      const run = async (
        action: GameAction,
        target?: string,
        selection?: string,
      ) => {
        const point = getInteractionPoint(
          island().state,
          action,
          target,
          selection,
        );
        advance(30_000);
        return service.execute(
          'account-1',
          command({
            requestId: randomUUID(),
            expectedVersion: island().stateVersion,
            action,
            target,
            choice: selection,
            ...(point ? { x: point.x, z: point.z } : {}),
          }),
        );
      };
      await expect(run(GameAction.FISH)).rejects.toMatchObject({
        code: 'TOOL_REQUIRED',
      });
      await run(GameAction.ADVANCE_EXPLORATION, 'ex03_start');
      await run(GameAction.CRAFT_ITEM, 'fishing_rod');
      await run(GameAction.FISH);
      await expect(run(GameAction.FISH)).rejects.toMatchObject({
        code: 'NODE_DEPLETED',
      });
      await run(GameAction.CRAFT_ITEM, 'cooked_fish');
      const completed = await run(
        GameAction.ADVANCE_EXPLORATION,
        'ex03_complete',
        choice,
      );
      expect(completed.state.quests.EX03).toMatchObject({
        status: 'COMPLETED',
        objectiveStep: 5,
      });
      expect(completed.state.inventory.fiber).toBe(2);
      expect(completed.state.inventory.cooked_fish ?? 0).toBe(
        choice === 'keep' ? 1 : 0,
      );
      await expect(
        run(GameAction.ADVANCE_EXPLORATION, 'ex03_complete', choice),
      ).rejects.toMatchObject({ code: 'ALREADY_COMPLETED' });
      island().state.clock.activeSeconds += 60;
      const inventory = island().state.inventory;
      island().state.inventory = { stone_axe: 24 };
      await expect(run(GameAction.FISH)).rejects.toMatchObject({
        code: 'INVENTORY_FULL',
      });
      expect(island().state.flags.lakeFishReadyAt).toBe(60);
      island().state.inventory = inventory;
      await run(GameAction.FISH);
      expect(island().state.inventory.raw_fish).toBe(1);
      expect(island().state.quests.EX03.status).toBe('COMPLETED');
    },
  );
});

async function createService(storeCommands = false) {
  let now = 5_000_000;
  let island = Object.assign(new IslandStateEntity(), {
    accountId: 'account-1',
    stateVersion: 0,
    islandLevel: 1,
    state: createInitialIslandState(),
    updatedAt: new Date(now),
  });
  const islandRepository = {
    findOne: () => island,
    findOneBy: () => island,
    save: (next: IslandStateEntity) => (island = next),
  };
  const savedCommands = new Map<string, Partial<GameCommandEntity>>();
  const commandRepository = {
    create: (value: Partial<GameCommandEntity>) => value,
    findOneBy: ({ requestId }: { requestId: string }) =>
      storeCommands ? (savedCommands.get(requestId) ?? null) : null,
    save: (value: Partial<GameCommandEntity>) => {
      if (storeCommands && value.requestId)
        savedCommands.set(value.requestId, value);
      return value;
    },
  };
  const manager = {
    getRepository: (entity: unknown): unknown =>
      entity === IslandStateEntity ? islandRepository : commandRepository,
  };
  const module = await Test.createTestingModule({
    providers: [
      GameService,
      PlayerPositionService,
      { provide: GameClock, useValue: { now: () => now } },
      {
        provide: getRepositoryToken(IslandStateEntity),
        useValue: islandRepository,
      },
      {
        provide: getDataSourceToken(),
        useValue: {
          transaction: (callback: (value: unknown) => Promise<unknown>) =>
            callback(manager),
        },
      },
    ],
  }).compile();
  return {
    service: module.get(GameService),
    positions: module.get(PlayerPositionService),
    island: () => island,
    advance: (milliseconds: number) => {
      now += milliseconds;
    },
  };
}

function profileCommand(): GameCommandDto {
  return command({
    requestId: '11111111-1111-4111-8111-111111111111',
    expectedVersion: 0,
    action: GameAction.CHOOSE_PROFILE,
    gender: 'female',
    landingRegion: 'north',
  });
}

function command(values: Partial<GameCommandDto>): GameCommandDto {
  return Object.assign(new GameCommandDto(), values);
}
