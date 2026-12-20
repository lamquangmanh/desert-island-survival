import { Injectable } from '@nestjs/common';
import {
  badRequest,
  conflict,
  notFound,
  unprocessable,
} from '../common/api-error';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { GameCommandEntity } from '../database/entities/game-command.entity';
import { IslandStateEntity } from '../database/entities/island-state.entity';
import {
  normalizeIslandState,
  type GameSnapshot,
  type IslandState,
} from './island-state';
import {
  EQUIPMENT_SLOTS,
  INVENTORY_SLOTS,
  ITEMS,
  MEDICAL_STATION_HEAL,
  RECIPES,
  itemDefinition,
  usedSlots,
  type EquipmentSlot,
} from './items';
import { GameAction } from './game-action';
import { measurePower } from './power-grid';
import {
  coreCartPosition,
  isCoreCartActive,
  planCoreCart,
  saveCoreCart,
} from './core-cart';
import {
  DEFAULT_HELPER_RANGE,
  availableHelperNode,
  canCraftExtraHelperTool,
  gardenerHarvest,
  gardenerRefund,
  helperHarvest,
  isHelperRange,
} from './helper-assignments';
import {
  CARGO_SLOTS,
  isVoyageMove,
  isVoyageSteering,
  parseVoyagePhysicsInput,
  VOYAGE_DESTINATION,
  VOYAGE_HARBOR,
  VOYAGE_HEIGHT,
  VOYAGE_MOVE_INTERVAL_MS,
  VOYAGE_STEERING,
  VOYAGE_STEP,
  VOYAGE_WIDTH,
  voyagePathHazard,
  voyagePhysicsStep,
} from './voyage';
import {
  CHAPTER_QUESTS,
  CROP_GROWTH_SECONDS,
  DRILL_MAX_ASSIGNEES,
  DRILL_ROLES,
  DRILL_VILLAGERS,
  EX07_SURVEY_REWARD,
  GREENHOUSE_GROWTH_SECONDS,
  PROTECTED_RECORDS,
  Q13_JOURNAL,
  TOWER_TRIP_THRESHOLD,
  chapterStep,
  chapterStepApplies,
  isAnBusyInGarden,
  isVillagerOnDrill,
  q22DiveActive,
  q22NeedsRaft,
  villagerJoined,
  waterSurveyUnavailable,
} from './chapter-quests';
import type { GameCommandDto } from './dto/game-command.dto';
import { GameClock } from './game-clock';
import {
  advanceWildlife,
  canObserveWildlife,
  createWildlifePopulation,
  dodgeWildlife,
  DEFENSIVE_WILDLIFE,
  strikeWildlife,
} from './defensive-wildlife';
import {
  advanceIncapacitation,
  beginIncapacitation,
  recoverDroppedItems,
} from './incapacitation';
import {
  PlayerPositionService,
  type MoveResult,
} from './player-position.service';
import {
  CAMP_ANCHORS,
  HELPER_WORK_SECONDS,
  LATER_QUEST_POINTS,
  MINE_COLLIDERS,
  canWalkLagoonStep,
  campRegionOf,
  distance,
  getInteractionPoint,
  hasFloodLeadMarker,
  isInsideRaftArea,
  isInsideIsland,
  isWesternCliffFallZone,
  LANDING_POSITIONS,
  NATIVE_PLOTS,
  RESOURCE_KINDS,
  RESOURCE_NODE_BY_ID,
  type Point,
} from './world-layout';

// Covers the last movement update still in flight when the player interacts.
const INTERACTION_TOLERANCE = 0.75;

function elapsedSinceResume(
  elapsed: number,
  now: number,
  resumedAt?: number,
): number {
  return resumedAt === undefined
    ? elapsed
    : Math.min(elapsed, Math.max(0, Math.floor((now - resumedAt) / 1000)));
}

const LEVEL5_COST = { wood: 40, stone: 20, rope: 12, iron_ore: 6 };
const PROJECT_SUPPLY = { wood: 28, stone: 14, rope: 9, iron_ore: 5 };
const LEVEL5_REMAINDER = { wood: 12, stone: 6, rope: 3, iron_ore: 1 };
const LEVEL10_SUPPLY = { plank: 42, stone: 21, rope: 14, cloth: 9 };
const LEVEL10_REMAINDER = { plank: 18, stone: 9, rope: 6, cloth: 3 };
const REINFORCE_COST = { wood: 4, rope: 1 };
const LINH_DEBRIS_CHOPS = 3;
// Gather pacing allows for network jitter around the client's channel time.
const GATHER_PACE_TOLERANCE_MS = 250;
// Heartbeats further apart than this are treated as an inactive gap.
const MAX_HEARTBEAT_GAP_SECONDS = 20;
const VILLAGER_BATCH_SECONDS = 10 * 60;
const MAX_VILLAGER_BATCHES = 3;

const REPAIRABLE_STRUCTURES = ['shelter', 'campfire', 'storage'];
const SIGNALS = ['north', 'east', 'west'];

type GatherNode = {
  quest: number;
  items: Record<string, number>;
  requires?: string[];
};

const DUY_TRACKS = ['first', 'second', 'third'];
const MAP_POINTS = ['camp', 'stream', 'garden', 'duy'];

const GATHER_NODES: Record<string, GatherNode> = {
  rescue_line: { quest: 3, items: { parachute_line: 1 } },
  rescue_scrap: { quest: 3, items: { rescue_scrap: 1 } },
  level4_scrap_a: { quest: 4, items: { scrap: 1 } },
  level4_scrap_b: { quest: 4, items: { scrap: 1 } },
  level4_scrap_c: { quest: 4, items: { scrap: 1 } },
  q06_wood_cache: { quest: 6, items: { wood: 8 } },
  q06_stone_cache: { quest: 6, items: { stone: 4 } },
  q06_fiber_a: { quest: 6, items: { fiber: 1 } },
  q06_fiber_b: { quest: 6, items: { fiber: 1 } },
  q06_branch_cache: { quest: 6, items: { branch: 1 } },
  q07_seed_a: {
    quest: 7,
    items: { seed: 1 },
    requires: ['gardenSurveyed'],
  },
  q07_seed_b: {
    quest: 7,
    items: { seed: 1 },
    requires: ['gardenSurveyed'],
  },
  q07_seed_c: {
    quest: 7,
    items: { seed: 1 },
    requires: ['gardenSurveyed'],
  },
  q07_wood_cache: { quest: 7, items: { wood: 8 } },
  q07_rope_cache: { quest: 7, items: { rope: 2 } },
  q07_water_cache: { quest: 7, items: { clean_water: 1 } },
  q07_food_cache: { quest: 7, items: { meal: 1 } },
  q08_medical_cache: {
    quest: 8,
    items: { bandage: 1 },
    requires: ['duyRouteChosen'],
  },
  q09_marker_wood: { quest: 9, items: { wood: 6 } },
  q09_marker_rope: { quest: 9, items: { rope: 2 } },
  q10_project_wood: { quest: 10, items: { wood: 30 } },
  q10_project_stone: { quest: 10, items: { stone: 14 } },
  q10_project_rope: { quest: 10, items: { rope: 6 } },
  q10_food_cache: { quest: 10, items: { raw_food: 1 } },
  q10_fuel_cache: { quest: 10, items: { branch: 1 } },
  q10_seed_cache: { quest: 10, items: { seed: 4 } },
  q11_rock_a: {
    quest: 11,
    items: { stone: 1 },
    requires: ['cliffRockCleared'],
  },
  q11_rock_b: {
    quest: 11,
    items: { stone: 1 },
    requires: ['cliffRockCleared'],
  },
  q11_rock_c: {
    quest: 11,
    items: { stone: 1 },
    requires: ['cliffRockCleared'],
  },
  q11_rope_cache: { quest: 11, items: { rope: 2 } },
};

@Injectable()
export class GameService {
  constructor(
    @InjectRepository(IslandStateEntity)
    private readonly islands: Repository<IslandStateEntity>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly clock: GameClock,
    private readonly positions: PlayerPositionService,
  ) {}

  async getSnapshot(accountId: string): Promise<GameSnapshot> {
    const island = await this.islands.findOneBy({ accountId });
    if (!island)
      throw notFound('ISLAND_NOT_FOUND', 'Island state was not found.');
    normalizeIslandState(island.state);
    return this.snapshotForIsland(island);
  }

  snapshotForIsland(island: IslandStateEntity): GameSnapshot {
    const result = snapshot(island);
    const live = island.state.profile
      ? this.positions.ensure(
          island.accountId,
          spawnPosition(island.state),
          island.updatedAt?.getTime() ?? this.clock.now(),
        )
      : undefined;
    return live
      ? { ...result, state: { ...result.state, position: live } }
      : result;
  }

  isNearCaveWildlife(accountId: string): boolean {
    const position = this.positions.current(accountId);
    return (
      position !== undefined &&
      distance(position, DEFENSIVE_WILDLIFE.cave_bear.home) <= 35
    );
  }

  /**
   * Advances wildlife for one connected, visible player. Callers must stop
   * invoking this when the player is inactive; long gaps are never replayed.
   */
  async tickWildlife(accountId: string): Promise<GameSnapshot> {
    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(IslandStateEntity);
      const island = await repository.findOne({
        where: { accountId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!island)
        throw notFound('ISLAND_NOT_FOUND', 'Island state was not found.');
      normalizeIslandState(island.state);
      const state = island.state;
      const now = this.clock.now();
      const previous = state.wildlifeClock.lastTickAt;
      state.wildlifeClock.lastTickAt = now;
      const elapsed = previous === null ? 0 : (now - previous) / 1000;
      const heartbeatAge =
        state.clock.lastHeartbeatAt === null
          ? Infinity
          : (now - state.clock.lastHeartbeatAt) / 1000;
      const canAdvance =
        state.profile !== null &&
        state.quests.Q11?.status === 'COMPLETED' &&
        state.incapacitation.recoverAt === null &&
        state.voyage.phase !== 'outbound' &&
        state.voyage.phase !== 'returning' &&
        elapsed > 0 &&
        elapsed <= 2 &&
        heartbeatAge >= 0 &&
        heartbeatAge <= MAX_HEARTBEAT_GAP_SECONDS;
      if (
        (previous === null || elapsed > 2) &&
        ['warning', 'chase', 'windup'].includes(state.wildlife.cave_bear.phase)
      ) {
        state.wildlife.cave_bear.phase = 'return';
        state.wildlife.cave_bear.phaseSeconds = 0;
        state.wildlife.cave_bear.attackCooldown = 0;
        state.wildlifeClock.revision += 1;
      }
      if (canAdvance) {
        const position = this.positions.ensure(
          accountId,
          spawnPosition(state),
          island.updatedAt?.getTime() ?? now,
        );
        const step = Math.min(elapsed, 1);
        state.wildlifeClock.attackCooldown = Math.max(
          0,
          state.wildlifeClock.attackCooldown - step,
        );
        let tookDamage = false;
        for (const id of ['boar', 'cave_bear'] as const) {
          if (state.wildlife[id].phase === 'defeated') continue;
          const result = advanceWildlife(
            state.wildlife[id],
            DEFENSIVE_WILDLIFE[id],
            position,
            step,
          );
          state.wildlife[id] = result.state;
          if (result.damage > 0) {
            tookDamage = true;
            state.vitals.health = Math.max(
              0,
              state.vitals.health - result.damage,
            );
            if (state.vitals.health === 0) {
              state.position = position;
              beginIncapacitation(
                state.incapacitation,
                state.inventory,
                position,
                state.clock.activeSeconds,
              );
              break;
            }
          }
        }
        state.wildlifeClock.revision += 1;
        if (tookDamage) island.stateVersion += 1;
      }
      await repository.save(island);
      return snapshot(island);
    });
  }

