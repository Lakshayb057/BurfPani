import crypto from 'node:crypto';
import {
  DEFAULT_CUSTOMIZATION,
  type AdminRecentMatchSummary,
  type GlobalLeaderboardEntry,
  type MascotCustomization,
  type MatchEventRecord,
  type MatchHistoryItem,
  type MatchResultsPayload,
  type UserRole,
} from '@barf-pani/shared';
import type {
  CreatePasswordResetTokenInput,
  CreateRefreshTokenInput,
  CreateUserInput,
  IStorageRepository,
  RefreshTokenRecord,
  StoredGuestRecord,
  StoredUserRecord,
} from './StorageRepository.js';

interface StoredResetTokenRecord {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  usedAt?: Date;
}

function stripSecretFields(record: StoredUserRecord): StoredUserRecord {
  const { passwordHash: _omitted, ...safe } = record;
  return {
    ...safe,
    customization: { ...record.customization },
    statistics: { ...record.statistics },
  };
}

export class MemoryStorage implements IStorageRepository {
  private users = new Map<string, StoredUserRecord>();
  private guests = new Map<string, StoredGuestRecord>();
  private refreshTokens = new Map<string, RefreshTokenRecord>();
  private resetTokens = new Map<string, StoredResetTokenRecord>();
  private matches = new Map<string, MatchResultsPayload>();
  private matchOrder: string[] = [];
  private events = new Map<string, MatchEventRecord[]>();

  async init(): Promise<void> {
    // No external connections required
  }

  async close(): Promise<void> {
    this.users.clear();
    this.guests.clear();
    this.refreshTokens.clear();
    this.resetTokens.clear();
    this.matches.clear();
    this.matchOrder = [];
    this.events.clear();
  }

  async createUser(input: CreateUserInput): Promise<StoredUserRecord> {
    const lowerUsername = input.username.toLowerCase();
    const lowerEmail = input.email ? input.email.toLowerCase() : undefined;

    for (const existing of this.users.values()) {
      if (existing.username.toLowerCase() === lowerUsername) {
        throw new Error('USERNAME_EXISTS');
      }
      if (lowerEmail && existing.email?.toLowerCase() === lowerEmail) {
        throw new Error('EMAIL_EXISTS');
      }
    }
    for (const existingGuest of this.guests.values()) {
      if (existingGuest.username.toLowerCase() === lowerUsername) {
        throw new Error('USERNAME_EXISTS');
      }
    }

    const now = new Date();
    const record: StoredUserRecord = {
      id: crypto.randomUUID(),
      username: input.username,
      email: lowerEmail,
      role: input.role ?? 'player',
      isActive: true,
      tokenVersion: 0,
      passwordHash: input.passwordHash,
      customization: { ...DEFAULT_CUSTOMIZATION },
      statistics: {
        matchesPlayed: 0,
        matchesWon: 0,
        totalFreezes: 0,
        totalRescues: 0,
        totalSurvivals: 0,
        totalScore: 0,
        mvpCount: 0,
      },
      createdAt: now,
      updatedAt: now,
    };
    this.users.set(record.id, record);
    return stripSecretFields(record);
  }

  async findUserById(id: string): Promise<StoredUserRecord | null> {
    const u = this.users.get(id);
    return u ? stripSecretFields(u) : null;
  }

  async findUserAuthRecordById(id: string): Promise<StoredUserRecord | null> {
    const u = this.users.get(id);
    return u ? { ...u } : null;
  }

  async findUserAuthRecordByUsernameOrEmail(identifier: string): Promise<StoredUserRecord | null> {
    const normalized = identifier.trim().toLowerCase();
    for (const user of this.users.values()) {
      if (
        user.username.toLowerCase() === normalized ||
        (user.email && user.email.toLowerCase() === normalized)
      ) {
        return { ...user };
      }
    }
    return null;
  }

  async findUserByUsernameOrEmail(identifier: string): Promise<StoredUserRecord | null> {
    return this.findUserAuthRecordByUsernameOrEmail(identifier);
  }

