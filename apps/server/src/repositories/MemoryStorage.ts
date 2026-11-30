import crypto from 'node:crypto';
import {
  DEFAULT_CUSTOMIZATION,
  type GlobalLeaderboardEntry,
  type MascotCustomization,
  type MatchEventRecord,
  type MatchHistoryItem,
  type MatchResultsPayload,
} from '@barf-pani/shared';
import type {
  CreateUserInput,
  IStorageRepository,
  StoredUserRecord,
} from './StorageRepository.js';

export class MemoryStorage implements IStorageRepository {
  private users = new Map<string, StoredUserRecord>();
  private matches = new Map<string, MatchResultsPayload>();
  private matchOrder: string[] = [];
  private events = new Map<string, MatchEventRecord[]>();

  async init(): Promise<void> {
    // No external connections required
  }

  async close(): Promise<void> {
    this.users.clear();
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

    const now = new Date();
    const record: StoredUserRecord = {
      id: crypto.randomUUID(),
      username: input.username,
      email: lowerEmail,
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
    return record;
  }

  async findUserById(id: string): Promise<StoredUserRecord | null> {
    return this.users.get(id) ?? null;
  }

  async findUserByUsernameOrEmail(identifier: string): Promise<StoredUserRecord | null> {
    const normalized = identifier.trim().toLowerCase();
    for (const user of this.users.values()) {
      if (
        user.username.toLowerCase() === normalized ||
        (user.email && user.email.toLowerCase() === normalized)
      ) {
        return user;
      }
    }
    return null;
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
      user.username = patch.username;
    }
    if (patch.avatar !== undefined) {
      user.avatar = patch.avatar;
    }
    user.updatedAt = new Date();
    return user;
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
    return user;
  }

  async saveMatchResults(
    results: MatchResultsPayload,
    events: MatchEventRecord[],
  ): Promise<void> {
    this.matches.set(results.matchId, results);
    this.matchOrder.unshift(results.matchId);
    this.events.set(results.matchId, events);

    for (const player of results.players) {
      if (player.isGuest) continue;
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
}
