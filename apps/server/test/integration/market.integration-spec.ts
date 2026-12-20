import { randomUUID } from 'node:crypto';
import { io, type Socket } from 'socket.io-client';
import { DataSource } from 'typeorm';
import { IslandStateEntity } from '../../src/database/entities/island-state.entity';
import { PlayerPositionService } from '../../src/game/player-position.service';
import { GameService } from '../../src/game/game.service';
import type { GameSnapshot } from '../../src/game/island-state';
import { MarketService } from '../../src/market/market.service';
import { createTestApp, registerPlayer, type TestApp } from './test-app';

describe('market transactions', () => {
  let testApp: TestApp;
  let seller: { cookie: string; accountId: string };
  let buyer: { cookie: string; accountId: string };
  let rival: { cookie: string; accountId: string };
  let newcomer: { cookie: string; accountId: string };
  let db: DataSource;

  beforeAll(async () => {
    testApp = await createTestApp();
    db = testApp.app.get(DataSource);
    seller = await registerPlayer(testApp, 'market_seller');
    buyer = await registerPlayer(testApp, 'market_buyer');
    rival = await registerPlayer(testApp, 'market_rival');
    newcomer = await registerPlayer(testApp, 'market_newcomer');
    for (const account of [seller, buyer, rival]) {
      const repo = db.getRepository(IslandStateEntity);
      const island = await repo.findOneByOrFail({
        accountId: account.accountId,
      });
      island.islandLevel = 30;
      island.state.islandLevel = 30;
      island.state.flags.q30_voyage = true;
      island.state.quests.Q30.status = 'ACTIVE';
      island.state.inventory = { wood: 200, stone: 200 };
      await repo.save(island);
    }
  });

  afterAll(async () => {
    await testApp.app.close();
  });

  async function island(accountId: string): Promise<IslandStateEntity> {
    return db.getRepository(IslandStateEntity).findOneByOrFail({ accountId });
  }

  it('gates the market and funds accounts with a real NPC sale', async () => {
    await testApp
      .http()
      .get('/api/market')
      .set('Cookie', newcomer.cookie)
      .expect(409);
    await testApp
      .http()
      .post('/api/market/listings')
      .set('Cookie', newcomer.cookie)
      .send({
        requestId: randomUUID(),
        item: 'wood',
        quantity: 1,
        price: 1,
        hours: 1,
      })
      .expect(409);
    const repository = db.getRepository(IslandStateEntity);
    const upgraded = await island(newcomer.accountId);
    upgraded.islandLevel = 30;
    upgraded.state.islandLevel = 30;
    await repository.save(upgraded);
    await testApp
      .http()
      .get('/api/market')
      .set('Cookie', newcomer.cookie)
      .expect(409);
    for (const account of [buyer, rival]) {
      const requestId = randomUUID();
      const sale = { requestId, item: 'wood', quantity: 100 };
      await testApp
        .http()
        .post('/api/market/npc-sales')
        .set('Cookie', account.cookie)
        .send(sale)
        .expect(201);
      await testApp
        .http()
        .post('/api/market/npc-sales')
        .set('Cookie', account.cookie)
        .send(sale)
        .expect(201);
      expect((await island(account.accountId)).state.harborCoins).toBe(100);
      expect((await island(account.accountId)).state.inventory.wood).toBe(100);
      await testApp
        .http()
        .post('/api/market/npc-sales')
        .set('Cookie', account.cookie)
        .send({ ...sale, quantity: 1 })
        .expect(409);
    }
  });

  it('holds items once and allows only one concurrent purchase with the specified fee', async () => {
    const requestId = randomUUID();
    const input = {
      requestId,
      item: 'wood',
      quantity: 10,
      price: 50,
      hours: 1,
    };
    const created = await testApp
      .http()
      .post('/api/market/listings')
      .set('Cookie', seller.cookie)
      .send(input)
      .expect(201);
    const result = created.body as { listingId: string };
    await testApp
      .http()
      .post('/api/market/listings')
      .set('Cookie', seller.cookie)
      .send(input)
      .expect(201);
    expect((await island(seller.accountId)).state.inventory.wood).toBe(190);
    await testApp
      .http()
      .post(`/api/market/listings/${result.listingId}/buy`)
      .set('Cookie', newcomer.cookie)
      .send({ requestId: randomUUID() })
      .expect(409);
    const buyerRequest = randomUUID();
    const rivalRequest = randomUUID();
    const responses = await Promise.all([
      testApp
        .http()
        .post(`/api/market/listings/${result.listingId}/buy`)
        .set('Cookie', buyer.cookie)
        .send({ requestId: buyerRequest }),
      testApp
        .http()
        .post(`/api/market/listings/${result.listingId}/buy`)
        .set('Cookie', rival.cookie)
        .send({ requestId: rivalRequest }),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([
      201, 409,
    ]);
    const winner = responses[0].status === 201 ? buyer : rival;
    const winnerRequest =
      responses[0].status === 201 ? buyerRequest : rivalRequest;
    await testApp
      .http()
      .post(`/api/market/listings/${result.listingId}/buy`)
      .set('Cookie', winner.cookie)
      .send({ requestId: winnerRequest })
      .expect(201);
    expect((await island(winner.accountId)).state.harborCoins).toBe(50);
    expect((await island(winner.accountId)).state.inventory.wood).toBe(110);
    expect((await island(seller.accountId)).state.harborCoins).toBe(49);
  });

  it('rejects locked items and leaves escrow and payment untouched when the buyer bag is full', async () => {
    await testApp
      .http()
      .post('/api/market/listings')
      .set('Cookie', seller.cookie)
      .send({
        requestId: randomUUID(),
        item: 'parachute_line',
        quantity: 1,
        price: 10,
        hours: 1,
      })
      .expect(400);
    const listing = await testApp
      .http()
      .post('/api/market/listings')
      .set('Cookie', seller.cookie)
      .send({
        requestId: randomUUID(),
        item: 'wood',
        quantity: 5,
        price: 10,
        hours: 1,
      })
      .expect(201);
    const { listingId } = listing.body as { listingId: string };
    const repo = db.getRepository(IslandStateEntity);
    const full = await island(buyer.accountId);
    const previousInventory = { ...full.state.inventory };
    const previousBalance = full.state.harborCoins;
    full.state.inventory = { stone: 24 * 99 };
    await repo.save(full);
    const sellerBalance = (await island(seller.accountId)).state.harborCoins;
    await testApp
      .http()
      .post(`/api/market/listings/${listingId}/buy`)
      .set('Cookie', buyer.cookie)
      .send({ requestId: randomUUID() })
      .expect(409);
    const unchanged = await island(buyer.accountId);
    expect(unchanged.state.harborCoins).toBe(previousBalance);
    expect(unchanged.state.inventory).toEqual({ stone: 24 * 99 });
    expect((await island(seller.accountId)).state.harborCoins).toBe(
      sellerBalance,
    );
    unchanged.state.inventory = previousInventory;
    await repo.save(unchanged);
    const sellerState = await island(seller.accountId);
    sellerState.state.flags.q30TutorialListing = randomUUID();
    await repo.save(sellerState);
    await testApp
      .http()
      .post(`/api/market/listings/${listingId}/cancel`)
      .set('Cookie', seller.cookie)
      .send({ requestId: randomUUID() })
      .expect(201);
  });

  it('preserves escrow when the bag is full and completes the tutorial only after refund', async () => {
    const created = await testApp
      .http()
      .post('/api/market/listings')
      .set('Cookie', seller.cookie)
      .send({
        requestId: randomUUID(),
        item: 'wood',
        quantity: 10,
        price: 10,
        hours: 24,
      })
      .expect(201);
    const { listingId } = created.body as { listingId: string };
    const repo = db.getRepository(IslandStateEntity);
    const full = await island(seller.accountId);
    full.state.inventory = { stone: 24 * 99 };
    await repo.save(full);
    const pending = await testApp
      .http()
      .post(`/api/market/listings/${listingId}/cancel`)
      .set('Cookie', seller.cookie)
      .send({ requestId: randomUUID() })
      .expect(201);
    expect(pending.body).toMatchObject({ status: 'cancel_pending' });
    expect(
      (await island(seller.accountId)).state.flags.mvp_campaign_complete,
    ).not.toBe(true);
    testApp.clock.advance(24 * 3_600_000 + 1);
    await testApp.app.get(MarketService).expireDue();
    const space = await island(seller.accountId);
    space.state.inventory.stone -= 99;
    await repo.save(space);
    const requestId = randomUUID();
    await testApp
      .http()
      .post(`/api/market/listings/${listingId}/cancel`)
      .set('Cookie', seller.cookie)
      .send({ requestId })
      .expect(201);
    await testApp
      .http()
      .post(`/api/market/listings/${listingId}/cancel`)
      .set('Cookie', seller.cookie)
      .send({ requestId })
      .expect(201);
    const returned = await island(seller.accountId);
    expect(returned.state.inventory.wood).toBe(10);
    expect(returned.state.flags.q30_market_tutorial).toBe(true);
    expect(returned.state.flags.mvp_campaign_complete).not.toBe(true);
    expect(returned.state.quests.Q30.status).toBe('ACTIVE');
  });

  it('expires listings and leaves a claim when the inventory is full', async () => {
    const repo = db.getRepository(IslandStateEntity);
    const initial = await island(seller.accountId);
    initial.state.inventory = { wood: 20 };
    await repo.save(initial);
    const created = await testApp
      .http()
      .post('/api/market/listings')
      .set('Cookie', seller.cookie)
      .send({
        requestId: randomUUID(),
        item: 'wood',
        quantity: 10,
        price: 10,
        hours: 1,
      })
      .expect(201);
    const { listingId } = created.body as { listingId: string };
    const full = await island(seller.accountId);
    full.state.inventory = { stone: 24 * 99 };
    await repo.save(full);
    testApp.clock.advance(3_600_001);
    await testApp.app.get(MarketService).expireDue();
    const overview = await testApp
      .http()
      .get('/api/market')
      .set('Cookie', seller.cookie)
      .expect(200);
    expect(overview.body).toMatchObject({
      own: [{ id: listingId, status: 'expired_pending' }],
    });
    await testApp
      .http()
      .post(`/api/market/listings/${listingId}/buy`)
      .set('Cookie', buyer.cookie)
      .send({ requestId: randomUUID() })
      .expect(409);
    const space = await island(seller.accountId);
    space.state.inventory.stone -= 99;
    await repo.save(space);
    const returned = await testApp
      .http()
      .post(`/api/market/listings/${listingId}/cancel`)
      .set('Cookie', seller.cookie)
      .send({ requestId: randomUUID() })
      .expect(201);
    expect(returned.body).toMatchObject({ status: 'expired' });
    expect((await island(seller.accountId)).state.inventory.wood).toBe(10);
  });

  it('serializes a purchase racing with cancellation without losing escrow', async () => {
    const repo = db.getRepository(IslandStateEntity);
    const fresh = await island(seller.accountId);
    fresh.state.inventory = { wood: 30 };
    await repo.save(fresh);
    const beforeSeller = await island(seller.accountId);
    const beforeBuyer = await island(buyer.accountId);
    const created = await testApp
      .http()
      .post('/api/market/listings')
      .set('Cookie', seller.cookie)
      .send({
        requestId: randomUUID(),
        item: 'wood',
        quantity: 3,
        price: 5,
        hours: 1,
      })
      .expect(201);
    const { listingId } = created.body as { listingId: string };
    const responses = await Promise.all([
      testApp
        .http()
        .post(`/api/market/listings/${listingId}/buy`)
        .set('Cookie', buyer.cookie)
        .send({ requestId: randomUUID() }),
      testApp
        .http()
        .post(`/api/market/listings/${listingId}/cancel`)
        .set('Cookie', seller.cookie)
        .send({ requestId: randomUUID() }),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([
      201, 409,
    ]);
    const afterSeller = await island(seller.accountId);
    const afterBuyer = await island(buyer.accountId);
    if (responses[0].status === 201) {
      expect(afterSeller.state.inventory.wood).toBe(
        beforeSeller.state.inventory.wood - 3,
      );
      expect(afterBuyer.state.inventory.wood).toBe(
        (beforeBuyer.state.inventory.wood ?? 0) + 3,
      );
      expect(afterBuyer.state.harborCoins).toBe(
        beforeBuyer.state.harborCoins - 5,
      );
      expect(afterSeller.state.harborCoins).toBe(
        beforeSeller.state.harborCoins + 4,
      );
    } else {
      expect(afterSeller.state.inventory.wood).toBe(
        beforeSeller.state.inventory.wood,
      );
      expect(afterBuyer.state.inventory).toEqual(beforeBuyer.state.inventory);
      expect(afterBuyer.state.harborCoins).toBe(beforeBuyer.state.harborCoins);
      expect(afterSeller.state.harborCoins).toBe(
        beforeSeller.state.harborCoins,
      );
    }
  });

  it('does not sell an expired listing when expiry runs concurrently', async () => {
    const repo = db.getRepository(IslandStateEntity);
    const initial = await island(seller.accountId);
    initial.state.inventory = { wood: 30 };
    await repo.save(initial);
    const beforeBuyer = await island(buyer.accountId);
    const created = await testApp
      .http()
      .post('/api/market/listings')
      .set('Cookie', seller.cookie)
      .send({
        requestId: randomUUID(),
        item: 'wood',
        quantity: 3,
        price: 5,
        hours: 1,
      })
      .expect(201);
    const { listingId } = created.body as { listingId: string };
    testApp.clock.advance(3_600_001);
    const [purchase] = await Promise.all([
      testApp
        .http()
        .post(`/api/market/listings/${listingId}/buy`)
        .set('Cookie', buyer.cookie)
        .send({ requestId: randomUUID() }),
      testApp.app.get(MarketService).expireDue(),
    ]);
    expect(purchase.status).toBe(409);
    expect((await island(seller.accountId)).state.inventory.wood).toBe(30);
    const afterBuyer = await island(buyer.accountId);
    expect(afterBuyer.state.inventory).toEqual(beforeBuyer.state.inventory);
    expect(afterBuyer.state.harborCoins).toBe(beforeBuyer.state.harborCoins);
  });

  it('updates authorized market observers after public changes, without private or replay events', async () => {
    const repo = db.getRepository(IslandStateEntity);
    for (const player of [seller, buyer, rival]) {
      const state = await island(player.accountId);
      state.state.inventory = { wood: 30 };
      state.state.harborCoins = 100;
      await repo.save(state);
    }
    const sockets: Socket[] = [];
    async function connect(cookie: string): Promise<Socket> {
      const socket = io(testApp.baseUrl, {
        path: '/api/socket.io',
        transports: ['websocket'],
        reconnection: false,
        extraHeaders: { cookie },
      });
      sockets.push(socket);
      await new Promise<void>((resolve, reject) => {
        socket.once('connect', resolve);
        socket.once('connect_error', reject);
      });
      return socket;
    }
    try {
      const [watcher, second, outsider] = await Promise.all([
        connect(rival.cookie),
        connect(rival.cookie),
        connect(newcomer.cookie),
      ]);
      await expect(
        watcher.emitWithAck('market:subscribe', {}),
      ).resolves.toMatchObject({
        ok: true,
        data: { subscribed: true },
      });
      await expect(
        second.emitWithAck('market:subscribe', {}),
      ).resolves.toMatchObject({
        ok: true,
        data: { subscribed: true },
      });
      await expect(
        outsider.emitWithAck('market:subscribe', {}),
      ).resolves.toMatchObject({
        ok: false,
        code: 'MARKET_UNAVAILABLE',
      });
      const changes: unknown[] = [];
      const otherChanges: unknown[] = [];
      const outsiderEvents: unknown[] = [];
      const privateStates: unknown[] = [];
      watcher.on('market:changed', (payload: unknown) => changes.push(payload));
      second.on('market:changed', (payload: unknown) =>
        otherChanges.push(payload),
      );
      outsider.on('market:changed', (payload: unknown) =>
        outsiderEvents.push(payload),
      );
      watcher.on('game:state', (payload: unknown) =>
        privateStates.push(payload),
      );
      async function waitFor(count: number, secondCount = count) {
        const deadline = Date.now() + 3_000;
        while (
          (changes.length < count || otherChanges.length < secondCount) &&
          Date.now() < deadline
        ) {
          await new Promise((resolve) => setTimeout(resolve, 10));
        }
        expect(changes).toHaveLength(count);
        expect(otherChanges).toHaveLength(secondCount);
      }
      const input = {
        requestId: randomUUID(),
        item: 'wood',
        quantity: 2,
        price: 5,
        hours: 1,
      };
      const create = async (data = input) =>
        testApp
          .http()
          .post('/api/market/listings')
          .set('Cookie', seller.cookie)
          .send(data)
          .expect(201);
      const listing = await create();
      const firstId = (listing.body as { listingId: string }).listingId;
      await waitFor(1);
      let overview = await testApp
        .http()
        .get('/api/market')
        .set('Cookie', rival.cookie)
        .expect(200);
      expect((overview.body as { listings: unknown[] }).listings).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: firstId })]),
      );
      await create();
      await testApp
        .http()
        .post('/api/market/npc-sales')
        .set('Cookie', seller.cookie)
        .send({ requestId: randomUUID(), item: 'wood', quantity: 1 })
        .expect(201);
      await testApp
        .http()
        .post(`/api/market/listings/${firstId}/buy`)
        .set('Cookie', newcomer.cookie)
        .send({ requestId: randomUUID() })
        .expect(409);
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(changes).toHaveLength(1);
      const purchase = { requestId: randomUUID() };
      await testApp
        .http()
        .post(`/api/market/listings/${firstId}/buy`)
        .set('Cookie', buyer.cookie)
        .send(purchase)
        .expect(201);
      await waitFor(2);
      await testApp
        .http()
        .post(`/api/market/listings/${firstId}/buy`)
        .set('Cookie', buyer.cookie)
        .send(purchase)
        .expect(201);
      overview = await testApp
        .http()
        .get('/api/market')
        .set('Cookie', rival.cookie)
        .expect(200);
      expect((overview.body as { listings: unknown[] }).listings).not.toEqual(
        expect.arrayContaining([expect.objectContaining({ id: firstId })]),
      );
      const cancel = await create({ ...input, requestId: randomUUID() });
      await waitFor(3);
      const cancelId = (cancel.body as { listingId: string }).listingId;
      await testApp
        .http()
        .post(`/api/market/listings/${cancelId}/cancel`)
        .set('Cookie', seller.cookie)
        .send({ requestId: randomUUID() })
        .expect(201);
      await waitFor(4);
      const expiring = await create({ ...input, requestId: randomUUID() });
      const expiryId = (expiring.body as { listingId: string }).listingId;
      await waitFor(5);
      const full = await island(seller.accountId);
      full.state.inventory = { stone: 24 * 99 };
      await repo.save(full);
      testApp.clock.advance(3_600_001);
      await testApp.app.get(MarketService).expireDue();
      await waitFor(6);
      overview = await testApp
        .http()
        .get('/api/market')
        .set('Cookie', rival.cookie)
        .expect(200);
      expect((overview.body as { listings: unknown[] }).listings).not.toEqual(
        expect.arrayContaining([expect.objectContaining({ id: expiryId })]),
      );
      await expect(
        second.emitWithAck('market:unsubscribe', {}),
      ).resolves.toMatchObject({
        ok: true,
        data: { unsubscribed: true },
      });
      const restored = await island(seller.accountId);
      restored.state.inventory = { wood: 20 };
      await repo.save(restored);
      await testApp
        .http()
        .post(`/api/market/listings/${expiryId}/cancel`)
        .set('Cookie', seller.cookie)
        .send({ requestId: randomUUID() })
        .expect(201);
      const finalListing = await create({ ...input, requestId: randomUUID() });
      await waitFor(7, 6);
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(otherChanges).toHaveLength(6);
      expect(changes.every((payload) => JSON.stringify(payload) === '{}')).toBe(
        true,
      );
      expect(outsiderEvents).toHaveLength(0);
      expect(privateStates).toHaveLength(0);
      const finalId = (finalListing.body as { listingId: string }).listingId;
      const fullAgain = await island(seller.accountId);
      fullAgain.state.inventory = { stone: 24 * 99 };
      await repo.save(fullAgain);
      const pendingCancellation = await testApp
        .http()
        .post(`/api/market/listings/${finalId}/cancel`)
        .set('Cookie', seller.cookie)
        .send({ requestId: randomUUID() })
        .expect(201);
      expect(pendingCancellation.body).toMatchObject({
        status: 'cancel_pending',
      });
      await waitFor(8, 6);
      const withRoom = await island(seller.accountId);
      withRoom.state.inventory = { wood: 20 };
      await repo.save(withRoom);
      await testApp
        .http()
        .post(`/api/market/listings/${finalId}/cancel`)
        .set('Cookie', seller.cookie)
        .send({ requestId: randomUUID() })
        .expect(201);
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(changes).toHaveLength(8);
      const game = testApp.app.get(GameService);
      const originalSnapshot = game.getSnapshot.bind(game);
      let release!: () => void;
      let entered!: () => void;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      const waiting = new Promise<void>((resolve) => {
        entered = resolve;
      });
      const delayed = jest
        .spyOn(game, 'getSnapshot')
        .mockImplementationOnce(async (accountId) => {
          entered();
          await gate;
          return originalSnapshot(accountId);
        });
      try {
        const joining = second.emitWithAck('market:subscribe', {});
        await waiting;
        await second.emitWithAck('market:unsubscribe', {});
        release();
        expect(await joining).toEqual({
          ok: true,
          data: { subscribed: false },
        });
      } finally {
        release();
        delayed.mockRestore();
      }
      const afterRace = await create({ ...input, requestId: randomUUID() });
      await waitFor(9, 6);
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(otherChanges).toHaveLength(6);
      await testApp
        .http()
        .post(
          `/api/market/listings/${(afterRace.body as { listingId: string }).listingId}/cancel`,
        )
        .set('Cookie', seller.cookie)
        .send({ requestId: randomUUID() })
        .expect(201);
    } finally {
      sockets.forEach((socket) => socket.disconnect());
    }
  });

  it('synchronizes committed market changes only to affected account tabs', async () => {
    const repo = db.getRepository(IslandStateEntity);
    const sellerState = await island(seller.accountId);
    sellerState.state.profile = { gender: 'female', landingRegion: 'center' };
    sellerState.state.position = { x: 0, z: 0 };
    sellerState.state.inventory = { wood: 20 };
    sellerState.state.harborCoins = 0;
    await repo.save(sellerState);
    const buyerState = await island(buyer.accountId);
    buyerState.state.inventory = {};
    buyerState.state.harborCoins = 100;
    await repo.save(buyerState);
    testApp.app
      .get(PlayerPositionService)
      .reset(seller.accountId, { x: 9, z: 4 });

    const sockets: Socket[] = [];
    async function connect(cookie: string): Promise<Socket> {
      const socket = io(testApp.baseUrl, {
        path: '/api/socket.io',
        transports: ['websocket'],
        reconnection: false,
        extraHeaders: { cookie },
      });
      sockets.push(socket);
      await new Promise<void>((resolve, reject) => {
        socket.once('connect', resolve);
        socket.once('connect_error', reject);
      });
      return socket;
    }
    function nextState(socket: Socket): Promise<GameSnapshot> {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          socket.off('game:state', onState);
          reject(new Error('Timed out waiting for market state'));
        }, 3_000);
        const onState = (state: GameSnapshot) => {
          clearTimeout(timer);
          resolve(state);
        };
        socket.once('game:state', onState);
      });
    }

    try {
      const [sellerTab, sellerSecond, buyerTab, outsider] = await Promise.all([
        connect(seller.cookie),
        connect(seller.cookie),
        connect(buyer.cookie),
        connect(newcomer.cookie),
      ]);
      const sellerUpdates: GameSnapshot[] = [];
      const buyerUpdates: GameSnapshot[] = [];
      const leaked: unknown[] = [];
      let sellerMarketChanges = 0;
      let buyerMarketChanges = 0;
      sellerTab.on('game:state', (state: GameSnapshot) =>
        sellerUpdates.push(state),
      );
      buyerTab.on('game:state', (state: GameSnapshot) =>
        buyerUpdates.push(state),
      );
      outsider.on('game:state', (state: unknown) => leaked.push(state));
      outsider.on('market:changed', (state: unknown) => leaked.push(state));
      sellerTab.on('market:changed', () => {
        sellerMarketChanges += 1;
      });
      buyerTab.on('market:changed', () => {
        buyerMarketChanges += 1;
      });
      async function waitForMarketChanges(count: number) {
        const deadline = Date.now() + 3_000;
        while (sellerMarketChanges < count && Date.now() < deadline) {
          await new Promise((resolve) => setTimeout(resolve, 10));
        }
        expect(sellerMarketChanges).toBe(count);
      }

      const create = {
        requestId: randomUUID(),
        item: 'wood',
        quantity: 4,
        price: 10,
        hours: 1,
      };
      const createFirst = nextState(sellerTab);
      const createSecond = nextState(sellerSecond);
      const listing = await testApp
        .http()
        .post('/api/market/listings')
        .set('Cookie', seller.cookie)
        .send(create)
        .expect(201);
      const [created, secondCreated] = await Promise.all([
        createFirst,
        createSecond,
      ]);
      expect(created.state.inventory.wood).toBe(16);
      expect(created.state.position).toEqual({ x: 9, z: 4 });
      expect(secondCreated).toEqual(created);
      expect((await island(seller.accountId)).stateVersion).toBe(
        created.stateVersion,
      );

      const sale = { requestId: randomUUID(), item: 'wood', quantity: 2 };
      const soldToNpc = nextState(sellerTab);
      await testApp
        .http()
        .post('/api/market/npc-sales')
        .set('Cookie', seller.cookie)
        .send(sale)
        .expect(201);
      expect((await soldToNpc).state.inventory.wood).toBe(14);
      await testApp
        .http()
        .post('/api/market/npc-sales')
        .set('Cookie', seller.cookie)
        .send(sale)
        .expect(201);
      await testApp
        .http()
        .post('/api/market/npc-sales')
        .set('Cookie', seller.cookie)
        .send({ ...sale, quantity: 1 })
        .expect(409);

      const { listingId } = listing.body as { listingId: string };
      const buyerReceived = nextState(buyerTab);
      const sellerReceived = nextState(sellerTab);
      const purchase = { requestId: randomUUID() };
      await testApp
        .http()
        .post(`/api/market/listings/${listingId}/buy`)
        .set('Cookie', buyer.cookie)
        .send(purchase)
        .expect(201);
      const [bought, paid] = await Promise.all([buyerReceived, sellerReceived]);
      expect(bought.state.inventory.wood).toBe(4);
      expect(bought.state.harborCoins).toBe(90);
      expect(paid.state.harborCoins).toBe(11);
      await testApp
        .http()
        .post(`/api/market/listings/${listingId}/buy`)
        .set('Cookie', buyer.cookie)
        .send(purchase)
        .expect(201);

      const createCancel = nextState(sellerTab);
      const pendingCancel = await testApp
        .http()
        .post('/api/market/listings')
        .set('Cookie', seller.cookie)
        .send({ ...create, requestId: randomUUID(), quantity: 3 })
        .expect(201);
      await createCancel;
      const cancelled = nextState(sellerTab);
      await testApp
        .http()
        .post(
          `/api/market/listings/${(pendingCancel.body as { listingId: string }).listingId}/cancel`,
        )
        .set('Cookie', seller.cookie)
        .send({ requestId: randomUUID() })
        .expect(201);
      expect((await cancelled).state.inventory.wood).toBe(14);

      const createExpiring = nextState(sellerTab);
      await testApp
        .http()
        .post('/api/market/listings')
        .set('Cookie', seller.cookie)
        .send({ ...create, requestId: randomUUID(), quantity: 2 })
        .expect(201);
      await createExpiring;
      testApp.clock.advance(3_600_001);
      const expired = nextState(sellerTab);
      await testApp.app.get(MarketService).expireDue();
      expect((await expired).state.inventory.wood).toBe(14);
      await waitForMarketChanges(7);

      const createPending = nextState(sellerTab);
      const pendingListing = await testApp
        .http()
        .post('/api/market/listings')
        .set('Cookie', seller.cookie)
        .send({ ...create, requestId: randomUUID(), quantity: 2 })
        .expect(201);
      await createPending;
      await waitForMarketChanges(8);
      const full = await island(seller.accountId);
      full.state.inventory = { stone: 24 * 99 };
      await repo.save(full);
      testApp.clock.advance(3_600_001);
      await testApp.app.get(MarketService).expireDue();
      await waitForMarketChanges(9);
      expect((await island(seller.accountId)).stateVersion).toBe(
        full.stateVersion,
      );
      const overview = await testApp
        .http()
        .get('/api/market')
        .set('Cookie', seller.cookie)
        .expect(200);
      expect(overview.body).toMatchObject({
        own: [
          {
            id: (pendingListing.body as { listingId: string }).listingId,
            status: 'expired_pending',
          },
        ],
      });

      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(sellerUpdates).toHaveLength(8);
      expect(buyerUpdates).toHaveLength(1);
      expect(buyerMarketChanges).toBe(1);
      expect(leaked).toHaveLength(0);
    } finally {
      sockets.forEach((socket) => socket.disconnect());
    }
  });
});
