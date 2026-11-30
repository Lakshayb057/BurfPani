import crypto from 'node:crypto';
import type { MatchEventRecord } from '@barf-pani/shared';
import { gameConfig } from '../../config/gameConfig.js';
import type { ActiveMatchPlayer, ActiveMatchState } from './types.js';

export interface FreezeOutcome {
  runnerId: string;
  runnerName: string;
  chaserId: string;
  chaserName: string;
  isUniqueFreeze: boolean;
  pointsAwarded: number;
  timestamp: string;
}

export class FreezeManager {
  freezeRunner(
    match: ActiveMatchState,
    chaser: ActiveMatchPlayer,
    runner: ActiveMatchPlayer,
    now: number = Date.now(),
  ): FreezeOutcome | null {
    if (match.ended) return null;
    if (chaser.team !== 'barf' || chaser.state !== 'chaser' || !chaser.connected) return null;
    if (runner.team !== 'pani' || runner.state !== 'running' || !runner.connected) return null;
    if (now < runner.rescueImmunityUntil) return null;

    runner.state = 'frozen';
    runner.vx = 0;
    runner.vy = 0;
    runner.inputDx = 0;
    runner.inputDy = 0;
    runner.animation = 'frozen';

    const alreadyFrozeThisRunner = chaser.frozenRunnerIds.has(runner.userId);
    const isUniqueFreeze = !alreadyFrozeThisRunner;
    let pointsAwarded = 0;

    chaser.freezes += 1;
    if (isUniqueFreeze) {
      chaser.frozenRunnerIds.add(runner.userId);
      chaser.uniqueFreezes += 1;
      chaser.lastFreezeAt = now;
      pointsAwarded = gameConfig.scoring.uniqueFreeze;
      chaser.score += pointsAwarded;
    } else if (gameConfig.duplicateFreezeCredit) {
      pointsAwarded = gameConfig.scoring.uniqueFreeze;
      chaser.score += pointsAwarded;
    }

    const timestamp = new Date(now).toISOString();
    const event: MatchEventRecord = {
      id: crypto.randomUUID(),
      matchId: match.matchId,
      eventType: 'freeze',
      actorId: chaser.userId,
      actorName: chaser.username,
      targetId: runner.userId,
      targetName: runner.username,
      timestamp,
    };
    match.events.push(event);

    return {
      runnerId: runner.userId,
      runnerName: runner.username,
      chaserId: chaser.userId,
      chaserName: chaser.username,
      isUniqueFreeze,
      pointsAwarded,
      timestamp,
    };
  }
}
