import crypto from 'node:crypto';
import {
  GAME_CONFIG_DEFAULTS,
  resolveMap,
  type GameStateSnapshot,
  type MapId,
  type MatchResultsPayload,
  type PlayerInputPayload,
  type Team,
} from '@barf-pani/shared';
import type { IStorageRepository } from '../../repositories/StorageRepository.js';
import type { InternalRoom, RoomManager } from '../rooms/RoomManager.js';
import { GameEngine, type GameEngineCallbacks } from './GameEngine.js';
import { TeamAllocationManager } from './TeamAllocationManager.js';
import type { ActiveMatchState } from './types.js';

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
   * every non-host player is Ready; cancels immediately if anyone returns to Waiting.
   */
  syncRoomAutoStart(
    roomCode: string,
    autoStartDelayMs: number = GAME_CONFIG_DEFAULTS.AUTO_START_COUNTDOWN_SEC * 1000,
  ): void {
    const room = this.roomManager.getInternalRoom(roomCode);
    if (!room) {
      this.clearAutoStart(roomCode);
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

    this.roomManager.setAutoStartAt(roomCode, Date.now() + autoStartDelayMs);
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
    }, autoStartDelayMs);

    this.autoStartTimers.set(roomCode, timer);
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

    // Reset room back to waiting after short post-match window so players can play again
    setTimeout(() => {
      const reset = this.roomManager.resetRoomToWaiting(roomCode);
      if (reset) {
        this.broadcaster.onRoomUpdated(roomCode);
      }
    }, 3000);
  }
}
