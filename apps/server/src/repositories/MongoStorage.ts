import mongoose from 'mongoose';
import {
  DEFAULT_CUSTOMIZATION,
  MAP_LIST,
  type GlobalLeaderboardEntry,
  type MapId,
  type MascotColorId,
  type MascotCustomization,
  type MatchEventRecord,
  type MatchHistoryItem,
  type MatchResultsPayload,
} from '@barf-pani/shared';
import { UserModel, type UserDocument } from '../models/UserModel.js';
import { MapModel, MatchEventModel, MatchModel } from '../models/MatchModels.js';
import type {
  CreateUserInput,
  IStorageRepository,
  StoredUserRecord,
} from './StorageRepository.js';

function mapUserDoc(doc: UserDocument): StoredUserRecord {
  return {
    id: String(doc._id),
    username: doc.username,
    email: doc.email,
    passwordHash: doc.passwordHash,
    avatar: doc.profile?.avatar,
    customization: {
      barfColor: (doc.customization?.barfColor as MascotColorId) ?? DEFAULT_CUSTOMIZATION.barfColor,
      paniColor: (doc.customization?.paniColor as MascotColorId) ?? DEFAULT_CUSTOMIZATION.paniColor,
    },
    statistics: {
      matchesPlayed: doc.statistics?.matchesPlayed ?? 0,
      matchesWon: doc.statistics?.matchesWon ?? 0,
      totalFreezes: doc.statistics?.totalFreezes ?? 0,
      totalRescues: doc.statistics?.totalRescues ?? 0,
      totalSurvivals: doc.statistics?.totalSurvivals ?? 0,
      totalScore: doc.statistics?.totalScore ?? 0,
      mvpCount: doc.statistics?.mvpCount ?? 0,
    },
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export class MongoStorage implements IStorageRepository {
  constructor(private readonly mongoUri: string) {}

  async init(): Promise<void> {
    await mongoose.connect(this.mongoUri, { serverSelectionTimeoutMS: 10000 });
    // Seed static arena map metadata if missing
    for (const map of MAP_LIST) {
      await MapModel.updateOne(
        { _id: map.id },
        {
          $setOnInsert: {
            _id: map.id,
            name: map.name,
            description: map.description,
            dimensions: map.dimensions,
            assetPath: `/maps/${map.id}.json`,
            collisionData: { obstacles: map.obstacles },
            isActive: true,
          },
        },
        { upsert: true },
      );
    }
  }

  async close(): Promise<void> {
    await mongoose.disconnect();
  }

  async createUser(input: CreateUserInput): Promise<StoredUserRecord> {
    const existingUsername = await UserModel.findOne({
      username: { $regex: `^${escapeRegex(input.username)}$`, $options: 'i' },
    });
    if (existingUsername) throw new Error('USERNAME_EXISTS');

    if (input.email) {
      const existingEmail = await UserModel.findOne({ email: input.email.toLowerCase() });
      if (existingEmail) throw new Error('EMAIL_EXISTS');
    }

    try {
      const doc = await UserModel.create({
        username: input.username,
        email: input.email ? input.email.toLowerCase() : undefined,
        passwordHash: input.passwordHash,
        customization: { ...DEFAULT_CUSTOMIZATION },
      });
      return mapUserDoc(doc);
    } catch (err: unknown) {
      const mongoErr = err as { code?: number; keyPattern?: Record<string, unknown> };
      if (mongoErr?.code === 11000) {
        if (mongoErr.keyPattern?.email) throw new Error('EMAIL_EXISTS');
        throw new Error('USERNAME_EXISTS');
      }
      throw err;
    }
  }

  async findUserById(id: string): Promise<StoredUserRecord | null> {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    const doc = await UserModel.findById(id);
    return doc ? mapUserDoc(doc) : null;
  }

  async findUserByUsernameOrEmail(identifier: string): Promise<StoredUserRecord | null> {
    const trimmed = identifier.trim();
    const doc = await UserModel.findOne({
      $or: [
        { username: { $regex: `^${escapeRegex(trimmed)}$`, $options: 'i' } },
        { email: trimmed.toLowerCase() },
      ],
    });
    return doc ? mapUserDoc(doc) : null;
  }

  async updateUserProfile(
    id: string,
    patch: { username?: string; avatar?: string },
  ): Promise<StoredUserRecord | null> {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    const updates: Record<string, unknown> = {};
    if (patch.username) {
      const conflict = await UserModel.findOne({
        _id: { $ne: id },
        username: { $regex: `^${escapeRegex(patch.username)}$`, $options: 'i' },
      });
      if (conflict) throw new Error('USERNAME_EXISTS');
      updates.username = patch.username;
    }
    if (patch.avatar !== undefined) {
      updates['profile.avatar'] = patch.avatar;
    }
    const doc = await UserModel.findByIdAndUpdate(id, { $set: updates }, { new: true });
    return doc ? mapUserDoc(doc) : null;
  }

  async updateUserCustomization(
    id: string,
    customization: Partial<MascotCustomization>,
  ): Promise<StoredUserRecord | null> {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    const updates: Record<string, string> = {};
    if (customization.barfColor) updates['customization.barfColor'] = customization.barfColor;
    if (customization.paniColor) updates['customization.paniColor'] = customization.paniColor;
    const doc = await UserModel.findByIdAndUpdate(id, { $set: updates }, { new: true });
    return doc ? mapUserDoc(doc) : null;
  }

  async saveMatchResults(
    results: MatchResultsPayload,
    events: MatchEventRecord[],
  ): Promise<void> {
    await MatchModel.create({
      matchId: results.matchId,
      roomCode: results.roomCode,
      mapId: results.mapId,
      startedAt: new Date(results.startedAt),
      endedAt: new Date(results.endedAt),
      durationSec: results.durationSec,
      elapsedSec: results.elapsedSec,
      winningTeam: results.winningTeam,
      reason: results.reason,
      players: results.players,
      mvpChaserId: results.mvpChaserId,
      mvpChaserName: results.mvpChaserName,
    });

    if (events.length > 0) {
      await MatchEventModel.insertMany(
        events.map((e) => ({
          matchId: e.matchId,
          eventType: e.eventType,
          actorId: e.actorId,
          actorName: e.actorName,
          targetId: e.targetId,
          targetName: e.targetName,
          timestamp: new Date(e.timestamp),
        })),
      );
    }

    const bulkOps = results.players
      .filter((p) => !p.isGuest && mongoose.Types.ObjectId.isValid(p.userId))
      .map((p) => ({
        updateOne: {
          filter: { _id: p.userId },
          update: {
            $inc: {
              'statistics.matchesPlayed': 1,
              'statistics.matchesWon': p.isWinner ? 1 : 0,
              'statistics.totalFreezes': p.uniqueFreezes,
              'statistics.totalRescues': p.rescues,
              'statistics.totalSurvivals': p.survived ? 1 : 0,
              'statistics.totalScore': p.score,
              'statistics.mvpCount': p.isMvpChaser ? 1 : 0,
            },
          },
        },
      }));

    if (bulkOps.length > 0) {
      await UserModel.bulkWrite(bulkOps);
    }
  }

  async getMatchById(matchId: string): Promise<MatchResultsPayload | null> {
    const doc = await MatchModel.findOne({ matchId }).lean();
    if (!doc) return null;
    const chaserPlayers = doc.players
      .filter((p) => p.team === 'barf')
      .sort((a, b) => b.uniqueFreezes - a.uniqueFreezes || b.score - a.score);
    const elapsedMin = Math.max(1 / 60, (doc.elapsedSec || doc.durationSec) / 60);

    return {
      matchId: doc.matchId,
      roomCode: doc.roomCode,
      mapId: doc.mapId as MapId,
      winningTeam: doc.winningTeam ?? 'pani',
      reason: doc.reason ?? 'timer_expired',
      durationSec: doc.durationSec,
      elapsedSec: doc.elapsedSec,
      startedAt: doc.startedAt.toISOString(),
      endedAt: (doc.endedAt ?? doc.startedAt).toISOString(),
      mvpChaserId: doc.mvpChaserId,
      mvpChaserName: doc.mvpChaserName,
      chaserLeaderboard: chaserPlayers.map((c, idx) => ({
        userId: c.userId,
        username: c.username,
        color: c.color as MascotColorId,
        uniqueFreezes: c.uniqueFreezes,
        totalFreezes: c.freezes,
        score: c.score,
        rank: idx + 1,
        isMvp: c.isMvpChaser,
        freezesPerMinute: Number((c.uniqueFreezes / elapsedMin).toFixed(2)),
      })),
      players: doc.players.map((p) => ({
        ...p,
        color: p.color as MascotColorId,
      })),
    };
  }

  async getUserMatchHistory(userId: string, limit = 20): Promise<MatchHistoryItem[]> {
    const docs = await MatchModel.find({ 'players.userId': userId })
      .sort({ startedAt: -1 })
      .limit(limit)
      .lean();

    return docs
      .map((doc) => {
        const entry = doc.players.find((p) => p.userId === userId);
        if (!entry) return null;
        return {
          matchId: doc.matchId,
          mapId: doc.mapId as MapId,
          startedAt: doc.startedAt.toISOString(),
          endedAt: doc.endedAt?.toISOString(),
          durationSec: doc.durationSec,
          winningTeam: doc.winningTeam,
          playerTeam: entry.team,
          freezes: entry.uniqueFreezes,
          rescues: entry.rescues,
          survived: entry.survived,
          score: entry.score,
          isMvpChaser: entry.isMvpChaser,
          playerCount: doc.players.length,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }

  async getGlobalLeaderboard(limit = 50): Promise<GlobalLeaderboardEntry[]> {
    const docs = await UserModel.find({ 'statistics.matchesPlayed': { $gt: 0 } })
      .sort({
        'statistics.totalScore': -1,
        'statistics.matchesWon': -1,
        'statistics.totalFreezes': -1,
      })
      .limit(limit)
      .lean();

    return docs.map((u, idx) => ({
      rank: idx + 1,
      userId: String(u._id),
      username: u.username,
      matchesPlayed: u.statistics.matchesPlayed,
      matchesWon: u.statistics.matchesWon,
      totalFreezes: u.statistics.totalFreezes,
      totalRescues: u.statistics.totalRescues,
      totalSurvivals: u.statistics.totalSurvivals,
      totalScore: u.statistics.totalScore,
      mvpCount: u.statistics.mvpCount,
      barfColor: (u.customization?.barfColor as MascotColorId) ?? 'red',
      paniColor: (u.customization?.paniColor as MascotColorId) ?? 'blue',
    }));
  }
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
