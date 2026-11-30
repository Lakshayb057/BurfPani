import { GAME_CONFIG_DEFAULTS, MASCOT_COLORS } from '@barf-pani/shared';
import { env } from './env.js';

export interface ServerGameConfig {
  minPlayers: number;
  maxPlayers: number;
  chaserRatio: number;
  matchDurationSec: number;
  lobbyCountdownSec: number;
  postMatchDurationSec: number;
  chaserSpeed: number;
  runnerSpeed: number;
  tickRate: number;
  snapshotRate: number;
  freezeContactRange: number;
  rescueContactRange: number;
  rescueImmunityMs: number;
  reconnectGraceSec: number;
  duplicateFreezeCredit: boolean;
  scoring: {
    uniqueFreeze: number;
    rescue: number;
    survive: number;
    barfVictoryBonus: number;
    paniVictoryBonus: number;
  };
  allowedColors: string[];
}

export const gameConfig: ServerGameConfig = {
  minPlayers: env.MIN_PLAYERS_PER_ROOM,
  maxPlayers: env.MAX_PLAYERS_PER_ROOM,
  chaserRatio: env.CHASER_RATIO,
  matchDurationSec: env.MATCH_DURATION_SEC,
  lobbyCountdownSec: env.LOBBY_COUNTDOWN_SEC,
  postMatchDurationSec: GAME_CONFIG_DEFAULTS.POST_MATCH_DURATION_SEC,
  chaserSpeed: env.MOVE_SPEED,
  runnerSpeed: env.MOVE_SPEED,
  tickRate: env.TICK_RATE,
  snapshotRate: env.SNAPSHOT_RATE,
  freezeContactRange: GAME_CONFIG_DEFAULTS.FREEZE_CONTACT_RANGE,
  rescueContactRange: GAME_CONFIG_DEFAULTS.RESCUE_CONTACT_RANGE,
  rescueImmunityMs: GAME_CONFIG_DEFAULTS.RESCUE_IMMUNITY_MS,
  reconnectGraceSec: env.RECONNECT_GRACE_SEC,
  duplicateFreezeCredit: GAME_CONFIG_DEFAULTS.DUPLICATE_FREEZE_CREDIT,
  scoring: {
    uniqueFreeze: GAME_CONFIG_DEFAULTS.SCORING.UNIQUE_FREEZE,
    rescue: GAME_CONFIG_DEFAULTS.SCORING.RESCUE,
    survive: GAME_CONFIG_DEFAULTS.SCORING.SURVIVE,
    barfVictoryBonus: GAME_CONFIG_DEFAULTS.SCORING.BARF_VICTORY_BONUS,
    paniVictoryBonus: GAME_CONFIG_DEFAULTS.SCORING.PANI_VICTORY_BONUS,
  },
  allowedColors: Object.keys(MASCOT_COLORS),
};
