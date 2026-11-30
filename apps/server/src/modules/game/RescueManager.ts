import crypto from 'node:crypto';
import type { MatchEventRecord } from '@barf-pani/shared';
import { gameConfig } from '../../config/gameConfig.js';
import type { ActiveMatchPlayer, ActiveMatchState } from './types.js';

export interface RescueOutcome {
  runnerId: string;
  runnerName: string;
  rescuerId: string;
  rescuerName: string;
  pointsAwarded: number;
  timestamp: string;
}

export class RescueManager {
  rescueRunner(
    match: ActiveMatchState,
    rescuer: ActiveMatchPlayer,
    frozenRunner: ActiveMatchPlayer,
    now: number = Date.now(),
  ): RescueOutcome | null {
    if (match.ended) return null;
    if (rescuer.userId === frozenRunner.userId) return null;
    if (rescuer.team !== 'pani' || rescuer.state !== 'running' || !rescuer.connected) return null;
    if (frozenRunner.team !== 'pani' || frozenRunner.state !== 'frozen' || !frozenRunner.connected) {
      return null;
    }

    frozenRunner.state = 'running';
    frozenRunner.animation = 'rescued';
    frozenRunner.rescueImmunityUntil = now + gameConfig.rescueImmunityMs;

    const pointsAwarded = gameConfig.scoring.rescue;
    rescuer.rescues += 1;
    rescuer.score += pointsAwarded;

    const timestamp = new Date(now).toISOString();
    const event: MatchEventRecord = {
      id: crypto.randomUUID(),
      matchId: match.matchId,
      eventType: 'rescue',
      actorId: rescuer.userId,
      actorName: rescuer.username,
      targetId: frozenRunner.userId,
      targetName: frozenRunner.username,
      timestamp,
    };
    match.events.push(event);

    return {
      runnerId: frozenRunner.userId,
      runnerName: frozenRunner.username,
      rescuerId: rescuer.userId,
      rescuerName: rescuer.username,
      pointsAwarded,
      timestamp,
    };
  }
}
