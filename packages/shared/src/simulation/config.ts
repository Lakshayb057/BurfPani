import type { MascotColorId, MascotColorSpec, RoomSettings } from '../types/game.js';

export const MASCOT_COLORS: Record<MascotColorId, MascotColorSpec> = {
  blue: {
    id: 'blue',
    label: 'Ocean Blue',
    primaryHex: '#2563EB',
    secondaryHex: '#60A5FA',
    accentHex: '#DBEAFE',
  },
  red: {
    id: 'red',
    label: 'Crimson Red',
    primaryHex: '#DC2626',
    secondaryHex: '#F87171',
    accentHex: '#FEE2E2',
  },
  green: {
    id: 'green',
    label: 'Emerald Green',
    primaryHex: '#16A34A',
    secondaryHex: '#4ADE80',
    accentHex: '#DCFCE7',
  },
  yellow: {
    id: 'yellow',
    label: 'Solar Yellow',
    primaryHex: '#EAB308',
    secondaryHex: '#FACC15',
    accentHex: '#FEF9C3',
  },
  purple: {
    id: 'purple',
    label: 'Royal Purple',
    primaryHex: '#7C3AED',
    secondaryHex: '#A78BFA',
    accentHex: '#EDE9FE',
  },
  pink: {
    id: 'pink',
    label: 'Bubblegum Pink',
    primaryHex: '#DB2777',
    secondaryHex: '#F472B6',
    accentHex: '#FCE7F3',
  },
  orange: {
    id: 'orange',
    label: 'Sunset Orange',
    primaryHex: '#EA580C',
    secondaryHex: '#FB923C',
    accentHex: '#FFEDD5',
  },
  cyan: {
    id: 'cyan',
    label: 'Glacier Cyan',
    primaryHex: '#0891B2',
    secondaryHex: '#22D3EE',
    accentHex: '#CFFAFE',
  },
};

export const DEFAULT_CUSTOMIZATION = {
  barfColor: 'red' as MascotColorId,
  paniColor: 'blue' as MascotColorId,
};

export const GAME_CONFIG_DEFAULTS = {
  MIN_PLAYERS: 3,
  MAX_PLAYERS: 12,
  CHASER_RATIO: 0.3,
  MATCH_DURATION_SEC: 180,
  LOBBY_COUNTDOWN_SEC: 5,
  AUTO_START_COUNTDOWN_SEC: 30,
  POST_MATCH_DURATION_SEC: 15,
  MOVE_SPEED: 235,
  TICK_RATE: 30,
  SNAPSHOT_RATE: 20,
  PLAYER_RADIUS: 20,
  FREEZE_CONTACT_RANGE: 44,
  RESCUE_CONTACT_RANGE: 50,
  RESCUE_IMMUNITY_MS: 1500,
  RECONNECT_GRACE_SEC: 20,
  DUPLICATE_FREEZE_CREDIT: false,
  SCORING: {
    UNIQUE_FREEZE: 100,
    RESCUE: 50,
    SURVIVE: 100,
    BARF_VICTORY_BONUS: 150,
    PANI_VICTORY_BONUS: 150,
  },
  MATCH_DURATION_OPTIONS: [60, 120, 180, 300] as const,
};

export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  matchDurationSec: GAME_CONFIG_DEFAULTS.MATCH_DURATION_SEC,
  lobbyCountdownSec: GAME_CONFIG_DEFAULTS.LOBBY_COUNTDOWN_SEC,
  maxPlayers: GAME_CONFIG_DEFAULTS.MAX_PLAYERS,
  minPlayers: GAME_CONFIG_DEFAULTS.MIN_PLAYERS,
  chaserRatio: GAME_CONFIG_DEFAULTS.CHASER_RATIO,
  mapId: 'random',
  postMatchDurationSec: GAME_CONFIG_DEFAULTS.POST_MATCH_DURATION_SEC,
};
