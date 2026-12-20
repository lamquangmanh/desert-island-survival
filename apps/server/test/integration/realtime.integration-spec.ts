import { io, type Socket } from 'socket.io-client';
import { DataSource } from 'typeorm';
import { IslandStateEntity } from '../../src/database/entities/island-state.entity';
import { GameService } from '../../src/game/game.service';
import { PlayerPositionService } from '../../src/game/player-position.service';
import { SocialService } from '../../src/social/social.service';
import { createTestApp, registerPlayer, type TestApp } from './test-app';

interface Player {
  cookie: string;
  accountId: string;
  socket?: Socket;
}

interface SocialBody {
  incoming: unknown[];
  friends: unknown[];
  blocked: unknown[];
  messageHidden: boolean;
}

type Ack<T> = { ok: true; data: T } | { ok: false; error: string };

interface ChatMessage {
  id: string;
  body: string;
  sender: { accountId: string };
}

describe('Socket.IO session auth and social features', () => {
  let testApp: TestApp;
  let an: Player;
  let binh: Player;
  let chi: Player;
  let dung: Player;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    testApp = await createTestApp();
    an = await registerPlayer(testApp, 'social_an');
    binh = await registerPlayer(testApp, 'social_binh');
    chi = await registerPlayer(testApp, 'social_chi');
    dung = await registerPlayer(testApp, 'social_dung');
  });

  afterAll(async () => {
    sockets.forEach((socket) => socket.disconnect());
    await testApp.app.close();
  });

  function connect(cookie?: string): Socket {
    const socket = io(testApp.baseUrl, {
      path: '/api/socket.io',
      transports: ['websocket'],
      reconnection: false,
      extraHeaders: cookie ? { cookie } : {},
    });
    sockets.push(socket);
    return socket;
  }

  function connected(player: Player): Promise<Socket> {
    const socket = connect(player.cookie);
    player.socket = socket;
    return new Promise((resolve, reject) => {
      socket.once('connect', () => resolve(socket));
      socket.once('connect_error', reject);
    });
  }

  function emit<T>(socket: Socket, event: string, body: unknown) {
    return socket.emitWithAck(event, body) as Promise<Ack<T>>;
  }

  function nextEvent<T>(socket: Socket, event: string): Promise<T> {
    return new Promise((resolve) => socket.once(event, resolve));
  }

  function social(player: Player) {
    const http = testApp.http();
    return {
      get: (path: string) =>
        http.get(`/api/social${path}`).set('Cookie', player.cookie),
      post: (path: string, body?: object) =>
        http.post(`/api/social${path}`).set('Cookie', player.cookie).send(body),
      delete: (path: string) =>
        http.delete(`/api/social${path}`).set('Cookie', player.cookie),
    };
  }

  it('rejects socket connections without a valid session cookie', async () => {
    for (const cookie of [undefined, 'island_session=forged-token']) {
      const socket = connect(cookie);
      const error = await new Promise<Error>((resolve) =>
        socket.once('connect_error', resolve),
      );
      expect(error.message).toBe('unauthorized');
    }
  });

  it('authenticates with the session cookie and validates movement', async () => {
    await Promise.all([an, binh, chi, dung].map(connected));
    const anSocket = an.socket as Socket;

    const beforeProfile = await emit<{ accepted: boolean }>(
      anSocket,
      'player:move',
      { x: 0, z: 0 },
    );
    expect(beforeProfile).toMatchObject({
      ok: true,
      data: { accepted: false },
    });

    await testApp
      .http()
      .post('/api/game/command')
      .set('Cookie', an.cookie)
      .send({
        requestId: '8e0f6b9e-46e2-4d51-9b61-1b0f0f3c3a10',
        expectedVersion: 0,
        action: 'choose_profile',
        gender: 'female',
        landingRegion: 'center',
      })
      .expect(201);

    testApp.clock.advance(500);
    const movement = await emit<{ stamina: number; staminaRevision: number }>(
      anSocket,
      'player:move',
      { x: 2, z: 1 },
    );
    expect(movement).toMatchObject({
      ok: true,
      data: { accepted: true, x: 2, z: 1 },
    });
    if (!movement.ok) throw new Error('Movement failed');
    expect(movement.data.stamina).toBeLessThan(100);
    expect(movement.data.staminaRevision).toBeGreaterThan(0);
    await expect(
      emit(anSocket, 'player:move', { x: 25, z: 1 }),
    ).resolves.toMatchObject({
      ok: true,
      data: { accepted: false, x: 2, z: 1, reason: 'MOVE_TOO_FAST' },
    });
    for (let step = 1; step <= 20; step++) {
      testApp.clock.advance(100);
      const move = await emit<{ accepted: boolean }>(anSocket, 'player:move', {
        x: 2 + step * 0.8,
        z: 1,
      });
      expect(move).toMatchObject({ ok: true, data: { accepted: true } });
    }
    const saved = await testApp
      .http()
      .get('/api/game/state')
      .set('Cookie', an.cookie)
      .expect(200);
    const state = saved.body as {
      stateVersion: number;
      state: { vitals: { stamina: number; staminaRevision: number } };
    };
    expect(state.stateVersion).toBe(1);
    expect(state.state.vitals.stamina).toBeLessThan(80);
    expect(state.state.vitals.staminaRevision).toBeGreaterThan(
      movement.data.staminaRevision,
    );
  });

  it('broadcasts committed commands and heartbeat progress only to the same account', async () => {
    const player = dung;
    const other = binh;
    const first = await new Promise<Socket>((resolve, reject) => {
      const socket = connect(player.cookie);
      socket.once('connect', () => resolve(socket));
      socket.once('connect_error', reject);
    });
    const second = await new Promise<Socket>((resolve, reject) => {
      const socket = connect(player.cookie);
      socket.once('connect', () => resolve(socket));
      socket.once('connect_error', reject);
    });
    const outsider = await new Promise<Socket>((resolve, reject) => {
      const socket = connect(other.cookie);
      socket.once('connect', () => resolve(socket));
      socket.once('connect_error', reject);
    });
    const leaked: unknown[] = [];
    outsider.on('game:state', (state: unknown) => leaked.push(state));
    const firstCommand = nextEvent<{ stateVersion: number }>(
      first,
      'game:state',
    );
    const secondCommand = nextEvent<{ stateVersion: number }>(
      second,
      'game:state',
    );
    const command = {
      requestId: '8e0f6b9e-46e2-4d51-9b61-1b0f0f3c3a21',
      expectedVersion: 0,
      action: 'choose_profile',
      gender: 'female',
      landingRegion: 'center',
    };
    const result = await testApp
      .http()
      .post('/api/game/command')
      .set('Cookie', player.cookie)
      .send(command)
      .expect(201);
    const [firstUpdate, secondUpdate] = await Promise.all([
      firstCommand,
      secondCommand,
    ]);
    expect(firstUpdate).toEqual(result.body);
    expect(secondUpdate).toEqual(result.body);
    expect(firstUpdate.stateVersion).toBe(1);
    const saved = await testApp
      .http()
      .get('/api/game/state')
      .set('Cookie', player.cookie)
      .expect(200);
    expect(saved.body).toEqual(firstUpdate);

    const updates: unknown[] = [];
    first.on('game:state', (state: unknown) => updates.push(state));
    await testApp
      .http()
      .post('/api/game/command')
      .set('Cookie', player.cookie)
      .send({ ...command, requestId: '8e0f6b9e-46e2-4d51-9b61-1b0f0f3c3a22' })
      .expect(409);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(updates).toHaveLength(0);

    const repo = testApp.app.get(DataSource).getRepository(IslandStateEntity);
    const island = await repo.findOneByOrFail({ accountId: player.accountId });
    island.state.farm.planted = true;
    island.state.farm.watered = true;
    await repo.save(island);
    const firstHeartbeat = nextEvent(second, 'game:state');
    await testApp
      .http()
      .post('/api/game/heartbeat')
      .set('Cookie', player.cookie)
      .expect(201);
    await firstHeartbeat;
    testApp.clock.advance(10_000);
    const heartbeatEvent = nextEvent<{
      stateVersion: number;
      state: { farm: { growthSeconds: number } };
    }>(second, 'game:state');
    const heartbeat = await testApp
      .http()
      .post('/api/game/heartbeat')
      .set('Cookie', player.cookie)
      .expect(201);
    const heartbeatUpdate = await heartbeatEvent;
    expect(heartbeatUpdate).toEqual(heartbeat.body);
    expect(heartbeatUpdate.stateVersion).toBe(2);
    expect(heartbeatUpdate.state.farm.growthSeconds).toBe(10);
    expect(leaked).toHaveLength(0);
    first.disconnect();
    second.disconnect();
    outsider.disconnect();
  });

  it('ticks wildlife once per active account and stops when both tabs are inactive', async () => {
    const player = await registerPlayer(testApp, 'wildlife_player');
    await testApp
      .http()
      .post('/api/game/command')
      .set('Cookie', player.cookie)
      .send({
        requestId: '8e0f6b9e-46e2-4d51-9b61-1b0f0f3c3a11',
        expectedVersion: 0,
        action: 'choose_profile',
        gender: 'female',
        landingRegion: 'center',
      })
      .expect(201);
    const repo = testApp.app.get(DataSource).getRepository(IslandStateEntity);
    const island = await repo.findOneByOrFail({ accountId: player.accountId });
    island.state.quests.Q11.status = 'COMPLETED';
    island.state.wildlife.cave_bear.phase = 'windup';
    island.state.wildlifeClock.lastTickAt = testApp.clock.now() - 1_000;
    await repo.save(island);
    testApp.app
      .get(PlayerPositionService)
      .reset(player.accountId, { x: -117, z: -19 });
    await testApp.app.get(GameService).heartbeat(player.accountId);

    const first = await connected(player);
    const second = await new Promise<Socket>((resolve, reject) => {
      const socket = connect(player.cookie);
      socket.once('connect', () => resolve(socket));
      socket.once('connect_error', reject);
    });
    await Promise.all([
      emit(first, 'wildlife:activity', { active: true }),
      emit(second, 'wildlife:activity', { active: true }),
    ]);
    const update = await nextEvent<{
      state: {
        vitals: { health: number };
        wildlifeClock: { revision: number };
      };
    }>(first, 'wildlife:state');
    expect(update.state.vitals.health).toBe(78);
    expect(update.state.wildlifeClock.revision).toBe(1);
    testApp.clock.advance(1_000);
    const next = await nextEvent<typeof update>(first, 'wildlife:state');
    expect(next.state.wildlifeClock.revision).toBe(2);
    await Promise.all([
      emit(first, 'wildlife:activity', { active: false }),
      emit(second, 'wildlife:activity', { active: false }),
    ]);
    testApp.clock.advance(1_000);
    await new Promise((resolve) => setTimeout(resolve, 1_200));
    const saved = await repo.findOneByOrFail({ accountId: player.accountId });
    expect(saved.state.wildlifeClock.revision).toBe(2);
    expect(saved.state.vitals.health).toBe(78);
    first.disconnect();
    second.disconnect();
  }, 12_000);

  it('limits harbor presence to eligible players and respects blocks, mutes and multiple sessions', async () => {
    const alice = an;
    const bob = binh;
    const aliceSocket = an.socket as Socket;
    const bobSocket = binh.socket as Socket;
    const newcomerSocket = chi.socket as Socket;
    const bobSecond = await new Promise<Socket>((resolve, reject) => {
      const socket = connect(bob.cookie);
      socket.once('connect', () => resolve(socket));
      socket.once('connect_error', reject);
    });
    const islandRepo = testApp.app
      .get(DataSource)
      .getRepository(IslandStateEntity);
    for (const player of [alice, bob]) {
      const island = await islandRepo.findOneByOrFail({
        accountId: player.accountId,
      });
      island.islandLevel = 30;
      island.state.islandLevel = 30;
      island.state.flags.q30_voyage = true;
      await islandRepo.save(island);
    }

    await expect(
      emit(newcomerSocket, 'harbor:join', {}),
    ).resolves.toMatchObject({
      ok: false,
      code: 'MARKET_UNAVAILABLE',
    });
    await expect(
      emit(newcomerSocket, 'harbor:list', {}),
    ).resolves.toMatchObject({
      ok: false,
      code: 'MARKET_UNAVAILABLE',
    });
    await expect(
      emit(newcomerSocket, 'harbor:move', { x: 0, z: 0 }),
    ).resolves.toMatchObject({ ok: false, code: 'MARKET_UNAVAILABLE' });
    await expect(emit(aliceSocket, 'harbor:join', {})).resolves.toMatchObject({
      ok: true,
      data: { joined: true },
    });
    const joined = nextEvent(aliceSocket, 'harbor:changed');
    await emit(bobSocket, 'harbor:join', {});
    await joined;
    await emit(bobSecond, 'harbor:join', {});
    const list = () =>
      emit<
        Array<{ accountId: string; x: number; z: number; revision: number }>
      >(aliceSocket, 'harbor:list', {});
    expect(await list()).toMatchObject({
      ok: true,
      data: [{ accountId: bob.accountId }],
    });
    const initial = await list();
    if (!initial.ok) throw new Error(initial.error);
    const bobPosition = initial.data[0];
    await expect(
      emit(bobSocket, 'harbor:move', { x: 100, z: 0 }),
    ).resolves.toMatchObject({
      ok: true,
      data: { accepted: false, reason: 'OUT_OF_BOUNDS' },
    });
    await expect(
      emit(bobSocket, 'harbor:move', {
        x: bobPosition.x + 5,
        z: bobPosition.z,
      }),
    ).resolves.toMatchObject({
      ok: true,
      data: { accepted: false, reason: 'MOVE_TOO_FAST' },
    });
    testApp.clock.advance(500);
    const moved = nextEvent<{ revision: number }>(aliceSocket, 'harbor:move');
    const moveResult = await emit<{ accepted: boolean; revision: number }>(
      bobSocket,
      'harbor:move',
      { x: bobPosition.x + 1, z: bobPosition.z },
    );
    expect(moveResult).toMatchObject({ ok: true, data: { accepted: true } });
    if (!moveResult.ok) throw new Error(moveResult.error);
    expect(moveResult.data.revision).toBeGreaterThan(bobPosition.revision);
    await expect(moved).resolves.toMatchObject({
      accountId: bob.accountId,
      x: bobPosition.x + 1,
      z: bobPosition.z,
      revision: moveResult.data.revision,
    });
    expect(await list()).toMatchObject({
      ok: true,
      data: [{ accountId: bob.accountId, revision: moveResult.data.revision }],
    });

    const socialChanged = nextEvent(aliceSocket, 'social:update');
    await social(alice).post(`/blocks/${bob.accountId}`).expect(201);
    await socialChanged;
    expect(await list()).toEqual({ ok: true, data: [] });
    expect(await emit(bobSocket, 'harbor:list', {})).toEqual({
      ok: true,
      data: [],
    });
    await social(alice).delete(`/blocks/${bob.accountId}`).expect(200);
    expect(await list()).toMatchObject({
      ok: true,
      data: [{ accountId: bob.accountId }],
    });
    await emit(bobSocket, 'harbor:list', {});
    let bobMuteUpdates = 0;
    const onBobSocialUpdate = () => {
      bobMuteUpdates += 1;
    };
    bobSocket.on('social:update', onBobSocialUpdate);
    await social(alice).post(`/mutes/${bob.accountId}`).expect(201);
    expect(await list()).toEqual({ ok: true, data: [] });
    let hiddenMove = false;
    const onHiddenMove = () => {
      hiddenMove = true;
    };
    aliceSocket.on('harbor:move', onHiddenMove);
    testApp.clock.advance(500);
    await emit(bobSocket, 'harbor:move', {
      x: bobPosition.x + 2,
      z: bobPosition.z,
    });
    await list();
    expect(hiddenMove).toBe(false);
    aliceSocket.off('harbor:move', onHiddenMove);
    expect(await emit(bobSocket, 'harbor:list', {})).toMatchObject({
      ok: true,
      data: [{ accountId: alice.accountId }],
    });
    await social(alice).delete(`/mutes/${bob.accountId}`).expect(200);
    await emit(bobSocket, 'harbor:list', {});
    expect(bobMuteUpdates).toBe(0);
    bobSocket.off('social:update', onBobSocialUpdate);

    await emit(bobSocket, 'harbor:leave', {});
    expect(await list()).toMatchObject({
      ok: true,
      data: [{ accountId: bob.accountId }],
    });
    const left = nextEvent(aliceSocket, 'harbor:changed');
    bobSecond.disconnect();
    await left;
    expect(await list()).toEqual({ ok: true, data: [] });
    await expect(emit(bobSocket, 'harbor:list', {})).resolves.toMatchObject({
      ok: false,
      code: 'MARKET_UNAVAILABLE',
    });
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
    const joining = emit(bobSocket, 'harbor:join', {});
    await waiting;
    await emit(bobSocket, 'harbor:leave', {});
    release();
    expect(await joining).toEqual({ ok: true, data: { joined: false } });
    delayed.mockRestore();
    expect(await list()).toEqual({ ok: true, data: [] });

    await emit(bobSocket, 'harbor:join', {});
    const beforeMove = await list();
    if (!beforeMove.ok) throw new Error(beforeMove.error);
    const initialPosition = beforeMove.data[0];
    const socialService = testApp.app.get(SocialService);
    const originalRecipients =
      socialService.harborRecipients.bind(socialService);
    let releaseMove!: () => void;
    let enteredMove!: () => void;
    const moveGate = new Promise<void>((resolve) => {
      releaseMove = resolve;
    });
    const moveWaiting = new Promise<void>((resolve) => {
      enteredMove = resolve;
    });
    const delayedRecipients = jest
      .spyOn(socialService, 'harborRecipients')
      .mockImplementationOnce(async (accountId) => {
        enteredMove();
        await moveGate;
        return originalRecipients(accountId);
      });
    testApp.clock.advance(500);
    const staleMove = emit(bobSocket, 'harbor:move', {
      x: initialPosition.x + 1,
      z: initialPosition.z,
    });
    await moveWaiting;
    await emit(bobSocket, 'harbor:leave', {});
    await emit(bobSocket, 'harbor:join', {});
    releaseMove();
    expect(await staleMove).toMatchObject({
      ok: false,
      code: 'MARKET_UNAVAILABLE',
    });
    delayedRecipients.mockRestore();
    expect(await list()).toMatchObject({
      ok: true,
      data: [
        {
          accountId: bob.accountId,
          x: initialPosition.x,
          z: initialPosition.z,
        },
      ],
    });
    await emit(bobSocket, 'harbor:leave', {});
    await emit(aliceSocket, 'harbor:leave', {});
  });

  it('broadcasts world chat and hides it from players who muted the sender', async () => {
    await social(chi).post(`/mutes/${an.accountId}`).expect(201);
    let chiReceived = false;
    chi.socket?.on('chat:world:message', (message: ChatMessage) => {
      if (message.sender.accountId === an.accountId) chiReceived = true;
    });

    const binhReceives = nextEvent<ChatMessage>(
      binh.socket as Socket,
      'chat:world:message',
    );
    const sent = await emit<ChatMessage>(an.socket as Socket, 'chat:world', {
      body: '  Xin chào\u202E   cả đảo!  ',
    });
    expect(sent).toMatchObject({
      ok: true,
      data: { body: 'Xin chào cả đảo!' },
    });
    expect((await binhReceives).body).toBe('Xin chào cả đảo!');

    const chiHistory = await social(chi).get('/chat/world').expect(200);
    expect(chiHistory.body).toEqual([]);
    expect(chiReceived).toBe(false);
    await social(chi).delete(`/mutes/${an.accountId}`).expect(200);
  });

  it('rate-limits and rejects duplicate or oversized chat messages', async () => {
    const socket = dung.socket as Socket;
    await expect(
      emit(socket, 'chat:world', { body: 'x'.repeat(281) }),
    ).resolves.toMatchObject({
      ok: false,
      code: 'MESSAGE_TOO_LONG',
      params: { max: 280 },
    });
    await emit(socket, 'chat:world', { body: 'Có ai không?' });
    await expect(
      emit(socket, 'chat:world', { body: 'có ai KHÔNG?' }),
    ).resolves.toMatchObject({ ok: false });
    for (let index = 0; index < 4; index += 1) {
      await emit(socket, 'chat:world', { body: `tin ${index}` });
    }
    const limited = await emit(socket, 'chat:world', { body: 'quá nhanh' });
    expect(limited).toMatchObject({ ok: false });
    expect(limited).toMatchObject({ code: 'RATE_LIMITED' });
    testApp.clock.advance(11_000);
  });

  it('supports friend requests, presence, direct messages, and blocking', async () => {
    await expect(
      emit(an.socket as Socket, 'chat:direct', {
        toAccountId: binh.accountId,
        body: 'Chào Bình',
      }),
    ).resolves.toMatchObject({ ok: false, code: 'FRIENDS_ONLY_MESSAGES' });

    const binhUpdate = nextEvent(binh.socket as Socket, 'social:update');
    await social(an)
      .post('/friends/requests', { username: 'SOCIAL_BINH' })
      .expect(201);
    await binhUpdate;
    const pending = await social(binh).get('/overview').expect(200);
    expect((pending.body as SocialBody).incoming).toEqual([
      expect.objectContaining({ accountId: an.accountId }),
    ]);

    const accepted = await social(binh)
      .post(`/friends/${an.accountId}/accept`)
      .expect(201);
    expect((accepted.body as SocialBody).friends).toEqual([
      expect.objectContaining({ accountId: an.accountId, online: true }),
    ]);

    const binhDirect = nextEvent<ChatMessage>(
      binh.socket as Socket,
      'chat:direct:message',
    );
    await expect(
      emit(an.socket as Socket, 'chat:direct', {
        toAccountId: binh.accountId,
        body: 'Chào Bình',
      }),
    ).resolves.toMatchObject({ ok: true });
    expect((await binhDirect).body).toBe('Chào Bình');
    const history = await social(binh)
      .get(`/chat/direct/${an.accountId}`)
      .expect(200);
    expect(history.body).toHaveLength(1);

    const offline = nextEvent<{ accountId: string; online: boolean }>(
      binh.socket as Socket,
      'presence:update',
    );
    an.socket?.disconnect();
    await expect(offline).resolves.toEqual({
      accountId: an.accountId,
      online: false,
    });
    await connected(an);

    const blocked = await social(binh)
      .post(`/blocks/${an.accountId}`)
      .expect(201);
    expect((blocked.body as SocialBody).friends).toEqual([]);
    expect((blocked.body as SocialBody).blocked).toEqual([
      expect.objectContaining({ accountId: an.accountId }),
    ]);
    await expect(
      emit(an.socket as Socket, 'chat:direct', {
        toAccountId: binh.accountId,
        body: 'Còn đó không?',
      }),
    ).resolves.toMatchObject({ ok: false, code: 'PLAYER_BLOCKED' });
    await social(an)
      .post('/friends/requests', { username: 'social_binh' })
      .expect(403);
  });

  it('records reports and auto-hides a message after three reporters', async () => {
    const sent = await emit<ChatMessage>(dung.socket as Socket, 'chat:world', {
      body: 'Tin nhắn spam',
    });
    if (!sent.ok) throw new Error(sent.error);
    const messageId = sent.data.id;
    const hidden = nextEvent<{ messageId: string }>(
      an.socket as Socket,
      'chat:hidden',
    );

    for (const reporter of [an, binh]) {
      const result = await social(reporter)
        .post('/reports', {
          accountId: dung.accountId,
          messageId,
          reason: 'spam',
        })
        .expect(201);
      expect((result.body as SocialBody).messageHidden).toBe(false);
    }
    await social(an)
      .post('/reports', {
        accountId: dung.accountId,
        messageId,
        reason: 'spam',
      })
      .expect(409);
    await social(chi)
      .post('/reports', {
        accountId: an.accountId,
        messageId,
        reason: 'spam',
      })
      .expect(400);
    const third = await social(chi)
      .post('/reports', {
        accountId: dung.accountId,
        messageId,
        reason: 'harassment',
        details: 'Lặp lại nhiều lần',
      })
      .expect(201);
    expect((third.body as SocialBody).messageHidden).toBe(true);
    await expect(hidden).resolves.toEqual({ messageId });

    const history = await social(an).get('/chat/world').expect(200);
    expect(
      (history.body as ChatMessage[]).some(
        (message) => message.id === messageId,
      ),
    ).toBe(false);

    const dataSource = testApp.app.get(DataSource);
    const events = await dataSource.query<Array<{ event_type: string }>>(
      'SELECT event_type FROM audit_events ORDER BY created_at',
    );
    expect(events.map((event) => event.event_type)).toEqual([
      'social.block',
      'social.block',
      'report.created',
      'report.created',
      'report.created',
      'chat.auto_hidden',
    ]);
  });

  it('disconnects sockets when the session logs out', async () => {
    const socket = chi.socket as Socket;
    const disconnected = nextEvent(socket, 'disconnect');
    await testApp
      .http()
      .post('/api/auth/logout')
      .set('Cookie', chi.cookie)
      .expect(201);
    await disconnected;
    expect(socket.connected).toBe(false);
  });
});
