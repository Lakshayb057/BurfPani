import type { Team } from '../types/game.js';
import { GAME_CONFIG_DEFAULTS } from './config.js';

export function calculateChaserCount(
  totalPlayers: number,
  chaserRatio: number = GAME_CONFIG_DEFAULTS.CHASER_RATIO,
): number {
  if (totalPlayers <= 0) return 0;
  const computed = Math.max(1, Math.round(totalPlayers * chaserRatio));
  return Math.min(computed, Math.max(1, totalPlayers - 1));
}

export interface TeamAllocationResult {
  chaserIds: string[];
  runnerIds: string[];
  assignments: Map<string, Team>;
}

export function allocateTeams(
  playerIds: string[],
  chaserRatio: number = GAME_CONFIG_DEFAULTS.CHASER_RATIO,
  rng: () => number = Math.random,
): TeamAllocationResult {
  if (playerIds.length < 2) {
    throw new Error('At least 2 players are required for team allocation.');
  }
  const chaserCount = calculateChaserCount(playerIds.length, chaserRatio);
  const shuffled = [...playerIds];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const temp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = temp;
  }

  const chaserIds = shuffled.slice(0, chaserCount);
  const runnerIds = shuffled.slice(chaserCount);
  const assignments = new Map<string, Team>();

  for (const id of chaserIds) assignments.set(id, 'barf');
  for (const id of runnerIds) assignments.set(id, 'pani');

  return { chaserIds, runnerIds, assignments };
}
