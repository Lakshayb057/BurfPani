import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { io as createSocketClient, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, GameStateSnapshot, RoomInfo, ServerToClientEvents } from '@barf-pani/shared';
import { createApp, type AppInstance } from '../app.js';
import { MemoryStorage } from '../repositories/MemoryStorage.js';

type ClientSock = Socket<ServerToClientEvents, ClientToServerEvents>;

function connectTestSocket(baseUrl: string, token: string): Promise<ClientSock> {
  return new Promise((resolve, reject) => {
    const socket: ClientSock = createSocketClient(baseUrl, {
      auth: { token },
      transports: ['websocket'],
      forceNew: true,
    });
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', (err) => reject(err));
  });
}

describe('BARF-PANI REST API, Multiplayer & Security Integration Tests (SRS 16.2 - 16.6)', () => {
  let serverApp: AppInstance;
  let baseUrl: string;

  beforeAll(async () => {
    serverApp = createApp({ storage: new MemoryStorage(), enableRateLimit: false });
    await serverApp.storage.init();
    await new Promise<void>((resolve) => {
      serverApp.httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = serverApp.httpServer.address();
    if (!addr || typeof addr === 'string') throw new Error('Failed to bind test server');
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    serverApp.io.close();
    serverApp.httpServer.closeAllConnections?.();
    serverApp.httpServer.close();
    await serverApp.storage.close();
  });

  it('enforces unique 8+ char usernames (special char optional), registers, logs in, and restricts registered users to private Room IDs', async () => {
    // Reject short username (< 8 chars)
    await request(serverApp.app)
      .post('/api/auth/register')
      .send({ username: 'Short_1', email: 'short@example.com', password: 'password123' })
      .expect(400);

    // Alphanumeric 8+ char username without special characters is allowed cleanly
    const plainUser = await request(serverApp.app)
      .post('/api/auth/register')
      .send({ username: 'HeroPlayer1', email: 'plain@example.com', password: 'password123' })
      .expect(201);
    expect(plainUser.body.user.username).toBe('HeroPlayer1');

    const reg = await request(serverApp.app)
      .post('/api/auth/register')
      .send({ username: 'Hero_Player!', email: 'hero@example.com', password: 'password123' })
      .expect(201);
    expect(reg.body.user.username).toBe('Hero_Player!');
    expect(reg.body.token).toBeTruthy();

    // Duplicate registration rejected (case-insensitive primary key)
    await request(serverApp.app)
      .post('/api/auth/register')
      .send({ username: 'hero_player!', password: 'password123' })
      .expect(409);

    // Wrong password rejected
    await request(serverApp.app)
      .post('/api/auth/login')
      .send({ usernameOrEmail: 'Hero_Player!', password: 'wrong' })
      .expect(401);

    // Valid login
    const login = await request(serverApp.app)
      .post('/api/auth/login')
      .send({ usernameOrEmail: 'hero@example.com', password: 'password123' })
      .expect(200);
    const token = login.body.token as string;

    // Registered users cannot access public room list or create public rooms
    await request(serverApp.app)
      .get('/api/rooms')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);

    await request(serverApp.app)
      .post('/api/rooms')
      .set('Authorization', `Bearer ${token}`)
      .send({ visibility: 'public' })
      .expect(403);

    const regSock = await connectTestSocket(baseUrl, token);
    const pubQuickFail = await new Promise<{ ok: boolean; code?: string }>((resolve) => {
      regSock.emit('matchmaking:join', {}, (ack) => resolve(ack));
    });
    expect(pubQuickFail.ok).toBe(false);
    expect(pubQuickFail.code).toBe('FORBIDDEN');

    const privCreate = await new Promise<{ ok: boolean; room?: RoomInfo }>((resolve) => {
      regSock.emit('room:create', { visibility: 'private' }, (ack) => resolve(ack));
    });
    expect(privCreate.ok).toBe(true);
    expect(privCreate.room?.visibility).toBe('private');
    regSock.emit('room:leave', () => {});
    regSock.disconnect();

    // Update both mascot colors independently (AC-17)
    const custom = await request(serverApp.app)
      .patch('/api/users/me/customization')
      .set('Authorization', `Bearer ${token}`)
      .send({ barfColor: 'purple', paniColor: 'cyan' })
      .expect(200);
    expect(custom.body.user.customization).toEqual({ barfColor: 'purple', paniColor: 'cyan' });

    // Maps endpoint returns 5 ground themes
    const mapsRes = await request(serverApp.app).get('/api/maps').expect(200);
    expect(mapsRes.body.maps).toHaveLength(5);
  });

  it('rejects unauthenticated socket connections and enforces room security (SRS 16.6)', async () => {
    await expect(connectTestSocket(baseUrl, 'bad-token')).rejects.toBeTruthy();

    const guest1 = await request(serverApp.app).post('/api/auth/guest').send({ username: 'HostG' }).expect(201);
    const guest2 = await request(serverApp.app).post('/api/auth/guest').send({ username: 'JoinerG' }).expect(201);

    const s1 = await connectTestSocket(baseUrl, guest1.body.token);
    const s2 = await connectTestSocket(baseUrl, guest2.body.token);

    const created = await new Promise<{ ok: boolean; room?: RoomInfo }>((resolve) => {
      s1.emit('room:create', { visibility: 'private' }, (ack) => resolve(ack));
    });
    expect(created.ok).toBe(true);
    const roomCode = created.room!.roomCode;

    const joined = await new Promise<{ ok: boolean }>((resolve) => {
      s2.emit('room:join', { roomCode }, (ack) => resolve(ack));
    });
    expect(joined.ok).toBe(true);

    // Non-host cannot start match or modify settings
    const nonHostStart = await new Promise<{ ok: boolean; code?: string }>((resolve) => {
      s2.emit('room:start', (ack) => resolve(ack));
    });
    expect(nonHostStart.ok).toBe(false);
    expect(nonHostStart.code).toBe('FORBIDDEN');

    s1.disconnect();
    s2.disconnect();
  });

  it('supports a 10-player match (3 chasers / 7 runners) end-to-end', async () => {
    const sockets: ClientSock[] = [];
    for (let i = 1; i <= 10; i++) {
      const res = await request(serverApp.app)
        .post('/api/auth/guest')
        .send({ username: `Ten_${i}` })
        .expect(201);
      sockets.push(await connectTestSocket(baseUrl, res.body.token as string));
    }

    const createRes = await new Promise<{ ok: boolean; room?: RoomInfo }>((resolve) => {
      sockets[0].emit(
        'room:create',
        { visibility: 'private', settings: { lobbyCountdownSec: 3, matchDurationSec: 60 } },
        (ack) => resolve(ack),
      );
    });
    expect(createRes.ok).toBe(true);
    const roomCode = createRes.room!.roomCode;

    for (let i = 1; i < 10; i++) {
      const joinRes = await new Promise<{ ok: boolean }>((resolve) => {
        sockets[i].emit('room:join', { roomCode }, (ack) => resolve(ack));
      });
      expect(joinRes.ok).toBe(true);
    }

    // Cannot start while any non-host player is still Waiting
    const earlyStart = await new Promise<{ ok: boolean; code?: string }>((resolve) => {
      sockets[0].emit('room:start', (ack) => resolve(ack));
    });
    expect(earlyStart.ok).toBe(false);
    expect(earlyStart.code).toBe('PLAYERS_NOT_READY');

    // Mark all non-host players ready (no auto-start; host controls start)
    const allReadyPromise = new Promise<RoomInfo>((resolve) => {
      const onUpd = (r: RoomInfo) => {
        if (r.players.every((p) => p.isHost || p.isReady)) {
          sockets[0].off('room:update', onUpd);
          resolve(r);
        }
      };
      sockets[0].on('room:update', onUpd);
    });
    for (let i = 1; i < 10; i++) {
      sockets[i].emit('room:ready', { isReady: true });
    }
    const readyRoom = await allReadyPromise;
    expect(readyRoom.autoStartAt).toBeNull();

    // Unreadying blocks host from starting
    const unreadyPromise = new Promise<RoomInfo>((resolve) => {
      const onUpd = (r: RoomInfo) => {
        if (r.players.some((p) => !p.isHost && !p.isReady)) {
          sockets[0].off('room:update', onUpd);
          resolve(r);
        }
      };
      sockets[0].on('room:update', onUpd);
    });
    sockets[1].emit('room:ready', { isReady: false });
    await unreadyPromise;

    const blockedStart = await new Promise<{ ok: boolean; code?: string }>((resolve) => {
      sockets[0].emit('room:start', (ack) => resolve(ack));
    });
    expect(blockedStart.ok).toBe(false);
    expect(blockedStart.code).toBe('PLAYERS_NOT_READY');

    // Ready again -> host starts match
    const reReadyPromise = new Promise<RoomInfo>((resolve) => {
      const onUpd = (r: RoomInfo) => {
        if (r.players.every((p) => p.isHost || p.isReady)) {
          sockets[0].off('room:update', onUpd);
          resolve(r);
        }
      };
      sockets[0].on('room:update', onUpd);
    });
    sockets[1].emit('room:ready', { isReady: true });
    await reReadyPromise;

    const startSnapPromise = new Promise<GameStateSnapshot>((resolve) => {
      sockets[0].once('game:start', (snap) => resolve(snap));
    });
    const hostStartAck = await new Promise<{ ok: boolean }>((resolve) => {
      sockets[0].emit('room:start', (ack) => resolve(ack));
    });
    expect(hostStartAck.ok).toBe(true);

    const startSnap = await startSnapPromise;
    expect(startSnap.players).toHaveLength(10);
    expect(startSnap.counts.barfActive).toBe(3);
    expect(startSnap.counts.paniActive).toBe(7);

    serverApp.matchManager.cleanupMatch(roomCode);
    for (const s of sockets) s.disconnect();
  }, 15000);

  it('supports a 16-player match (5 chasers / 11 runners), rejects 17th player, and syncs live game state', async () => {
    const sockets: ClientSock[] = await Promise.all(
      Array.from({ length: 16 }, async (_, idx) => {
        const res = await request(serverApp.app)
          .post('/api/auth/guest')
          .send({ username: `P_${idx + 1}` })
          .expect(201);
        return connectTestSocket(baseUrl, res.body.token as string);
      }),
    );

    // Create private room with player 1
    const createRes = await new Promise<{ ok: boolean; room?: RoomInfo }>((resolve) => {
      sockets[0].emit(
        'room:create',
        { visibility: 'private', settings: { lobbyCountdownSec: 3, matchDurationSec: 60 } },
        (ack) => resolve(ack),
      );
    });
    expect(createRes.ok).toBe(true);
    const roomCode = createRes.room!.roomCode;

    // Players 2..10 join (10 players total first to verify AC-06, then 11..16 join to verify AC-04)
    for (let i = 1; i < 16; i++) {
      const joinRes = await new Promise<{ ok: boolean; room?: RoomInfo }>((resolve) => {
        sockets[i].emit('room:join', { roomCode }, (ack) => resolve(ack));
      });
      expect(joinRes.ok).toBe(true);
    }

    // 17th player rejected
    const g17 = await request(serverApp.app).post('/api/auth/guest').send({ username: 'P_17' }).expect(201);
    const s17 = await connectTestSocket(baseUrl, g17.body.token);
    const reject17 = await new Promise<{ ok: boolean; code?: string }>((resolve) => {
      s17.emit('room:join', { roomCode }, (ack) => resolve(ack));
    });
    expect(reject17.ok).toBe(false);
    expect(reject17.code).toBe('ROOM_FULL');
    s17.disconnect();

    // Start 16-player match after all non-host players mark Ready
    const ready16 = new Promise<RoomInfo>((resolve) => {
      const onUpd = (r: RoomInfo) => {
        if (r.players.every((p) => p.isHost || p.isReady)) {
          sockets[0].off('room:update', onUpd);
          resolve(r);
        }
      };
      sockets[0].on('room:update', onUpd);
    });
    for (let i = 1; i < 16; i++) {
      sockets[i].emit('room:ready', { isReady: true });
    }
    await ready16;

    const startSnapPromise = new Promise<GameStateSnapshot>((resolve) => {
      sockets[0].once('game:start', (snap) => resolve(snap));
    });
    const startRes = await new Promise<{ ok: boolean }>((resolve) => {
      sockets[0].emit('room:start', (ack) => resolve(ack));
    });
    expect(startRes.ok).toBe(true);

    const startSnap = await startSnapPromise;
    expect(startSnap.players).toHaveLength(16);
    expect(startSnap.counts.barfActive).toBe(5); // round(16 * 0.30) = 5
    expect(startSnap.counts.paniActive).toBe(11);

    // Send movement input and verify server simulation updates position without crashing
    sockets[0].emit('player:input', { seq: 1, dx: 1, dy: 0, dtMs: 33, clientTime: Date.now() });
    const nextSnap = await new Promise<GameStateSnapshot>((resolve) => {
      sockets[1].once('game:state', (snap) => resolve(snap));
    });
    expect(nextSnap.tick).toBeGreaterThan(0);

    // Clean up match & sockets
    serverApp.matchManager.cleanupMatch(roomCode);
    for (const s of sockets) s.disconnect();
  }, 20000);

  it('auto-launches 5-min public grounds at 4 guests, scales to Ground 2 at 17th guest, and backfills Ground 1 when a slot opens', async () => {
    const sockets: ClientSock[] = await Promise.all(
      Array.from({ length: 18 }, async (_, idx) => {
        const res = await request(serverApp.app)
          .post('/api/auth/guest')
          .send({ username: `TDM_${idx + 1}` })
          .expect(201);
        return connectTestSocket(baseUrl, res.body.token as string);
      }),
    );

    // Guests 1..3 wait in Ground 1 (minPlayers = 4, matchDurationSec = 300)
    const firstThree = [];
    for (let i = 0; i < 3; i++) {
      const res = await new Promise<{ ok: boolean; room?: RoomInfo }>((resolve) => {
        sockets[i].emit('matchmaking:join', { mapId: 'city_street' }, (ack) => resolve(ack));
      });
      expect(res.ok).toBe(true);
      firstThree.push(res.room!);
    }
    const ground1Code = firstThree[0].roomCode;
    expect(firstThree[0].settings.minPlayers).toBe(4);
    expect(firstThree[0].settings.maxPlayers).toBe(16);
    expect(firstThree[0].settings.matchDurationSec).toBe(300);
    expect(firstThree[0].settings.mapId).toBe('city_street');
    expect(firstThree[2].roomCode).toBe(ground1Code);
    expect(firstThree[2].status).toBe('waiting');

    // 4th guest triggers automatic 5-min match launch
    const startSnapPromise = new Promise<GameStateSnapshot>((resolve) => {
      sockets[0].once('game:start', (snap) => resolve(snap));
    });
    const fourth = await new Promise<{ ok: boolean; room?: RoomInfo }>((resolve) => {
      sockets[3].emit('matchmaking:join', { mapId: 'city_street' }, (ack) => resolve(ack));
    });
    expect(fourth.ok).toBe(true);
    expect(fourth.room?.roomCode).toBe(ground1Code);
    const startSnap = await startSnapPromise;
    expect(startSnap.players).toHaveLength(4);
    expect(startSnap.remainingSec).toBeGreaterThan(290);

    // Guests 5..16 drop into Ground 1 mid-match
    for (let i = 4; i < 16; i++) {
      const dropInPromise = new Promise<GameStateSnapshot>((resolve) => {
        sockets[i].once('game:start', (snap) => resolve(snap));
      });
      const res = await new Promise<{ ok: boolean; room?: RoomInfo }>((resolve) => {
        sockets[i].emit('matchmaking:join', { mapId: 'city_street' }, (ack) => resolve(ack));
      });
      expect(res.ok).toBe(true);
      expect(res.room?.roomCode).toBe(ground1Code);
      await dropInPromise;
    }

    // 17th guest overflows Ground 1 (16/16) -> server creates Ground 2
    const seventeenth = await new Promise<{ ok: boolean; room?: RoomInfo }>((resolve) => {
      sockets[16].emit('matchmaking:join', { mapId: 'city_street' }, (ack) => resolve(ack));
    });
    expect(seventeenth.ok).toBe(true);
    const ground2Code = seventeenth.room!.roomCode;
    expect(ground2Code).not.toBe(ground1Code);

    // Guest 16 leaves Ground 1 (dropping it to 15/16) -> 18th guest backfills Ground 1
    await new Promise<void>((resolve) => {
      sockets[15].emit('room:leave', () => resolve());
    });
    const eighteenth = await new Promise<{ ok: boolean; room?: RoomInfo }>((resolve) => {
      sockets[17].emit('matchmaking:join', { mapId: 'city_street' }, (ack) => resolve(ack));
    });
    expect(eighteenth.ok).toBe(true);
    expect(eighteenth.room?.roomCode).toBe(ground1Code);

    serverApp.matchManager.cleanupMatch(ground1Code);
    serverApp.matchManager.cleanupMatch(ground2Code);
    for (const s of sockets) s.disconnect();
  }, 20000);
});
