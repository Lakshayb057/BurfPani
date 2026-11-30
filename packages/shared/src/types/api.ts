import type {
  MascotColorId,
  MascotCustomization,
  MapId,
  MatchResultsPayload,
  Team,
} from './game.js';

export type UserRole = 'player' | 'moderator' | 'admin';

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
