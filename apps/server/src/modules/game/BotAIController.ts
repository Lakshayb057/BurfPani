import { stepPlayerMovement } from '@barf-pani/shared';
import type { ActiveMatchPlayer, ActiveMatchState } from './types.js';

const PROBE_ANGLES = [0, 0.55, -0.55, 1.1, -1.1, 1.75, -1.75];

/**
 * Server-authoritative AI steering controller for guest-mode bots.
 * Runs inside the 30Hz GameEngine tick loop.
 */
export class BotAIController {
  updateBotInputs(match: ActiveMatchState, now: number): void {
    const activePlayers = Array.from(match.players.values()).filter(
      (p) => p.connected && !p.permanentlyDisconnected,
    );
    const chasers = activePlayers.filter((p) => p.team === 'barf' && p.state === 'chaser');
    const activeRunners = activePlayers.filter((p) => p.team === 'pani' && p.state === 'running');
    const frozenRunners = activePlayers.filter((p) => p.team === 'pani' && p.state === 'frozen');

    for (const bot of activePlayers) {
      if (!bot.isBot) continue;
      if (bot.state !== 'chaser' && bot.state !== 'running') {
        bot.inputDx = 0;
        bot.inputDy = 0;
        continue;
      }

      let desiredDx = 0;
      let desiredDy = 0;

      if (bot.team === 'barf') {
        // BARF bot: chase nearest active PANI runner
        const target = this.findNearest(bot, activeRunners);
        if (target) {
          desiredDx = target.x - bot.x;
          desiredDy = target.y - bot.y;
        } else {
          const patrol = this.computePatrolVector(bot, match, now);
          desiredDx = patrol.dx;
          desiredDy = patrol.dy;
        }
      } else {
        // PANI bot: 1) evade nearby chasers; 2) rescue safe frozen teammates; 3) patrol
        const nearestChaser = this.findNearest(bot, chasers);
        const chaserDist = nearestChaser
          ? Math.hypot(nearestChaser.x - bot.x, nearestChaser.y - bot.y)
          : Infinity;

        if (nearestChaser && chaserDist < 260) {
          // Flee away from chaser + gentle bias toward arena center so bots don't corner themselves
          const awayX = bot.x - nearestChaser.x;
          const awayY = bot.y - nearestChaser.y;
          const centerX = match.map.dimensions.width / 2 - bot.x;
          const centerY = match.map.dimensions.height / 2 - bot.y;
          const awayLen = Math.hypot(awayX, awayY) || 1;
          const centerLen = Math.hypot(centerX, centerY) || 1;
          desiredDx = (awayX / awayLen) * 0.8 + (centerX / centerLen) * 0.2;
          desiredDy = (awayY / awayLen) * 0.8 + (centerY / centerLen) * 0.2;
        } else {
          // Look for a frozen teammate that isn't closely guarded by a chaser
          const rescueTarget = this.findSafeFrozenTeammate(bot, frozenRunners, chasers);
          if (rescueTarget) {
            desiredDx = rescueTarget.x - bot.x;
            desiredDy = rescueTarget.y - bot.y;
          } else {
            const patrol = this.computePatrolVector(bot, match, now);
            desiredDx = patrol.dx;
            desiredDy = patrol.dy;
          }
        }
      }

      const steered = this.steerAroundObstacles(bot, desiredDx, desiredDy, match);
      bot.inputDx = steered.dx;
      bot.inputDy = steered.dy;
    }
  }

  private findNearest(
    origin: ActiveMatchPlayer,
    candidates: ActiveMatchPlayer[],
  ): ActiveMatchPlayer | null {
    let best: ActiveMatchPlayer | null = null;
    let bestDist = Infinity;
    for (const c of candidates) {
      if (c.userId === origin.userId) continue;
      const d = Math.hypot(c.x - origin.x, c.y - origin.y);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    return best;
  }

  private findSafeFrozenTeammate(
    bot: ActiveMatchPlayer,
    frozen: ActiveMatchPlayer[],
    chasers: ActiveMatchPlayer[],
  ): ActiveMatchPlayer | null {
    let best: ActiveMatchPlayer | null = null;
    let bestDist = Infinity;
    for (const f of frozen) {
      if (f.userId === bot.userId) continue;
      const dToBot = Math.hypot(f.x - bot.x, f.y - bot.y);
      const nearestChaserToFrozen = this.findNearest(f, chasers);
      const chaserDist = nearestChaserToFrozen
        ? Math.hypot(nearestChaserToFrozen.x - f.x, nearestChaserToFrozen.y - f.y)
        : Infinity;
      if (chaserDist > 140 && dToBot < bestDist) {
        bestDist = dToBot;
        best = f;
      }
    }
    return best;
  }

  private computePatrolVector(
    bot: ActiveMatchPlayer,
    match: ActiveMatchState,
    now: number,
  ): { dx: number; dy: number } {
    let hash = 0;
    for (let i = 0; i < bot.userId.length; i++) {
      hash = (hash * 31 + bot.userId.charCodeAt(i)) | 0;
    }
    const phase = (Math.abs(hash) % 628) / 100 + now * 0.00055;
    const cx = match.map.dimensions.width / 2 + Math.cos(phase) * (match.map.dimensions.width * 0.28);
    const cy = match.map.dimensions.height / 2 + Math.sin(phase * 1.3) * (match.map.dimensions.height * 0.28);
    return { dx: cx - bot.x, dy: cy - bot.y };
  }

  private steerAroundObstacles(
    bot: ActiveMatchPlayer,
    rawDx: number,
    rawDy: number,
    match: ActiveMatchState,
  ): { dx: number; dy: number } {
    const mag = Math.hypot(rawDx, rawDy);
    if (mag < 0.001) return { dx: 0, dy: 0 };

    const baseDx = rawDx / mag;
    const baseDy = rawDy / mag;

    let bestDx = baseDx;
    let bestDy = baseDy;
    let bestProgress = -1;

    for (const angle of PROBE_ANGLES) {
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const candDx = baseDx * cos - baseDy * sin;
      const candDy = baseDx * sin + baseDy * cos;
      const probe = stepPlayerMovement(bot.x, bot.y, candDx, candDy, 0.12, 235, match.map);
      const movedDist = Math.hypot(probe.x - bot.x, probe.y - bot.y);
      const forwardDot = (probe.x - bot.x) * baseDx + (probe.y - bot.y) * baseDy;
      const score = movedDist + forwardDot * 0.4;
      if (score > bestProgress) {
        bestProgress = score;
        bestDx = candDx;
        bestDy = candDy;
      }
      if (angle === 0 && movedDist > 24) {
        break;
      }
    }

    return { dx: bestDx, dy: bestDy };
  }
}
