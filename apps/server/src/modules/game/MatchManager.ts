import crypto from 'node:crypto';
import {
  calculateChaserCount,
  GAME_CONFIG_DEFAULTS,
  resolveMap,
  type GameStateSnapshot,
  type LobbyPlayer,
  type MapId,
  type MatchResultsPayload,
  type PlayerInputPayload,
  type Team,
} from '@barf-pani/shared';
import type { IStorageRepository } from '../../repositories/StorageRepository.js';
import type { InternalRoom, RoomManager } from '../rooms/RoomManager.js';
import { GameEngine, type GameEngineCallbacks } from './GameEngine.js';
import { TeamAllocationManager } from './TeamAllocationManager.js';
import { getPlayerColorForTeam, type ActiveMatchPlayer, type ActiveMatchState } from './types.js';

export interface MatchBroadcaster extends GameEngineCallbacks {
  onCountdown: (
    roomCode: string,
    payload: {
      roomCode: string;
      secondsRemaining: number;
      mapId: MapId;
      assignments: { userId: string; team: Team }[];
    },
  ) => void;
  onGameStart: (roomCode: string, snapshot: GameStateSnapshot) => void;
  onPlayerDisconnected: (
    roomCode: string,
    payload: { userId: string; username: string; gracePeriodSec: number },
  ) => void;
  onPlayerReconnected: (
    roomCode: string,
    payload: { userId: string; username: string },
  ) => void;
  onRoomUpdated: (roomCode: string) => void;
}

export class MatchManager {
  private activeMatches = new Map<string, ActiveMatchState>();
  private autoStartTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private publicRestartTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly teamAllocator = new TeamAllocationManager();
  readonly gameEngine = new GameEngine();

  constructor(
    private readonly roomManager: RoomManager,
    private readonly storage: IStorageRepository,
    private readonly broadcaster: MatchBroadcaster,
  ) {}

  clearAutoStart(roomCode: string, emitUpdate = false): void {
    const existingTimer = this.autoStartTimers.get(roomCode);
    if (existingTimer) {
      clearTimeout(existingTimer);
      this.autoStartTimers.delete(roomCode);
    }
    const existingPublicTimer = this.publicRestartTimers.get(roomCode);
    if (existingPublicTimer) {
      clearTimeout(existingPublicTimer);
      this.publicRestartTimers.delete(roomCode);
    }
    const room = this.roomManager.getInternalRoom(roomCode);
    if (room && room.autoStartAt !== null) {
      this.roomManager.setAutoStartAt(roomCode, null);
      if (emitUpdate) {
        this.broadcaster.onRoomUpdated(roomCode);
      }
    }
  }

  /**
   * Starts a 30s automatic lobby countdown once minimum players are present and
   * every non-host player is Ready (or 10s for public guest rooms); cancels if not ready.
   */
  syncRoomAutoStart(
    roomCode: string,
    autoStartDelayMs?: number,
  ): void {
    const room = this.roomManager.getInternalRoom(roomCode);
    if (!room) {
      this.clearAutoStart(roomCode);
      return;
    }

    if (room.visibility === 'public' && room.status === 'finished' && this.publicRestartTimers.has(roomCode)) {
      return;
    }

    if (!this.roomManager.canAutoStart(room)) {
      if (this.autoStartTimers.has(roomCode) || room.autoStartAt !== null) {
        this.clearAutoStart(roomCode, true);
      }
      return;
    }

    if (this.autoStartTimers.has(roomCode) && room.autoStartAt !== null) {
      return;
    }

    const effectiveDelayMs =
      autoStartDelayMs ??
      (room.visibility === 'public' ? 10_000 : GAME_CONFIG_DEFAULTS.AUTO_START_COUNTDOWN_SEC * 1000);

    this.roomManager.setAutoStartAt(roomCode, Date.now() + effectiveDelayMs);
    this.broadcaster.onRoomUpdated(roomCode);

    const timer = setTimeout(() => {
      this.autoStartTimers.delete(roomCode);
      const current = this.roomManager.getInternalRoom(roomCode);
      if (!current || !this.roomManager.canAutoStart(current)) {
        if (current) {
          this.roomManager.setAutoStartAt(roomCode, null);
          this.broadcaster.onRoomUpdated(roomCode);
        }
        return;
      }
      try {
        this.startMatch(roomCode, current.hostId);
      } catch (err) {
        console.warn('[MatchManager] Auto-start aborted:', err);
        this.roomManager.setAutoStartAt(roomCode, null);
        this.broadcaster.onRoomUpdated(roomCode);
      }
    }, effectiveDelayMs);

    this.autoStartTimers.set(roomCode, timer);
  }

