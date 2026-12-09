import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_CUSTOMIZATION, MAPS, type UserProfile } from '@barf-pani/shared';
import { GameEngine, type GameEngineCallbacks } from '../modules/game/GameEngine.js';
import type { ActiveMatchPlayer, ActiveMatchState } from '../modules/game/types.js';
import { MatchmakingManager } from '../modules/matchmaking/MatchmakingManager.js';
import { RoomManager } from '../modules/rooms/RoomManager.js';

function makeUser(id: string, username = `user_${id}`): UserProfile {
  return {
    id,
    username,
    role: 'player',
    isActive: true,
    isGuest: false,
    customization: { ...DEFAULT_CUSTOMIZATION },
    statistics: {
      matchesPlayed: 0,
      matchesWon: 0,
      totalFreezes: 0,
      totalRescues: 0,
      totalSurvivals: 0,
      totalScore: 0,
      mvpCount: 0,
    },
    createdAt: new Date().toISOString(),
  };
}

function makeMatchPlayer(
  userId: string,
  team: 'barf' | 'pani',
  x: number,
  y: number,
): ActiveMatchPlayer {
  return {
    userId,
    username: `Player_${userId}`,
    isGuest: false,
    team,
    state: team === 'barf' ? 'chaser' : 'running',
    color: team === 'barf' ? 'red' : 'blue',
    x,
    y,
    vx: 0,
    vy: 0,
    facing: 'right',
    animation: 'idle',
    inputDx: 0,
    inputDy: 0,
    lastProcessedInputSeq: 0,
    freezes: 0,
    uniqueFreezes: 0,
    frozenRunnerIds: new Set(),
    rescues: 0,
    score: 0,
    rescueImmunityUntil: 0,
    connected: true,
    permanentlyDisconnected: false,
  };
}

function makeNoopCallbacks(): GameEngineCallbacks {
  return {
    onSnapshot: vi.fn(),
    onTimer: vi.fn(),
    onLeaderboard: vi.fn(),
    onFreeze: vi.fn(),
    onRescue: vi.fn(),
    onMatchEnd: vi.fn(),
  };
}

describe('RoomManager & MatchmakingManager', () => {
  it('enforces 12-player capacity, rejects mid-match joins, and migrates host', () => {
    const rm = new RoomManager();
    const host = makeUser('u1', 'HostUser');
    const room = rm.createRoom(host, 'private');
    expect(room.roomCode).toMatch(/^[A-Z0-9]{6}$/);

    for (let i = 2; i <= 12; i++) {
      rm.joinRoom(room.roomCode, makeUser(`u${i}`));
    }
    expect(() => rm.joinRoom(room.roomCode, makeUser('u13'))).toThrowError(/maximum capacity/);

    const leaveRes = rm.leaveRoom('u1');
    expect(leaveRes?.room?.hostId).toBe('u2');

    rm.setRoomStatus(room.roomCode, 'playing');
    expect(() => rm.joinRoom(room.roomCode, makeUser('u14'))).toThrowError(/already in progress/);
  });

  it('auto-matches players into open public rooms', () => {
    const rm = new RoomManager();
    const mm = new MatchmakingManager(rm);
    const r1 = mm.findOrCreatePublicRoom(makeUser('u1'));
    const r2 = mm.findOrCreatePublicRoom(makeUser('u2'));
    expect(r1.roomCode).toBe(r2.roomCode);
    expect(r2.players).toHaveLength(2);
  });
});

