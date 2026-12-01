import type {
  AdminRecentMatchSummary,
  GlobalLeaderboardEntry,
  MascotCustomization,
  MatchEventRecord,
  MatchHistoryItem,
  MatchResultsPayload,
  UserProfile,
  UserRole,
} from '@barf-pani/shared';

export interface StoredUserRecord {
  id: string;
  username: string;
  email?: string;
  role: UserRole;
  isActive: boolean;
  tokenVersion: number;
  passwordChangedAt?: Date;
  passwordHash?: string;
  avatar?: string;
  customization: MascotCustomization;
  statistics: UserProfile['statistics'];
  createdAt: Date;
  updatedAt: Date;
}

export interface StoredGuestRecord {
  id: string;
  username: string;
  customization: MascotCustomization;
  statistics: UserProfile['statistics'];
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateUserInput {
  username: string;
  email?: string;
  passwordHash: string;
  role?: UserRole;
}

export interface RefreshTokenRecord {
  userId: string;
  tokenHash: string;
  familyId: string;
  expiresAt: Date;
  revokedAt?: Date;
  replacedByHash?: string;
  createdAt: Date;
}

export interface CreateRefreshTokenInput {
  userId: string;
  tokenHash: string;
  familyId: string;
  expiresAt: Date;
}

export interface CreatePasswordResetTokenInput {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
}

export interface IStorageRepository {
  init(): Promise<void>;
  close(): Promise<void>;
  createUser(input: CreateUserInput): Promise<StoredUserRecord>;
  findUserById(id: string): Promise<StoredUserRecord | null>;
  findUserAuthRecordById(id: string): Promise<StoredUserRecord | null>;
  findUserAuthRecordByUsernameOrEmail(identifier: string): Promise<StoredUserRecord | null>;
  /** @deprecated Prefer findUserAuthRecordByUsernameOrEmail or findUserById */
  findUserByUsernameOrEmail(identifier: string): Promise<StoredUserRecord | null>;
  updateUserProfile(
    id: string,
    patch: { username?: string; avatar?: string },
  ): Promise<StoredUserRecord | null>;
  updateUserCustomization(
    id: string,
    customization: Partial<MascotCustomization>,
  ): Promise<StoredUserRecord | null>;
  updateUserPasswordHash(
    id: string,
    passwordHash: string,
    incrementTokenVersion?: boolean,
  ): Promise<StoredUserRecord | null>;
  updateUserAccess(
    id: string,
    patch: { role?: UserRole; isActive?: boolean },
  ): Promise<StoredUserRecord | null>;
  incrementTokenVersion(id: string): Promise<number>;
  saveRefreshToken(input: CreateRefreshTokenInput): Promise<void>;
  findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null>;
  consumeRefreshToken(tokenHash: string, replacedByHash: string, now: Date): Promise<boolean>;
  revokeRefreshTokenByHash(tokenHash: string, now: Date): Promise<void>;
  revokeRefreshTokenFamily(familyId: string, now: Date): Promise<void>;
  revokeAllUserRefreshTokens(userId: string, now: Date): Promise<void>;
  createPasswordResetToken(input: CreatePasswordResetTokenInput): Promise<void>;
  consumePasswordResetToken(tokenHash: string, now: Date): Promise<{ userId: string } | null>;
  invalidateUserPasswordResetTokens(userId: string, now: Date): Promise<void>;
  saveMatchResults(results: MatchResultsPayload, events: MatchEventRecord[]): Promise<void>;
  getMatchById(matchId: string): Promise<MatchResultsPayload | null>;
  getUserMatchHistory(userId: string, limit?: number): Promise<MatchHistoryItem[]>;
  getGlobalLeaderboard(limit?: number): Promise<GlobalLeaderboardEntry[]>;
  listAllUsers(limit?: number): Promise<StoredUserRecord[]>;
  listAllGuests(limit?: number): Promise<StoredGuestRecord[]>;
  listRecentMatches(limit?: number): Promise<AdminRecentMatchSummary[]>;
  createGuestRecord(username: string): Promise<StoredGuestRecord>;
  findGuestById(guestId: string): Promise<StoredGuestRecord | null>;
  updateGuestUsername(guestId: string, newUsername: string): Promise<StoredGuestRecord | null>;
  updateGuestCustomization(
    guestId: string,
    customization: Partial<MascotCustomization>,
  ): Promise<StoredGuestRecord | null>;
  deleteUsersByIds(ids: string[]): Promise<number>;
  deleteGuestsByIds(ids: string[]): Promise<number>;
  deleteMatchesByIds(matchIds: string[]): Promise<number>;
}

export function toPublicUserProfile(record: StoredUserRecord, isGuest = false): UserProfile {
  return {
    id: record.id,
    username: record.username,
    email: record.email,
    role: record.role,
    isActive: record.isActive,
    isGuest,
    avatar: record.avatar,
    customization: { ...record.customization },
    statistics: { ...record.statistics },
    createdAt: record.createdAt.toISOString(),
  };
}
