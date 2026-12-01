import type {
  MascotColorId,
  MascotCustomization,
  MapId,
  MatchResultsPayload,
  RoomStatus,
  Team,
} from './game.js';

export type UserRole = 'player' | 'moderator' | 'admin' | 'superadmin';

export interface UserProfile {
  id: string;
  username: string;
  email?: string;
  role: UserRole;
  isActive: boolean;
  isGuest: boolean;
  avatar?: string;
  customization: MascotCustomization;
  statistics: UserStatistics;
  createdAt: string;
}

export interface UserStatistics {
  matchesPlayed: number;
  matchesWon: number;
  totalFreezes: number;
  totalRescues: number;
  totalSurvivals: number;
  totalScore: number;
  mvpCount: number;
}

export interface AuthResponse {
  token: string;
  user: UserProfile;
}

export interface MatchHistoryItem {
  matchId: string;
  mapId: MapId;
  startedAt: string;
  endedAt?: string;
  durationSec: number;
  winningTeam?: Team;
  playerTeam: Team;
  freezes: number;
  rescues: number;
  survived: boolean;
  score: number;
  isMvpChaser: boolean;
  playerCount: number;
}

export interface GlobalLeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  matchesPlayed: number;
  matchesWon: number;
  totalFreezes: number;
  totalRescues: number;
  totalSurvivals: number;
  totalScore: number;
  mvpCount: number;
  barfColor: MascotColorId;
  paniColor: MascotColorId;
}

export interface ApiErrorResponse {
  error: string;
  code: string;
  details?: unknown;
}

export type MatchResultResponse = MatchResultsPayload;

export interface AdminRoomPlayerSummary {
  userId: string;
  username: string;
  isGuest: boolean;
  isHost: boolean;
  isReady: boolean;
  connected: boolean;
  team?: Team;
  state?: string;
  freezes?: number;
  rescues?: number;
  score?: number;
}

export interface AdminRoomSummary {
  id: string;
  roomCode: string;
  visibility: 'public' | 'private';
  status: RoomStatus;
  hostId: string;
  hostUsername: string;
  mapId: MapId | 'random';
  maxPlayers: number;
  minPlayers: number;
  matchDurationSec: number;
  playerCount: number;
  players: AdminRoomPlayerSummary[];
  activeMatch?: {
    matchId: string;
    remainingSec: number;
    barfActive: number;
    paniActive: number;
    paniFrozen: number;
    speedBoostTeam: Team | null;
  };
  createdAt: string;
}

export interface AdminGuestSummary {
  id: string;
  username: string;
  roomCode: string | null;
  isOnline?: boolean;
  customization: MascotCustomization;
  statistics?: UserStatistics;
  createdAt: string;
}

export interface AdminUserSummary {
  id: string;
  username: string;
  email?: string;
  role: UserRole;
  isActive: boolean;
  customization: MascotCustomization;
  statistics: UserStatistics;
  createdAt: string;
  updatedAt: string;
}

export interface AdminRecentMatchSummary {
  matchId: string;
  roomCode: string;
  mapId: MapId;
  winningTeam: Team;
  reason: string;
  durationSec: number;
  playerCount: number;
  startedAt: string;
  endedAt: string;
}

export interface AdminOverviewResponse {
  counts: {
    totalRooms: number;
    liveMatches: number;
    activeGuests: number;
    registeredUsers: number;
  };
  rooms: AdminRoomSummary[];
  guests: AdminGuestSummary[];
  users: AdminUserSummary[];
  recentMatches: AdminRecentMatchSummary[];
  serverTime: string;
}