  /**
   * Drops a guest player directly into a live public match with balanced team assignment.
   * Returns a snapshot if the room has an active match (or null if the room is in lobby).
   */
  addMidMatchPlayer(roomCode: string, lobbyPlayer: LobbyPlayer): GameStateSnapshot | null {
    const match = this.activeMatches.get(roomCode);
    const room = this.roomManager.getInternalRoom(roomCode);
    if (!match || match.ended || !room || room.visibility !== 'public') {
      return null;
    }

    if (match.players.has(lobbyPlayer.userId)) {
      return this.handleReconnect(roomCode, lobbyPlayer.userId);
    }

    const activePlayers = Array.from(match.players.values()).filter((p) => !p.permanentlyDisconnected);
    const barfCount = activePlayers.filter((p) => p.team === 'barf').length;
    const desiredChasers = calculateChaserCount(activePlayers.length + 1, room.settings.chaserRatio);
    const team: Team = barfCount < desiredChasers ? 'barf' : 'pani';

    let spawn = match.map.runnerSpawns[0];
    if (team === 'barf') {
      spawn =
        match.map.chaserSpawns[Math.floor(Math.random() * match.map.chaserSpawns.length)] ??
        match.map.chaserSpawns[0];
    } else {
      const chasers = activePlayers.filter((p) => p.team === 'barf');
      if (chasers.length > 0 && match.map.runnerSpawns.length > 1) {
        let bestDist = -1;
        for (const candidate of match.map.runnerSpawns) {
          const minChaserDist = chasers.reduce((best, c) => {
            const d = Math.hypot(c.x - candidate.x, c.y - candidate.y);
            return Math.min(best, d);
          }, Infinity);
          if (minChaserDist > bestDist) {
            bestDist = minChaserDist;
            spawn = candidate;
          }
        }
      } else {
        spawn =
          match.map.runnerSpawns[Math.floor(Math.random() * match.map.runnerSpawns.length)] ??
          match.map.runnerSpawns[0];
      }
    }

    const newPlayer: ActiveMatchPlayer = {
      userId: lobbyPlayer.userId,
      username: lobbyPlayer.username,
      isGuest: lobbyPlayer.isGuest,
      team,
      state: team === 'barf' ? 'chaser' : 'running',
      color: getPlayerColorForTeam(lobbyPlayer, team),
      x: spawn.x,
      y: spawn.y,
      vx: 0,
      vy: 0,
      facing: team === 'barf' ? 'right' : 'left',
      animation: 'idle',
      inputDx: 0,
      inputDy: 0,
      lastProcessedInputSeq: 0,
      freezes: 0,
      uniqueFreezes: 0,
      frozenRunnerIds: new Set<string>(),
      rescues: 0,
      score: 0,
      rescueImmunityUntil: Date.now() + 2000,
      connected: lobbyPlayer.connected,
      permanentlyDisconnected: false,
    };

    match.players.set(lobbyPlayer.userId, newPlayer);
    const snapshot = this.gameEngine.buildSnapshot(match, Date.now());
    this.broadcaster.onSnapshot(roomCode, snapshot);
    return snapshot;
  }