  async updateUserProfile(
    id: string,
    patch: { username?: string; avatar?: string },
  ): Promise<StoredUserRecord | null> {
    const user = this.users.get(id);
    if (!user) return null;

    if (patch.username && patch.username.toLowerCase() !== user.username.toLowerCase()) {
      const lower = patch.username.toLowerCase();
      for (const other of this.users.values()) {
        if (other.id !== id && other.username.toLowerCase() === lower) {
          throw new Error('USERNAME_EXISTS');
        }
      }
      for (const g of this.guests.values()) {
        if (g.username.toLowerCase() === lower) {
          throw new Error('USERNAME_EXISTS');
        }
      }
      user.username = patch.username;
    }
    if (patch.avatar !== undefined) {
      user.avatar = patch.avatar;
    }
    user.updatedAt = new Date();
    return stripSecretFields(user);
  }

  async updateUserCustomization(
    id: string,
    customization: Partial<MascotCustomization>,
  ): Promise<StoredUserRecord | null> {
    const user = this.users.get(id);
    if (!user) return null;
    if (customization.barfColor) {
      user.customization.barfColor = customization.barfColor;
    }
    if (customization.paniColor) {
      user.customization.paniColor = customization.paniColor;
    }
    user.updatedAt = new Date();
    return stripSecretFields(user);
  }

  async updateUserPasswordHash(
    id: string,
    passwordHash: string,
    incrementTokenVersion = true,
  ): Promise<StoredUserRecord | null> {
    const user = this.users.get(id);
    if (!user) return null;
    user.passwordHash = passwordHash;
    user.passwordChangedAt = new Date();
    if (incrementTokenVersion) {
      user.tokenVersion += 1;
    }
    user.updatedAt = new Date();
    return stripSecretFields(user);
  }

  async updateUserAccess(
    id: string,
    patch: { role?: UserRole; isActive?: boolean },
  ): Promise<StoredUserRecord | null> {
    const user = this.users.get(id);
    if (!user) return null;
    if (patch.role !== undefined) {
      user.role = patch.role;
      user.tokenVersion += 1;
    }
    if (patch.isActive !== undefined) {
      user.isActive = patch.isActive;
      if (!patch.isActive) {
        user.tokenVersion += 1;
      }
    }
    user.updatedAt = new Date();
    return stripSecretFields(user);
  }

  async incrementTokenVersion(id: string): Promise<number> {
    const user = this.users.get(id);
    if (!user) return 0;
    user.tokenVersion += 1;
    user.updatedAt = new Date();
    return user.tokenVersion;
  }

  async saveRefreshToken(input: CreateRefreshTokenInput): Promise<void> {
    this.refreshTokens.set(input.tokenHash, {
      userId: input.userId,
      tokenHash: input.tokenHash,
      familyId: input.familyId,
      expiresAt: input.expiresAt,
      createdAt: new Date(),
    });
  }

