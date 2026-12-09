import {
  stepPlayerMovement,
  type GameStateSnapshot,
  type MatchResultsPayload,
  type PlayerInputPayload,
  type PlayerSnapshot,
  type Team,
} from '@barf-pani/shared';
import { gameConfig } from '../../config/gameConfig.js';
import { BotAIController } from './BotAIController.js';
import { CollisionEngine } from './CollisionEngine.js';
import { FreezeManager, type FreezeOutcome } from './FreezeManager.js';
import { ReconnectionManager } from './ReconnectionManager.js';
import { RescueManager, type RescueOutcome } from './RescueManager.js';
import { ScoreManager } from './ScoreManager.js';
import type { ActiveMatchPlayer, ActiveMatchState } from './types.js';

export interface GameEngineCallbacks {
  onSnapshot: (roomCode: string, snapshot: GameStateSnapshot) => void;
  onTimer: (roomCode: string, remainingSec: number) => void;
  onLeaderboard: (roomCode: string, leaderboard: ReturnType<ScoreManager['buildChaserLeaderboard']>) => void;
  onFreeze: (roomCode: string, matchId: string, outcome: FreezeOutcome) => void;
  onRescue: (roomCode: string, matchId: string, outcome: RescueOutcome) => void;
  onMatchEnd: (roomCode: string, results: MatchResultsPayload, match: ActiveMatchState) => void;
}

export class GameEngine {
  private readonly freezeManager = new FreezeManager();
  private readonly rescueManager = new RescueManager();
  private readonly collisionEngine = new CollisionEngine(this.freezeManager, this.rescueManager);
  private readonly botAI = new BotAIController();
  readonly scoreManager = new ScoreManager();
  readonly reconnectionManager = new ReconnectionManager();

  startSimulation(match: ActiveMatchState, callbacks: GameEngineCallbacks): void {
    const tickMs = Math.round(1000 / gameConfig.tickRate);
    const snapshotIntervalMs = Math.round(1000 / gameConfig.snapshotRate);
    let lastTickAt = Date.now();

    match.tickTimer = setInterval(() => {
      if (match.ended) return;
      const now = Date.now();
      const dtSec = Math.min(0.1, Math.max(0.001, (now - lastTickAt) / 1000));
      lastTickAt = now;

      this.stepTick(match, dtSec, now, callbacks);

      match.snapshotAccumulatorMs += tickMs;
      if (match.snapshotAccumulatorMs >= snapshotIntervalMs) {
        match.snapshotAccumulatorMs = 0;
        callbacks.onSnapshot(match.roomCode, this.buildSnapshot(match, now));
      }

      const remainingSec = Math.max(0, Math.ceil((match.endsAt - now) / 1000));
      if (remainingSec !== match.lastSecondBroadcast) {
        match.lastSecondBroadcast = remainingSec;
        callbacks.onTimer(match.roomCode, remainingSec);
        callbacks.onLeaderboard(match.roomCode, this.scoreManager.buildChaserLeaderboard(match, now));
      }
    }, tickMs);
  }

  stepTick(
    match: ActiveMatchState,
    dtSec: number,
    now: number,
    callbacks: GameEngineCallbacks,
  ): void {
    if (match.ended) return;
    match.tick += 1;

    // 0. Randomized 5-second team speed boost (1.2x) driven by remaining match time
    if (match.speedBoostTeam !== null && now >= match.speedBoostEndsAt) {
      match.speedBoostTeam = null;
      match.speedBoostEndsAt = 0;
      const totalMs = Math.max(1000, match.durationSec * 1000);
      const remainingRatio = Math.max(0, (match.endsAt - now) / totalMs);
      const minGap = remainingRatio < 0.35 ? 2000 : 4000;
      const maxGap = remainingRatio < 0.35 ? 4500 : 8500;
      match.nextSpeedBoostAt = now + minGap + Math.floor(Math.random() * (maxGap - minGap));
    } else if (match.speedBoostTeam === null && now >= match.nextSpeedBoostAt) {
      match.speedBoostTeam = Math.random() < 0.5 ? 'barf' : 'pani';
      match.speedBoostEndsAt = now + 5000;
    }

    const barfMultiplier = match.speedBoostTeam === 'barf' ? 1.2 : 1.0;
    const paniMultiplier = match.speedBoostTeam === 'pani' ? 1.2 : 1.0;

    // 0.5 Authoritative AI steering for guest-mode bots
    this.botAI.updateBotInputs(match, now);

    // 1. Authoritative movement for active chasers and active runners
    for (const player of match.players.values()) {
      if (!player.connected || player.permanentlyDisconnected) continue;
      if (player.state !== 'chaser' && player.state !== 'running') {
        player.vx = 0;
        player.vy = 0;
        continue;
      }

      const baseSpeed =
        player.team === 'barf' ? gameConfig.chaserSpeed : gameConfig.runnerSpeed;
      const speed = baseSpeed * (player.team === 'barf' ? barfMultiplier : paniMultiplier);

      const moved = stepPlayerMovement(
        player.x,
        player.y,
        player.inputDx,
        player.inputDy,
        dtSec,
        speed,
        match.map,
      );

      if (moved.vx < -5) player.facing = 'left';
      else if (moved.vx > 5) player.facing = 'right';

      player.x = moved.x;
      player.y = moved.y;
      player.vx = moved.vx;
      player.vy = moved.vy;

      const isMoving = Math.hypot(moved.vx, moved.vy) > 5;
      if (player.team === 'barf') {
        player.animation = isMoving ? 'chasing' : 'idle';
      } else if (now < player.rescueImmunityUntil && player.animation === 'rescued') {
        // Keep brief rescued visual feedback
      } else {
        player.animation = isMoving ? 'running' : 'idle';
      }
    }

    // 2. Collisions (Freeze & Rescue)
    const collisions = this.collisionEngine.processCollisions(match, now);
    for (const freeze of collisions.freezes) {
      callbacks.onFreeze(match.roomCode, match.matchId, freeze);
    }
    for (const rescue of collisions.rescues) {
      callbacks.onRescue(match.roomCode, match.matchId, rescue);
    }
    if (collisions.freezes.length > 0 || collisions.rescues.length > 0) {
      callbacks.onLeaderboard(match.roomCode, this.scoreManager.buildChaserLeaderboard(match, now));
    }

    // 3. Evaluate Victory Conditions
    const victoryCheck = this.evaluateVictory(match, now);
    if (victoryCheck) {
      this.finishMatch(match, victoryCheck.winningTeam, victoryCheck.reason, now, callbacks);
    }
  }