  /** Validates a realtime movement update against the authoritative position. */
  async trackMove(
    accountId: string,
    next: Point,
  ): Promise<
    MoveResult & {
      staminaRevision: number;
      coreCart?: Point;
      coreCartRevision?: number;
    }
  > {
    return this.dataSource.transaction(async (manager) => {
      const island = await manager.getRepository(IslandStateEntity).findOne({
        where: { accountId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!island?.state.profile) {
        return {
          accepted: false,
          position: next,
          reason: 'PROFILE_REQUIRED',
          stamina: 100,
          staminaRevision: 0,
        };
      }
      normalizeIslandState(island.state);
      const position = this.positions.ensure(
        accountId,
        spawnPosition(island.state),
        island.updatedAt?.getTime() ?? this.clock.now(),
      );
      if (island.state.incapacitation.recoverAt !== null) {
        return {
          accepted: false,
          position,
          reason: 'PLAYER_INCAPACITATED',
          ...island.state.vitals,
        };
      }
      if (
        island.state.quests.Q11?.status === 'ACTIVE' &&
        island.state.flags.cliffRouteSecured !== true &&
        !isWesternCliffFallZone(position) &&
        isWesternCliffFallZone(next)
      ) {
        island.state.vitals.health = 0;
        island.state.position = next;
        beginIncapacitation(
          island.state.incapacitation,
          island.state.inventory,
          next,
          island.state.clock.activeSeconds,
        );
        island.stateVersion += 1;
        await manager.getRepository(IslandStateEntity).save(island);
        return {
          accepted: false,
          position: next,
          reason: 'PLAYER_INCAPACITATED',
          ...island.state.vitals,
        };
      }
      if (
        island.state.voyage?.phase === 'outbound' ||
        island.state.voyage?.phase === 'returning'
      ) {
        return {
          accepted: false,
          position,
          reason: 'VOYAGE_AT_SEA',
          ...island.state.vitals,
        };
      }
      if (island.state.flags.q14OnRaft === true && !isInsideRaftArea(next)) {
        return {
          accepted: false,
          position,
          reason: 'RAFT_OUT_OF_RANGE',
          ...island.state.vitals,
        };
      }
      if (q22DiveActive(island.state) && distance(position, next) > 0.05) {
        return {
          accepted: false,
          position,
          reason: 'PATH_BLOCKED',
          ...island.state.vitals,
        };
      }
      if (
        (island.state.quests.Q14?.status === 'ACTIVE' ||
          q22NeedsRaft(island.state)) &&
        island.state.flags.q14OnRaft !== true &&
        !canWalkLagoonStep(position, next)
      ) {
        return {
          accepted: false,
          position,
          reason: 'RAFT_REQUIRED',
          ...island.state.vitals,
        };
      }
      const cart = isCoreCartActive(island.state)
        ? planCoreCart(island.state, position, next)
        : undefined;
      if (cart?.blocked) {
        return {
          accepted: false,
          position,
          reason: 'PATH_BLOCKED',
          ...island.state.vitals,
        };
      }
      const result = this.positions.move(
        accountId,
        next,
        island.state.vitals.stamina,
        island.state.flags.q23_entrance === true ? MINE_COLLIDERS : [],
      );
      if (result.accepted) {
        const staminaChanged = this.updateStamina(island.state, result.stamina);
        if (cart) {
          saveCoreCart(island.state, cart.position);
          island.state.position = { ...result.position };
        }
        if (staminaChanged || cart) {
          await manager.getRepository(IslandStateEntity).save(island);
        }
      }
      return {
        ...result,
        staminaRevision: island.state.vitals.staminaRevision,
        ...(result.accepted && cart
          ? {
              coreCart: cart.position,
              coreCartRevision: Number(island.state.flags.q23CartRevision),
            }
          : {}),
      };
    });
  }

  async execute(
    accountId: string,
    command: GameCommandDto,
  ): Promise<GameSnapshot> {
    return this.dataSource.transaction(async (manager) => {
      const islandRepository = manager.getRepository(IslandStateEntity);
      const commandRepository = manager.getRepository(GameCommandEntity);
      const island = await islandRepository.findOne({
        where: { accountId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!island)
        throw notFound('ISLAND_NOT_FOUND', 'Island state was not found.');

      const previousCommand = await commandRepository.findOneBy({
        accountId,
        requestId: command.requestId,
      });
      if (previousCommand) return previousCommand.result;

      if (island.stateVersion !== command.expectedVersion) {
        throw conflict(
          'STATE_CONFLICT',
          'Island state changed. Refresh the game state and try again.',
        );
      }

      normalizeIslandState(island.state);
      if (island.state.incapacitation.recoverAt !== null)
        throw conflict('PLAYER_INCAPACITATED', 'The player is incapacitated.');
      const atSea =
        island.state.voyage.phase === 'outbound' ||
        island.state.voyage.phase === 'returning';
      const sailAction =
        command.action === GameAction.SAIL_MOVE ||
        command.action === GameAction.SAIL_STEP ||
        command.action === GameAction.SAIL_PHYSICS ||
        command.action === GameAction.SAIL_DOCK;
      if (atSea && !sailAction) {
        if (
          command.action === GameAction.CARGO_DEPOSIT ||
          command.action === GameAction.CARGO_WITHDRAW
        ) {
          throw conflict('CARGO_UNAVAILABLE', 'The cargo boat is at sea.');
        }
        throw conflict('VOYAGE_AT_SEA', 'Return to harbor first.');
      }
      const nextState = structuredClone(island.state);
      if (!sailAction)
        this.validatePosition(accountId, island, command, nextState, true);
      this.applyCommand(nextState, command);
      const reported = sailAction
        ? undefined
        : this.validatePosition(accountId, island, command, nextState);
      this.updateQuestProgress(nextState);
      if (command.action === GameAction.CHOOSE_PROFILE) {
        const landing = spawnPosition(nextState);
        this.positions.reset(accountId, landing);
        nextState.position = landing;
      } else if (command.action === GameAction.TOW_RAFT) {
        const landing = LATER_QUEST_POINTS.lagoon_board;
        this.positions.reset(accountId, landing);
        nextState.position = { x: landing.x, z: landing.z };
      } else if (reported) {
        nextState.position = reported;
      }
      island.stateVersion += 1;
      island.islandLevel = nextState.islandLevel;
      island.state = nextState;
      await islandRepository.save(island);

      const result = snapshot(island);
      await commandRepository.save(
        commandRepository.create({
          accountId,
          requestId: command.requestId,
          result,
        }),
      );
      return result;
    });
  }

  async heartbeat(accountId: string): Promise<GameSnapshot> {
    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(IslandStateEntity);
      const island = await repository.findOne({
        where: { accountId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!island)
        throw notFound('ISLAND_NOT_FOUND', 'Island state was not found.');

      normalizeIslandState(island.state);
      const now = this.clock.now();
      const { clock, storm } = island.state;
      const previousActive = clock.activeSeconds;
      if (clock.lastHeartbeatAt !== null) {
        const elapsed = Math.floor((now - clock.lastHeartbeatAt) / 1000);
        if (elapsed > 0 && elapsed <= MAX_HEARTBEAT_GAP_SECONDS) {
          clock.activeSeconds += elapsed;
        }
      }
      clock.lastHeartbeatAt = now;
      if (clock.activeSeconds > previousActive) {
        const elapsed = clock.activeSeconds - previousActive;
        const bear = island.state.wildlife.cave_bear;
        if (bear.phase === 'defeated') {
          bear.respawnSeconds = Math.max(0, bear.respawnSeconds - elapsed);
          if (bear.respawnSeconds === 0)
            island.state.wildlife.cave_bear =
              createWildlifePopulation().cave_bear;
          island.state.wildlifeClock.revision += 1;
        }
        const boar = island.state.wildlife.boar;
        if (boar.phase === 'defeated') {
          boar.respawnSeconds = Math.max(0, boar.respawnSeconds - elapsed);
          if (boar.respawnSeconds === 0)
            island.state.wildlife.boar = createWildlifePopulation().boar;
          island.state.wildlifeClock.revision += 1;
        }
        const hadBag = island.state.incapacitation.bag !== null;
        const recovered = advanceIncapacitation(
          island.state.incapacitation,
          clock.activeSeconds,
        );
        if (recovered) {
          const region = campRegionOf(island.state);
          const anchor = region
            ? CAMP_ANCHORS[region]
            : LANDING_POSITIONS.center;
          const campPosition = { x: anchor.x + 3, z: anchor.z - 8 };
          island.state.position = campPosition;
          island.state.vitals.health = 50;
          if (isCoreCartActive(island.state)) {
            island.state.flags.coreTransport = 'carry';
          }
          this.positions.reset(accountId, campPosition);
        }
        if (recovered || (hadBag && !island.state.incapacitation.bag))
          island.stateVersion += 1;
        this.updateStamina(
          island.state,
          this.positions.recover(accountId, island.state.vitals.stamina),
        );
        const { farm, greenhouse, villager } = island.state;
        if (farm.planted && farm.watered) {
          farm.growthSeconds = Math.min(
            CROP_GROWTH_SECONDS,
            farm.growthSeconds + elapsed,
          );
        }
        if (
          island.state.nativeFarm.planted &&
          island.state.nativeFarm.watered
        ) {
          island.state.nativeFarm.growthSeconds = Math.min(
            CROP_GROWTH_SECONDS,
            island.state.nativeFarm.growthSeconds + elapsed,
          );
        }
        if (greenhouse.planted && greenhouse.watered) {
          greenhouse.growthSeconds = Math.min(
            GREENHOUSE_GROWTH_SECONDS,
            greenhouse.growthSeconds + elapsed,
          );
        }
        if (island.state.helper || island.state.gardener?.person === 'duy') {
          if (villager.changeAt !== null) villager.changeAt += elapsed;
        } else if (villager.pending && villager.changeAt !== null) {
          const beforeChange = Math.max(
            0,
            Math.min(clock.activeSeconds, villager.changeAt) - previousActive,
          );
          this.advanceVillager(island.state, beforeChange);
          if (clock.activeSeconds >= villager.changeAt) {
            villager.assignment = villager.pending;
            villager.pending = null;
            villager.changeAt = null;
            villager.workSeconds = 0;
            this.advanceVillager(island.state, elapsed - beforeChange);
          }
        } else {
          this.advanceVillager(island.state, elapsed);
        }
        const helper = island.state.helper;
        const helperElapsed = elapsedSinceResume(
          elapsed,
          now,
          helper?.resumedAt,
        );
        this.advanceHelper(island.state, helperElapsed);
        if (helper) delete helper.resumedAt;
        const gardener = island.state.gardener;
        const gardenerElapsed = elapsedSinceResume(
          elapsed,
          now,
          gardener?.resumedAt,
        );
        this.advanceGardener(island.state, gardenerElapsed);
        if (gardener) delete gardener.resumedAt;
        if (
          farm.planted ||
          island.state.nativeFarm.planted ||
          greenhouse.planted ||
          villager.assignment ||
          villager.pending ||
          island.state.helper ||
          island.state.gardener
        ) {
          island.stateVersion += 1;
        }
      } else {
        this.positions.pause(accountId);
      }
      if (storm.warningStartedAt !== null && !storm.started) {
        if (storm.lastHeartbeatAt !== null) {
          const elapsedSeconds = Math.floor(
            (now - storm.lastHeartbeatAt) / 1000,
          );
          if (elapsedSeconds <= 15) {
            storm.activeSeconds += Math.max(0, elapsedSeconds);
          }
        }
        storm.lastHeartbeatAt = now;
      }
      await repository.save(island);
      return snapshot(island);
    });
  }

  private validatePosition(
    accountId: string,
    island: IslandStateEntity,
    command: GameCommandDto,
    nextState: IslandState,
    checkOnly = false,
  ): Point | undefined {
    const reported =
      command.x !== undefined && command.z !== undefined
        ? { x: command.x, z: command.z }
        : undefined;
    const point = getInteractionPoint(
      island.state,
      command.action,
      command.target,
      command.choice,
    );
    if (!island.state.profile || (!point && !reported)) return undefined;

    this.positions.ensure(
      accountId,
      spawnPosition(island.state),
      island.updatedAt?.getTime() ?? this.clock.now(),
    );
    const currentPosition = this.positions.current(accountId);
    if (
      reported &&
      currentPosition &&
      q22DiveActive(island.state) &&
      distance(currentPosition, reported) > 0.05
    ) {
      throw unprocessable(
        'PATH_BLOCKED',
        'Surface before moving away from the reef.',
      );
    }
    if (
      reported &&
      currentPosition &&
      isCoreCartActive(island.state) &&
      !(
        command.action === GameAction.SET_CORE_TRANSPORT &&
        command.choice === 'carry'
      )
    ) {
      const cart = planCoreCart(island.state, currentPosition, reported);
      if (cart.blocked) {
        throw unprocessable('PATH_BLOCKED', 'The core cart is blocked.');
      }
      if (isCoreCartActive(nextState)) saveCoreCart(nextState, cart.position);
    }
    if (
      reported &&
      island.state.flags.q14OnRaft === true &&
      !isInsideRaftArea(reported)
    ) {
      throw unprocessable(
        'RAFT_OUT_OF_RANGE',
        'The raft must stay in the lagoon.',
      );
    }
    if (point) {
      if (!reported) {
        throw badRequest(
          'POSITION_REQUIRED',
          'This action requires the player position.',
        );
      }
      if (distance(reported, point) > point.radius + INTERACTION_TOLERANCE) {
        throw unprocessable(
          'OUT_OF_RANGE',
          `Move closer to ${point.id} to perform this action.`,
          { place: point.id, placeLabel: point.label },
        );
      }
    }
    if (checkOnly) return reported;
    if (reported) {
      const move = this.positions.move(
        accountId,
        reported,
        nextState.vitals.stamina,
        island.state.flags.q23_entrance === true ? MINE_COLLIDERS : [],
      );
      if (!move.accepted) {
        throw unprocessable(move.reason, 'The reported position was rejected.');
      }
      this.updateStamina(nextState, move.stamina);
    }
    return reported;
  }

  private updateStamina(state: IslandState, stamina: number): boolean {
    if (Math.abs(state.vitals.stamina - stamina) < 0.000001) return false;
    state.vitals.stamina = stamina;
    state.vitals.staminaRevision += 1;
    return true;
  }

  private applyCommand(state: IslandState, command: GameCommandDto): void {
    if (command.action === GameAction.CHOOSE_PROFILE) {
      this.chooseProfile(state, command);
      return;
    }

    this.requireProfile(state);
    switch (command.action) {
      case GameAction.DODGE_WILDLIFE: {
        if (state.quests.Q11?.status !== 'COMPLETED')
          throw conflict(
            'QUEST_NOT_ACTIVE',
            'Complete Q11 before dodging wildlife.',
            {
              quest: 'EX06',
            },
          );
        if (command.choice !== 'left' && command.choice !== 'right')
          throw badRequest('INVALID_CHOICE', 'Choose left or right.');
        const dodge = dodgeWildlife(
          state.wildlife,
          state.vitals.stamina,
          command.choice,
        );
        if (!dodge.accepted)
          throw conflict('STAMINA_EXHAUSTED', 'Stamina is too low to dodge.');
        state.wildlife = dodge.population;
        state.vitals.stamina = dodge.stamina;
        state.vitals.staminaRevision += 1;
        break;
      }
      case GameAction.ATTACK_WILDLIFE: {
        if (command.target !== 'cave_bear' && command.target !== 'boar')
          throw badRequest('INVALID_TARGET', 'Unknown defensive animal.');
        if (state.quests.Q11?.status !== 'COMPLETED')
          throw conflict(
            'QUEST_NOT_ACTIVE',
            'Complete Q11 before entering the animal territory.',
            { quest: 'EX06' },
          );
        if (command.x === undefined || command.z === undefined)
          throw badRequest(
            'POSITION_REQUIRED',
            'The player position is required.',
          );
        const target = command.target;
        const hit = strikeWildlife(
          state.wildlife[target],
          DEFENSIVE_WILDLIFE[target],
          { x: command.x, z: command.z },
          state.equipment.hand,
          state.vitals.stamina,
          state.wildlifeClock.attackCooldown,
        );
        if (!hit.accepted) {
          if (hit.reason === 'INVALID_WEAPON')
            throw conflict(
              'TOOL_REQUIRED',
              'Hold a stone axe or pickaxe to defend yourself.',
              { tool: 'stone_axe' },
            );
          if (hit.reason === 'ALREADY_DEFEATED')
            throw conflict(
              'ALREADY_COMPLETED',
              'The animal has already been defeated.',
            );
          throw conflict(
            hit.reason,
            'The animal cannot be attacked right now.',
          );
        }
        state.wildlife[target] = hit.animal;
        state.wildlifeClock.attackCooldown = hit.attackCooldown;
        this.updateStamina(state, hit.stamina);
        if (
          state.flags.ex06_observe === true &&
          state.flags.ex06_retreat !== true &&
          state.quests.EX06?.status !== 'COMPLETED'
        ) {
          state.flags.ex06_defend = true;
          this.updateCaveExploration(state);
        }
        if (
          state.flags.ex08_start === true &&
          state.flags.ex08_avoid !== true
        ) {
          if (state.flags.ex08_defend !== true) {
            state.flags.ex08_defend = true;
            this.updateWildlifeTerritory(state);
          }
          if (
            hit.animal.phase === 'defeated' &&
            state.flags.ex08_loot !== true &&
            typeof state.flags.ex08_loot_x !== 'number'
          ) {
            state.flags.ex08_loot_x = hit.animal.position.x;
            state.flags.ex08_loot_z = hit.animal.position.z;
          }
        }
        return;
      }
      case GameAction.RECOVER_DROPPED_ITEMS:
        if (command.target !== 'bag' && command.target !== 'lost')
          throw badRequest(
            'INVALID_TARGET',
            'Choose the bag or lost property.',
          );
        recoverDroppedItems(
          state.incapacitation,
          state.inventory,
          command.target === 'bag' ? 'bag' : 'lostAndFound',
        );
        return;
      case GameAction.BOARD_RAFT:
      case GameAction.LEAVE_RAFT: {
        this.requireFlag(state, 'q14_board');
        if (!state.structures.includes('coastal_raft')) {
          throw conflict('STRUCTURE_NOT_BUILT', 'Build the raft first.', {
            structure: 'coastal_raft',
          });
        }
        const boarding = command.action === GameAction.BOARD_RAFT;
        if ((state.flags.q14OnRaft === true) === boarding) {
          throw conflict(
            'INVALID_CHOICE',
            'The raft is already in that state.',
          );
        }
        state.flags.q14OnRaft = boarding;
        break;
      }
      case GameAction.TOW_RAFT:
        if (!q22NeedsRaft(state) || state.flags.q14OnRaft !== true)
          throw conflict(
            'PREREQUISITE_REQUIRED',
            'The Q22 raft must be in use.',
          );
        state.flags.q14OnRaft = false;
        delete state.flags.q22DiveStartedAt;
        break;
      case GameAction.SET_CORE_TRANSPORT:
        if (
          state.quests.Q23?.status !== 'ACTIVE' ||
          state.flags.q23_recover !== true ||
          state.flags.q23_deliver === true ||
          state.questItems.power_core !== 1
        ) {
          throw conflict(
            'PREREQUISITE_REQUIRED',
            'The core is not being transported.',
          );
        }
        if (command.choice !== 'carry' && command.choice !== 'cart')
          throw badRequest('INVALID_CHOICE', 'Choose carry or cart.');
        if (state.flags.coreTransport === command.choice)
          throw conflict(
            'INVALID_CHOICE',
            'That transport is already selected.',
          );
        if (command.x === undefined || command.z === undefined)
          throw badRequest(
            'POSITION_REQUIRED',
            'The player position is required.',
          );
        state.flags.coreTransport = command.choice;
        if (command.choice === 'cart')
          saveCoreCart(state, { x: command.x, z: command.z });
        break;
      case GameAction.OPEN_CACHE:
        this.openCache(state);
        break;
      case GameAction.CANCEL_PROJECT_ESCROW:
        this.cancelProjectEscrow(state, command);
        break;
      case GameAction.CHOOSE_CAMP:
        this.chooseCamp(state, command);
        break;
      case GameAction.GATHER_NODE:
        this.gatherNode(state, command);
        break;
      case GameAction.GATHER_RESOURCE:
        this.gatherResource(state, command);
        break;
      case GameAction.FISH:
        this.fish(state, command.target);
        break;
      case GameAction.USE_RECOVERY_ITEM: {
        const recovery: Record<string, number> = {
          bandage: 35,
          meal: 20,
          cooked_fish: 15,
        };
        const item = command.target;
        if (!item || !Object.hasOwn(recovery, item))
          throw badRequest('INVALID_TARGET', 'Choose a recovery item.', {
            field: 'target',
          });
        if (state.vitals.health >= 100)
          throw conflict('PREREQUISITE_REQUIRED', 'Health is already full.', {
            requirement: 'injured',
          });
        consumeItems(state, { [item]: 1 });
        state.vitals.health = Math.min(
          100,
          state.vitals.health + recovery[item],
        );
        break;
      }
      case GameAction.TREAT_AT_MEDICAL_STATION:
        if (!state.structures.includes('medical_station'))
          throw conflict(
            'STRUCTURE_NOT_BUILT',
            'Unlock the medical station first.',
            {
              structure: 'medical_station',
            },
          );
        if (state.vitals.health >= 100)
          throw conflict('PREREQUISITE_REQUIRED', 'Health is already full.', {
            requirement: 'injured',
          });
        consumeItems(state, { bandage: 1 });
        state.vitals.health = Math.min(
          100,
          state.vitals.health + MEDICAL_STATION_HEAL,
        );
        break;
      case GameAction.ASSIGN_HELPER:
        this.assignHelper(state, command);
        break;
      case GameAction.SET_HELPER_PAUSED:
        this.setHelperPaused(state, command);
        break;
      case GameAction.STOP_HELPER:
        this.stopHelper(state);
        break;
      case GameAction.COLLECT_HELPER_OUTPUT:
        this.collectHelperOutput(state);
        break;
      case GameAction.ASSIGN_GARDENER:
        this.assignGardener(state, command);
        break;
      case GameAction.SET_GARDENER_PAUSED:
        this.setGardenerPaused(state, command);
        break;
      case GameAction.STOP_GARDENER:
        this.stopGardener(state);
        break;
      case GameAction.COLLECT_GARDENER_OUTPUT:
        this.collectGardenerOutput(state, command);
        break;
      case GameAction.CRAFT_ITEM:
        this.craftItem(state, command);
        break;
      case GameAction.EQUIP_ITEM:
        this.equipItem(state, command);
        break;
      case GameAction.UNEQUIP_ITEM:
        this.unequipItem(state, command);
        break;
      case GameAction.CLEAR_LINH_PATH:
        this.clearLinhPath(state);
        break;
      case GameAction.BUILD_SHELTER:
        this.buildShelter(state);
        break;
      case GameAction.LIGHT_CAMPFIRE:
        this.lightCampfire(state);
        break;
      case GameAction.REST_AT_CAMP:
        this.restAtCamp(state);
        break;
      case GameAction.MARK_WATER_SOURCE:
        this.markWaterSource(state);
        break;
      case GameAction.COLLECT_RAW_WATER:
        this.collectRawWater(state);
        break;
      case GameAction.BOIL_WATER:
        this.boilWater(state);
        break;
      case GameAction.DRINK_CLEAN_WATER:
        this.drinkCleanWater(state);
        break;
      case GameAction.MARK_MAP:
        this.markMap(state);
        break;
      case GameAction.SCAN_SIGNAL:
        this.scanSignal(state, command);
        break;
      case GameAction.COLLECT_RESCUE_GEAR:
        this.collectRescueGear(state);
        break;
      case GameAction.RESCUE_LINH:
        this.rescueLinh(state);
        break;
      case GameAction.CHOOSE_LINH_PRIORITY:
        this.chooseLinhPriority(state, command);
        break;
      case GameAction.CRAFT_RECEIVER:
        this.craftReceiver(state);
        break;
      case GameAction.CALIBRATE_SIGNAL:
        this.calibrateSignal(state, command);
        break;
      case GameAction.RECORD_WARNING:
        this.recordWarning(state, command);
        break;
      case GameAction.START_LEVEL5_PROJECT:
        this.startLevel5Project(state);
        break;
      case GameAction.FUND_LEVEL5_PROJECT:
        this.fundLevel5Project(state);
        break;
      case GameAction.BUILD_STORAGE:
        this.buildStorage(state);
        break;
      case GameAction.STORE_SUPPLIES:
        this.storeSupplies(state);
        break;
      case GameAction.WAYSTATION_DEPOSIT:
      case GameAction.WAYSTATION_WITHDRAW:
        this.transferStorage(state, command, 'waystation');
        break;
      case GameAction.CARGO_DEPOSIT:
      case GameAction.CARGO_WITHDRAW:
        this.transferStorage(state, command, 'cargo');
        break;
      case GameAction.SAIL_STEP:
      case GameAction.SAIL_MOVE:
        this.sailStep(state, command, command.action === GameAction.SAIL_MOVE);
        break;
      case GameAction.SAIL_PHYSICS:
        this.sailPhysics(state, command);
        break;
      case GameAction.SAIL_DOCK:
        this.dockVoyage(state);
        break;
      case GameAction.PLANT_GREENHOUSE:
        this.plantGreenhouse(state);
        break;
      case GameAction.WATER_GREENHOUSE:
        this.waterGreenhouse(state);
        break;
      case GameAction.HARVEST_GREENHOUSE:
        this.harvestGreenhouse(state);
        break;
      case GameAction.SET_POWER:
        this.setPower(state, command);
        break;
      case GameAction.SET_TOWER_POLICY:
        this.setTowerPolicy(state, command.choice);
        break;
      case GameAction.SET_DRILL_ASSIGNMENT:
        this.setDrillAssignment(state, command);
        break;
      case GameAction.WARN_STORM:
        this.warnStorm(state);
        break;
      case GameAction.REINFORCE_STRUCTURE:
        this.reinforceStructure(state, command);
        break;
      case GameAction.START_STORM:
        this.startStorm(state);
        break;
      case GameAction.REPAIR_STORM_DAMAGE:
        this.repairStormDamage(state);
        break;
      case GameAction.TURN_IN_LEVEL:
        this.turnInLevel(state, command);
        break;
      case GameAction.BUILD_COMMAND_POST:
        this.buildCommandPost(state);
        break;
      case GameAction.START_STREAM_ROUTE:
        this.startStreamRoute(state);
        break;
      case GameAction.MARK_STREAM_BANK:
        this.markStreamBank(state, command);
        break;
      case GameAction.CRAFT_HANDRAIL_ROPE:
        this.craftHandrailRope(state);
        break;
      case GameAction.BUILD_HANDRAIL:
        this.buildHandrail(state);
        break;
      case GameAction.COLLECT_FAR_WATER:
        this.collectFarWater(state);
        break;
      case GameAction.BOIL_FAR_WATER:
        this.boilFarWater(state);
        break;
      case GameAction.SURVEY_GARDEN:
        this.surveyGarden(state);
        break;
      case GameAction.RECORD_FIELD_NOTES:
        this.recordFieldNotes(state);
        break;
      case GameAction.BUILD_GARDEN_BED:
        this.buildGardenBed(state);
        break;
      case GameAction.SOW_GARDEN_SEEDS:
        this.sowGardenSeeds(state);
        break;
      case GameAction.WATER_GARDEN:
        this.waterGarden(state);
        break;
      case GameAction.STORE_GARDEN_FOOD:
        this.storeGardenFood(state);
        break;
      case GameAction.SCAN_DUY_TRACK:
        this.scanDuyTrack(state, command);
        break;
      case GameAction.CHOOSE_DUY_ROUTE:
        this.chooseDuyRoute(state, command);
        break;
      case GameAction.RESCUE_DUY:
        this.rescueDuy(state);
        break;
      case GameAction.ESCORT_DUY:
        this.escortDuy(state);
        break;
      case GameAction.REPORT_DUY_ROUTE:
        this.reportDuyRoute(state);
        break;
      case GameAction.MARK_REGION_POINT:
        this.markRegionPoint(state, command);
        break;
      case GameAction.TRAVEL_SAFE_ROUTE:
        this.travelSafeRoute(state);
        break;
      case GameAction.BUILD_TRAIL_MARKER:
        this.buildTrailMarker(state);
        break;
      case GameAction.REPORT_TRAIL:
        this.reportTrail(state);
        break;
      case GameAction.FUND_LEVEL10_PROJECT:
        this.fundLevel10Project(state);
        break;
      case GameAction.START_LEVEL10_PROJECT:
        this.startLevel10Project(state);
        break;
      case GameAction.BUILD_FORTIFIED_HOUSE:
        this.buildFortifiedHouse(state);
        break;
      case GameAction.EXPAND_GARDEN:
        this.expandGarden(state);
        break;
      case GameAction.COOK_COMMUNITY_MEAL:
        this.cookCommunityMeal(state);
        break;
      case GameAction.STORE_COMMUNITY_MEAL:
        this.storeCommunityMeal(state);
        break;
      case GameAction.RESOLVE_ANIMAL_THREAT:
        this.resolveAnimalThreat(state, command);
        break;
      case GameAction.ASSIGN_VILLAGER:
        this.assignVillager(state, command);
        break;
      case GameAction.PLANT_CROP:
        this.plantCrop(state);
        break;
      case GameAction.WATER_CROP:
        this.waterCrop(state);
        break;
      case GameAction.HARVEST_CROP:
        this.harvestCrop(state);
        break;
      case GameAction.COLLECT_VILLAGER_OUTPUT:
        this.collectVillagerOutput(state);
        break;
      case GameAction.SET_MAP_MARKER:
        this.setMapMarker(state, command);
        break;
      case GameAction.BUILD_WATER_FILTER:
        this.buildWaterFilter(state);
        break;
      case GameAction.FILTER_WATER:
        this.filterWater(state);
        break;
      case GameAction.CLEAR_CLIFF_ROCK:
        this.clearCliffRock(state);
        break;
      case GameAction.SECURE_CLIFF_ROUTE:
        this.secureCliffRoute(state);
        break;
      case GameAction.RETURN_FROM_CLIFF:
        this.returnFromCliff(state);
        break;
      case GameAction.ADVANCE_CHAPTER:
        this.advanceChapter(state, command);
        break;
      case GameAction.ADVANCE_EXPLORATION:
        this.advanceExploration(state, command);
        break;
      default:
        throw badRequest('UNKNOWN_ACTION', 'Unknown game action.');
    }
  }

  private chooseProfile(state: IslandState, command: GameCommandDto): void {
    if (state.profile)
      throw conflict('PROFILE_ALREADY_SET', 'Character setup is complete.');
    if (!command.gender || !command.landingRegion) {
      throw badRequest(
        'PROFILE_INCOMPLETE',
        'Choose a gender and landing region.',
      );
    }
    state.profile = {
      gender: command.gender,
      landingRegion: command.landingRegion,
    };
    state.quests.Q01.status = 'ACTIVE';
    state.flags.profileChosen = true;
  }

  private openCache(state: IslandState): void {
    this.requireQuest(state, 1);
    this.requireFlag(state, 'profileChosen');
    this.requireNotFlagged(state, 'starterCacheOpened');
    addItems(state, { branch: 6, stone: 4, rope: 6, meal: 1, clean_water: 1 });
    state.flags.starterCacheOpened = true;
  }

  private chooseCamp(state: IslandState, command: GameCommandDto): void {
    this.requireQuest(state, 1);
    this.requireFlag(state, 'starterCacheOpened');
    this.requireNotFlagged(state, 'campChosen');
    const validRegions = ['north', 'south', 'east', 'west', 'center'];
    const camp = command.target ?? state.profile?.landingRegion;
    if (!camp || !validRegions.includes(camp)) {
      throw badRequest('INVALID_TARGET', 'Choose a valid camp region.', {
        field: 'camp',
      });
    }
    state.flags.campRegion = camp;
    state.flags.campChosen = true;
  }

  private gatherNode(state: IslandState, command: GameCommandDto): void {
    const target = command.target;
    if (!target) {
      throw badRequest('INVALID_TARGET', 'A resource node is required.', {
        field: 'node',
      });
    }
    const node = GATHER_NODES[target];
    if (!node)
      throw badRequest('INVALID_TARGET', 'That quest node does not exist.', {
        field: 'node',
      });
    this.requireQuest(state, node.quest);
    this.requireFlag(state, 'starterCacheOpened');
    this.requireNotFlagged(state, `node:${target}`);
    for (const requirement of node.requires ?? []) {
      this.requireFlag(state, requirement);
    }
    if (
      target.startsWith('q11_rock_') &&
      state.equipment.hand !== 'stone_pickaxe'
    ) {
      throw conflict('TOOL_REQUIRED', 'Hold the stone pickaxe to mine.', {
        tool: 'stone_pickaxe',
        resource: 'rock',
      });
    }
    addItemsWithinCapacity(state, node.items);
    state.flags[`node:${target}`] = true;
    if (
      ['q07_seed_a', 'q07_seed_b', 'q07_seed_c'].every(
        (seedNode) => state.flags[`node:${seedNode}`] === true,
      )
    ) {
      state.flags.gardenSeedsCollected = true;
    }
    if (
      ['a', 'b', 'c'].every(
        (part) => state.flags[`node:q11_rock_${part}`] === true,
      )
    ) {
      state.flags.cliffSamplesCollected = true;
    }
  }

  private gatherResource(state: IslandState, command: GameCommandDto): void {
    const node = command.target
      ? RESOURCE_NODE_BY_ID.get(command.target)
      : undefined;
    if (!node) {
      throw badRequest('INVALID_TARGET', 'That resource does not exist.', {
        field: 'resource',
      });
    }
    const kind = RESOURCE_KINDS[node.kind];
    if (kind.tool && state.equipment.hand !== kind.tool) {
      throw conflict('TOOL_REQUIRED', `Hold ${kind.tool} to gather this.`, {
        tool: kind.tool,
        resource: node.kind,
      });
    }
    const active = state.clock.activeSeconds;
    const entry = state.nodes[node.id];
    if (entry?.respawnAt != null && active < entry.respawnAt) {
      const minutes = Math.ceil((entry.respawnAt - active) / 60);
      throw conflict('NODE_DEPLETED', `Depleted for ${minutes} more minutes.`, {
        resource: node.kind,
        minutes,
      });
    }
    this.requireGatherPace(state, kind.gatherMs);
    addItemsWithinCapacity(state, kind.yields);
    const used = (entry?.respawnAt != null ? 0 : (entry?.used ?? 0)) + 1;
    state.nodes[node.id] =
      used >= kind.charges
        ? { used, respawnAt: active + kind.respawnSeconds }
        : { used, respawnAt: null };
  }

  private craftItem(state: IslandState, command: GameCommandDto): void {
    const recipe = command.target ? RECIPES[command.target] : undefined;
    if (!recipe) {
      throw badRequest('INVALID_TARGET', 'Unknown recipe.', {
        field: 'recipe',
      });
    }
    if (state.islandLevel < recipe.level) {
      throw conflict(
        'LEVEL_LOCKED',
        `Unlocks at island level ${recipe.level}.`,
        {
          recipe: recipe.id,
          level: recipe.level,
        },
      );
    }
    if (recipe.station === 'furnace' && !state.structures.includes('furnace')) {
      throw conflict('STRUCTURE_NOT_BUILT', 'Build the furnace first.', {
        structure: 'furnace',
      });
    }
    if (
      recipe.station === 'workshop' &&
      !state.structures.includes('workshop')
    ) {
      throw conflict('STRUCTURE_NOT_BUILT', 'Build the workshop first.', {
        structure: 'workshop',
      });
    }
    if (
      recipe.station === 'medical_station' &&
      !state.structures.includes('medical_station')
    ) {
      throw conflict(
        'STRUCTURE_NOT_BUILT',
        'Unlock the medical station first.',
        {
          structure: 'medical_station',
        },
      );
    }
    if (recipe.id === 'meal' || recipe.id === 'cooked_fish')
      this.requireFlag(state, 'campfireLit');
    for (const output of Object.keys(recipe.outputs)) {
      const definition = itemDefinition(output);
      if (
        definition.category === 'tool' &&
        !canCraftExtraHelperTool(output, state.flags) &&
        this.ownsItem(state, output)
      ) {
        throw conflict('TOOL_ALREADY_OWNED', `${output} is already owned.`, {
          item: output,
        });
      }
    }
    consumeItems(state, recipe.inputs);
    for (const [output, amount] of Object.entries(recipe.outputs)) {
      const definition = itemDefinition(output);
      if (definition.slot && !state.equipment[definition.slot]) {
        state.equipment[definition.slot] = output;
      } else {
        addItemsWithinCapacity(state, { [output]: amount });
      }
    }
    if (recipe.id === 'stone_axe') state.flags.axeCrafted = true;
    if (recipe.id === 'stone_pickaxe') state.flags.pickaxeCrafted = true;
    if (recipe.id === 'fishing_rod' && state.flags.ex03_start === true) {
      state.flags.ex03_rod = true;
      this.updateFishQuest(state);
    }
    if (recipe.id === 'cooked_fish') {
      state.flags.cookedFreshFish = true;
      if (state.flags.ex03_catch === true) {
        state.flags.ex03_cook = true;
        this.updateFishQuest(state);
      }
    }
  }

  private equipItem(state: IslandState, command: GameCommandDto): void {
    const item = command.target ?? '';
    const slot = ITEMS[item]?.slot;
    if (!slot) {
      throw badRequest('NOT_EQUIPPABLE', 'That item cannot be equipped.', {
        item,
      });
    }
    if (item === 'loaned_coat') {
      if (state.questItems.loaned_coat !== 1)
        throw conflict(
          'INSUFFICIENT_ITEMS',
          'The loaned coat is unavailable.',
          { items: [{ item, missing: 1 }] },
        );
      delete state.questItems.loaned_coat;
    } else {
      consumeItems(state, { [item]: 1 });
    }
    const previous = state.equipment[slot];
    state.equipment[slot] = item;
    if (item === 'loaned_coat') {
      if (previous) state.flags.q19PreviousBody = previous;
      else delete state.flags.q19PreviousBody;
    } else if (previous === 'loaned_coat') {
      state.questItems.loaned_coat = 1;
      const stowed = state.flags.q19PreviousBody;
      if (typeof stowed === 'string') {
        addItemsWithinCapacity(state, { [stowed]: 1 });
        delete state.flags.q19PreviousBody;
      }
    } else if (previous) {
      addItemsWithinCapacity(state, { [previous]: 1 });
    }
  }

  private unequipItem(state: IslandState, command: GameCommandDto): void {
    const slot = command.target as EquipmentSlot | undefined;
    if (!slot || !EQUIPMENT_SLOTS.includes(slot)) {
      throw badRequest('INVALID_TARGET', 'Choose a valid equipment slot.', {
        field: 'slot',
      });
    }
    if (slot === 'back') {
      throw conflict(
        'CANNOT_UNEQUIP_BAG',
        'The backpack cannot be removed while it holds items.',
      );
    }
    const item = state.equipment[slot];
    if (!item) {
      throw conflict('SLOT_EMPTY', 'That equipment slot is empty.', { slot });
    }
    if (item === 'loaned_coat') {
      const previous = state.flags.q19PreviousBody;
      state.equipment[slot] = typeof previous === 'string' ? previous : null;
      delete state.flags.q19PreviousBody;
      state.questItems.loaned_coat = 1;
    } else {
      state.equipment[slot] = null;
      addItemsWithinCapacity(state, { [item]: 1 });
    }
  }

  private clearLinhPath(state: IslandState): void {
    this.requireQuest(state, 3);
    this.requireFlag(state, 'rescueGearCollected');
    this.requireNotFlagged(state, 'linhPathCleared');
    if (state.equipment.hand !== 'stone_axe') {
      throw conflict('TOOL_REQUIRED', 'Hold stone_axe to clear the path.', {
        tool: 'stone_axe',
      });
    }
    this.requireGatherPace(state, RESOURCE_KINDS.tree.gatherMs);
    const hits = Number(state.quests.Q03.data.debrisChops ?? 0) + 1;
    state.quests.Q03.data.debrisChops = hits;
    if (hits >= LINH_DEBRIS_CHOPS) state.flags.linhPathCleared = true;
  }

  private requireGatherPace(state: IslandState, gatherMs: number): void {
    const now = this.clock.now();
    const last = state.clock.lastGatherAt;
    if (last !== null && now - last < gatherMs - GATHER_PACE_TOLERANCE_MS) {
      throw conflict('GATHER_IN_PROGRESS', 'Still gathering; wait a moment.');
    }
    state.clock.lastGatherAt = now;
  }

  private ownsItem(state: IslandState, item: string): boolean {
    return (
      (state.inventory[item] ?? 0) > 0 ||
      Object.values(state.equipment).includes(item) ||
      state.helper?.tool === item ||
      (item === 'garden_hoe' && state.gardener !== null)
    );
  }

  private buildShelter(state: IslandState): void {
    this.requireQuest(state, 1);
    this.requireFlag(state, 'campChosen');
    this.requireFlag(state, 'axeCrafted');
    this.requireNotFlagged(state, 'shelterBuilt');
    consumeItems(state, { wood: 12, leaf: 10, rope: 6 });
    state.structures.push('shelter');
    state.flags.shelterBuilt = true;
  }

  private lightCampfire(state: IslandState): void {
    this.requireQuest(state, 1);
    this.requireFlag(state, 'campChosen');
    this.requireNotFlagged(state, 'campfireLit');
    consumeItems(state, { branch: 6, stone: 4 });
    state.structures.push('campfire');
    state.flags.campfireLit = true;
  }

  private restAtCamp(state: IslandState): void {
    this.requireQuest(state, 1);
    this.requireFlag(state, 'shelterBuilt');
    this.requireFlag(state, 'campfireLit');
    this.requireNotFlagged(state, 'restedAtCamp');
    state.flags.restedAtCamp = true;
    state.quests.Q01.status = 'COMPLETED';
    state.quests.Q02.status = 'ACTIVE';
  }

  private markWaterSource(state: IslandState): void {
    this.requireQuest(state, 2);
    this.requireNotFlagged(state, 'waterSourceMarked');
    state.flags.waterSourceMarked = true;
  }

  private collectRawWater(state: IslandState): void {
    this.requireFlag(state, 'waterSourceMarked');
    this.requireGatherPace(state, 1000);
    addItemsWithinCapacity(state, { raw_water: 1 });
    state.flags.rawWaterCollected = true;
  }

  private boilWater(state: IslandState): void {
    this.requireFlag(state, 'campfireLit');
    this.requireFlag(state, 'rawWaterCollected');
    consumeItems(state, { raw_water: 1, branch: 1 });
    addItemsWithinCapacity(state, { clean_water: 1 });
    state.flags.cleanWaterMade = true;
  }

  private drinkCleanWater(state: IslandState): void {
    this.requireQuest(state, 2);
    this.requireFlag(state, 'cleanWaterMade');
    this.requireNotFlagged(state, 'cleanWaterDrank');
    consumeItems(state, { clean_water: 1 });
    state.flags.cleanWaterDrank = true;
  }

  private markMap(state: IslandState): void {
    this.requireQuest(state, 2);
    this.requireFlag(state, 'cleanWaterDrank');
    this.requireNotFlagged(state, 'mapMarked');
    state.flags.mapMarked = true;
  }

  private scanSignal(state: IslandState, command: GameCommandDto): void {
    this.requireQuest(state, 3);
    const target = this.requireSignalTarget(command.target);
    const flag = `signal:${target}`;
    this.requireNotFlagged(state, flag);
    state.flags[flag] = true;
    const quest = state.quests.Q03;
    const scannedSignals = quest.data.scannedSignals;
    const scanned =
      Array.isArray(scannedSignals) &&
      scannedSignals.every(
        (signal): signal is string => typeof signal === 'string',
      )
        ? scannedSignals
        : [];
    quest.data.scannedSignals = [...scanned, target];
  }

  private collectRescueGear(state: IslandState): void {
    this.requireQuest(state, 3);
    this.requireAllSignals(state, 'signal:');
    this.requireFlag(state, 'node:rescue_line');
    this.requireFlag(state, 'node:rescue_scrap');
    this.requireNotFlagged(state, 'rescueGearCollected');
    state.flags.rescueGearCollected = true;
    state.flags.rescueLineFound = true;
    state.flags.rescueScrapFound = true;
  }

  private rescueLinh(state: IslandState): void {
    this.requireQuest(state, 3);
    this.requireFlag(state, 'rescueGearCollected');
    this.requireFlag(state, 'linhPathCleared');
    this.requireNotFlagged(state, 'linhRescued');
    state.flags.linhRescued = true;
  }

  private chooseLinhPriority(
    state: IslandState,
    command: GameCommandDto,
  ): void {
    this.requireQuest(state, 3);
    this.requireFlag(state, 'linhRescued');
    this.requireNotFlagged(state, 'linhPriorityChosen');
    if (command.choice !== 'safety') {
      throw badRequest('INVALID_CHOICE', 'Choose the safe-camp response.');
    }
    state.flags.linhPriority = 'safety';
    state.flags.linhPriorityChosen = true;
  }

  private craftReceiver(state: IslandState): void {
    this.requireQuest(state, 4);
    this.requireNotFlagged(state, 'receiverCrafted');
    consumeItems(state, { scrap: 3, rope: 2, iron_ore: 2 });
    state.flags.receiverCrafted = true;
  }

  private calibrateSignal(state: IslandState, command: GameCommandDto): void {
    this.requireQuest(state, 4);
    this.requireFlag(state, 'receiverCrafted');
    const target = this.requireSignalTarget(command.target);
    const flag = `calibrated:${target}`;
    this.requireNotFlagged(state, flag);
    state.flags[flag] = true;
  }

  private recordWarning(state: IslandState, command: GameCommandDto): void {
    this.requireQuest(state, 4);
    this.requireAllSignals(state, 'calibrated:');
    this.requireNotFlagged(state, 'towerWarningRecorded');
    if (command.choice !== 'do_not_overload') {
      throw badRequest(
        'INVALID_CHOICE',
        'Record the warning not to use high transmitter power.',
      );
    }
    state.flags.towerWarningRecorded = true;
  }

  private startLevel5Project(state: IslandState): void {
    this.requireQuest(state, 5);
    this.requireNotFlagged(state, 'level5ProjectStarted');
    state.projectEscrow.Q05 = { ...PROJECT_SUPPLY };
    state.flags.level5ProjectStarted = true;
  }

  private fundLevel5Project(state: IslandState): void {
    this.requireQuest(state, 5);
    this.requireFlag(state, 'level5ProjectStarted');
    this.requireNotFlagged(state, 'level5ProjectFunded');
    consumeItems(state, LEVEL5_REMAINDER);
    state.projectEscrow.Q05 = { ...LEVEL5_COST };
    state.flags.level5ProjectFunded = true;
  }

  private buildStorage(state: IslandState): void {
    this.requireQuest(state, 5);
    this.requireFlag(state, 'level5ProjectFunded');
    this.requireNotFlagged(state, 'storageBuilt');
    consumeItems(state, { wood: 10, rope: 4 });
    state.structures.push('storage');
    state.flags.storageBuilt = true;
  }

  private storeSupplies(state: IslandState): void {
    this.requireQuest(state, 5);
    this.requireFlag(state, 'storageBuilt');
    this.requireNotFlagged(state, 'suppliesStored');
    consumeItems(state, { meal: 1, clean_water: 1 });
    state.flags.suppliesStored = true;
  }

  private warnStorm(state: IslandState): void {
    this.requireQuest(state, 5);
    this.requireFlag(state, 'linhRescued');
    this.requireFlag(state, 'level5ProjectFunded');
    this.requireFlag(state, 'storageBuilt');
    this.requireFlag(state, 'suppliesStored');
    this.requireNotFlagged(state, 'stormWarningStarted');
    state.storm.warningStartedAt = this.clock.now();
    state.storm.lastHeartbeatAt = this.clock.now();
    state.storm.activeSeconds = 0;
    state.flags.stormWarningStarted = true;
  }

  private reinforceStructure(
    state: IslandState,
    command: GameCommandDto,
  ): void {
    this.requireQuest(state, 5);
    this.requireFlag(state, 'stormWarningStarted');
    const target = command.target;
    if (!target || !REPAIRABLE_STRUCTURES.includes(target)) {
      throw badRequest('INVALID_TARGET', 'Choose a structure to reinforce.', {
        field: 'structure',
      });
    }
    if (!state.structures.includes(target)) {
      throw badRequest('STRUCTURE_NOT_BUILT', 'That structure is not built.', {
        structure: target,
      });
    }
    if (state.storm.reinforced.includes(target)) {
      throw conflict('ALREADY_REINFORCED', 'That structure is reinforced.', {
        structure: target,
      });
    }
    if (state.storm.reinforced.length >= REPAIRABLE_STRUCTURES.length) {
      throw conflict('ALL_REINFORCED', 'All structures are reinforced.');
    }
    consumeItems(state, REINFORCE_COST);
    state.storm.reinforced.push(target);
  }

  private startStorm(state: IslandState): void {
    this.requireQuest(state, 5);
    this.requireFlag(state, 'stormWarningStarted');
    if (state.storm.activeSeconds < 120) {
      throw conflict('STORM_NOT_READY', 'The storm needs two active minutes.', {
        seconds: Math.max(0, 120 - state.storm.activeSeconds),
      });
    }
    if (state.storm.reinforced.length < 2) {
      throw conflict('REINFORCE_MORE', 'Reinforce two structures first.', {
        required: 2,
      });
    }
    if (state.storm.started) {
      throw conflict('STORM_ALREADY_PASSED', 'The storm has already passed.');
    }
    state.storm.started = true;
    state.storm.damaged = REPAIRABLE_STRUCTURES.filter(
      (structure) =>
        state.structures.includes(structure) &&
        !state.storm.reinforced.includes(structure),
    );
    state.flags.stormDamageRepaired = state.storm.damaged.length === 0;
    state.flags.stormSurvived = true;
  }

  private repairStormDamage(state: IslandState): void {
    this.requireQuest(state, 5);
    this.requireFlag(state, 'stormSurvived');
    if (state.storm.damaged.length === 0) {
      throw conflict('NO_STORM_DAMAGE', 'No storm damage needs repair.');
    }
    state.storm.damaged = [];
    state.flags.stormDamageRepaired = true;
  }

  private cancelProjectEscrow(
    state: IslandState,
    command: GameCommandDto,
  ): void {
    const target = command.target;
    if (!target || !/^q(?:05|10|15|20|25|30)$/.test(target)) {
      throw badRequest('INVALID_TARGET', 'Choose a valid project escrow.', {
        field: 'objective',
      });
    }
    const escrowKey = target.toUpperCase();
    const reserved = state.projectEscrow[escrowKey];
    if (!reserved || Object.keys(reserved).length === 0) {
      throw conflict(
        'PREREQUISITE_REQUIRED',
        'There is no reserved project supply to cancel.',
      );
    }
    addItemsWithinCapacity(state, reserved);
    state.projectEscrow[escrowKey] = {};
  }

  private turnInLevel(state: IslandState, command: GameCommandDto): void {
    const level = Number(command.target);
    if (!Number.isInteger(level) || level < 2 || level > 30) {
      throw badRequest('INVALID_TARGET', 'Choose a valid level project.', {
        field: 'level',
      });
    }
    this.requireQuest(state, level);
    this.requireNotFlagged(state, `level${level}TurnedIn`);
    if (level === 2) {
      this.requireFlag(state, 'mapMarked');
    } else if (level === 3) {
      this.requireAllSignals(state, 'signal:');
      this.requireFlag(state, 'rescueGearCollected');
      this.requireFlag(state, 'linhPathCleared');
      this.requireFlag(state, 'linhRescued');
      this.requireFlag(state, 'linhPriorityChosen');
    } else if (level === 4) {
      this.requireFlag(state, 'receiverCrafted');
      this.requireAllSignals(state, 'calibrated:');
      this.requireFlag(state, 'towerWarningRecorded');
    } else if (level === 5) {
      this.requireFlag(state, 'level5ProjectFunded');
      this.requireFlag(state, 'storageBuilt');
      this.requireFlag(state, 'suppliesStored');
      this.requireFlag(state, 'stormSurvived');
      if (state.storm.damaged.length > 0) {
        throw conflict(
          'REPAIR_BEFORE_LEVEL_UP',
          'Repair storm damage before the level-up.',
        );
      }
    } else if (level === 6) {
      this.requireFlag(state, 'streamRouteFound');
      this.requireFlag(state, 'streamBanksMarked');
      this.requireFlag(state, 'handrailRopeCrafted');
      this.requireFlag(state, 'handrailBuilt');
      this.requireFlag(state, 'farWaterBoiled');
    } else if (level === 7) {
      this.requireFlag(state, 'gardenSurveyed');
      this.requireFlag(state, 'gardenSeedsCollected');
      this.requireFlag(state, 'fieldNotesRecorded');
      this.requireFlag(state, 'gardenBedBuilt');
      this.requireFlag(state, 'gardenSeedsSown');
      this.requireFlag(state, 'gardenWatered');
      this.requireFlag(state, 'gardenFoodStored');
    } else if (level === 8) {
      this.requireFlag(state, 'duyTracksFound');
      this.requireFlag(state, 'duyRouteChosen');
      this.requireFlag(state, 'duyRescued');
      this.requireFlag(state, 'duyJoined');
      this.requireFlag(state, 'duyRouteReported');
    } else if (level === 9) {
      this.requireFlag(state, 'regionMapMarked');
      this.requireFlag(state, 'safeRouteConfirmed');
      this.requireFlag(state, 'trailMarkerBuilt');
      this.requireFlag(state, 'trailReported');
    } else if (level === 10) {
      this.requireFlag(state, 'level10ProjectFunded');
      this.requireFlag(state, 'fortifiedHouseBuilt');
      this.requireFlag(state, 'gardenExpanded');
      this.requireFlag(state, 'communityMealStored');
      this.requireFlag(state, 'animalThreatResolved');
      this.requireFlag(state, 'villagerAssigned');
    } else if (level === 11) {
      this.requireFlag(state, 'cliffRockCleared');
      this.requireFlag(state, 'cliffSamplesCollected');
      this.requireFlag(state, 'cliffRouteSecured');
      this.requireFlag(state, 'cliffReturnReported');
    } else {
      for (const step of CHAPTER_QUESTS[level]) {
        if (chapterStepApplies(step, state.flags))
          this.requireFlag(state, step.id);
      }
    }
    state.islandLevel = level;
    state.flags[`level${level}TurnedIn`] = true;
    if (level >= 21) state.flags.centralRegionUnlocked = true;
    if (level === 18 && !state.structures.includes('medical_station'))
      state.structures.push('medical_station');
    if (level < 5) {
      state.quests[questId(level)].status = 'COMPLETED';
      state.quests[questId(level + 1)].status = 'ACTIVE';
    } else if (level === 5) {
      state.projectEscrow.Q05 = {};
    } else if (level < 10) {
      state.quests[questId(level)].status = 'COMPLETED';
      state.quests[questId(level + 1)].status = 'ACTIVE';
    } else if (level === 10) {
      state.quests.Q10.status = 'COMPLETED';
      state.projectEscrow.Q10 = {};
      state.quests.Q11.status = 'ACTIVE';
    } else if (level === 11) {
      state.quests.Q11.status = 'COMPLETED';
      state.quests.Q12.status = 'ACTIVE';
    } else if (level === 30) {
      state.projectEscrow.Q30 = {};
    } else {
      state.quests[questId(level)].status = 'COMPLETED';
      state.quests[questId(level + 1)].status = 'ACTIVE';
      if (level === 15 || level === 20 || level === 25)
        state.projectEscrow[questId(level)] = {};
    }
  }

  private buildCommandPost(state: IslandState): void {
    this.requireQuest(state, 5);
    this.requireFlag(state, 'level5TurnedIn');
    this.requireNotFlagged(state, 'commandPostBuilt');
    consumeItems(state, { plank: 20, stone: 10, rope: 6 });
    state.structures.push('command_post');
    state.flags.commandPostBuilt = true;
    state.quests.Q05.status = 'COMPLETED';
    state.quests.Q06.status = 'ACTIVE';
  }

  private clearCliffRock(state: IslandState): void {
    this.requireQuest(state, 11);
    this.requireNotFlagged(state, 'cliffRockCleared');
    if (state.equipment.hand !== 'stone_pickaxe') {
      throw conflict(
        'TOOL_REQUIRED',
        'Hold the stone pickaxe to clear the rock.',
        {
          tool: 'stone_pickaxe',
          resource: 'rock',
        },
      );
    }
    state.flags.cliffRockCleared = true;
  }

  private secureCliffRoute(state: IslandState): void {
    this.requireQuest(state, 11);
    this.requireFlag(state, 'cliffSamplesCollected');
    this.requireNotFlagged(state, 'cliffRouteSecured');
    consumeItems(state, { rope: 2 });
    state.flags.cliffRouteSecured = true;
    state.structures.push('cliff_safety_rope');
  }

  private returnFromCliff(state: IslandState): void {
    this.requireQuest(state, 11);
    this.requireFlag(state, 'cliffRouteSecured');
    this.requireNotFlagged(state, 'cliffReturnReported');
    state.flags.cliffReturnReported = true;
  }

  private advanceChapter(state: IslandState, command: GameCommandDto): void {
    const entry = chapterStep(command.target);
    if (!entry) {
      throw badRequest('INVALID_TARGET', 'Choose a valid quest objective.', {
        field: 'objective',
      });
    }
    const { level, step, index } = entry;
    const policyPreparation =
      level === 29 &&
      ['q29_rescue', 'q29_preserve'].includes(step.id) &&
      state.quests.Q29.status === 'COMPLETED' &&
      state.quests.Q30.status === 'ACTIVE' &&
      state.flags.q30_activate !== true;
    if (!policyPreparation) this.requireQuest(state, level);
    if (step.afterLevelUp && state.islandLevel < level) {
      throw conflict(
        'PREREQUISITE_REQUIRED',
        `Island level ${level} is required.`,
        {
          level,
          requiredLevel: level,
        },
      );
    }
    if (step.id === 'q30_voyage') {
      throw badRequest('INVALID_TARGET', 'Complete the voyage by sailing.', {
        field: 'objective',
      });
    }
    if (!chapterStepApplies(step, state.flags)) {
      throw badRequest(
        'INVALID_TARGET',
        'That objective does not match the selected policy.',
        {
          field: 'objective',
        },
      );
    }
    const retryDive =
      step.id === 'q22_dive' &&
      state.flags.q22_dive === true &&
      state.flags.q22_navigate !== true &&
      !q22DiveActive(state);
    if (!retryDive) this.requireNotFlagged(state, step.id);
    for (const previous of CHAPTER_QUESTS[level].slice(0, index)) {
      if (chapterStepApplies(previous, state.flags))
        this.requireFlag(state, previous.id);
    }
    if (
      step.choices &&
      (!command.choice || !step.choices.includes(command.choice))
    ) {
      throw badRequest('INVALID_CHOICE', 'Choose a valid quest option.');
    }
    if (step.id === 'q30_crew_b' && command.choice === state.flags.q30CrewA) {
      throw badRequest(
        'INVALID_CHOICE',
        'Choose a different second crew member.',
      );
    }
    if (step.id === 'q30_crew_a' || step.id === 'q30_crew_b') {
      const joined = Object.entries(DRILL_VILLAGERS).find(
        ([name]) => name === command.choice,
      )?.[1];
      if (!joined)
        throw badRequest('INVALID_CHOICE', 'Choose a valid crew member.');
      if (!villagerJoined(state, command.choice))
        this.requireFlag(state, joined);
    }
    if (
      step.id === 'q24_bio' &&
      (!state.greenhouse.planted ||
        !state.greenhouse.watered ||
        state.greenhouse.growthSeconds < GREENHOUSE_GROWTH_SECONDS)
    ) {
      throw conflict('CROP_NOT_READY', 'The greenhouse sample is not ready.');
    }
    if (step.id === 'q24_damper' && state.questItems.bio_sample !== 1) {
      throw conflict(
        'PREREQUISITE_REQUIRED',
        'The greenhouse sample is required.',
        { flag: 'q24_bio' },
      );
    }
    if (step.id === 'q18_read' && state.questItems.shelter_record !== 1) {
      throw conflict(
        'PREREQUISITE_REQUIRED',
        'The shelter record is required.',
        { requirement: 'q18_record' },
      );
    }
    if (
      step.id === 'q13_dry' &&
      Object.values(Q13_JOURNAL).some((item) => state.questItems[item] !== 1)
    ) {
      throw conflict(
        'PREREQUISITE_REQUIRED',
        'All three journal pages are required.',
        { requirement: 'q13_page_c' },
      );
    }
    if (
      step.id === 'q16_mark' &&
      !hasFloodLeadMarker(state.flags.userMapMarkers)
    ) {
      throw conflict(
        'PREREQUISITE_REQUIRED',
        'Mark the flood crossing on the region map first.',
        { requirement: 'q16_mark' },
      );
    }
    if (step.id === 'q17_repair' && state.questItems.bridge_repair_kit !== 1) {
      throw conflict(
        'PREREQUISITE_REQUIRED',
        'The bridge repair kit is required.',
        { requirement: 'q17_check' },
      );
    }
    if (
      [
        'q19_prepare',
        'q19_marker_a',
        'q19_marker_b',
        'q19_marker_c',
        'q19_sensor',
      ].includes(step.id)
    ) {
      if (!['loaned_coat', 'warm_coat'].includes(state.equipment.body ?? '')) {
        throw conflict('PREREQUISITE_REQUIRED', 'Wear a warm coat first.', {
          requirement: 'q19_coat',
        });
      }
      if (
        state.questItems.plateau_meal !== 1 ||
        state.questItems.plateau_rope !== 1
      ) {
        throw conflict(
          'PREREQUISITE_REQUIRED',
          'The plateau provisions are required.',
          { requirement: 'q19_coat' },
        );
      }
    }
    if (
      ['q22_route', 'q22_dive', 'q22_navigate', 'q22_preserve'].includes(
        step.id,
      ) &&
      q22NeedsRaft(state) &&
      state.flags.q14OnRaft !== true
    ) {
      throw conflict('PREREQUISITE_REQUIRED', 'Board the coastal raft first.', {
        flag: 'q14_board',
      });
    }
    if (
      step.id === 'q22_navigate' &&
      q22NeedsRaft(state) &&
      !q22DiveActive(state)
    ) {
      throw conflict(
        'PREREQUISITE_REQUIRED',
        'Dive at the reef before recovering the unit.',
        {
          flag: 'q22_dive',
        },
      );
    }
    if (
      step.id === 'q22_deliver' &&
      q22NeedsRaft(state) &&
      state.flags.q14OnRaft === true
    ) {
      throw conflict(
        'PREREQUISITE_REQUIRED',
        'Return the raft to the landing and go ashore.',
        {
          flag: 'q22_ashore',
        },
      );
    }
    if (
      (step.id === 'q19_return' || step.id === 'q20_reader') &&
      state.questItems.calibrated_sensor !== 1
    ) {
      throw conflict(
        'PREREQUISITE_REQUIRED',
        'The calibrated sensor is required.',
        { requirement: 'q19_sensor' },
      );
    }
    if (step.id === 'q27_archive') {
      for (const [quest, evidence] of [
        ['Q13', 'q13_linh'],
        ['Q20', 'q20_record_c'],
        ['Q25', 'q25_circuit'],
      ]) {
        if (state.quests[quest]?.status !== 'COMPLETED') {
          this.requireFlag(state, evidence);
        }
      }
    }
    if (
      ['q26_pole_a', 'q26_pole_b', 'q26_pole_c'].includes(step.id) &&
      (state.questItems.power_insulator ?? 0) < 1
    ) {
      throw conflict(
        'PREREQUISITE_REQUIRED',
        'An insulator is required for the power pole.',
        { requirement: 'q26_insulators' },
      );
    }
    if (step.id === 'q25_damper' && state.questItems.damping_module !== 1) {
      throw conflict(
        'PREREQUISITE_REQUIRED',
        'The damping module is required.',
        { flag: 'q24_damper' },
      );
    }
    if (step.id === 'q22_deliver' && state.questItems.navigation_unit !== 1) {
      throw conflict(
        'PREREQUISITE_REQUIRED',
        'The navigation unit is required.',
        {
          requirement: 'q22_navigate',
        },
      );
    }
    if (step.id === 'q23_deliver' && state.questItems.power_core !== 1) {
      throw conflict('PREREQUISITE_REQUIRED', 'The power core is required.', {
        requirement: 'q23_recover',
      });
    }
    if (
      step.id === 'q23_deliver' &&
      isCoreCartActive(state) &&
      distance(
        coreCartPosition(state, state.position ?? LATER_QUEST_POINTS.mine),
        LATER_QUEST_POINTS.center,
      ) >
        3 + INTERACTION_TOLERANCE
    ) {
      throw unprocessable(
        'OUT_OF_RANGE',
        'Bring the cart closer to the outpost.',
        {
          place: 'center',
          placeLabel: LATER_QUEST_POINTS.center.label,
        },
      );
    }
    if (step.id === 'q23_recover') {
      this.requireFlag(state, 'q23_support_a');
      this.requireFlag(state, 'q23_support_b');
    }
    if (step.id === 'q30_patrol' && !state.structures.includes('shipyard')) {
      throw conflict('PREREQUISITE_REQUIRED', 'Build the shipyard first.', {
        structure: 'shipyard',
      });
    }
    if (step.id === 'q30_cargo' && !state.structures.includes('shipyard')) {
      throw conflict('PREREQUISITE_REQUIRED', 'Build the shipyard first.', {
        structure: 'shipyard',
      });
    }
    if (
      step.id === 'q25_navigation' &&
      state.questItems.navigation_unit !== 1
    ) {
      throw conflict(
        'PREREQUISITE_REQUIRED',
        'The navigation unit is required.',
        {
          requirement: 'q22_navigate',
        },
      );
    }
    if (step.id === 'q25_core' && state.questItems.power_core !== 1) {
      throw conflict('PREREQUISITE_REQUIRED', 'The power core is required.', {
        requirement: 'q23_recover',
      });
    }
    const drillLocations: Record<string, string> = {
      q28_plan_shelter: 'shelter',
      q28_plan_storage: 'storage',
      q28_plan_garden: 'garden_bed',
      q28_plan_medical: 'medical_station',
    };
    const drillStructure = drillLocations[step.id];
    if (drillStructure && !state.structures.includes(drillStructure)) {
      throw conflict(
        'STRUCTURE_NOT_BUILT',
        'The drill location is not available.',
        {
          structure: drillStructure,
        },
      );
    }
    if (step.id === 'q26_power' && !state.structures.includes('generator')) {
      throw conflict('STRUCTURE_NOT_BUILT', 'Build the generator first.', {
        structure: 'generator',
      });
    }
    if (
      step.id === 'q30_connect' &&
      (!state.power.generatorOn || !state.power.campSwitch || state.power.fault)
    ) {
      throw conflict(
        'POWER_UNAVAILABLE',
        'The camp supply must be safe and switched on.',
      );
    }
    if (step.id === 'q30_activate' && !this.towerHasPower(state)) {
      throw conflict(
        'POWER_UNAVAILABLE',
        'Connect the safe power supply before testing.',
      );
    }
    if (step.id === 'q30_activate') {
      const policy = state.flags.q29_policy_choice;
      if (policy !== 'RESCUE' && policy !== 'PRESERVE' && policy !== 'BALANCED')
        throw conflict(
          'PREREQUISITE_REQUIRED',
          'Choose a tower policy first.',
          { flag: 'q29_policy' },
        );
      if (policy === 'RESCUE' || policy === 'BALANCED')
        this.requireFlag(state, 'q29_rescue');
      if (policy === 'PRESERVE' || policy === 'BALANCED')
        this.requireFlag(state, 'q29_preserve');
    }
    if (
      ['q30_read_a', 'q30_read_b', 'q30_read_c'].includes(step.id) &&
      (state.power.tower !== 'testing' || !this.towerHasPower(state))
    ) {
      throw conflict('POWER_UNAVAILABLE', 'The tower test is not powered.');
    }
    if (step.id === 'q30_safety' && state.power.tower !== 'tripped') {
      throw conflict('POWER_UNAVAILABLE', 'The safety trip has not occurred.');
    }
    if (step.id === 'q28_repair') {
      const started = state.flags.q28DrillStartedAt;
      if (typeof started !== 'number') {
        throw conflict(
          'PREREQUISITE_REQUIRED',
          'Start the storm drill first.',
          {
            flag: 'q28_drill',
          },
        );
      }
      const seconds = Math.max(0, 120 - (state.clock.activeSeconds - started));
      if (seconds > 0) {
        throw conflict(
          'STORM_NOT_READY',
          'The drill warning needs two active minutes.',
          {
            seconds,
          },
        );
      }
      if (state.questItems.drill_repair_kit !== 1) {
        throw conflict(
          'PREREQUISITE_REQUIRED',
          'The drill repair kit is required.',
          {
            requirement: 'q28_supplies',
          },
        );
      }
    }
    if (
      [
        'q14_signal',
        'q14_choice',
        'q14_first',
        'q14_second',
        'q14_evacuate_first',
        'q14_evacuate_second',
        'q14_disembark',
      ].includes(step.id) &&
      state.flags.q14OnRaft !== true &&
      state.flags.q14LegacyRaft !== true
    ) {
      throw conflict('PREREQUISITE_REQUIRED', 'Board the raft first.', {
        flag: 'q14_board',
      });
    }
    if (step.id === 'q14_deliver' && state.questItems.rescue_battery !== 1) {
      throw conflict(
        'PREREQUISITE_REQUIRED',
        'The recovered battery is required.',
        { flag: 'batteryRecovered' },
      );
    }
    if (step.cost) consumeItems(state, step.cost);
    if (step.reward) addItemsWithinCapacity(state, step.reward);
    if (step.structure && !state.structures.includes(step.structure))
      state.structures.push(step.structure);
    if (step.id === 'q24_sow')
      state.greenhouse = { planted: true, watered: true, growthSeconds: 0 };
    if (step.id === 'q24_bio') {
      state.greenhouse = { planted: false, watered: false, growthSeconds: 0 };
      state.questItems.bio_sample = 1;
    }
    if (step.id === 'q24_damper') {
      delete state.questItems.bio_sample;
      state.questItems.damping_module = 1;
    }
    if (step.id === 'q25_damper') delete state.questItems.damping_module;
    if (step.id === 'q26_insulators') {
      state.questItems.power_insulator = 3;
      state.flags.q26InsulatorsInitialized = true;
    }
    if (['q26_pole_a', 'q26_pole_b', 'q26_pole_c'].includes(step.id)) {
      state.questItems.power_insulator -= 1;
      if (state.questItems.power_insulator === 0)
        delete state.questItems.power_insulator;
    }
    if (step.id === 'q26_power') {
      state.power = {
        generatorOn: true,
        campSwitch: true,
        outpostSwitch: true,
        fault: true,
        tower: 'idle',
        readings: [],
      };
    }
    if (step.id === 'q26_isolate') {
      state.power.outpostSwitch = false;
      state.power.fault = false;
    }
    if (step.id === 'q30_connect') state.power.outpostSwitch = true;
    if (step.id === 'q30_activate') {
      state.power.tower = 'testing';
      state.power.readings = [];
    }
    if (step.id === 'q30_read_a')
      state.power.readings.push(
        measurePower(state.power, 'test-low').loadPercent,
      );
    if (step.id === 'q30_read_b')
      state.power.readings.push(
        measurePower(state.power, 'test-medium').loadPercent,
      );
    if (step.id === 'q30_read_c') {
      const reading = measurePower(state.power, 'test-overload').loadPercent;
      state.power.readings.push(reading);
      if (reading >= TOWER_TRIP_THRESHOLD) {
        state.power.outpostSwitch = false;
        state.power.tower = 'tripped';
      }
    }
    if (step.id === 'q30_safety') {
      state.power.outpostSwitch = true;
      state.power.tower = 'monitoring';
    }
    if (step.id === 'q14_board') {
      if (!state.structures.includes('coastal_raft')) {
        throw conflict('STRUCTURE_NOT_BUILT', 'Build the raft first.', {
          structure: 'coastal_raft',
        });
      }
      state.flags.q14OnRaft = true;
      state.flags.q14RaftInitialized = true;
    }
    if (step.id === 'q14_disembark') state.flags.q14OnRaft = false;
    if (step.id === 'q14_choice') {
      if (
        state.flags.an_rescue_priority &&
        state.flags.an_rescue_priority !== command.choice
      ) {
        throw conflict(
          'POLICY_LOCKED',
          'The raft rescue priority is already locked.',
        );
      }
      state.flags.an_rescue_priority = command.choice!;
      state.flags.q14EvacuationInitialized = true;
    }
    if (step.id === 'q14_first' || step.id === 'q14_second') {
      const rescueFirst = state.flags.an_rescue_priority === 'an';
      const isRescue = step.id === 'q14_first' ? rescueFirst : !rescueFirst;
      state.flags[isRescue ? 'anRescued' : 'batteryRecovered'] = true;
      if (!isRescue) {
        state.questItems.rescue_battery = 1;
        state.flags.q14BatteryInitialized = true;
      }
    }
    if (step.id === 'q14_deliver') delete state.questItems.rescue_battery;
    if (step.id === 'q14_talk') state.flags.anJoined = true;
    if (step.id === 'q15_supply') {
      state.projectEscrow.Q15 = { plank: 49, iron_ore: 17, scrap: 9 };
    }
    if (step.id === 'q15_fund') {
      state.projectEscrow.Q15 = { plank: 70, iron_ore: 24, scrap: 12 };
    }
    if (step.id === 'q15_weather')
      state.flags.generatorWeatherChoice = command.choice!;
    if (step.id === 'q17_store') this.addWaystationItems(state, { wood: 3 });
    if (step.id === 'q17_check') {
      state.questItems.bridge_repair_kit = 1;
      state.flags.q17BridgeKitInitialized = true;
    }
    if (step.id === 'q17_repair') delete state.questItems.bridge_repair_kit;
    const record = PROTECTED_RECORDS[step.id] ?? Q13_JOURNAL[step.id];
    if (record) state.questItems[record] = 1;
    if (step.id === 'q18_return') state.flags.maiJoined = true;
    if (step.id === 'q19_coat') {
      state.questItems.loaned_coat = 1;
      state.questItems.plateau_meal = 1;
      state.questItems.plateau_rope = 1;
      state.flags.q19LoanInitialized = true;
    }
    if (step.id === 'q19_return') {
      delete state.questItems.plateau_meal;
      delete state.questItems.plateau_rope;
    }
    if (step.id === 'q19_sensor') {
      state.questItems.calibrated_sensor = 1;
      state.flags.q19SensorInitialized = true;
    }
    if (step.id === 'q20_reader') delete state.questItems.calibrated_sensor;
    if (step.id === 'q20_supply') {
      state.projectEscrow.Q20 = { plank: 56, iron_bar: 21, herb: 12 };
    }
    if (step.id === 'q20_fund') {
      state.projectEscrow.Q20 = { plank: 80, iron_bar: 30, herb: 16 };
    }
    if (step.id === 'q22_navigate') {
      state.questItems.navigation_unit = 1;
      state.flags.q22NavigatorInitialized = true;
    }
    if (step.id === 'q22_dive')
      state.flags.q22DiveStartedAt = state.clock.activeSeconds;
    if (step.id === 'q23_recover') {
      state.flags.coreTransport = command.choice!;
      state.questItems.power_core = 1;
      state.flags.q23CoreInitialized = true;
      if (command.choice === 'cart') {
        if (command.x === undefined || command.z === undefined)
          throw badRequest(
            'POSITION_REQUIRED',
            'The player position is required.',
          );
        saveCoreCart(state, { x: command.x, z: command.z });
      }
    }
    if (step.id === 'q25_navigation') delete state.questItems.navigation_unit;
    if (step.id === 'q25_core') delete state.questItems.power_core;
    if (step.id === 'q28_plan') state.flags.q28PlanV2 = true;
    if (step.id === 'q28_supplies') {
      state.questItems.drill_repair_kit = 1;
      state.flags.q28KitInitialized = true;
    }
    if (step.id === 'q28_drill')
      state.flags.q28DrillStartedAt = state.clock.activeSeconds;
    if (step.id === 'q28_repair') {
      delete state.questItems.drill_repair_kit;
      state.flags.q28DrillRepairTarget = command.choice!;
    }
    if (step.id === 'q24_choice') {
      if (
        typeof state.flags.ecosystem_method === 'string' &&
        state.flags.ecosystem_method !== command.choice
      ) {
        throw conflict(
          'POLICY_LOCKED',
          'The ecosystem choice is already locked.',
        );
      }
      state.flags.ecosystem_method = command.choice!;
    }
    if (step.id === 'q25_supply') {
      state.projectEscrow.Q25 = { plank: 70, refined_metal: 28, scrap: 14 };
    }
    if (step.id === 'q25_fund') {
      state.projectEscrow.Q25 = { plank: 100, refined_metal: 40, scrap: 20 };
    }
    if (step.id === 'q29_policy') {
      if (
        state.flags.q29_policy === true &&
        typeof state.flags.q29_policy_choice === 'string' &&
        state.flags.q29_policy_choice !== command.choice
      ) {
        throw conflict('POLICY_LOCKED', 'The tower policy is already locked.');
      }
      state.flags.q29_policy_choice = command.choice!;
      state.flags.tower_policy = command.choice!;
    }
    if (step.id === 'q30_policy') this.setTowerPolicy(state, command.choice);
    if (step.id === 'q30_crew_a') state.flags.q30CrewA = command.choice!;
    if (step.id === 'q30_crew_b') state.flags.q30CrewB = command.choice!;
    if (step.id === 'q30_depart') {
      state.voyage = { phase: 'outbound', ...VOYAGE_HARBOR };
      delete state.flags.q30SailAt;
      delete state.flags.q30Heading;
      delete state.flags.q30Speed;
      delete state.flags.q30Lateral;
      delete state.flags.q30SailCollision;
      if (!state.structures.includes('patrol_boat'))
        state.structures.push('patrol_boat');
    }
    if (step.id === 'q30_supply') {
      state.projectEscrow.Q30 = {
        plank: 84,
        metal_nail: 21,
        sailcloth: 14,
        electrical_part: 9,
      };
    }

    if (step.id === 'q30_fund') {
      state.projectEscrow.Q30 = {
        plank: 120,
        metal_nail: 30,
        sailcloth: 20,
        electrical_part: 12,
      };
    }
    state.flags[step.id] = true;
  }

  private sailStep(
    state: IslandState,
    command: GameCommandDto,
    steering: boolean,
  ): void {
    this.requireQuest(state, 30);
    this.requireFlag(state, 'level30TurnedIn');
    this.requireFlag(state, 'q30_depart');
    const voyage = state.voyage;
    if (voyage.phase !== 'outbound' && voyage.phase !== 'returning') {
      throw conflict('VOYAGE_INACTIVE', 'No tutorial voyage is active.');
    }
    if (
      !command.choice ||
      !isVoyageSteering(command.choice) ||
      (!steering && !isVoyageMove(command.choice))
    ) {
      throw badRequest('INVALID_CHOICE', 'Choose a sailing direction.');
    }
    const move = VOYAGE_STEERING[command.choice];
    const scale = steering ? VOYAGE_STEP / Math.hypot(move.x, move.y) : 1;
    const x = Math.round((voyage.x + move.x * scale) * 1_000_000) / 1_000_000;
    const y = Math.round((voyage.y + move.y * scale) * 1_000_000) / 1_000_000;
    const hazard = voyagePathHazard(voyage, { x, y });
    if (
      x < 0 ||
      x > VOYAGE_WIDTH - 1 ||
      y < 0 ||
      y > VOYAGE_HEIGHT - 1 ||
      hazard
    ) {
      throw conflict('VOYAGE_BLOCKED', 'The route is blocked.', {
        hazard: hazard ?? 'boundary',
      });
    }
    const last = state.flags.q30SailAt;
    const interval = steering
      ? VOYAGE_MOVE_INTERVAL_MS
      : VOYAGE_MOVE_INTERVAL_MS / VOYAGE_STEP;
    if (typeof last === 'number' && this.clock.now() - last < interval) {
      throw conflict('MOVE_TOO_FAST', 'Wait before steering again.');
    }
    voyage.x = x;
    voyage.y = y;
    state.flags.q30SailAt = this.clock.now();
    state.flags.q30Heading = Math.atan2(move.y, move.x);
    state.flags.q30Speed = 0;
    state.flags.q30Lateral = 0;
    delete state.flags.q30SailCollision;
    this.finishVoyageIfArrived(state);
  }

  private sailPhysics(state: IslandState, command: GameCommandDto): void {
    this.requireQuest(state, 30);
    this.requireFlag(state, 'level30TurnedIn');
    this.requireFlag(state, 'q30_depart');
    const voyage = state.voyage;
    if (voyage.phase !== 'outbound' && voyage.phase !== 'returning')
      throw conflict('VOYAGE_INACTIVE', 'No tutorial voyage is active.');
    const input = parseVoyagePhysicsInput(command.choice ?? '');
    if (!input)
      throw badRequest('INVALID_CHOICE', 'Choose valid sailing controls.');
    const now = this.clock.now();
    const last = state.flags.q30SailAt;
    if (typeof last === 'number' && now - last < VOYAGE_MOVE_INTERVAL_MS)
      throw conflict('MOVE_TOO_FAST', 'Wait before steering again.');
    const heading = state.flags.q30Heading;
    const speed = state.flags.q30Speed;
    const lateral = state.flags.q30Lateral;
    const recent = typeof last === 'number' && now - last <= 1_000;
    const result = voyagePhysicsStep(
      {
        x: voyage.x,
        y: voyage.y,
        heading:
          typeof heading === 'number' && Number.isFinite(heading) ? heading : 0,
        speed:
          typeof speed === 'number' && Number.isFinite(speed) && recent
            ? speed
            : 0,
        lateral:
          typeof lateral === 'number' && Number.isFinite(lateral) && recent
            ? lateral
            : 0,
      },
      input,
    );
    voyage.x = result.x;
    voyage.y = result.y;
    state.flags.q30Heading = result.heading;
    state.flags.q30Speed = result.speed;
    state.flags.q30Lateral = result.lateral;
    state.flags.q30SailAt = now;
    if (result.hazard) state.flags.q30SailCollision = result.hazard;
    else delete state.flags.q30SailCollision;
    this.finishVoyageIfArrived(state);
  }

  private finishVoyageIfArrived(state: IslandState): void {
    const voyage = state.voyage;
    const { x, y } = voyage;
    if (
      voyage.phase === 'outbound' &&
      Math.hypot(x - VOYAGE_DESTINATION.x, y - VOYAGE_DESTINATION.y) <= 0.26
    ) {
      voyage.phase = 'returning';
    } else if (
      voyage.phase === 'returning' &&
      Math.hypot(x - VOYAGE_HARBOR.x, y - VOYAGE_HARBOR.y) <= 0.26
    ) {
      voyage.phase = 'completed';
      state.flags.q30_voyage = true;
      state.quests.Q30.status = 'COMPLETED';
      state.flags.campaignCompleted = true;
    }
  }

  private dockVoyage(state: IslandState): void {
    this.requireQuest(state, 30);
    this.requireFlag(state, 'level30TurnedIn');
    this.requireFlag(state, 'q30_depart');
    if (state.voyage.phase !== 'outbound') {
      throw conflict('VOYAGE_INACTIVE', 'No outbound voyage is active.');
    }
    if (
      Math.hypot(
        state.voyage.x - VOYAGE_HARBOR.x,
        state.voyage.y - VOYAGE_HARBOR.y,
      ) > 0.26
    ) {
      throw conflict('OUT_OF_RANGE', 'Return to the harbor before docking.', {
        place: 'lagoon',
      });
    }
    state.voyage = { phase: 'idle', ...VOYAGE_HARBOR };
    delete state.flags.q30_depart;
    delete state.flags.q30SailAt;
    delete state.flags.q30Heading;
    delete state.flags.q30Speed;
    delete state.flags.q30Lateral;
    delete state.flags.q30SailCollision;
  }

  private addWaystationItems(
    state: IslandState,
    items: Record<string, number>,
  ): void {
    const next = { ...state.waystationStorage };
    for (const [item, amount] of Object.entries(items)) {
      next[item] = (next[item] ?? 0) + amount;
    }
    if (usedSlots(next) > INVENTORY_SLOTS) {
      throw conflict('STORAGE_FULL', 'The waystation is full.', {
        slots: INVENTORY_SLOTS,
      });
    }
    state.waystationStorage = next;
  }

  private transferStorage(
    state: IslandState,
    command: GameCommandDto,
    kind: 'waystation' | 'cargo',
  ): void {
    const structure = kind === 'cargo' ? 'cargo_boat' : 'waystation';
    if (!state.structures.includes(structure)) {
      throw conflict('STRUCTURE_NOT_BUILT', 'Build the storage first.', {
        structure,
      });
    }
    if (
      kind === 'cargo' &&
      (state.voyage.phase === 'outbound' || state.voyage.phase === 'returning')
    ) {
      throw conflict('CARGO_UNAVAILABLE', 'The cargo boat is at sea.');
    }
    const item = command.target;
    if (
      !item ||
      !Object.hasOwn(ITEMS, item) ||
      !['material', 'supply'].includes(ITEMS[item].category)
    ) {
      throw badRequest('INVALID_TARGET', 'Choose a storable item.', {
        field: 'item',
      });
    }
    if (command.choice !== 'one' && command.choice !== 'all') {
      throw badRequest('INVALID_CHOICE', 'Choose one item or the full stack.');
    }
    const depositing =
      command.action === GameAction.WAYSTATION_DEPOSIT ||
      command.action === GameAction.CARGO_DEPOSIT;
    const storage =
      kind === 'cargo' ? state.cargoStorage : state.waystationStorage;
    const source = depositing ? state.inventory : storage;
    const available = source[item] ?? 0;
    if (available < 1) {
      throw conflict('INSUFFICIENT_ITEMS', 'The item is not available.', {
        items: [{ item, missing: 1 }],
      });
    }
    const amount = command.choice === 'all' ? available : 1;
    if (depositing) {
      if (kind === 'cargo') {
        const next = { ...storage, [item]: (storage[item] ?? 0) + amount };
        if (usedSlots(next) > CARGO_SLOTS) {
          throw conflict('CARGO_FULL', 'The cargo hold is full.', {
            slots: CARGO_SLOTS,
          });
        }
        state.cargoStorage = next;
      } else {
        this.addWaystationItems(state, { [item]: amount });
      }
      consumeItems(state, { [item]: amount });
    } else {
      addItemsWithinCapacity(state, { [item]: amount });
      source[item] -= amount;
    }
  }

  private startStreamRoute(state: IslandState): void {
    this.requireQuest(state, 6);
    this.requireNotFlagged(state, 'streamRouteFound');
    state.flags.streamRouteFound = true;
  }

  private markStreamBank(state: IslandState, command: GameCommandDto): void {
    this.requireQuest(state, 6);
    this.requireFlag(state, 'streamRouteFound');
    if (command.target !== 'near' && command.target !== 'far') {
      throw badRequest('INVALID_TARGET', 'Choose a valid stream bank.', {
        field: 'bank',
      });
    }
    const flag = `streamBank:${command.target}`;
    this.requireNotFlagged(state, flag);
    state.flags[flag] = true;
  }

  private craftHandrailRope(state: IslandState): void {
    this.requireQuest(state, 6);
    this.requireFlag(state, 'streamBank:near');
    this.requireFlag(state, 'streamBank:far');
    this.requireNotFlagged(state, 'handrailRopeCrafted');
    consumeItems(state, { fiber: 2 });
    addItemsWithinCapacity(state, { rope: 2 });
    state.flags.handrailRopeCrafted = true;
  }

  private buildHandrail(state: IslandState): void {
    this.requireQuest(state, 6);
    this.requireFlag(state, 'handrailRopeCrafted');
    this.requireNotFlagged(state, 'handrailBuilt');
    consumeItems(state, { wood: 8, stone: 4, rope: 2 });
    state.structures.push('stream_handrail');
    state.flags.handrailBuilt = true;
  }

  private collectFarWater(state: IslandState): void {
    this.requireQuest(state, 6);
    this.requireFlag(state, 'handrailBuilt');
    this.requireNotFlagged(state, 'farWaterBoiled');
    if (state.flags.farWaterCollected && (state.inventory.raw_water ?? 0) > 0)
      throw conflict(
        'ALREADY_COMPLETED',
        'A water sample is already available.',
      );
    addItemsWithinCapacity(state, { raw_water: 1 });
    state.flags.farWaterCollected = true;
  }

  private boilFarWater(state: IslandState): void {
    this.requireQuest(state, 6);
    this.requireFlag(state, 'farWaterCollected');
    this.requireFlag(state, 'campfireLit');
    this.requireNotFlagged(state, 'farWaterBoiled');
    consumeItems(state, { raw_water: 1, branch: 1 });
    addItemsWithinCapacity(state, { clean_water: 1 });
    state.flags.farWaterBoiled = true;
  }

  private surveyGarden(state: IslandState): void {
    this.requireQuest(state, 7);
    this.requireNotFlagged(state, 'gardenSurveyed');
    state.flags.gardenSurveyed = true;
  }

  private recordFieldNotes(state: IslandState): void {
    this.requireQuest(state, 7);
    this.requireFlag(state, 'gardenSurveyed');
    this.requireNotFlagged(state, 'fieldNotesRecorded');
    state.flags.fieldNotesRecorded = true;
  }

  private buildGardenBed(state: IslandState): void {
    this.requireQuest(state, 7);
    this.requireFlag(state, 'gardenSeedsCollected');
    this.requireFlag(state, 'fieldNotesRecorded');
    this.requireNotFlagged(state, 'gardenBedBuilt');
    consumeItems(state, { wood: 8, rope: 2 });
    state.structures.push('garden_bed');
    state.flags.gardenBedBuilt = true;
  }

  private sowGardenSeeds(state: IslandState): void {
    this.requireQuest(state, 7);
    this.requireFlag(state, 'gardenBedBuilt');
    this.requireNotFlagged(state, 'gardenSeedsSown');
    consumeItems(state, { seed: 3 });
    state.farm = { planted: true, watered: false, growthSeconds: 0 };
    state.flags.gardenSeedsSown = true;
  }

  private waterGarden(state: IslandState): void {
    this.requireQuest(state, 7);
    this.requireFlag(state, 'gardenSeedsSown');
    this.requireNotFlagged(state, 'gardenWatered');
    consumeItems(state, { clean_water: 1 });
    state.farm.watered = true;
    state.flags.gardenWatered = true;
  }

  private storeGardenFood(state: IslandState): void {
    this.requireQuest(state, 7);
    this.requireFlag(state, 'gardenWatered');
    this.requireFlag(state, 'storageBuilt');
    this.requireNotFlagged(state, 'gardenFoodStored');
    consumeItems(state, { meal: 1 });
    state.flags.gardenFoodStored = true;
  }

  private scanDuyTrack(state: IslandState, command: GameCommandDto): void {
    this.requireQuest(state, 8);
    if (!command.target || !DUY_TRACKS.includes(command.target)) {
      throw badRequest('INVALID_TARGET', 'Choose a valid trail marker.', {
        field: 'track',
      });
    }
    const flag = `duyTrack:${command.target}`;
    this.requireNotFlagged(state, flag);
    state.flags[flag] = true;
  }

  private chooseDuyRoute(state: IslandState, command: GameCommandDto): void {
    this.requireQuest(state, 8);
    this.requireNotFlagged(state, 'duyRouteChosen');
    for (const track of DUY_TRACKS)
      this.requireFlag(state, `duyTrack:${track}`);
    if (command.choice !== 'safe' && command.choice !== 'short') {
      throw badRequest('INVALID_CHOICE', 'Choose a valid route to Duy.');
    }
    if (command.choice === 'short')
      addItemsWithinCapacity(state, { branch: 2 });
    state.flags.duyRouteChoice = command.choice;
    state.flags.duyRouteChosen = true;
  }

  private rescueDuy(state: IslandState): void {
    this.requireQuest(state, 8);
    this.requireFlag(state, 'duyRouteChosen');
    this.requireNotFlagged(state, 'duyRescued');
    consumeItems(state, { bandage: 1 });
    state.flags.duyRescued = true;
  }

  private escortDuy(state: IslandState): void {
    this.requireQuest(state, 8);
    this.requireFlag(state, 'duyRescued');
    this.requireNotFlagged(state, 'duyJoined');
    state.flags.duyJoined = true;
  }

  private reportDuyRoute(state: IslandState): void {
    this.requireQuest(state, 8);
    this.requireFlag(state, 'duyJoined');
    this.requireNotFlagged(state, 'duyRouteReported');
    state.flags.duyRouteReported = true;
  }

  private markRegionPoint(state: IslandState, command: GameCommandDto): void {
    this.requireQuest(state, 9);
    if (!command.target || !MAP_POINTS.includes(command.target)) {
      throw badRequest('INVALID_TARGET', 'Choose a valid map point.', {
        field: 'mapPoint',
      });
    }
    const flag = `mapPoint:${command.target}`;
    this.requireNotFlagged(state, flag);
    state.flags[flag] = true;
  }

  private travelSafeRoute(state: IslandState): void {
    this.requireQuest(state, 9);
    for (const point of MAP_POINTS) {
      this.requireFlag(state, `mapPoint:${point}`);
    }
    this.requireNotFlagged(state, 'safeRouteConfirmed');
    state.flags.safeRouteConfirmed = true;
  }

  private buildTrailMarker(state: IslandState): void {
    this.requireQuest(state, 9);
    this.requireFlag(state, 'safeRouteConfirmed');
    this.requireNotFlagged(state, 'trailMarkerBuilt');
    consumeItems(state, { wood: 6, rope: 2 });
    state.structures.push('trail_marker');
    state.flags.trailMarkerBuilt = true;
  }

  private reportTrail(state: IslandState): void {
    this.requireQuest(state, 9);
    this.requireFlag(state, 'trailMarkerBuilt');
    this.requireFlag(state, 'duyJoined');
    this.requireNotFlagged(state, 'trailReported');
    state.flags.trailReported = true;
  }

  private startLevel10Project(state: IslandState): void {
    this.requireQuest(state, 10);
    this.requireNotFlagged(state, 'level10ProjectStarted');
    this.requireNotFlagged(state, 'level10ProjectFunded');
    state.projectEscrow.Q10 = { ...LEVEL10_SUPPLY };
    state.flags.level10ProjectStarted = true;
  }

  private fundLevel10Project(state: IslandState): void {
    this.requireQuest(state, 10);
    this.requireFlag(state, 'level10ProjectStarted');
    this.requireNotFlagged(state, 'level10ProjectFunded');
    consumeItems(state, LEVEL10_REMAINDER);
    state.projectEscrow.Q10 = {
      plank: 60,
      stone: 30,
      rope: 20,
      cloth: 12,
    };
    state.flags.level10ProjectFunded = true;
  }

  private buildFortifiedHouse(state: IslandState): void {
    this.requireQuest(state, 10);
    this.requireFlag(state, 'level10ProjectFunded');
    this.requireNotFlagged(state, 'fortifiedHouseBuilt');
    consumeItems(state, { plank: 30, stone: 12, rope: 10 });
    state.structures.push('fortified_house');
    state.flags.fortifiedHouseBuilt = true;
  }

  private expandGarden(state: IslandState): void {
    this.requireQuest(state, 10);
    this.requireFlag(state, 'gardenBedBuilt');
    this.requireFlag(state, 'level10ProjectFunded');
    this.requireNotFlagged(state, 'gardenExpanded');
    consumeItems(state, { wood: 12, leaf: 8, seed: 4 });
    state.structures.push('expanded_garden');
    state.flags.gardenExpanded = true;
  }

  private cookCommunityMeal(state: IslandState): void {
    this.requireQuest(state, 10);
    this.requireFlag(state, 'storageBuilt');
    this.requireNotFlagged(state, 'communityMealCooked');
    this.requireFlag(state, 'campfireLit');
    consumeItems(state, { raw_food: 1, branch: 1 });
    addItemsWithinCapacity(state, { meal: 1 });
    state.flags.communityMealCooked = true;
  }

  private storeCommunityMeal(state: IslandState): void {
    this.requireQuest(state, 10);
    this.requireFlag(state, 'communityMealCooked');
    this.requireNotFlagged(state, 'communityMealStored');
    consumeItems(state, { meal: 1 });
    state.flags.communityMealStored = true;
    state.flags.animalThreatStarted = true;
  }

  private resolveAnimalThreat(
    state: IslandState,
    command: GameCommandDto,
  ): void {
    this.requireQuest(state, 10);
    this.requireFlag(state, 'animalThreatStarted');
    this.requireNotFlagged(state, 'animalThreatResolved');
    if (command.choice === 'perimeter_fire') {
      consumeItems(state, { branch: 1 });
    } else if (command.choice !== 'secure_food') {
      throw badRequest('INVALID_CHOICE', 'Choose how to protect the food.');
    }
    state.flags.animalThreatResolution = command.choice;
    state.flags.animalThreatResolved = true;
  }

  private assignVillager(state: IslandState, command: GameCommandDto): void {
    if (state.helper || state.gardener?.person === 'duy')
      throw conflict(
        'PREREQUISITE_REQUIRED',
        'Return the helper tool before assigning Duy elsewhere.',
        {
          requirement: 'helperToolReturned',
        },
      );
    if (state.islandLevel < 10) this.requireQuest(state, 10);
    this.requireFlag(state, 'duyJoined');
    this.requireFlag(state, 'gardenExpanded');
    if (
      command.choice !== 'farm' &&
      command.choice !== 'gather' &&
      command.choice !== 'patrol'
    ) {
      throw badRequest('INVALID_CHOICE', 'Choose a villager assignment.');
    }
    if (command.choice === 'patrol')
      this.requireIslandLevel(state, 20, 'Patrol assignment');
    if (
      state.villager.pending === command.choice ||
      (!state.villager.pending && state.villager.assignment === command.choice)
    ) {
      throw conflict(
        'ALREADY_COMPLETED',
        'That assignment is already selected.',
      );
    }
    state.villager.pending = command.choice;
    state.villager.changeAt = state.clock.activeSeconds + 10;
    state.flags.villagerAssignment = command.choice;
    state.flags.villagerAssigned = true;
  }

  private advanceVillager(state: IslandState, elapsed: number): void {
    const worker = state.villager;
    const job = worker.assignment;
    if (
      !job ||
      job === 'patrol' ||
      elapsed <= 0 ||
      !state.structures.includes('storage') ||
      !state.structures.includes(
        job === 'farm' ? 'expanded_garden' : 'command_post',
      ) ||
      worker.stored[job] >= MAX_VILLAGER_BATCHES
    )
      return;
    worker.workSeconds += elapsed;
    while (
      worker.workSeconds >= VILLAGER_BATCH_SECONDS &&
      worker.stored[job] < MAX_VILLAGER_BATCHES
    ) {
      worker.workSeconds -= VILLAGER_BATCH_SECONDS;
      worker.stored[job] += 1;
    }
    if (worker.stored[job] === MAX_VILLAGER_BATCHES) worker.workSeconds = 0;
  }

  private plantCrop(state: IslandState): void {
    if (state.gardener)
      throw conflict(
        'CROP_STATE_INVALID',
        'The garden is assigned to a helper.',
      );
    if (state.islandLevel < 7 || !state.structures.includes('garden_bed'))
      throw conflict('STRUCTURE_NOT_BUILT', 'A garden bed is required.', {
        structure: 'garden_bed',
      });
    if (state.farm.planted)
      throw conflict(
        'CROP_STATE_INVALID',
        'The garden bed is already planted.',
      );
    if (
      state.quests.Q10.status === 'ACTIVE' &&
      state.flags.gardenExpanded !== true &&
      (state.inventory.seed ?? 0) <= 4
    ) {
      throw conflict(
        'PREREQUISITE_REQUIRED',
        'Reserve four seeds for the community garden.',
        {
          requirement: 'gardenExpanded',
        },
      );
    }
    consumeItems(state, { seed: 1 });
    state.farm = { planted: true, watered: false, growthSeconds: 0 };
  }

  private waterCrop(state: IslandState): void {
    if (state.gardener)
      throw conflict(
        'CROP_STATE_INVALID',
        'The garden is assigned to a helper.',
      );
    if (!state.farm.planted || state.farm.watered)
      throw conflict('CROP_STATE_INVALID', 'The crop cannot be watered now.');
    consumeItems(state, { clean_water: 1 });
    state.farm.watered = true;
  }

  private harvestCrop(state: IslandState): void {
    if (state.gardener)
      throw conflict(
        'CROP_STATE_INVALID',
        'The garden is assigned to a helper.',
      );
    if (!state.farm.planted || state.farm.growthSeconds < CROP_GROWTH_SECONDS)
      throw conflict('CROP_NOT_READY', 'The crop is not ready to harvest.');
    addItemsWithinCapacity(state, { raw_food: 3, seed: 1 });
    state.farm = { planted: false, watered: false, growthSeconds: 0 };
  }

  private collectVillagerOutput(state: IslandState): void {
    const { farm, gather } = state.villager.stored;
    if (!farm && !gather)
      throw conflict('NO_VILLAGER_OUTPUT', 'No villager output is ready.');
    addItemsWithinCapacity(state, { raw_food: farm * 3, wood: gather * 3 });
    state.villager.stored = { farm: 0, gather: 0 };
  }

  private plantGreenhouse(state: IslandState): void {
    if (
      !state.structures.includes('greenhouse') ||
      state.flags.q24_bio !== true
    )
      throw conflict(
        'STRUCTURE_NOT_BUILT',
        'Complete the greenhouse sample first.',
        { structure: 'greenhouse' },
      );
    if (state.greenhouse.planted)
      throw conflict(
        'CROP_STATE_INVALID',
        'The greenhouse is already planted.',
      );
    consumeItems(state, { seed: 1 });
    state.greenhouse = { planted: true, watered: false, growthSeconds: 0 };
  }

  private setDrillAssignment(
    state: IslandState,
    command: GameCommandDto,
  ): void {
    this.requireQuest(state, 28);
    this.requireFlag(state, 'q28_plan_medical');
    this.requireNotFlagged(state, 'q28_assign');
    const person = command.target;
    const role = command.choice;
    const joined = Object.entries(DRILL_VILLAGERS).find(
      ([name]) => name === person,
    )?.[1];
    if (
      !person ||
      !joined ||
      !role ||
      (role !== 'none' && !DRILL_ROLES.some((candidate) => candidate === role))
    ) {
      throw badRequest(
        'INVALID_CHOICE',
        'Choose a valid villager and drill role.',
      );
    }
    this.requireFlag(state, joined);
    const previous = state.flags.q28Assignments;
    const assignments = Array.isArray(previous)
      ? previous.filter((entry) => !entry.startsWith(`${person}:`))
      : [];
    if (role !== 'none') {
      if (assignments.length >= DRILL_MAX_ASSIGNEES)
        throw badRequest(
          'INVALID_CHOICE',
          'At most three villagers can help with the drill.',
        );
      assignments.push(`${person}:${role}`);
    }
    state.flags.q28Assignments = assignments;
  }

  private setTowerPolicy(state: IslandState, choice: string | undefined): void {
    if (
      state.flags.q29_policy !== true ||
      (state.quests.Q29.status !== 'ACTIVE' &&
        state.quests.Q30.status !== 'ACTIVE')
    ) {
      throw conflict(
        'PREREQUISITE_REQUIRED',
        'Choose the policy during the council first.',
        { flag: 'q29_policy' },
      );
    }
    if (state.flags.q30_activate === true)
      throw conflict('POLICY_LOCKED', 'The tower has already been activated.');
    if (choice !== 'RESCUE' && choice !== 'PRESERVE' && choice !== 'BALANCED')
      throw badRequest('INVALID_CHOICE', 'Choose a valid tower policy.');
    state.flags.q29_policy_choice = choice;
    state.flags.tower_policy = choice;
  }

  private towerHasPower(state: IslandState): boolean {
    const power = state.power;
    return (
      power.generatorOn &&
      power.campSwitch &&
      power.outpostSwitch &&
      !power.fault
    );
  }

  private setPower(state: IslandState, command: GameCommandDto): void {
    if (state.flags.q26_isolate !== true) {
      throw conflict(
        'POWER_UNAVAILABLE',
        'Finish the power-line safety exercise first.',
      );
    }
    if (
      !['camp', 'outpost', 'tower'].includes(command.target ?? '') ||
      !['on', 'off'].includes(command.choice ?? '')
    ) {
      throw badRequest('INVALID_CHOICE', 'Choose a power control and state.');
    }
    const power = state.power;
    if (power.tower === 'testing' || power.tower === 'tripped') {
      throw conflict(
        'POWER_TEST_ACTIVE',
        'Finish the current safety test first.',
      );
    }
    const on = command.choice === 'on';
    if (command.target === 'camp') {
      power.campSwitch = on;
      if (!on) power.tower = 'idle';
    } else if (command.target === 'outpost') {
      if (on && (!power.generatorOn || !power.campSwitch || power.fault))
        throw conflict(
          'POWER_UNAVAILABLE',
          'Turn on the safe camp supply first.',
        );
      power.outpostSwitch = on;
      if (!on) power.tower = 'idle';
    } else {
      if (on && (state.flags.q30_safety !== true || !this.towerHasPower(state)))
        throw conflict(
          'POWER_UNAVAILABLE',
          'A completed safety test and connected power are required.',
        );
      power.tower = on ? 'monitoring' : 'idle';
    }
  }

  private waterGreenhouse(state: IslandState): void {
    if (!state.structures.includes('greenhouse'))
      throw conflict('STRUCTURE_NOT_BUILT', 'A greenhouse is required.', {
        structure: 'greenhouse',
      });
    if (!state.greenhouse.planted || state.greenhouse.watered)
      throw conflict(
        'CROP_STATE_INVALID',
        'The greenhouse cannot be watered now.',
      );
    consumeItems(state, { clean_water: 1 });
    state.greenhouse.watered = true;
  }

  private harvestGreenhouse(state: IslandState): void {
    if (
      !state.structures.includes('greenhouse') ||
      state.flags.q24_bio !== true
    )
      throw conflict(
        'STRUCTURE_NOT_BUILT',
        'Complete the greenhouse sample first.',
        { structure: 'greenhouse' },
      );
    if (
      !state.greenhouse.planted ||
      !state.greenhouse.watered ||
      state.greenhouse.growthSeconds < GREENHOUSE_GROWTH_SECONDS
    )
      throw conflict('CROP_NOT_READY', 'The greenhouse crop is not ready.');
    addItemsWithinCapacity(state, { bio_material: 2, seed: 1 });
    state.greenhouse = { planted: false, watered: false, growthSeconds: 0 };
  }

  private advanceExploration(
    state: IslandState,
    command: GameCommandDto,
  ): void {
    if (command.target?.startsWith('ex08_')) {
      this.advanceWildlifeTerritory(state, command.target);
      return;
    }
    if (
      command.target === 'ex06_warning' ||
      command.target === 'ex06_observe' ||
      command.target === 'ex06_retreat' ||
      command.target === 'ex06_survey' ||
      command.target === 'ex06_report'
    ) {
      if (state.quests.Q11?.status !== 'COMPLETED')
        throw conflict('QUEST_NOT_ACTIVE', 'Complete Q11 before EX06.', {
          quest: 'EX06',
        });
      if (state.quests.EX06?.status === 'COMPLETED')
        throw conflict('ALREADY_COMPLETED', 'EX06 is already complete.');
      this.requireNotFlagged(state, command.target);
      if (command.target !== 'ex06_warning')
        this.requireFlag(state, 'ex06_warning');
      if (
        command.target !== 'ex06_warning' &&
        command.target !== 'ex06_observe'
      )
        this.requireFlag(state, 'ex06_observe');
      if (command.target === 'ex06_retreat' && state.flags.ex06_defend === true)
        throw conflict(
          'ALREADY_COMPLETED',
          'The defensive choice was already made.',
        );
      if (command.target === 'ex06_observe') {
        if (command.x === undefined || command.z === undefined)
          throw badRequest(
            'POSITION_REQUIRED',
            'The player position is required.',
          );
        if (
          !canObserveWildlife(
            state.wildlife.cave_bear,
            DEFENSIVE_WILDLIFE.cave_bear,
            { x: command.x, z: command.z },
          )
        )
          throw conflict(
            'OBSERVATION_UNSAFE',
            'Observe the resting animal from a safe, unobstructed location.',
          );
      }
      if (
        (command.target === 'ex06_survey' ||
          command.target === 'ex06_report') &&
        state.flags.ex06_retreat !== true &&
        state.flags.ex06_defend !== true
      )
        throw conflict(
          'PREREQUISITE_REQUIRED',
          'Retreat or defend yourself first.',
          { requirement: 'ex06_retreat' },
        );
      if (command.target === 'ex06_report') {
        this.requireFlag(state, 'ex06_survey');
        addItemsWithinCapacity(state, { iron_ore: 2 });
      }
      state.flags[command.target] = true;
      this.updateCaveExploration(state);
      return;
    }
    if (command.target?.startsWith('ex07_')) {
      this.advanceCaveJournalQuest(state, command.target);
      return;
    }
    if (command.target?.startsWith('ex10_')) {
      this.advanceWaterJournalQuest(state, command.target);
      return;
    }
    if (command.target?.startsWith('ex09_')) {
      this.advanceNativeGardenQuest(state, command);
      return;
    }
    if (command.target === 'ex05_start') {
      if (
        state.quests.Q08?.status !== 'COMPLETED' ||
        !state.structures.includes('garden_bed')
      )
        throw conflict(
          'QUEST_NOT_ACTIVE',
          'Complete Q08 and build a garden bed before EX05.',
          { quest: 'EX05' },
        );
      this.requireNotFlagged(state, 'ex05_start');
      state.flags.ex05_start = true;
      this.updateGardenerQuest(state);
      return;
    }
    if (command.target === 'ex04_start') {
      if (
        state.quests.Q08?.status !== 'COMPLETED' ||
        state.flags.duyJoined !== true
      )
        throw conflict('QUEST_NOT_ACTIVE', 'Complete Q08 before EX04.', {
          quest: 'EX04',
        });
      this.requireNotFlagged(state, 'ex04_start');
      state.flags.ex04_start = true;
      if (state.helper) state.flags.ex04_assign = true;
      this.updateHelperQuest(state);
      return;
    }
    if (command.target === 'ex03_start' || command.target === 'ex03_complete') {
      if (
        state.quests.Q06?.status !== 'COMPLETED' ||
        state.quests.EX02?.status !== 'COMPLETED'
      )
        throw conflict(
          'QUEST_NOT_ACTIVE',
          'Complete Q06 and EX02 before EX03.',
          {
            quest: 'EX03',
          },
        );
      this.requireNotFlagged(state, command.target);
      if (command.target === 'ex03_start') {
        state.flags.ex03_start = true;
        if (this.ownsItem(state, 'fishing_rod')) state.flags.ex03_rod = true;
        if (state.flags.ex03_rod && state.flags.caughtFreshFish)
          state.flags.ex03_catch = true;
        if (state.flags.ex03_catch && state.flags.cookedFreshFish)
          state.flags.ex03_cook = true;
      } else {
        this.requireFlag(state, 'ex03_cook');
        if (command.choice !== 'share' && command.choice !== 'keep')
          throw badRequest(
            'INVALID_TARGET',
            'Choose whether to share or keep the fish.',
            {
              field: 'choice',
            },
          );
        if ((state.inventory.cooked_fish ?? 0) < 1)
          throw conflict('INSUFFICIENT_ITEMS', 'A cooked fish is required.', {
            items: [{ item: 'cooked_fish', missing: 1 }],
          });
        if (command.choice === 'share') consumeItems(state, { cooked_fish: 1 });
        addItemsWithinCapacity(state, { fiber: 2 });
        state.flags.ex03_choice = command.choice;
        state.flags.ex03_complete = true;
      }
      this.updateFishQuest(state);
      return;
    }
    const lakeSteps = ['ex02_start', 'ex02_lake', 'ex02_mark', 'ex02_sample'];
    const lakeStep = lakeSteps.find(
      (candidate) => candidate === command.target,
    );
    if (lakeStep) {
      if (state.quests.Q06?.status !== 'COMPLETED')
        throw conflict('QUEST_NOT_ACTIVE', 'Complete Q06 before EX02.', {
          quest: 'EX02',
        });
      this.requireNotFlagged(state, lakeStep);
      const index = lakeSteps.indexOf(lakeStep);
      if (index > 0) this.requireFlag(state, lakeSteps[index - 1]);
      state.flags[lakeStep] = true;
      state.quests.EX02 = {
        status: lakeStep === 'ex02_sample' ? 'COMPLETED' : 'ACTIVE',
        objectiveStep: index + 1,
        data: { completedObjectiveIds: lakeSteps.slice(0, index + 1) },
      };
      return;
    }
    const steps = [
      'ex01_start',
      'ex01_track_a',
      'ex01_track_b',
      'ex01_mark',
      'ex01_complete',
    ] as const;
    const step = steps.find((candidate) => candidate === command.target);
    if (!step)
      throw badRequest('INVALID_TARGET', 'Unknown exploration objective.', {
        field: 'objective',
      });
    if (state.quests.Q03?.status !== 'COMPLETED')
      throw conflict('QUEST_NOT_ACTIVE', 'Complete Q03 before EX01.', {
        quest: 'EX01',
      });
    this.requireNotFlagged(state, step);
    if (step !== 'ex01_start') this.requireFlag(state, 'ex01_start');
    if (step === 'ex01_mark' || step === 'ex01_complete') {
      this.requireFlag(state, 'ex01_track_a');
      this.requireFlag(state, 'ex01_track_b');
    }
    if (step === 'ex01_complete') {
      this.requireFlag(state, 'ex01_mark');
      addItemsWithinCapacity(state, { wood: 2, stone: 2 });
    }
    state.flags[step] = true;
    const completed = steps.filter(
      (objective) => state.flags[objective] === true,
    );
    state.quests.EX01 = {
      status: step === 'ex01_complete' ? 'COMPLETED' : 'ACTIVE',
      objectiveStep: completed.length,
      data: { completedObjectiveIds: completed },
    };
  }

  private updateCaveExploration(state: IslandState): void {
    const choice =
      state.flags.ex06_defend === true ? 'ex06_defend' : 'ex06_retreat';
    const completed = [
      'ex06_warning',
      'ex06_observe',
      choice,
      'ex06_survey',
      'ex06_report',
    ].filter((step) => state.flags[step] === true);
    state.quests.EX06 = {
      status: state.flags.ex06_report === true ? 'COMPLETED' : 'ACTIVE',
      objectiveStep: completed.length,
      data: { completedObjectiveIds: completed },
    };
  }

  private advanceWildlifeTerritory(state: IslandState, target: string): void {
    if (
      !['ex08_start', 'ex08_avoid', 'ex08_report', 'ex08_loot'].includes(target)
    )
      throw badRequest(
        'INVALID_TARGET',
        'Unknown wildlife territory objective.',
      );
    if (state.quests.EX06?.status !== 'COMPLETED')
      throw conflict('QUEST_NOT_ACTIVE', 'Complete EX06 before EX08.', {
        quest: 'EX08',
      });
    this.requireNotFlagged(state, target);
    if (target !== 'ex08_start') this.requireFlag(state, 'ex08_start');
    if (target === 'ex08_loot') {
      this.requireFlag(state, 'ex08_defend');
      if (
        typeof state.flags.ex08_loot_x !== 'number' ||
        !Number.isFinite(state.flags.ex08_loot_x) ||
        typeof state.flags.ex08_loot_z !== 'number' ||
        !Number.isFinite(state.flags.ex08_loot_z)
      )
        throw conflict(
          'PREREQUISITE_REQUIRED',
          'No animal materials are available.',
        );
      addItemsWithinCapacity(state, { thick_hide: 1 });
      state.flags.ex08_loot = true;
      return;
    }
    if (state.quests.EX08?.status === 'COMPLETED')
      throw conflict('ALREADY_COMPLETED', 'EX08 is already complete.');
    if (target === 'ex08_avoid' && state.flags.ex08_defend === true)
      throw conflict(
        'ALREADY_COMPLETED',
        'The defensive choice was already made.',
      );
    if (target === 'ex08_report') {
      if (state.flags.ex08_avoid !== true && state.flags.ex08_defend !== true)
        throw conflict(
          'PREREQUISITE_REQUIRED',
          'Take the safe route or defend yourself first.',
        );
      addItemsWithinCapacity(state, { cloth: 2, rope: 1 });
    }
    state.flags[target] = true;
    this.updateWildlifeTerritory(state);
  }

  private updateWildlifeTerritory(state: IslandState): void {
    const choice =
      state.flags.ex08_defend === true ? 'ex08_defend' : 'ex08_avoid';
    const completed = ['ex08_start', choice, 'ex08_report'].filter(
      (step) => state.flags[step] === true,
    );
    state.quests.EX08 = {
      status: state.flags.ex08_report === true ? 'COMPLETED' : 'ACTIVE',
      objectiveStep: completed.length,
      data: { completedObjectiveIds: completed },
    };
  }

  private advanceCaveJournalQuest(state: IslandState, target: string): void {
    if (
      target === 'ex07_discuss' ||
      target === 'ex07_discuss_an' ||
      target === 'ex07_reward'
    ) {
      if (state.quests.EX07?.status !== 'COMPLETED')
        throw conflict('QUEST_NOT_ACTIVE', 'Complete EX07 first.', {
          quest: 'EX07',
        });
      this.requireNotFlagged(state, target);
      if (target === 'ex07_discuss' && isVillagerOnDrill(state.flags, 'linh'))
        throw conflict(
          'PREREQUISITE_REQUIRED',
          'Linh is busy with the drill.',
          {
            requirement: 'q28_repair',
          },
        );
      if (target === 'ex07_discuss_an') {
        this.requireFlag(state, 'ex07_discuss');
        if (!villagerJoined(state, 'an'))
          throw conflict('PREREQUISITE_REQUIRED', 'An has not joined yet.', {
            requirement: 'q14_talk',
          });
        if (isVillagerOnDrill(state.flags, 'an') || isAnBusyInGarden(state))
          throw conflict('PREREQUISITE_REQUIRED', 'An is busy.', {
            requirement: 'an_available',
          });
      }
      if (target === 'ex07_reward') {
        this.requireFlag(state, 'ex07_discuss');
        addItemsWithinCapacity(state, EX07_SURVEY_REWARD);
      }
      state.flags[target] = true;
      return;
    }
    const steps = [
      'ex07_prepare',
      'ex07_mark_a',
      'ex07_mark_b',
      'ex07_copy',
      'ex07_exit',
    ] as const;
    if (!steps.some((step) => step === target))
      throw badRequest('INVALID_TARGET', 'Unknown cave journal objective.', {
        field: 'objective',
      });
    if (
      state.quests.Q13?.status !== 'COMPLETED' ||
      state.quests.EX06?.status !== 'COMPLETED'
    )
      throw conflict('QUEST_NOT_ACTIVE', 'Complete Q13 and EX06 first.', {
        quest: 'EX07',
      });
    this.requireNotFlagged(state, target);
    if (target !== 'ex07_prepare') this.requireFlag(state, 'ex07_prepare');
    if (target !== 'ex07_exit' && state.equipment.hand !== 'cave_lantern')
      throw conflict('TOOL_REQUIRED', 'Hold a lantern to read cave markers.', {
        tool: 'cave_lantern',
      });
    if (target === 'ex07_copy' || target === 'ex07_exit') {
      this.requireFlag(state, 'ex07_mark_a');
      this.requireFlag(state, 'ex07_mark_b');
    }
    if (target === 'ex07_exit') this.requireFlag(state, 'ex07_copy');
    if (target === 'ex07_copy') state.questItems.cave_water_notes = 1;
    state.flags[target] = true;
    const completed = steps.filter((step) => state.flags[step] === true);
    state.quests.EX07 = {
      status: target === 'ex07_exit' ? 'COMPLETED' : 'ACTIVE',
      objectiveStep: completed.length,
      data: { completedObjectiveIds: completed },
    };
  }

  private advanceWaterJournalQuest(state: IslandState, target: string): void {
    if (target === 'ex10_join' || target === 'ex10_leave') {
      this.requireFlag(state, 'ex10_start');
      if (state.flags.ex10_record === true)
        throw conflict('ALREADY_COMPLETED', 'The lake survey is complete.');
      if (target === 'ex10_join') {
        const unavailable = waterSurveyUnavailable(state);
        if (unavailable)
          throw conflict(
            'PREREQUISITE_REQUIRED',
            'The survey team is unavailable.',
            {
              requirement: `survey_${unavailable}`,
            },
          );
      }
      state.flags.ex10_party = target === 'ex10_join';
      return;
    }
    const steps = [
      'ex10_start',
      'ex10_mark_west',
      'ex10_mark_east',
      'ex10_record',
      'ex10_share',
    ] as const;
    if (!steps.some((step) => step === target))
      throw badRequest('INVALID_TARGET', 'Unknown water journal objective.', {
        field: 'objective',
      });
    if (
      state.quests.Q20?.status !== 'COMPLETED' ||
      state.quests.EX02?.status !== 'COMPLETED' ||
      state.quests.EX07?.status !== 'COMPLETED'
    )
      throw conflict('QUEST_NOT_ACTIVE', 'Complete Q20, EX02 and EX07 first.', {
        quest: 'EX10',
      });
    this.requireNotFlagged(state, target);
    if (target !== 'ex10_start') this.requireFlag(state, 'ex10_start');
    if (target === 'ex10_mark_west' || target === 'ex10_mark_east') {
      if (state.flags.ex10_party !== true)
        throw conflict(
          'PREREQUISITE_REQUIRED',
          'Invite the survey team first.',
          {
            requirement: 'survey_team',
          },
        );
      const unavailable = waterSurveyUnavailable(state);
      if (unavailable)
        throw conflict(
          'PREREQUISITE_REQUIRED',
          'The survey team is unavailable.',
          {
            requirement: `survey_${unavailable}`,
          },
        );
      state.flags[
        target === 'ex10_mark_west' ? 'ex10_team_west' : 'ex10_team_east'
      ] = true;
    }
    if (target === 'ex10_record' || target === 'ex10_share') {
      this.requireFlag(state, 'ex10_mark_west');
      this.requireFlag(state, 'ex10_mark_east');
    }
    if (target === 'ex10_share') this.requireFlag(state, 'ex10_record');
    if (target === 'ex10_record') state.questItems.water_level_journal = 1;
    if (target === 'ex10_start') state.flags.ex10_party = true;
    if (target === 'ex10_record') state.flags.ex10_party = false;
    state.flags[target] = true;
    const completed = steps.filter((step) => state.flags[step] === true);
    state.quests.EX10 = {
      status: target === 'ex10_share' ? 'COMPLETED' : 'ACTIVE',
      objectiveStep: completed.length,
      data: { completedObjectiveIds: completed },
    };
  }

  private updateFishQuest(state: IslandState): void {
    if (state.flags.ex03_start !== true) return;
    const steps = [
      'ex03_start',
      'ex03_rod',
      'ex03_catch',
      'ex03_cook',
      'ex03_complete',
    ];
    const completed = steps.filter((step) => state.flags[step] === true);
    state.quests.EX03 = {
      status: state.flags.ex03_complete === true ? 'COMPLETED' : 'ACTIVE',
      objectiveStep: completed.length,
      data: { completedObjectiveIds: completed },
    };
  }

  private fish(state: IslandState, target?: string): void {
    if (target !== undefined && target !== 'lake' && target !== 'sea')
      throw badRequest('INVALID_TARGET', 'Choose the lake or sea.', {
        field: 'target',
      });
    if (state.quests.EX02?.status !== 'COMPLETED')
      throw conflict('QUEST_NOT_ACTIVE', 'Discover the lake before fishing.', {
        quest: 'EX02',
      });
    if (state.equipment.hand !== 'fishing_rod')
      throw conflict('TOOL_REQUIRED', 'Hold a fishing rod to fish.', {
        tool: 'fishing_rod',
      });
    const readyFlag = target === 'sea' ? 'seaFishReadyAt' : 'lakeFishReadyAt';
    const readyAt = state.flags[readyFlag];
    if (typeof readyAt === 'number' && state.clock.activeSeconds < readyAt)
      throw conflict('NODE_DEPLETED', 'The lake fish need time to recover.', {
        resource: 'fish',
        minutes: Math.ceil((readyAt - state.clock.activeSeconds) / 60),
      });
    addItemsWithinCapacity(state, { raw_fish: 1 });
    state.flags[readyFlag] = state.clock.activeSeconds + 60;
    state.flags.caughtFreshFish = true;
    if (state.flags.ex03_rod === true) {
      state.flags.ex03_catch = true;
      this.updateFishQuest(state);
    }
  }

  private updateHelperQuest(state: IslandState): void {
    if (state.flags.ex04_start !== true) return;
    const steps = ['ex04_start', 'ex04_assign', 'ex04_complete'];
    const completed = steps.filter((step) => state.flags[step] === true);
    state.quests.EX04 = {
      status: state.flags.ex04_complete === true ? 'COMPLETED' : 'ACTIVE',
      objectiveStep: completed.length,
      data: { completedObjectiveIds: completed },
    };
  }

  private assignHelper(state: IslandState, command: GameCommandDto): void {
    if (
      state.quests.Q08?.status !== 'COMPLETED' ||
      state.flags.duyJoined !== true
    )
      throw conflict('QUEST_NOT_ACTIVE', 'Complete Q08 before assigning Duy.', {
        quest: 'EX04',
      });
    if (state.helper || state.gardener?.person === 'duy')
      throw conflict(
        'PREREQUISITE_REQUIRED',
        'Finish or stop the current assignment first.',
        {
          requirement: 'helperToolReturned',
        },
      );
    if (!state.structures.includes('storage'))
      throw conflict(
        'STRUCTURE_NOT_BUILT',
        'Build storage before assigning Duy.',
        { structure: 'storage' },
      );
    if (
      command.choice !== 'wood' &&
      command.choice !== 'stone' &&
      command.choice !== 'fiber'
    )
      throw badRequest('INVALID_CHOICE', 'Choose wood, stone or fiber.');
    const range = command.target ?? DEFAULT_HELPER_RANGE;
    if (!isHelperRange(range))
      throw badRequest('INVALID_TARGET', 'Choose a valid gathering range.', {
        field: 'target',
      });
    const job = command.choice;
    const tool =
      job === 'wood' || job === 'fiber' ? 'stone_axe' : 'stone_pickaxe';
    const region = campRegionOf(state);
    if (!region)
      throw conflict('PREREQUISITE_REQUIRED', 'Choose a camp first.', {
        requirement: 'campChosen',
      });
    const node = availableHelperNode(
      job,
      region,
      state.nodes,
      state.clock.activeSeconds,
      range,
    );
    if (!node)
      throw conflict(
        'NODE_DEPLETED',
        'No suitable resource is currently available.',
        {
          resource: job,
          minutes: 1,
        },
      );
    if (state.equipment.hand === tool) state.equipment.hand = null;
    else consumeItems(state, { [tool]: 1 });
    state.helper = {
      job,
      tool,
      nodeId: node.id,
      progressSeconds: 0,
      status: 'working',
    };
    if (state.flags.ex04_start === true && state.flags.ex04_complete !== true) {
      state.flags.ex04_assign = true;
      this.updateHelperQuest(state);
    }
  }

  private advanceHelper(state: IslandState, elapsed: number): void {
    const helper = state.helper;
    if (!helper || helper.status === 'finished' || elapsed < 0) return;
    const node = RESOURCE_NODE_BY_ID.get(helper.nodeId);
    if (!node) throw new Error(`Unknown helper resource ${helper.nodeId}`);
    const busyWithDrill = isVillagerOnDrill(state.flags, 'duy');
    const escortingCore =
      state.quests.Q23?.status === 'ACTIVE' &&
      state.villager.assignment === 'patrol';
    const entry = state.nodes[node.id];
    const inventoryFull = usedSlots(state.inventory) >= INVENTORY_SLOTS;
    const dangerNearby =
      ['warning', 'chase', 'windup'].includes(state.wildlife.boar.phase) ||
      ['warning', 'chase', 'windup'].includes(state.wildlife.cave_bear.phase);
    const blockedReason = busyWithDrill
      ? 'drill'
      : escortingCore
        ? 'patrol'
        : inventoryFull
          ? 'inventory_full'
          : state.storm.started || state.storm.warningStartedAt !== null
            ? 'weather'
            : dangerNearby
              ? 'danger'
              : entry?.respawnAt != null &&
                  state.clock.activeSeconds < entry.respawnAt
                ? 'node_regrowing'
                : undefined;
    if (blockedReason) {
      helper.status = 'blocked';
      helper.blockedReason = blockedReason;
      return;
    }
    delete helper.blockedReason;
    helper.status = 'working';
    if (helper.paused) return;
    helper.progressSeconds = Math.min(
      HELPER_WORK_SECONDS,
      helper.progressSeconds + elapsed,
    );
    if (helper.progressSeconds < HELPER_WORK_SECONDS) return;
    const kind = RESOURCE_KINDS[node.kind];
    const used = (entry?.respawnAt != null ? 0 : (entry?.used ?? 0)) + 1;
    state.nodes[node.id] =
      used >= kind.charges
        ? { used, respawnAt: state.clock.activeSeconds + kind.respawnSeconds }
        : { used, respawnAt: null };
    helper.status = 'finished';
  }

  private setHelperPaused(state: IslandState, command: GameCommandDto): void {
    if (command.choice !== 'pause' && command.choice !== 'resume')
      throw badRequest('INVALID_CHOICE', 'Choose pause or resume.');
    const helper = state.helper;
    if (!helper || helper.status === 'finished')
      throw conflict(
        'PREREQUISITE_REQUIRED',
        'An unfinished helper assignment is required.',
        { requirement: 'helperAssigned' },
      );
    const paused = command.choice === 'pause';
    if ((helper.paused === true) === paused)
      throw conflict(
        'PREREQUISITE_REQUIRED',
        paused
          ? 'The assignment is already paused.'
          : 'The assignment is not paused.',
        { requirement: 'helperAssigned' },
      );
    helper.paused = paused;
    if (paused) delete helper.resumedAt;
    else helper.resumedAt = this.clock.now();
    this.advanceHelper(state, 0);
  }

  private stopHelper(state: IslandState): void {
    const helper = state.helper;
    if (!helper)
      throw conflict(
        'PREREQUISITE_REQUIRED',
        'No helper assignment is active.',
        { requirement: 'helperAssigned' },
      );
    if (helper.status === 'finished')
      throw conflict(
        'PREREQUISITE_REQUIRED',
        'Collect the finished work first.',
        { requirement: 'helperOutputCollected' },
      );
    addItemsWithinCapacity(state, { [helper.tool]: 1 });
    state.helper = null;
  }

  private collectHelperOutput(state: IslandState): void {
    const helper = state.helper;
    if (!helper || helper.status !== 'finished')
      throw conflict('NO_VILLAGER_OUTPUT', 'No helper output is ready.');
    const questReward =
      state.flags.ex04_start === true && state.flags.ex04_complete !== true;
    addItemsWithinCapacity(
      state,
      helperHarvest(helper.job, helper.tool, questReward),
    );
    state.helper = null;
    if (questReward) {
      state.flags.ex04_complete = true;
      this.updateHelperQuest(state);
    }
  }

  private updateGardenerQuest(state: IslandState): void {
    if (state.flags.ex05_start !== true) return;
    const steps = ['ex05_start', 'ex05_assign', 'ex05_plant', 'ex05_complete'];
    const completed = steps.filter((step) => state.flags[step] === true);
    state.quests.EX05 = {
      status: state.flags.ex05_complete === true ? 'COMPLETED' : 'ACTIVE',
      objectiveStep: completed.length,
      data: { completedObjectiveIds: completed },
    };
  }

  private updateNativeGardenQuest(state: IslandState): void {
    if (state.flags.ex09_start !== true) return;
    const steps = [
      'ex09_start',
      'ex09_sample',
      'ex09_plot',
      'ex09_assign',
      'ex09_plant',
      'ex09_harvest',
      'ex09_complete',
    ];
    const completed = steps.filter((step) => state.flags[step] === true);
    state.quests.EX09 = {
      status: state.flags.ex09_complete === true ? 'COMPLETED' : 'ACTIVE',
      objectiveStep: completed.length,
      data: { completedObjectiveIds: completed },
    };
  }

  private advanceNativeGardenQuest(
    state: IslandState,
    command: GameCommandDto,
  ): void {
    if (
      state.quests.Q14?.status !== 'COMPLETED' ||
      state.quests.EX05?.status !== 'COMPLETED'
    )
      throw conflict('QUEST_NOT_ACTIVE', 'Complete Q14 and EX05 before EX09.', {
        quest: 'EX09',
      });
    const target = command.target;
    if (target === 'ex09_start') {
      this.requireNotFlagged(state, 'ex09_start');
      this.requireFlag(state, 'anRescued');
    } else {
      this.requireFlag(state, 'ex09_start');
      if (target === 'ex09_sample') {
        if (
          (state.inventory.native_seed ?? 0) > 0 ||
          state.nativeFarm.planted ||
          state.gardener?.plot === 'native'
        )
          throw conflict(
            'ALREADY_COMPLETED',
            'A native seed or crop is already available.',
          );
        addItemsWithinCapacity(state, { native_seed: 1 });
      } else if (target === 'ex09_plot') {
        this.requireFlag(state, 'ex09_sample');
        this.requireNotFlagged(state, 'ex09_plot');
        if (command.choice !== 'west' && command.choice !== 'east')
          throw badRequest('INVALID_CHOICE', 'Choose a plot near the lake.');
        if (
          state.equipment.hand !== 'garden_hoe' &&
          (state.inventory.garden_hoe ?? 0) < 1
        )
          throw conflict('TOOL_REQUIRED', 'A garden hoe is required.', {
            tool: 'garden_hoe',
          });
        state.flags.ex09_plot_choice = command.choice;
      } else if (target === 'ex09_complete') {
        this.requireFlag(state, 'ex09_harvest');
        this.requireNotFlagged(state, 'ex09_complete');
        addItemsWithinCapacity(state, { seed: 1, meal: 1 });
      } else {
        throw badRequest('INVALID_TARGET', 'Unknown native garden objective.', {
          field: 'objective',
        });
      }
    }
    if (target) state.flags[target] = true;
    this.updateNativeGardenQuest(state);
  }

  private assignGardener(state: IslandState, command: GameCommandDto): void {
    this.requireFlag(state, 'ex05_start');
    if (command.choice !== 'duy' && command.choice !== 'an')
      throw badRequest('INVALID_CHOICE', 'Choose Duy or An.');
    const person = command.choice;
    this.requireFlag(state, person === 'duy' ? 'duyJoined' : 'anRescued');
    if (state.gardener || (person === 'duy' && state.helper))
      throw conflict(
        'PREREQUISITE_REQUIRED',
        'Finish the existing assignment first.',
        { requirement: 'helperToolReturned' },
      );
    if (
      command.target !== undefined &&
      command.target !== 'camp' &&
      command.target !== 'native'
    )
      throw badRequest('INVALID_TARGET', 'Choose a garden plot.', {
        field: 'target',
      });
    const plot = command.target === 'native' ? 'native' : 'camp';
    if (plot === 'native') this.requireFlag(state, 'ex09_plot');
    if (plot === 'camp' && !state.structures.includes('garden_bed'))
      throw conflict('STRUCTURE_NOT_BUILT', 'A garden bed is required.', {
        structure: 'garden_bed',
      });
    if (plot === 'camp' && state.farm.planted)
      throw conflict('CROP_STATE_INVALID', 'Harvest the existing crop first.');
    if (
      plot === 'camp' &&
      state.quests.Q10?.status === 'ACTIVE' &&
      state.flags.gardenExpanded !== true &&
      (state.inventory.seed ?? 0) <= 4
    )
      throw conflict(
        'PREREQUISITE_REQUIRED',
        'Reserve four seeds for the community garden.',
        { requirement: 'gardenExpanded' },
      );
    const toolInHand = state.equipment.hand === 'garden_hoe';
    const farm = plot === 'native' ? state.nativeFarm : state.farm;
    const region = campRegionOf(state);
    if (!region)
      throw conflict('PREREQUISITE_REQUIRED', 'Choose a camp first.', {
        requirement: 'campChosen',
      });
    const selectedPlot = state.flags.ex09_plot_choice;
    if (plot === 'native' && selectedPlot !== 'west' && selectedPlot !== 'east')
      throw conflict('PREREQUISITE_REQUIRED', 'Choose the native plot first.', {
        requirement: 'ex09_plot',
      });
    consumeItems(state, {
      ...(!farm.planted
        ? { [plot === 'native' ? 'native_seed' : 'seed']: 1 }
        : {}),
      ...(!farm.watered ? { clean_water: 1 } : {}),
      ...(toolInHand ? {} : { garden_hoe: 1 }),
    });
    if (toolInHand) state.equipment.hand = null;
    const travelSeconds =
      plot === 'native' && (selectedPlot === 'west' || selectedPlot === 'east')
        ? Math.ceil(
            distance(CAMP_ANCHORS[region], NATIVE_PLOTS[selectedPlot]) / 2.2,
          )
        : 0;
    state.gardener = {
      person,
      plot,
      travelSeconds,
      preparationSeconds: farm.planted ? 10 : 0,
      status:
        travelSeconds > 0
          ? 'traveling'
          : farm.watered
            ? 'growing'
            : 'preparing',
    };
    if (plot === 'native') {
      state.flags.ex09_assign = true;
      this.updateNativeGardenQuest(state);
    } else if (state.flags.ex05_complete !== true) {
      state.flags.ex05_assign = true;
      this.updateGardenerQuest(state);
    }
  }

  private advanceGardener(state: IslandState, elapsed: number): void {
    const gardener = state.gardener;
    if (!gardener || gardener.status === 'finished' || elapsed < 0) return;
    const onDrill = isVillagerOnDrill(state.flags, gardener.person);
    const onPatrol =
      gardener.person === 'duy' &&
      state.quests.Q23?.status === 'ACTIVE' &&
      state.villager.assignment === 'patrol';
    const onRescue =
      gardener.person === 'an' &&
      state.quests.Q14?.status === 'ACTIVE' &&
      state.flags.q14_deliver !== true;
    const blockedReason = onDrill
      ? 'drill'
      : onPatrol
        ? 'patrol'
        : onRescue
          ? 'rescue'
          : undefined;
    if (blockedReason) {
      gardener.status = 'blocked';
      gardener.blockedReason = blockedReason;
      return;
    }
    delete gardener.blockedReason;
    const farm = gardener.plot === 'native' ? state.nativeFarm : state.farm;
    if (gardener.paused) {
      gardener.status =
        gardener.travelSeconds > 0
          ? 'traveling'
          : farm.watered
            ? 'growing'
            : 'preparing';
      return;
    }
    if (gardener.travelSeconds > 0) {
      gardener.status = 'traveling';
      const travelled = Math.min(elapsed, gardener.travelSeconds);
      gardener.travelSeconds -= travelled;
      elapsed -= travelled;
      if (gardener.travelSeconds > 0) return;
    }
    if (!farm.watered) {
      gardener.status = 'preparing';
      gardener.preparationSeconds = Math.min(
        20,
        gardener.preparationSeconds + elapsed,
      );
      if (gardener.preparationSeconds >= 10 && !farm.planted)
        Object.assign(farm, {
          planted: true,
          watered: false,
          growthSeconds: 0,
        });
      if (gardener.preparationSeconds < 20) return;
      farm.watered = true;
      if (gardener.plot === 'native') {
        state.flags.ex09_plant = true;
        this.updateNativeGardenQuest(state);
      } else if (state.flags.ex05_complete !== true) {
        state.flags.ex05_plant = true;
        this.updateGardenerQuest(state);
      }
    }
    gardener.status = 'growing';
    if (farm.growthSeconds >= CROP_GROWTH_SECONDS) {
      Object.assign(farm, { planted: false, watered: false, growthSeconds: 0 });
      gardener.status = 'finished';
    }
  }

  private setGardenerPaused(state: IslandState, command: GameCommandDto): void {
    if (command.choice !== 'pause' && command.choice !== 'resume')
      throw badRequest('INVALID_CHOICE', 'Choose pause or resume.');
    const gardener = state.gardener;
    if (!gardener || gardener.status === 'finished')
      throw conflict(
        'PREREQUISITE_REQUIRED',
        'An unfinished garden assignment is required.',
        { requirement: 'gardenerAssigned' },
      );
    const paused = command.choice === 'pause';
    if ((gardener.paused === true) === paused)
      throw conflict(
        'PREREQUISITE_REQUIRED',
        paused
          ? 'The assignment is already paused.'
          : 'The assignment is not paused.',
        { requirement: 'gardenerAssigned' },
      );
    gardener.paused = paused;
    if (paused) delete gardener.resumedAt;
    else gardener.resumedAt = this.clock.now();
    this.advanceGardener(state, 0);
  }

  private stopGardener(state: IslandState): void {
    const gardener = state.gardener;
    if (!gardener)
      throw conflict('PREREQUISITE_REQUIRED', 'No gardener is assigned.', {
        requirement: 'gardenerAssigned',
      });
    if (gardener.status === 'finished')
      throw conflict('PREREQUISITE_REQUIRED', 'Collect the harvest first.', {
        requirement: 'gardenerOutputCollected',
      });
    const farm = gardener.plot === 'native' ? state.nativeFarm : state.farm;
    addItemsWithinCapacity(state, gardenerRefund(gardener.plot, farm));
    state.gardener = null;
  }

  private collectGardenerOutput(
    state: IslandState,
    command: GameCommandDto,
  ): void {
    const gardener = state.gardener;
    if (gardener?.status !== 'finished')
      throw conflict('NO_VILLAGER_OUTPUT', 'No harvest is ready.');
    if ((command.target === 'native' ? 'native' : 'camp') !== gardener.plot)
      throw badRequest(
        'INVALID_TARGET',
        'Collect the harvest from its assigned plot.',
        { field: 'target' },
      );
    const native = gardener.plot === 'native';
    const questReward = !native && state.flags.ex05_complete !== true;
    addItemsWithinCapacity(state, gardenerHarvest(gardener.plot, questReward));
    state.gardener = null;
    if (native) {
      state.flags.ex09_harvest = true;
      this.updateNativeGardenQuest(state);
    }
    if (questReward) {
      state.flags.ex05_complete = true;
      this.updateGardenerQuest(state);
    }
  }

  private setMapMarker(state: IslandState, command: GameCommandDto): void {
    if (
      state.islandLevel < 9 &&
      state.quests.Q09.status !== 'ACTIVE' &&
      state.flags.ex01_start !== true &&
      state.flags.ex02_start !== true
    )
      throw conflict('LEVEL_LOCKED', 'The region map is not yet available.', {
        level: 9,
      });
    const match = /^(-?\d{1,3}):(-?\d{1,3})$/.exec(command.target ?? '');
    if (!match || !isInsideIsland(Number(match[1]), Number(match[2])))
      throw badRequest('INVALID_TARGET', 'Choose a point on the island.', {
        field: 'mapPoint',
      });
    const marker = `${Number(match[1])}:${Number(match[2])}`;
    const previous = state.flags.userMapMarkers;
    const markers = Array.isArray(previous) ? previous : [];
    if (markers.includes(marker)) {
      state.flags.userMapMarkers = markers.filter((entry) => entry !== marker);
    } else {
      if (markers.length >= 12)
        throw conflict('MAP_MARKERS_FULL', 'The map already has 12 markers.');
      state.flags.userMapMarkers = [...markers, marker];
    }
  }

  private buildWaterFilter(state: IslandState): void {
    this.requireIslandLevel(state, 5, 'The water filter');
    if (state.structures.includes('water_filter'))
      throw conflict('ALREADY_COMPLETED', 'The water filter is already built.');
    consumeItems(state, { wood: 6, charcoal: 4, cloth: 2 });
    state.structures.push('water_filter');
  }

  private filterWater(state: IslandState): void {
    if (!state.structures.includes('water_filter'))
      throw conflict('STRUCTURE_NOT_BUILT', 'Build a water filter first.', {
        structure: 'water_filter',
      });
    consumeItems(state, { raw_water: 1, charcoal: 1 });
    addItemsWithinCapacity(state, { clean_water: 1 });
  }

  private requireProfile(state: IslandState): void {
    if (!state.profile) {
      throw conflict(
        'PROFILE_REQUIRED',
        'Choose a character and landing region first.',
      );
    }
  }

  private requireIslandLevel(
    state: IslandState,
    minimum: number,
    feature: string,
  ): void {
    if (state.islandLevel < minimum) {
      throw conflict(
        'LEVEL_LOCKED',
        `${feature} unlocks at island level ${minimum}.`,
        {
          level: minimum,
          feature,
        },
      );
    }
  }

  private requireQuest(state: IslandState, level: number): void {
    const activeQuestId = questId(level);
    if (state.quests[activeQuestId]?.status !== 'ACTIVE') {
      throw conflict('QUEST_NOT_ACTIVE', `${activeQuestId} is not active.`, {
        quest: activeQuestId,
      });
    }
  }

  private requireFlag(state: IslandState, key: string): void {
    if (state.flags[key] !== true) {
      throw conflict(
        'PREREQUISITE_REQUIRED',
        `Complete the prerequisite: ${key}.`,
        { requirement: key },
      );
    }
  }

  private requireNotFlagged(state: IslandState, key: string): void {
    if (state.flags[key] === true) {
      throw conflict(
        'ALREADY_COMPLETED',
        `This objective is already complete: ${key}.`,
        { objective: key },
      );
    }
  }

  private requireAllSignals(state: IslandState, prefix: string): void {
    for (const signal of SIGNALS) this.requireFlag(state, `${prefix}${signal}`);
  }

  private requireSignalTarget(target: string | undefined): string {
    if (!target || !SIGNALS.includes(target)) {
      throw badRequest('INVALID_TARGET', 'Choose a valid signal location.', {
        field: 'signal',
      });
    }
    return target;
  }

  updateQuestProgress(state: IslandState): void {
    const questObjectives: Record<number, Array<[string, string]>> = {
      1: [
        ['Q01-01', 'starterCacheOpened'],
        ['Q01-02', 'campChosen'],
        ['Q01-03', 'shelterBuilt'],
        ['Q01-04', 'campfireLit'],
        ['Q01-05', 'restedAtCamp'],
        ['Q01-06', 'axeCrafted'],
      ],
      2: [
        ['Q02-01', 'waterSourceMarked'],
        ['Q02-02', 'rawWaterCollected'],
        ['Q02-03', 'cleanWaterMade'],
        ['Q02-04', 'cleanWaterDrank'],
        ['Q02-05', 'mapMarked'],
        ['Q02-06', 'level2TurnedIn'],
      ],
      3: [
        ['Q03-01', 'allSignalsScanned'],
        ['Q03-02', 'rescueGearCollected'],
        ['Q03-03', 'linhRescued'],
        ['Q03-04', 'linhPriorityChosen'],
        ['Q03-05', 'level3TurnedIn'],
        ['Q03-06', 'linhPathCleared'],
      ],
      4: [
        ['Q04-01', 'receiverCrafted'],
        ['Q04-02', 'allSignalsCalibrated'],
        ['Q04-03', 'towerWarningRecorded'],
        ['Q04-04', 'level4TurnedIn'],
        ['Q04-05', 'pickaxeCrafted'],
      ],
      5: [
        ['Q05-01', 'level5ProjectStarted'],
        ['Q05-02', 'level5ProjectFunded'],
        ['Q05-03', 'storageBuilt'],
        ['Q05-04', 'suppliesStored'],
        ['Q05-05', 'stormWarningStarted'],
        ['Q05-06', 'stormSurvived'],
        ['Q05-07', 'stormDamageRepaired'],
        ['Q05-08', 'level5TurnedIn'],
        ['Q05-09', 'commandPostBuilt'],
      ],
      6: [
        ['Q06-01', 'streamRouteFound'],
        ['Q06-02', 'streamBanksMarked'],
        ['Q06-03', 'handrailRopeCrafted'],
        ['Q06-04', 'handrailBuilt'],
        ['Q06-05', 'farWaterBoiled'],
        ['Q06-06', 'level6TurnedIn'],
      ],
      7: [
        ['Q07-01', 'gardenSurveyed'],
        ['Q07-02', 'gardenSeedsCollected'],
        ['Q07-03', 'fieldNotesRecorded'],
        ['Q07-04', 'gardenBedBuilt'],
        ['Q07-05', 'gardenSeedsSown'],
        ['Q07-06', 'gardenWatered'],
        ['Q07-07', 'gardenFoodStored'],
        ['Q07-08', 'level7TurnedIn'],
      ],
      8: [
        ['Q08-01', 'duyTracksFound'],
        ['Q08-02', 'duyRouteChosen'],
        ['Q08-03', 'duyRescued'],
        ['Q08-04', 'duyJoined'],
        ['Q08-05', 'duyRouteReported'],
        ['Q08-06', 'level8TurnedIn'],
      ],
      9: [
        ['Q09-01', 'regionMapMarked'],
        ['Q09-02', 'safeRouteConfirmed'],
        ['Q09-03', 'trailMarkerBuilt'],
        ['Q09-04', 'trailReported'],
        ['Q09-05', 'level9TurnedIn'],
      ],
      10: [
        ['Q10-01', 'level10ProjectFunded'],
        ['Q10-02', 'fortifiedHouseBuilt'],
        ['Q10-03', 'gardenExpanded'],
        ['Q10-04', 'communityMealStored'],
        ['Q10-05', 'animalThreatResolved'],
        ['Q10-06', 'villagerAssigned'],
        ['Q10-07', 'level10TurnedIn'],
      ],
      11: [
        ['Q11-01', 'pickaxeCrafted'],
        ['Q11-02', 'cliffRockCleared'],
        ['Q11-03', 'cliffSamplesCollected'],
        ['Q11-04', 'cliffRouteSecured'],
        ['Q11-05', 'cliffReturnReported'],
        ['Q11-06', 'level11TurnedIn'],
      ],
    };
    for (const [level, steps] of Object.entries(CHAPTER_QUESTS)) {
      const orderedFlags = [
        ...steps.filter((step) => !step.afterLevelUp).map((step) => step.id),
        `level${level}TurnedIn`,
        ...steps.filter((step) => step.afterLevelUp).map((step) => step.id),
      ];
      const stableFlags =
        level === '14'
          ? [
              ...orderedFlags.filter(
                (flag) =>
                  !flag.startsWith('q14_evacuate_') &&
                  flag !== 'q14_board' &&
                  flag !== 'q14_disembark',
              ),
              'q14_evacuate_first',
              'q14_evacuate_second',
              'q14_board',
              'q14_disembark',
            ]
          : level === '22'
            ? [
                ...orderedFlags.filter((flag) => flag !== 'q22_dive'),
                'q22_dive',
              ]
            : orderedFlags;
      questObjectives[Number(level)] = orderedFlags
        .map((flag): [string, string] => [
          `Q${level}-${String(stableFlags.indexOf(flag) + 1).padStart(2, '0')}`,
          flag,
        ])
        .filter(([, flag]) => {
          const step = steps.find((entry) => entry.id === flag);
          return !step || chapterStepApplies(step, state.flags);
        });
    }
    state.flags.streamBanksMarked =
      state.flags['streamBank:near'] === true &&
      state.flags['streamBank:far'] === true;
    state.flags.duyTracksFound = DUY_TRACKS.every(
      (track) => state.flags[`duyTrack:${track}`] === true,
    );
    state.flags.regionMapMarked = MAP_POINTS.every(
      (point) => state.flags[`mapPoint:${point}`] === true,
    );
    for (const [levelText, objectives] of Object.entries(questObjectives)) {
      const quest = state.quests[questId(Number(levelText))];
      if (levelText === '3') {
        state.flags.allSignalsScanned = SIGNALS.every(
          (signal) => state.flags[`signal:${signal}`] === true,
        );
      } else if (levelText === '4') {
        state.flags.allSignalsCalibrated = SIGNALS.every(
          (signal) => state.flags[`calibrated:${signal}`] === true,
        );
      }
      const completedObjectiveIds = objectives
        .filter(([, flag]) => state.flags[flag] === true)
        .map(([objectiveId]) => objectiveId);
      quest.objectiveStep = completedObjectiveIds.length;
      quest.data.completedObjectiveIds = completedObjectiveIds;
    }
  }
}

function spawnPosition(state: IslandState): Point {
  if (state.position) return { ...state.position };
  const region = state.profile?.landingRegion;
  return region ? { ...LANDING_POSITIONS[region] } : { x: 0, z: 0 };
}

function questId(level: number): string {
  return `Q${String(level).padStart(2, '0')}`;
}

function addItems(state: IslandState, items: Record<string, number>): void {
  for (const [item, amount] of Object.entries(items)) {
    state.inventory[item] = (state.inventory[item] ?? 0) + amount;
  }
}

function consumeItems(state: IslandState, items: Record<string, number>): void {
  const missing = Object.entries(items).filter(
    ([item, amount]) => (state.inventory[item] ?? 0) < amount,
  );
  if (missing.length > 0) {
    throw conflict(
      'INSUFFICIENT_ITEMS',
      `Not enough materials: ${missing
        .map(
          ([item, amount]) =>
            `${item} ${amount - (state.inventory[item] ?? 0)}`,
        )
        .join(', ')}.`,
      {
        items: missing.map(([item, amount]) => ({
          item,
          missing: amount - (state.inventory[item] ?? 0),
        })),
      },
    );
  }
  for (const [item, amount] of Object.entries(items)) {
    state.inventory[item] -= amount;
  }
}

function addItemsWithinCapacity(
  state: IslandState,
  items: Record<string, number>,
): void {
  const next = { ...state.inventory };
  for (const [item, amount] of Object.entries(items)) {
    next[item] = (next[item] ?? 0) + amount;
  }
  if (usedSlots(next) > INVENTORY_SLOTS) {
    throw conflict('INVENTORY_FULL', 'The backpack is full.', {
      slots: INVENTORY_SLOTS,
    });
  }
  state.inventory = next;
}

function snapshot(island: IslandStateEntity): GameSnapshot {
  return {
    stateVersion: island.stateVersion,
    islandLevel: island.islandLevel,
    state: island.state,
  };
}