  startMatch(roomCode: string, requesterId: string): ActiveMatchState {
    const room: InternalRoom = this.roomManager.validateMatchStart(roomCode, requesterId);
    this.clearAutoStart(roomCode, false);
    this.roomManager.setAutoStartAt(roomCode, null);

    const map = resolveMap(room.settings.mapId);
    const lobbyPlayers = Array.from(room.players.values());
    const allocatedPlayers = this.teamAllocator.allocateMatchPlayers(
      lobbyPlayers,
      room.settings.chaserRatio,
      map,
    );

    const now = Date.now();
    const matchId = crypto.randomUUID();
    const match: ActiveMatchState = {
      matchId,
      roomCode,
      map,
      durationSec: room.settings.matchDurationSec,
      startedAt: now,
      endsAt: now + room.settings.matchDurationSec * 1000,
      tick: 0,
      ended: false,
      players: allocatedPlayers,
      events: [],
      snapshotAccumulatorMs: 0,
      lastSecondBroadcast: room.settings.matchDurationSec,
      reconnectTimers: new Map(),
      speedBoostTeam: null,
      speedBoostEndsAt: 0,
      nextSpeedBoostAt: now + 4000 + Math.floor(Math.random() * 5000),
    };

    this.activeMatches.set(roomCode, match);
    this.roomManager.setRoomStatus(roomCode, 'playing');
    this.broadcaster.onRoomUpdated(roomCode);

    const initialSnapshot = this.gameEngine.buildSnapshot(match, now);
    this.broadcaster.onGameStart(roomCode, initialSnapshot);

    this.gameEngine.startSimulation(match, {
      onSnapshot: this.broadcaster.onSnapshot,
      onTimer: this.broadcaster.onTimer,
      onLeaderboard: this.broadcaster.onLeaderboard,
      onFreeze: this.broadcaster.onFreeze,
      onRescue: this.broadcaster.onRescue,
      onMatchEnd: (code, results, endedMatch) => this.handleMatchEnded(code, results, endedMatch),
    });

    return match;
  }

  handleInput(roomCode: string, userId: string, input: PlayerInputPayload): void {
    const match = this.activeMatches.get(roomCode);
    if (!match) return;
    this.gameEngine.handlePlayerInput(match, userId, input);
  }

  handleDisconnect(roomCode: string, userId: string, gracePeriodSec: number): void {
    const match = this.activeMatches.get(roomCode);
    if (!match || match.ended) return;

    const player = this.gameEngine.reconnectionManager.handleDisconnect(
      match,
      userId,
      (expiredMatch, expiredPlayer) => {
        this.roomManager.leaveRoom(expiredPlayer.userId);
        const victory = this.gameEngine.evaluateVictory(expiredMatch, Date.now());
        if (victory) {
          this.gameEngine.finishMatch(
            expiredMatch,
            victory.winningTeam,
            victory.reason,
            Date.now(),
            {
              onSnapshot: this.broadcaster.onSnapshot,
              onTimer: this.broadcaster.onTimer,
              onLeaderboard: this.broadcaster.onLeaderboard,
              onFreeze: this.broadcaster.onFreeze,
              onRescue: this.broadcaster.onRescue,
              onMatchEnd: (code, results, endedMatch) =>
                this.handleMatchEnded(code, results, endedMatch),
            },
          );
        }
      },
    );

    if (player) {
      this.broadcaster.onPlayerDisconnected(roomCode, {
        userId: player.userId,
        username: player.username,
        gracePeriodSec,
      });
    }
  }

  handleReconnect(roomCode: string, userId: string): GameStateSnapshot | null {
    const match = this.activeMatches.get(roomCode);
    if (!match || match.ended) return null;
    const player = this.gameEngine.reconnectionManager.handleReconnect(match, userId);
    if (!player) return null;

    this.broadcaster.onPlayerReconnected(roomCode, {
      userId: player.userId,
      username: player.username,
    });
    return this.gameEngine.buildSnapshot(match);
  }

  getActiveMatch(roomCode: string): ActiveMatchState | undefined {
    return this.activeMatches.get(roomCode);
  }

  cleanupMatch(roomCode: string): void {
    this.clearAutoStart(roomCode, false);
    const match = this.activeMatches.get(roomCode);
    if (!match) return;
    this.gameEngine.stopTimers(match);
    this.activeMatches.delete(roomCode);
  }

  forceStartMatch(roomCodeRaw: string): ActiveMatchState {
    const roomCode = roomCodeRaw.trim().toUpperCase();
    const room = this.roomManager.getInternalRoom(roomCode);
    if (!room || room.status === 'closed') {
      throw new Error('ROOM_NOT_FOUND');
    }
    if (room.status === 'playing' && this.activeMatches.has(roomCode)) {
      throw new Error('MATCH_ALREADY_RUNNING');
    }
    const connectedPlayers = Array.from(room.players.values()).filter((p) => p.connected);
    if (connectedPlayers.length < 2) {
      throw new Error('NOT_ENOUGH_PLAYERS');
    }
    for (const p of connectedPlayers) {
      p.isReady = true;
      p.state = 'ready';
    }
    return this.startMatch(roomCode, room.hostId);
  }

