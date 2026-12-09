export type Team = 'barf' | 'pani';
export type MascotType = 'barf' | 'pani';

export type PlayerState =
  | 'waiting'
  | 'ready'
  | 'running'
  | 'chaser'
  | 'frozen'
  | 'disconnected'
  | 'finished';

export type RoomStatus =
  | 'created'
  | 'waiting'
  | 'starting'
  | 'playing'
  | 'finished'
  | 'closed';

export type RoomVisibility = 'public' | 'private';

export type MascotColorId =
  | 'blue'
  | 'red'
  | 'green'
  | 'yellow'
  | 'purple'
  | 'pink'
  | 'orange'
  | 'cyan';

export interface MascotColorSpec {
  id: MascotColorId;
  label: string;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
}

export interface MascotCustomization {
  barfColor: MascotColorId;
  paniColor: MascotColorId;
}

export type MascotAnimationState =
  | 'idle'
  | 'running'
  | 'turning'
  | 'chasing'
  | 'frozen'
  | 'rescued'
  | 'celebrating'
  | 'victory'
  | 'defeat';

export type MapId =
  | 'city_street'
  | 'city_road_only'
  | 'jungle_safari'
  | 'tropical_jungle'
  | 'fun_park'
  | 'carnival_fun_park'
  | 'ice_valley'
  | 'frozen_glacier'
  | 'mohalla_playground';

export interface RoomSettings {
  matchDurationSec: number;
  lobbyCountdownSec: number;
  maxPlayers: number;
  minPlayers: number;
  chaserRatio: number;
  mapId: MapId | 'random';
  postMatchDurationSec: number;
}

export interface LobbyPlayer {
  userId: string;
  username: string;
  isGuest: boolean;
  isBot?: boolean;
  avatar?: string;
  isHost: boolean;
  isReady: boolean;
  state: PlayerState;
  customization: MascotCustomization;
  connected: boolean;
  joinedAt: number;
}

export interface RoomInfo {
  id: string;
  roomCode: string;
  hostId: string;
  visibility: RoomVisibility;
  status: RoomStatus;
  settings: RoomSettings;
  players: LobbyPlayer[];
  autoStartAt?: number | null;
  createdAt: string;
}

export interface PublicRoomSummary {
  id: string;
  roomCode: string;
  hostUsername: string;
  playerCount: number;
  maxPlayers: number;
  status: RoomStatus;
  mapId: MapId | 'random';
  matchDurationSec: number;
}

export interface PlayerSnapshot {
  userId: string;
  username: string;
  team: Team;
  state: PlayerState;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 'left' | 'right';
  animation: MascotAnimationState;
  color: MascotColorId;
  freezes: number;
  uniqueFreezes: number;
  rescues: number;
  score: number;
  rescueImmunityUntil: number;
  lastProcessedInputSeq: number;
  connected: boolean;
  isBot?: boolean;
}

export interface SpeedBoostState {
  activeTeam: Team | null;
  multiplier: number;
  endsAt: number;
  barfMultiplier: number;
  paniMultiplier: number;
}

export interface GameStateSnapshot {
  matchId: string;
  roomCode: string;
  mapId: MapId;
  tick: number;
  serverTime: number;
  remainingSec: number;
  status: RoomStatus;
  speedBoost?: SpeedBoostState;
  players: PlayerSnapshot[];
  counts: {
    barfActive: number;
    paniActive: number;
    paniFrozen: number;
    paniDisconnected: number;
  };
}

export interface ChaserLeaderboardEntry {
  userId: string;
  username: string;
  color: MascotColorId;
  uniqueFreezes: number;
  totalFreezes: number;
  score: number;
  rank: number;
  isMvp: boolean;
  lastFreezeAt?: number;
  freezesPerMinute: number;
}

export interface MatchPlayerResult {
  userId: string;
  username: string;
  isGuest: boolean;
  team: Team;
  color: MascotColorId;
  freezes: number;
  uniqueFreezes: number;
  rescues: number;
  survived: boolean;
  disconnected: boolean;
  score: number;
  isMvpChaser: boolean;
  isWinner: boolean;
}

export interface MatchResultsPayload {
  matchId: string;
  roomCode: string;
  mapId: MapId;
  winningTeam: Team;
  reason: 'timer_expired' | 'all_runners_frozen';
  durationSec: number;
  elapsedSec: number;
  startedAt: string;
  endedAt: string;
  mvpChaserId?: string;
  mvpChaserName?: string;
  chaserLeaderboard: ChaserLeaderboardEntry[];
  players: MatchPlayerResult[];
}

export interface MatchEventRecord {
  id: string;
  matchId: string;
  eventType: 'freeze' | 'rescue' | 'disconnect' | 'reconnect';
  actorId: string;
  actorName: string;
  targetId?: string;
  targetName?: string;
  timestamp: string;
}

export interface PlayerInputPayload {
  seq: number;
  dx: number;
  dy: number;
  dtMs: number;
  clientTime: number;
}
