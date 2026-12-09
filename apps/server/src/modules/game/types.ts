import type {
  LobbyPlayer,
  MapDefinition,
  MascotAnimationState,
  MascotColorId,
  MatchEventRecord,
  PlayerState,
  Team,
} from '@barf-pani/shared';

export interface ActiveMatchPlayer {
  userId: string;
  username: string;
  isGuest: boolean;
  isBot?: boolean;
  team: Team;
  state: PlayerState;
  preDisconnectState?: PlayerState;
  color: MascotColorId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 'left' | 'right';
  animation: MascotAnimationState;
  inputDx: number;
  inputDy: number;
  lastProcessedInputSeq: number;
  freezes: number;
  uniqueFreezes: number;
  frozenRunnerIds: Set<string>;
  lastFreezeAt?: number;
  rescues: number;
  score: number;
  rescueImmunityUntil: number;
  connected: boolean;
  disconnectedAt?: number;
  permanentlyDisconnected: boolean;
}

export interface ActiveMatchState {
  matchId: string;
  roomCode: string;
  map: MapDefinition;
  durationSec: number;
  startedAt: number;
  endsAt: number;
  tick: number;
  ended: boolean;
  players: Map<string, ActiveMatchPlayer>;
  events: MatchEventRecord[];
  countdownTimer?: NodeJS.Timeout;
  tickTimer?: NodeJS.Timeout;
  snapshotAccumulatorMs: number;
  lastSecondBroadcast: number;
  reconnectTimers: Map<string, NodeJS.Timeout>;
  speedBoostTeam: Team | null;
  speedBoostEndsAt: number;
  nextSpeedBoostAt: number;
}

export function getPlayerColorForTeam(player: LobbyPlayer, team: Team): MascotColorId {
  return team === 'barf' ? player.customization.barfColor : player.customization.paniColor;
}