  async findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    return this.refreshTokens.get(tokenHash) ?? null;
  }

  async consumeRefreshToken(
    tokenHash: string,
    replacedByHash: string,
    now: Date,
  ): Promise<boolean> {
    const rec = this.refreshTokens.get(tokenHash);
    if (!rec || rec.revokedAt || rec.expiresAt.getTime() <= now.getTime()) {
      return false;
    }
    rec.revokedAt = now;
    rec.replacedByHash = replacedByHash;
    return true;
  }

  async revokeRefreshTokenByHash(tokenHash: string, now: Date): Promise<void> {
    const rec = this.refreshTokens.get(tokenHash);
    if (rec && !rec.revokedAt) {
      rec.revokedAt = now;
    }
  }

  async revokeRefreshTokenFamily(familyId: string, now: Date): Promise<void> {
    for (const rec of this.refreshTokens.values()) {
      if (rec.familyId === familyId && !rec.revokedAt) {
        rec.revokedAt = now;
      }
    }
  }

  async revokeAllUserRefreshTokens(userId: string, now: Date): Promise<void> {
    for (const rec of this.refreshTokens.values()) {
      if (rec.userId === userId && !rec.revokedAt) {
        rec.revokedAt = now;
      }
    }
  }

  async createPasswordResetToken(input: CreatePasswordResetTokenInput): Promise<void> {
    this.resetTokens.set(input.tokenHash, {
      userId: input.userId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
    });
  }

  async consumePasswordResetToken(
    tokenHash: string,
    now: Date,
  ): Promise<{ userId: string } | null> {
    const rec = this.resetTokens.get(tokenHash);
    if (!rec || rec.usedAt || rec.expiresAt.getTime() <= now.getTime()) {
      return null;
    }
    rec.usedAt = now;
    return { userId: rec.userId };
  }

  async invalidateUserPasswordResetTokens(userId: string, now: Date): Promise<void> {
    for (const rec of this.resetTokens.values()) {
      if (rec.userId === userId && !rec.usedAt) {
        rec.usedAt = now;
      }
    }
  }

  async saveMatchResults(
    results: MatchResultsPayload,
    events: MatchEventRecord[],
  ): Promise<void> {
    this.matches.set(results.matchId, results);
    this.matchOrder.unshift(results.matchId);
    this.events.set(results.matchId, events);

    for (const player of results.players) {
      if (player.isGuest) {
        const guest = this.guests.get(player.userId);
        if (!guest) continue;
        guest.statistics.matchesPlayed += 1;
        if (player.isWinner) guest.statistics.matchesWon += 1;
        guest.statistics.totalFreezes += player.uniqueFreezes;
        guest.statistics.totalRescues += player.rescues;
        if (player.survived) guest.statistics.totalSurvivals += 1;
        guest.statistics.totalScore += player.score;
        if (player.isMvpChaser) guest.statistics.mvpCount += 1;
        guest.updatedAt = new Date();
        continue;
      }
      const user = this.users.get(player.userId);
      if (!user) continue;
      user.statistics.matchesPlayed += 1;
      if (player.isWinner) user.statistics.matchesWon += 1;
      user.statistics.totalFreezes += player.uniqueFreezes;
      user.statistics.totalRescues += player.rescues;
      if (player.survived) user.statistics.totalSurvivals += 1;
      user.statistics.totalScore += player.score;
      if (player.isMvpChaser) user.statistics.mvpCount += 1;
      user.updatedAt = new Date();
    }
  }

  async getMatchById(matchId: string): Promise<MatchResultsPayload | null> {
    return this.matches.get(matchId) ?? null;
  }

  async getUserMatchHistory(userId: string, limit = 20): Promise<MatchHistoryItem[]> {
    const history: MatchHistoryItem[] = [];
    for (const matchId of this.matchOrder) {
      const match = this.matches.get(matchId);
      if (!match) continue;
      const entry = match.players.find((p) => p.userId === userId);
      if (!entry) continue;
      history.push({
        matchId: match.matchId,
        mapId: match.mapId,
        startedAt: match.startedAt,
        endedAt: match.endedAt,
        durationSec: match.durationSec,
        winningTeam: match.winningTeam,
        playerTeam: entry.team,
        freezes: entry.uniqueFreezes,
        rescues: entry.rescues,
        survived: entry.survived,
        score: entry.score,
        isMvpChaser: entry.isMvpChaser,
        playerCount: match.players.length,
      });
      if (history.length >= limit) break;
    }
    return history;
  }

  async getGlobalLeaderboard(limit = 50): Promise<GlobalLeaderboardEntry[]> {
    const sorted = Array.from(this.users.values())
      .filter((u) => u.statistics.matchesPlayed > 0)
      .sort((a, b) => {
        if (b.statistics.totalScore !== a.statistics.totalScore) {
          return b.statistics.totalScore - a.statistics.totalScore;
        }
        if (b.statistics.matchesWon !== a.statistics.matchesWon) {
          return b.statistics.matchesWon - a.statistics.matchesWon;
        }
        return b.statistics.totalFreezes - a.statistics.totalFreezes;
      })
      .slice(0, limit);

    return sorted.map((user, idx) => ({
      rank: idx + 1,
      userId: user.id,
      username: user.username,
      matchesPlayed: user.statistics.matchesPlayed,
      matchesWon: user.statistics.matchesWon,
      totalFreezes: user.statistics.totalFreezes,
      totalRescues: user.statistics.totalRescues,
      totalSurvivals: user.statistics.totalSurvivals,
      totalScore: user.statistics.totalScore,
      mvpCount: user.statistics.mvpCount,
      barfColor: user.customization.barfColor,
      paniColor: user.customization.paniColor,
    }));
  }

  async listAllUsers(limit = 200): Promise<StoredUserRecord[]> {
    return Array.from(this.users.values())
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit)
      .map((u) => stripSecretFields(u));
  }

  async listAllGuests(limit = 200): Promise<StoredGuestRecord[]> {
    return Array.from(this.guests.values())
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit)
      .map((g) => ({
        ...g,
        customization: { ...g.customization },
        statistics: { ...g.statistics },
      }));
  }

  async listRecentMatches(limit = 50): Promise<AdminRecentMatchSummary[]> {
    const items: AdminRecentMatchSummary[] = [];
    for (const matchId of this.matchOrder.slice(0, limit)) {
      const m = this.matches.get(matchId);
      if (!m) continue;
      items.push({
        matchId: m.matchId,
        roomCode: m.roomCode,
        mapId: m.mapId,
        winningTeam: m.winningTeam,
        reason: m.reason,
        durationSec: m.durationSec,
        playerCount: m.players.length,
        startedAt: m.startedAt,
        endedAt: m.endedAt,
      });
    }
    return items;
  }

  private assertUsernameAvailable(username: string, excludeGuestId?: string): void {
    const lower = username.trim().toLowerCase();
    for (const u of this.users.values()) {
      if (u.username.toLowerCase() === lower) {
        throw new Error('USERNAME_EXISTS');
      }
    }
    for (const g of this.guests.values()) {
      if (g.id !== excludeGuestId && g.username.toLowerCase() === lower) {
        throw new Error('USERNAME_EXISTS');
      }
    }
  }

  async createGuestRecord(username: string): Promise<StoredGuestRecord> {
    const trimmed = username.trim();
    this.assertUsernameAvailable(trimmed);
    const now = new Date();
    const record: StoredGuestRecord = {
      id: `guest_${crypto.randomUUID()}`,
      username: trimmed,
      customization: { ...DEFAULT_CUSTOMIZATION },
      statistics: {
        matchesPlayed: 0,
        matchesWon: 0,
        totalFreezes: 0,
        totalRescues: 0,
        totalSurvivals: 0,
        totalScore: 0,
        mvpCount: 0,
      },
      createdAt: now,
      updatedAt: now,
    };
    this.guests.set(record.id, record);
    return {
      ...record,
      customization: { ...record.customization },
      statistics: { ...record.statistics },
    };
  }

  async findGuestById(guestId: string): Promise<StoredGuestRecord | null> {
    const g = this.guests.get(guestId);
    if (!g) return null;
    return {
      ...g,
      customization: { ...g.customization },
      statistics: { ...g.statistics },
    };
  }

  async updateGuestUsername(
    guestId: string,
    newUsername: string,
  ): Promise<StoredGuestRecord | null> {
    const g = this.guests.get(guestId);
    if (!g) return null;
    const trimmed = newUsername.trim();
    if (trimmed.toLowerCase() !== g.username.toLowerCase()) {
      this.assertUsernameAvailable(trimmed, guestId);
    }
    g.username = trimmed;
    g.updatedAt = new Date();
    return {
      ...g,
      customization: { ...g.customization },
      statistics: { ...g.statistics },
    };
  }

  async updateGuestCustomization(
    guestId: string,
    customization: Partial<MascotCustomization>,
  ): Promise<StoredGuestRecord | null> {
    const g = this.guests.get(guestId);
    if (!g) return null;
    if (customization.barfColor) g.customization.barfColor = customization.barfColor;
    if (customization.paniColor) g.customization.paniColor = customization.paniColor;
    g.updatedAt = new Date();
    return {
      ...g,
      customization: { ...g.customization },
      statistics: { ...g.statistics },
    };
  }

  async deleteUsersByIds(ids: string[]): Promise<number> {
    let deleted = 0;
    const idSet = new Set(ids);
    for (const id of idSet) {
      const user = this.users.get(id);
      if (!user || user.role === 'superadmin') continue;
      this.users.delete(id);
      deleted += 1;
      for (const [hash, rt] of this.refreshTokens.entries()) {
        if (rt.userId === id) this.refreshTokens.delete(hash);
      }
      for (const [hash, pt] of this.resetTokens.entries()) {
        if (pt.userId === id) this.resetTokens.delete(hash);
      }
    }
    return deleted;
  }

  async deleteGuestsByIds(ids: string[]): Promise<number> {
    let deleted = 0;
    for (const id of ids) {
      if (this.guests.delete(id)) {
        deleted += 1;
      }
    }
    return deleted;
  }

  async deleteMatchesByIds(matchIds: string[]): Promise<number> {
    const idSet = new Set(matchIds);
    let deleted = 0;
    for (const matchId of idSet) {
      if (this.matches.delete(matchId)) {
        deleted += 1;
      }
      this.events.delete(matchId);
    }
    if (deleted > 0) {
      this.matchOrder = this.matchOrder.filter((id) => !idSet.has(id));
    }
    return deleted;
  }
}
