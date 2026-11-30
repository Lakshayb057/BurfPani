import { isWithinRange } from '@barf-pani/shared';
import { gameConfig } from '../../config/gameConfig.js';
import type { FreezeManager, FreezeOutcome } from './FreezeManager.js';
import type { RescueManager, RescueOutcome } from './RescueManager.js';
import type { ActiveMatchPlayer, ActiveMatchState } from './types.js';

export interface CollisionTickResult {
  freezes: FreezeOutcome[];
  rescues: RescueOutcome[];
}

export class CollisionEngine {
  constructor(
    private readonly freezeManager: FreezeManager,
    private readonly rescueManager: RescueManager,
  ) {}

  processCollisions(match: ActiveMatchState, now: number = Date.now()): CollisionTickResult {
    const freezes: FreezeOutcome[] = [];
    const rescues: RescueOutcome[] = [];
    if (match.ended) return { freezes, rescues };

    const chasers: ActiveMatchPlayer[] = [];
    const activeRunners: ActiveMatchPlayer[] = [];
    const frozenRunners: ActiveMatchPlayer[] = [];

    for (const player of match.players.values()) {
      if (!player.connected || player.permanentlyDisconnected) continue;
      if (player.team === 'barf' && player.state === 'chaser') {
        chasers.push(player);
      } else if (player.team === 'pani' && player.state === 'running') {
        activeRunners.push(player);
      } else if (player.team === 'pani' && player.state === 'frozen') {
        frozenRunners.push(player);
      }
    }

    // 1. Check Chaser -> Active Runner freezes
    for (const chaser of chasers) {
      for (const runner of activeRunners) {
        if (runner.state !== 'running') continue;
        if (now < runner.rescueImmunityUntil) continue;
        if (isWithinRange(chaser.x, chaser.y, runner.x, runner.y, gameConfig.freezeContactRange)) {
          const outcome = this.freezeManager.freezeRunner(match, chaser, runner, now);
          if (outcome) freezes.push(outcome);
        }
      }
    }

    // 2. Check Active Runner -> Frozen Runner rescues
    for (const rescuer of activeRunners) {
      if (rescuer.state !== 'running') continue;
      for (const frozen of frozenRunners) {
        if (frozen.state !== 'frozen') continue;
        if (isWithinRange(rescuer.x, rescuer.y, frozen.x, frozen.y, gameConfig.rescueContactRange)) {
          const outcome = this.rescueManager.rescueRunner(match, rescuer, frozen, now);
          if (outcome) rescues.push(outcome);
        }
      }
    }

    return { freezes, rescues };
  }
}