  handlePlayerInput(match: ActiveMatchState, userId: string, input: PlayerInputPayload): void {
    if (match.ended) return;
    const player = match.players.get(userId);
    if (!player || !player.connected || player.permanentlyDisconnected) return;
    if (player.state !== 'chaser' && player.state !== 'running') return;
    if (input.seq < player.lastProcessedInputSeq) return;

    player.inputDx = input.dx;
    player.inputDy = input.dy;
    player.lastProcessedInputSeq = input.seq;
  }

  evaluateVictory(
    match: ActiveMatchState,
    now: number,
  ): { winningTeam: Team; reason: 'timer_expired' | 'all_runners_frozen' } | null {
    const counts = this.getCounts(match);

    // Condition B: All eligible PANI players frozen (or no eligible active runners remain and none in grace)
    if (counts.paniActive === 0 && counts.paniDisconnected === 0) {
      return { winningTeam: 'barf', reason: 'all_runners_frozen' };
    }

    // Condition A: Timer expired
    if (now >= match.endsAt) {
      if (counts.paniActive > 0) {
        return { winningTeam: 'pani', reason: 'timer_expired' };
      }
      return { winningTeam: 'barf', reason: 'all_runners_frozen' };
    }

    return null;
  }

  finishMatch(
    match: ActiveMatchState,
    winningTeam: Team,
    reason: 'timer_expired' | 'all_runners_frozen',
    now: number,
    callbacks: GameEngineCallbacks,
  ): void {
    if (match.ended) return;
    match.ended = true;
    this.stopTimers(match);

    const results = this.scoreManager.computeAndFinalize(match, winningTeam, reason, now);
    callbacks.onSnapshot(match.roomCode, this.buildSnapshot(match, now));
    callbacks.onMatchEnd(match.roomCode, results, match);
  }

  stopTimers(match: ActiveMatchState): void {
    if (match.countdownTimer) {
      clearInterval(match.countdownTimer);
      match.countdownTimer = undefined;
    }
    if (match.tickTimer) {
      clearInterval(match.tickTimer);
      match.tickTimer = undefined;
    }
    this.reconnectionManager.clearAllTimers(match);
  }

  getCounts(match: ActiveMatchState): GameStateSnapshot['counts'] {
    let barfActive = 0;
    let paniActive = 0;
    let paniFrozen = 0;
    let paniDisconnected = 0;

    for (const p of match.players.values()) {
      if (p.team === 'barf') {
        if (p.connected && !p.permanentlyDisconnected && p.state === 'chaser') {
          barfActive += 1;
        }
      } else {
        if (p.permanentlyDisconnected) continue;
        if (!p.connected || p.state === 'disconnected') {
          if (p.preDisconnectState !== 'frozen') {
            paniDisconnected += 1;
          } else {
            paniFrozen += 1;
          }
        } else if (p.state === 'running') {
          paniActive += 1;
        } else if (p.state === 'frozen') {
          paniFrozen += 1;
        }
      }
    }

    return { barfActive, paniActive, paniFrozen, paniDisconnected };
  }

  buildSnapshot(match: ActiveMatchState, now: number = Date.now()): GameStateSnapshot {
    const players: PlayerSnapshot[] = [];
    for (const p of match.players.values()) {
      players.push({
        userId: p.userId,
        username: p.username,
        team: p.team,
        state: p.state,
        x: Math.round(p.x * 100) / 100,
        y: Math.round(p.y * 100) / 100,
        vx: Math.round(p.vx * 100) / 100,
        vy: Math.round(p.vy * 100) / 100,
        facing: p.facing,
        animation: p.animation,
        color: p.color,
        freezes: p.freezes,
        uniqueFreezes: p.uniqueFreezes,
        rescues: p.rescues,
        score: p.score,
        rescueImmunityUntil: p.rescueImmunityUntil,
        lastProcessedInputSeq: p.lastProcessedInputSeq,
        connected: p.connected,
        isBot: p.isBot,
      });
    }

    const barfMultiplier = match.speedBoostTeam === 'barf' ? 1.2 : 1.0;
    const paniMultiplier = match.speedBoostTeam === 'pani' ? 1.2 : 1.0;

    return {
      matchId: match.matchId,
      roomCode: match.roomCode,
      mapId: match.map.id,
      tick: match.tick,
      serverTime: now,
      remainingSec: Math.max(0, Math.ceil((match.endsAt - now) / 1000)),
      status: match.ended ? 'finished' : 'playing',
      speedBoost: {
        activeTeam: match.speedBoostTeam,
        multiplier: match.speedBoostTeam ? 1.2 : 1.0,
        endsAt: match.speedBoostEndsAt,
        barfMultiplier,
        paniMultiplier,
      },
      players,
      counts: this.getCounts(match),
    };
  }
}