  triggerAdminSpeedBoost(roomCodeRaw: string, team: Team, durationMs = 5000): boolean {
    const roomCode = roomCodeRaw.trim().toUpperCase();
    const match = this.activeMatches.get(roomCode);
    if (!match || match.ended) return false;
    const now = Date.now();
    match.speedBoostTeam = team;
    match.speedBoostEndsAt = now + durationMs;
    this.broadcaster.onSnapshot(roomCode, this.gameEngine.buildSnapshot(match, now));
    return true;
  }

  forceEndMatch(roomCodeRaw: string, winningTeam: Team): boolean {
    const roomCode = roomCodeRaw.trim().toUpperCase();
    const match = this.activeMatches.get(roomCode);
    if (!match || match.ended) return false;
    this.gameEngine.finishMatch(match, winningTeam, 'timer_expired', Date.now(), {
      onSnapshot: this.broadcaster.onSnapshot,
      onTimer: this.broadcaster.onTimer,
      onLeaderboard: this.broadcaster.onLeaderboard,
      onFreeze: this.broadcaster.onFreeze,
      onRescue: this.broadcaster.onRescue,
      onMatchEnd: (code, results, endedMatch) => this.handleMatchEnded(code, results, endedMatch),
    });
    return true;
  }

  kickPlayerFromMatch(roomCodeRaw: string, userId: string): void {
    const roomCode = roomCodeRaw.trim().toUpperCase();
    const match = this.activeMatches.get(roomCode);
    if (!match || match.ended) return;
    const player = match.players.get(userId);
    if (!player) return;
    player.connected = false;
    player.permanentlyDisconnected = true;
    const timer = match.reconnectTimers.get(userId);
    if (timer) {
      clearTimeout(timer);
      match.reconnectTimers.delete(userId);
    }
    const victory = this.gameEngine.evaluateVictory(match, Date.now());
    if (victory) {
      this.gameEngine.finishMatch(match, victory.winningTeam, victory.reason, Date.now(), {
        onSnapshot: this.broadcaster.onSnapshot,
        onTimer: this.broadcaster.onTimer,
        onLeaderboard: this.broadcaster.onLeaderboard,
        onFreeze: this.broadcaster.onFreeze,
        onRescue: this.broadcaster.onRescue,
        onMatchEnd: (code, results, endedMatch) => this.handleMatchEnded(code, results, endedMatch),
      });
    } else {
      this.broadcaster.onSnapshot(roomCode, this.gameEngine.buildSnapshot(match, Date.now()));
    }
  }

  private handleMatchEnded(
    roomCode: string,
    results: MatchResultsPayload,
    endedMatch: ActiveMatchState,
  ): void {
    this.roomManager.setRoomStatus(roomCode, 'finished');
    this.broadcaster.onMatchEnd(roomCode, results, endedMatch);

    // Non-blocking persistence (SRS 14.2 & 15)
    void this.storage.saveMatchResults(results, endedMatch.events).catch((err) => {
      console.error('[MatchManager] Failed to persist match results:', err);
    });

    this.activeMatches.delete(roomCode);

    const room = this.roomManager.getInternalRoom(roomCode);
    if (room && room.visibility === 'public') {
      // Perpetual public room: auto-restart next round after 10 seconds
      const existingPublicTimer = this.publicRestartTimers.get(roomCode);
      if (existingPublicTimer) clearTimeout(existingPublicTimer);

      const restartDelayMs = 10_000;
      this.roomManager.setAutoStartAt(roomCode, Date.now() + restartDelayMs);
      this.broadcaster.onRoomUpdated(roomCode);

      const timer = setTimeout(() => {
        this.publicRestartTimers.delete(roomCode);
        const reset = this.roomManager.resetRoomToWaiting(roomCode);
        const current = this.roomManager.getInternalRoom(roomCode);
        if (!reset || !current) return;

        if (this.roomManager.canAutoStart(current)) {
          try {
            this.startMatch(roomCode, current.hostId);
            return;
          } catch (err) {
            console.warn('[MatchManager] Public auto-restart failed:', err);
          }
        }
        this.broadcaster.onRoomUpdated(roomCode);
      }, restartDelayMs);

      this.publicRestartTimers.set(roomCode, timer);
      return;
    }

    // Reset private room back to waiting after short post-match window so players can play again
    setTimeout(() => {
      const reset = this.roomManager.resetRoomToWaiting(roomCode);
      if (reset) {
        this.broadcaster.onRoomUpdated(roomCode);
      }
    }, 3000);
  }
}
