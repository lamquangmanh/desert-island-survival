import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { DataSource, In, LessThanOrEqual, type EntityManager } from 'typeorm';
import { badRequest, conflict, forbidden, notFound } from '../common/api-error';
import { IslandStateEntity } from '../database/entities/island-state.entity';
import { MarketListingEntity } from '../database/entities/market-listing.entity';
import { MarketOperationEntity } from '../database/entities/market-operation.entity';
import { GameClock } from '../game/game-clock';
import { GameService } from '../game/game.service';
import { normalizeIslandState, type IslandState } from '../game/island-state';
import { INVENTORY_SLOTS, ITEMS, usedSlots } from '../game/items';
import { RealtimeService } from '../realtime/realtime.service';
import type { CreateListingDto, NpcSaleDto } from './market.dto';

const NPC_PRICES: Readonly<Record<string, number>> = {
  wood: 1,
  stone: 1,
  fiber: 1,
  iron_ore: 4,
};
const MAX_BALANCE = 2_000_000_000;
type Result = MarketOperationEntity['result'];

@Injectable()
export class MarketService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MarketService.name);
  private timer?: ReturnType<typeof setInterval>;
  private expiring = false;

  constructor(
    private readonly dataSource: DataSource,
    private readonly clock: GameClock,
    private readonly game: GameService,
    private readonly realtime: RealtimeService,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void this.expireDue().catch((error: unknown) =>
        this.logger.error('Market expiry failed', error),
      );
    }, 60_000);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async overview(accountId: string): Promise<{
    balance: number;
    listings: MarketListingEntity[];
    own: MarketListingEntity[];
    npcPrices: Readonly<Record<string, number>>;
  }> {
    const island = await this.dataSource
      .getRepository(IslandStateEntity)
      .findOneBy({ accountId });
    if (!island)
      throw notFound('ISLAND_NOT_FOUND', 'Island state was not found.');
    normalizeIslandState(island.state);
    this.requireMarket(island);
    const listings = await this.dataSource
      .getRepository(MarketListingEntity)
      .createQueryBuilder('listing')
      .where('listing.status = :status AND listing.expires_at > :now', {
        status: 'active',
        now: new Date(this.clock.now()),
      })
      .orderBy('listing.created_at', 'DESC')
      .take(100)
      .getMany();
    const own = await this.dataSource.getRepository(MarketListingEntity).find({
      where: {
        sellerId: accountId,
        status: In(['active', 'cancel_pending', 'expired_pending']),
      },
      order: { createdAt: 'DESC' },
      take: 100,
    });
    return {
      balance: island.state.harborCoins,
      listings,
      own,
      npcPrices: NPC_PRICES,
    };
  }

  async create(accountId: string, dto: CreateListingDto): Promise<Result> {
    const fingerprint = JSON.stringify([
      'create',
      dto.item,
      dto.quantity,
      dto.price,
      dto.hours,
    ]);
    const committed = await this.dataSource.transaction(async (manager) => {
      const island = await this.lockIsland(manager, accountId);
      const prior = await this.previous(
        manager,
        accountId,
        dto.requestId,
        fingerprint,
      );
      if (prior) return { result: prior, changed: [] };
      this.requireMarket(island);
      this.requireTradable(dto.item);
      const listings = manager.getRepository(MarketListingEntity);
      const count = await listings.count({
        where: {
          sellerId: accountId,
          status: In(['active', 'cancel_pending', 'expired_pending']),
        },
      });
      if (count >= 20)
        throw conflict('MARKET_LIMIT', 'Too many open listings.');
      this.takeItems(island.state, dto.item, dto.quantity);
      const listing = await listings.save(
        listings.create({
          sellerId: accountId,
          buyerId: null,
          item: dto.item,
          quantity: dto.quantity,
          price: dto.price,
          status: 'active',
          expiresAt: new Date(this.clock.now() + dto.hours * 3_600_000),
          createdAt: new Date(this.clock.now()),
        }),
      );
      if (!island.state.flags.q30_market_tutorial)
        island.state.flags.q30TutorialListing = listing.id;
      await this.saveIsland(manager, island);
      const result = await this.remember(
        manager,
        accountId,
        dto.requestId,
        fingerprint,
        {
          listingId: listing.id,
          status: listing.status,
        },
      );
      return { result, changed: [island] };
    });
    this.publishStates(committed.changed);
    if (committed.changed.length > 0) {
      this.realtime.marketChanged([accountId]);
    }
    return committed.result;
  }

  async sellNpc(accountId: string, dto: NpcSaleDto): Promise<Result> {
    const fingerprint = JSON.stringify(['npc', dto.item, dto.quantity]);
    const committed = await this.dataSource.transaction(async (manager) => {
      const island = await this.lockIsland(manager, accountId);
      const prior = await this.previous(
        manager,
        accountId,
        dto.requestId,
        fingerprint,
      );
      if (prior) return { result: prior, changed: [] };
      this.requireMarket(island);
      const price = Object.hasOwn(NPC_PRICES, dto.item)
        ? NPC_PRICES[dto.item]
        : undefined;
      if (!price)
        throw badRequest('INVALID_TARGET', 'This item has no NPC contract.');
      this.takeItems(island.state, dto.item, dto.quantity);
      this.credit(island.state, price * dto.quantity);
      await this.saveIsland(manager, island);
      const result = await this.remember(
        manager,
        accountId,
        dto.requestId,
        fingerprint,
        {
          listingId: null,
          status: 'sold',
        },
      );
      return { result, changed: [island] };
    });
    this.publishStates(committed.changed);
    return committed.result;
  }

  async resolve(
    accountId: string,
    listingId: string,
    requestId: string,
    action: 'buy' | 'cancel',
  ): Promise<Result> {
    const fingerprint = JSON.stringify([action, listingId]);
    const committed = await this.dataSource.transaction(async (manager) => {
      const listing = await manager.getRepository(MarketListingEntity).findOne({
        where: { id: listingId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!listing) throw notFound('NOT_FOUND', 'Listing not found.');
      const accounts = [...new Set([accountId, listing.sellerId])].sort();
      const islands = new Map<string, IslandStateEntity>();
      for (const id of accounts)
        islands.set(id, await this.lockIsland(manager, id));
      const actor = islands.get(accountId)!;
      const seller = islands.get(listing.sellerId)!;
      const prior = await this.previous(
        manager,
        accountId,
        requestId,
        fingerprint,
      );
      if (prior) return { result: prior, changed: [], publicChanged: false };
      const publicChanged = listing.status === 'active';
      if (action === 'cancel') {
        if (accountId !== listing.sellerId)
          throw forbidden('FORBIDDEN', 'Only the seller can cancel.');
        if (
          !['active', 'cancel_pending', 'expired_pending'].includes(
            listing.status,
          )
        ) {
          throw conflict('MARKET_STATUS', 'Listing is no longer refundable.');
        }
        const expired =
          listing.status === 'expired_pending' ||
          (listing.status === 'active' &&
            listing.expiresAt.getTime() <= this.clock.now());
        this.refund(listing, seller, expired);
        await manager.getRepository(MarketListingEntity).save(listing);
        await this.saveIsland(manager, seller);
      } else {
        this.requireMarket(actor);
        this.requireMarket(seller);
        if (accountId === listing.sellerId)
          throw badRequest(
            'CANNOT_TARGET_SELF',
            'Cannot buy your own listing.',
          );
        if (
          listing.status !== 'active' ||
          listing.expiresAt.getTime() <= this.clock.now()
        ) {
          throw conflict('MARKET_STATUS', 'Listing is no longer available.');
        }
        if (actor.state.harborCoins < listing.price)
          throw conflict('MARKET_FUNDS', 'Insufficient balance.');
        if (!this.giveItems(actor.state, listing.item, listing.quantity)) {
          throw conflict('INVENTORY_FULL', 'The buyer inventory is full.', {
            slots: INVENTORY_SLOTS,
          });
        }
        const fee = Math.max(1, Math.floor(listing.price * 0.02));
        this.credit(seller.state, listing.price - fee);
        actor.state.harborCoins -= listing.price;
        listing.status = 'sold';
        listing.buyerId = accountId;
        await manager.getRepository(MarketListingEntity).save(listing);
        await this.saveIsland(manager, actor);
        await this.saveIsland(manager, seller);
      }
      const result = await this.remember(
        manager,
        accountId,
        requestId,
        fingerprint,
        {
          listingId,
          status: listing.status,
        },
      );
      return {
        result,
        changed: action === 'cancel' ? [seller] : [actor, seller],
        publicChanged,
      };
    });
    this.publishStates(committed.changed);
    if (committed.publicChanged) {
      this.realtime.marketChanged(
        committed.changed.map((island) => island.accountId),
      );
    }
    return committed.result;
  }

  async expireDue(): Promise<void> {
    if (this.expiring) return;
    this.expiring = true;
    let publicChanged = false;
    try {
      const due = await this.dataSource
        .getRepository(MarketListingEntity)
        .find({
          where: {
            status: 'active',
            expiresAt: LessThanOrEqual(new Date(this.clock.now())),
          },
          order: { expiresAt: 'ASC' },
          take: 100,
        });
      for (const entry of due) {
        const changed = await this.dataSource.transaction(async (manager) => {
          const listing = await manager
            .getRepository(MarketListingEntity)
            .findOne({
              where: { id: entry.id },
              lock: { mode: 'pessimistic_write' },
            });
          if (
            !listing ||
            !['active', 'expired_pending'].includes(listing.status) ||
            listing.expiresAt.getTime() > this.clock.now()
          )
            return;
          const island = await this.lockIsland(manager, listing.sellerId);
          const previousStatus = listing.status;
          this.refund(listing, island, true);
          if (listing.status !== previousStatus) {
            await manager.getRepository(MarketListingEntity).save(listing);
            if (listing.status === 'expired') {
              await this.saveIsland(manager, island);
            }
            return {
              island,
              stateChanged: listing.status === 'expired',
              publicChanged: previousStatus === 'active',
            };
          }
          return undefined;
        });
        if (changed) {
          publicChanged ||= changed.publicChanged;
          if (changed.stateChanged) this.publishStates([changed.island]);
          else this.publishMarketChange(changed.island.accountId);
        }
      }
    } finally {
      if (publicChanged) this.realtime.marketChanged();
      this.expiring = false;
    }
  }

  private publishStates(islands: IslandStateEntity[]): void {
    for (const island of islands) {
      if (!this.realtime.isOnline(island.accountId)) continue;
      this.realtime.emitToAccount(
        island.accountId,
        'game:state',
        this.game.snapshotForIsland(island),
      );
      this.publishMarketChange(island.accountId);
    }
  }

  private publishMarketChange(accountId: string): void {
    this.realtime.emitToAccount(accountId, 'market:changed', {});
  }

  private refund(
    listing: MarketListingEntity,
    island: IslandStateEntity,
    expired: boolean,
  ): void {
    if (!this.giveItems(island.state, listing.item, listing.quantity)) {
      listing.status = expired ? 'expired_pending' : 'cancel_pending';
      return;
    }
    listing.status = expired ? 'expired' : 'cancelled';
    if (!expired && island.state.flags.q30TutorialListing === listing.id) {
      island.state.flags.q30_harbor_pending = true;
      island.state.flags.q30_market_tutorial = true;
      this.game.updateQuestProgress(island.state);
    }
  }

  private async lockIsland(
    manager: EntityManager,
    accountId: string,
  ): Promise<IslandStateEntity> {
    const island = await manager.getRepository(IslandStateEntity).findOne({
      where: { accountId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!island)
      throw notFound('ISLAND_NOT_FOUND', 'Island state was not found.');
    normalizeIslandState(island.state);
    return island;
  }

  private requireMarket(island: IslandStateEntity): void {
    if (
      island.islandLevel < 30 ||
      island.state.islandLevel < 30 ||
      island.state.flags.q30_voyage !== true
    ) {
      throw conflict(
        'MARKET_UNAVAILABLE',
        'Complete the Level 30 tutorial voyage first.',
      );
    }
  }

  private requireTradable(item: string): void {
    const definition = Object.hasOwn(ITEMS, item) ? ITEMS[item] : undefined;
    if (!definition || !['material', 'supply'].includes(definition.category)) {
      throw badRequest('INVALID_TARGET', 'This item cannot be traded.');
    }
  }

  private takeItems(state: IslandState, item: string, amount: number): void {
    if ((state.inventory[item] ?? 0) < amount) {
      throw conflict('INSUFFICIENT_ITEMS', 'Not enough items.', {
        items: [{ item, missing: amount - (state.inventory[item] ?? 0) }],
      });
    }
    state.inventory[item] -= amount;
    if (state.inventory[item] === 0) delete state.inventory[item];
  }

  private giveItems(state: IslandState, item: string, amount: number): boolean {
    const next = {
      ...state.inventory,
      [item]: (state.inventory[item] ?? 0) + amount,
    };
    if (usedSlots(next) > INVENTORY_SLOTS) return false;
    state.inventory = next;
    return true;
  }

  private credit(state: IslandState, amount: number): void {
    if (state.harborCoins + amount > MAX_BALANCE) {
      throw conflict('MARKET_BALANCE_LIMIT', 'Balance limit exceeded.');
    }
    state.harborCoins += amount;
  }

  private async saveIsland(
    manager: EntityManager,
    island: IslandStateEntity,
  ): Promise<void> {
    island.stateVersion += 1;
    await manager.getRepository(IslandStateEntity).save(island);
  }

  private async previous(
    manager: EntityManager,
    accountId: string,
    requestId: string,
    fingerprint: string,
  ): Promise<Result | null> {
    const prior = await manager
      .getRepository(MarketOperationEntity)
      .findOneBy({ accountId, requestId });
    if (!prior) return null;
    if (prior.fingerprint !== fingerprint)
      throw conflict(
        'IDEMPOTENCY_CONFLICT',
        'Request ID was used for another operation.',
      );
    return prior.result;
  }

  private async remember(
    manager: EntityManager,
    accountId: string,
    requestId: string,
    fingerprint: string,
    result: Result,
  ): Promise<Result> {
    const repository = manager.getRepository(MarketOperationEntity);
    await repository.save(
      repository.create({ accountId, requestId, fingerprint, result }),
    );
    return result;
  }
}
