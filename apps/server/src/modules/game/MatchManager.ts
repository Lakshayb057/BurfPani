import crypto from 'node:crypto';
import {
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
  private readonly teamAllocator = new TeamAllocationManager();
  readonly gameEngine = new GameEngine();

  constructor(
    private readonly roomManager: RoomManager,
    private readonly storage: IStorageRepository,
    private readonly broadcaster: MatchBroadcaster,
  ) {}

  startMatch(roomCode: string, requesterId: string): ActiveMatchState {
    const room: InternalRoom = this.roomManager.validateMatchStart(roomCode, requesterId);
    const map = resolveMap(room.settings.mapId);
    const lobbyPlayers = Array.from(room.players.values());
    const allocatedPlayers = this.teamAllocator.allocateMatchPlayers(
      lobbyPlayers,
      room.settings.chaserRatio,
      map,
    );

    this.roomManager.setRoomStatus(roomCode, 'starting');
    this.broadcaster.onRoomUpdated(roomCode);

    const matchId = crypto.randomUUID();
    const match: ActiveMatchState = {
      matchId,
      roomCode,
      map,
      durationSec: room.settings.matchDurationSec,
      startedAt: Date.now(),
      endsAt: Date.now() + room.settings.matchDurationSec * 1000,
      tick: 0,
      ended: false,
      players: allocatedPlayers,
      events: [],
      snapshotAccumulatorMs: 0,
      lastSecondBroadcast: room.settings.matchDurationSec,
      reconnectTimers: new Map(),
    };

    this.activeMatches.set(roomCode, match);

    const assignments = Array.from(allocatedPlayers.values()).map((p) => ({
      userId: p.userId,
      team: p.team,
    }));

    let countdown = room.settings.lobbyCountdownSec;
    this.broadcaster.onCountdown(roomCode, {
      roomCode,
      secondsRemaining: countdown,
      mapId: map.id,
      assignments,
    });

    match.countdownTimer = setInterval(() => {
      countdown -= 1;
      if (countdown > 0) {
        this.broadcaster.onCountdown(roomCode, {
          roomCode,
          secondsRemaining: countdown,
          mapId: map.id,
          assignments,
        });
        return;
      }

      if (match.countdownTimer) {
        clearInterval(match.countdownTimer);
        match.countdownTimer = undefined;
      }

      const currentRoom = this.roomManager.getInternalRoom(roomCode);
      if (!currentRoom || currentRoom.status === 'closed') {
        this.cleanupMatch(roomCode);
        return;
      }

      const now = Date.now();
      match.startedAt = now;
      match.endsAt = now + match.durationSec * 1000;
      match.lastSecondBroadcast = match.durationSec;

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
    }, 1000);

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
