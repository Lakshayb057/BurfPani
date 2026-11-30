import type {
  GlobalLeaderboardEntry,
  MascotCustomization,
  MatchEventRecord,
  MatchHistoryItem,
  MatchResultsPayload,
  UserProfile,
} from '@barf-pani/shared';

export interface StoredUserRecord {
  id: string;
  username: string;
  email?: string;
  passwordHash?: string;
  avatar?: string;
  customization: MascotCustomization;
  statistics: UserProfile['statistics'];
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateUserInput {
  username: string;
  email?: string;
  passwordHash: string;
}

export interface IStorageRepository {
  init(): Promise<void>;
  close(): Promise<void>;
  createUser(input: CreateUserInput): Promise<StoredUserRecord>;
  findUserById(id: string): Promise<StoredUserRecord | null>;
  findUserByUsernameOrEmail(identifier: string): Promise<StoredUserRecord | null>;
  updateUserProfile(
    id: string,
    patch: { username?: string; avatar?: string },
  ): Promise<StoredUserRecord | null>;
  updateUserCustomization(
    id: string,
    customization: Partial<MascotCustomization>,
  ): Promise<StoredUserRecord | null>;
  saveMatchResults(results: MatchResultsPayload, events: MatchEventRecord[]): Promise<void>;
  getMatchById(matchId: string): Promise<MatchResultsPayload | null>;
  getUserMatchHistory(userId: string, limit?: number): Promise<MatchHistoryItem[]>;
  getGlobalLeaderboard(limit?: number): Promise<GlobalLeaderboardEntry[]>;
}

export function toPublicUserProfile(record: StoredUserRecord, isGuest = false): UserProfile {
  return {
    id: record.id,
    username: record.username,
    email: record.email,
    isGuest,
    avatar: record.avatar,
    customization: { ...record.customization },
    statistics: { ...record.statistics },
    createdAt: record.createdAt.toISOString(),
  };
}
