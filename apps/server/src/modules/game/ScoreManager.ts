import type {
  ChaserLeaderboardEntry,
  MatchPlayerResult,
  MatchResultsPayload,
  Team,
} from '@barf-pani/shared';
import { gameConfig } from '../../config/gameConfig.js';
import type { ActiveMatchPlayer, ActiveMatchState } from './types.js';

export class ScoreManager {
  buildChaserLeaderboard(match: ActiveMatchState, now: number = Date.now()): ChaserLeaderboardEntry[] {
    const elapsedMin = Math.max(1 / 60, (now - match.startedAt) / 60000);
    const chasers = Array.from(match.players.values()).filter((p) => p.team === 'barf');

    chasers.sort((a, b) => {
      if (b.uniqueFreezes !== a.uniqueFreezes) return b.uniqueFreezes - a.uniqueFreezes;
      const aTime = a.lastFreezeAt ?? Number.MAX_SAFE_INTEGER;
      const bTime = b.lastFreezeAt ?? Number.MAX_SAFE_INTEGER;
      if (aTime !== bTime) return aTime - bTime;
      const aRate = a.uniqueFreezes / elapsedMin;
      const bRate = b.uniqueFreezes / elapsedMin;
      if (bRate !== aRate) return bRate - aRate;
      return a.username.localeCompare(b.username);
    });

    const topUniqueFreezes = chasers[0]?.uniqueFreezes ?? 0;

    return chasers.map((c, index) => ({
      userId: c.userId,
      username: c.username,
      color: c.color,
      uniqueFreezes: c.uniqueFreezes,
      totalFreezes: c.freezes,
      score: c.score,
      rank: index + 1,
      isMvp: index === 0 && topUniqueFreezes > 0,
      lastFreezeAt: c.lastFreezeAt,
      freezesPerMinute: Number((c.uniqueFreezes / elapsedMin).toFixed(2)),
    }));
  }

  computeAndFinalize(
    match: ActiveMatchState,
    winningTeam: Team,
    reason: 'timer_expired' | 'all_runners_frozen',
    endedAt: number = Date.now(),
  ): MatchResultsPayload {
    const elapsedSec = Math.max(1, Math.round((endedAt - match.startedAt) / 1000));

    const playerResults: MatchPlayerResult[] = [];
    for (const player of match.players.values()) {
      const survived =
        winningTeam === 'pani' &&
        player.team === 'pani' &&
        player.state === 'running' &&
        player.connected &&
        !player.permanentlyDisconnected;

      if (survived) {
        player.score += gameConfig.scoring.survive;
      }

      const isWinner = !player.permanentlyDisconnected && player.team === winningTeam;
      if (isWinner) {
        player.score +=
          winningTeam === 'barf'
            ? gameConfig.scoring.barfVictoryBonus
            : gameConfig.scoring.paniVictoryBonus;
      }

      player.state = 'finished';
      player.animation = isWinner ? 'victory' : 'defeat';

      playerResults.push({
        userId: player.userId,
        username: player.username,
        isGuest: player.isGuest,
        team: player.team,
        color: player.color,
        freezes: player.freezes,
        uniqueFreezes: player.uniqueFreezes,
        rescues: player.rescues,
        survived,
        disconnected: player.permanentlyDisconnected || !player.connected,
        score: player.score,
        isMvpChaser: false,
        isWinner,
      });
    }

    const chaserLeaderboard = this.buildChaserLeaderboard(match, endedAt);
    const mvp = chaserLeaderboard.find((c) => c.isMvp);
    if (mvp) {
      const mvpResult = playerResults.find((p) => p.userId === mvp.userId);
      if (mvpResult) mvpResult.isMvpChaser = true;
    }

    playerResults.sort((a, b) => b.score - a.score);

    return {
      matchId: match.matchId,
      roomCode: match.roomCode,
      mapId: match.map.id,
      winningTeam,
      reason,
      durationSec: match.durationSec,
      elapsedSec,
      startedAt: new Date(match.startedAt).toISOString(),
      endedAt: new Date(endedAt).toISOString(),
      mvpChaserId: mvp?.userId,
      mvpChaserName: mvp?.username,
      chaserLeaderboard,
      players: playerResults,
    };
  }
}