describe('GameEngine Core Mechanics (Freeze, Rescue, Scoring, Victory, Reconnect)', () => {
  function createTestMatch(players: ActiveMatchPlayer[], durationSec = 180): ActiveMatchState {
    const now = 10_000;
    return {
      matchId: 'match-1',
      roomCode: 'TEST01',
      map: MAPS.mohalla_playground,
      durationSec,
      startedAt: now,
      endsAt: now + durationSec * 1000,
      tick: 0,
      ended: false,
      players: new Map(players.map((p) => [p.userId, p])),
      events: [],
      snapshotAccumulatorMs: 0,
      lastSecondBroadcast: durationSec,
      reconnectTimers: new Map(),
      speedBoostTeam: null,
      speedBoostEndsAt: 0,
      nextSpeedBoostAt: 99_999_999,
    };
  }

  it('freezes runner on chaser contact, prevents frozen movement, rescues on teammate touch, and tracks unique freezes', () => {
    const engine = new GameEngine();
    const callbacks = makeNoopCallbacks();

    const chaserA = makeMatchPlayer('c1', 'barf', 500, 500);
    const chaserB = makeMatchPlayer('c2', 'barf', 1200, 1200);
    const runner1 = makeMatchPlayer('r1', 'pani', 520, 500); // within freeze range (20 <= 48)
    const runner2 = makeMatchPlayer('r2', 'pani', 900, 900); // far away active runner
    const match = createTestMatch([chaserA, chaserB, runner1, runner2]);

    // Tick 1: Chaser A freezes Runner 1
    engine.stepTick(match, 1 / 30, 11_000, callbacks);
    expect(runner1.state).toBe('frozen');
    expect(chaserA.uniqueFreezes).toBe(1);
    expect(chaserA.score).toBe(100);
    expect(callbacks.onFreeze).toHaveBeenCalledTimes(1);

    // Frozen runner cannot move
    const frozenX = runner1.x;
    engine.handlePlayerInput(match, 'r1', { seq: 1, dx: 1, dy: 0, dtMs: 33, clientTime: 11_050 });
    engine.stepTick(match, 1 / 30, 11_050, callbacks);
    expect(runner1.x).toBe(frozenX);

    // Move Chaser A away and bring Runner 2 within rescue range of Runner 1
    chaserA.x = 100;
    runner2.x = runner1.x + 30;
    runner2.y = runner1.y;
    engine.stepTick(match, 1 / 30, 11_100, callbacks);
    expect(runner1.state).toBe('running');
    expect(runner2.rescues).toBe(1);
    expect(runner2.score).toBe(50);
    expect(callbacks.onRescue).toHaveBeenCalledTimes(1);

    // After immunity expires, Chaser A freezes Runner 1 again -> NO duplicate unique freeze credit
    chaserA.x = runner1.x;
    chaserA.y = runner1.y;
    runner2.x = 1800;
    engine.stepTick(match, 1 / 30, 15_000, callbacks);
    expect(runner1.state).toBe('frozen');
    expect(chaserA.freezes).toBe(2);
    expect(chaserA.uniqueFreezes).toBe(1);
    expect(chaserA.score).toBe(100);
  });

  it('ends match immediately with BARF win when all runners are frozen (AC-12 & AC-15)', () => {
    const engine = new GameEngine();
    const callbacks = makeNoopCallbacks();
    const chaser = makeMatchPlayer('c1', 'barf', 500, 500);
    const runner = makeMatchPlayer('r1', 'pani', 515, 500);
    const match = createTestMatch([chaser, runner]);

    engine.stepTick(match, 1 / 30, 11_000, callbacks);
    expect(match.ended).toBe(true);
    expect(callbacks.onMatchEnd).toHaveBeenCalledTimes(1);
    const results = vi.mocked(callbacks.onMatchEnd).mock.calls[0][1];
    expect(results.winningTeam).toBe('barf');
    expect(results.reason).toBe('all_runners_frozen');
    expect(results.mvpChaserId).toBe('c1');
    expect(results.players.find((p) => p.userId === 'c1')?.score).toBe(250); // +100 freeze +150 win
  });

  it('awards PANI win and survival bonuses when timer expires with active runners (AC-13 & AC-14)', () => {
    const engine = new GameEngine();
    const callbacks = makeNoopCallbacks();
    const chaser = makeMatchPlayer('c1', 'barf', 200, 200);
    const runnerAlive = makeMatchPlayer('r1', 'pani', 1600, 1200);
    const runnerFrozen = makeMatchPlayer('r2', 'pani', 1800, 1200);
    runnerFrozen.state = 'frozen';
    const match = createTestMatch([chaser, runnerAlive, runnerFrozen], 180);

    // Jump past match endsAt
    engine.stepTick(match, 1 / 30, match.endsAt + 100, callbacks);
    expect(match.ended).toBe(true);
    const results = vi.mocked(callbacks.onMatchEnd).mock.calls[0][1];
    expect(results.winningTeam).toBe('pani');
    expect(results.reason).toBe('timer_expired');
    expect(results.players.find((p) => p.userId === 'r1')?.survived).toBe(true);
    expect(results.players.find((p) => p.userId === 'r1')?.score).toBe(250); // +100 survive +150 win
    expect(results.players.find((p) => p.userId === 'r2')?.survived).toBe(false);
    expect(results.players.find((p) => p.userId === 'r2')?.score).toBe(150); // team win bonus only
  });

  it('restores player state on reconnect during grace period', () => {
    const engine = new GameEngine();
    const runner = makeMatchPlayer('r1', 'pani', 800, 800);
    runner.state = 'frozen';
    const match = createTestMatch([makeMatchPlayer('c1', 'barf', 200, 200), runner]);

    engine.reconnectionManager.handleDisconnect(match, 'r1', vi.fn());
    expect(runner.state).toBe('disconnected');
    expect(runner.connected).toBe(false);

    const restored = engine.reconnectionManager.handleReconnect(match, 'r1');
    expect(restored?.connected).toBe(true);
    expect(restored?.state).toBe('frozen');
    engine.stopTimers(match);
  });

  it('activates randomized 5-second 1.2x speed boost for one team at a time', () => {
    const engine = new GameEngine();
    const callbacks = makeNoopCallbacks();
    const chaser = makeMatchPlayer('c1', 'barf', 200, 200);
    const runner = makeMatchPlayer('r1', 'pani', 1600, 1200);
    const match = createTestMatch([chaser, runner], 180);
    match.nextSpeedBoostAt = 15_000;

    // Trigger randomized boost at t = 15_000
    engine.stepTick(match, 1 / 30, 15_000, callbacks);
    expect(['barf', 'pani']).toContain(match.speedBoostTeam);
    expect(match.speedBoostEndsAt).toBe(20_000);

    const snapDuring = engine.buildSnapshot(match, 16_000);
    expect(snapDuring.speedBoost?.multiplier).toBe(1.2);
    expect(
      snapDuring.speedBoost?.barfMultiplier === 1.2
        ? snapDuring.speedBoost?.paniMultiplier === 1
        : snapDuring.speedBoost?.paniMultiplier === 1.2 && snapDuring.speedBoost?.barfMultiplier === 1,
    ).toBe(true);

    // Ends cleanly after 5 seconds and schedules next randomized window
    engine.stepTick(match, 1 / 30, 20_005, callbacks);
    expect(match.speedBoostTeam).toBeNull();
    expect(match.nextSpeedBoostAt).toBeGreaterThan(20_005);
  });

  it('populates 3 bots for solo guest public rooms and steers bots in GameEngine', () => {
    const rm = new RoomManager();
    const mm = new MatchmakingManager(rm);
    const guest = makeUser('g1', 'SoloGuest');
    const room = mm.findOrCreatePublicRoom(guest, 'city_road_only');
    const withBots = rm.ensureBotsForPublicRoom(room.roomCode, 3)!;
    expect(withBots.players).toHaveLength(4);
    expect(withBots.players.filter((p) => p.isBot)).toHaveLength(3);

    // When the sole human leaves, the bot-only room closes automatically
    const left = rm.leaveRoom('g1');
    expect(left?.closed).toBe(true);

    // Bot AI steers Barf chaser toward active runner and Pani runner away from chaser
    const engine = new GameEngine();
    const callbacks = makeNoopCallbacks();
    const botChaser = makeMatchPlayer('b1', 'barf', 400, 500);
    botChaser.isBot = true;
    const botRunner = makeMatchPlayer('b2', 'pani', 520, 500);
    botRunner.isBot = true;
    const match = createTestMatch([botChaser, botRunner], 180);

    const prevChaserX = botChaser.x;
    const prevRunnerX = botRunner.x;
    engine.stepTick(match, 1 / 30, 1000, callbacks);
    expect(botChaser.x).toBeGreaterThan(prevChaserX);
    expect(botRunner.x).toBeGreaterThan(prevRunnerX);
    engine.stopTimers(match);
  });
});
