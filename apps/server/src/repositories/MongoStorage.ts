import crypto from 'node:crypto';
import mongoose from 'mongoose';
import {
  DEFAULT_CUSTOMIZATION,
  MAP_LIST,
  type AdminRecentMatchSummary,
  type GlobalLeaderboardEntry,
  type MapId,
  type MascotColorId,
  type MascotCustomization,
  type MatchEventRecord,
  type MatchHistoryItem,
  type MatchResultsPayload,
  type UserRole,
} from '@barf-pani/shared';
import {
  PasswordResetTokenModel,
  RefreshTokenModel,
} from '../models/AuthSecurityModels.js';
import { GuestModel, type GuestDocument } from '../models/GuestModel.js';
import { UserModel, type UserDocument } from '../models/UserModel.js';
import { MapModel, MatchEventModel, MatchModel } from '../models/MatchModels.js';
import type {
  CreatePasswordResetTokenInput,
  CreateRefreshTokenInput,
  CreateUserInput,
  IStorageRepository,
  RefreshTokenRecord,
  StoredGuestRecord,
  StoredUserRecord,
} from './StorageRepository.js';

function mapUserDoc(doc: UserDocument, includeAuthSecret = false): StoredUserRecord {
  return {
    id: String(doc._id),
    username: doc.username,
    email: doc.email,
    role: (doc.role as UserRole) ?? 'player',
    isActive: doc.isActive ?? true,
    tokenVersion: doc.tokenVersion ?? 0,
    passwordChangedAt: doc.passwordChangedAt,
    passwordHash: includeAuthSecret ? doc.passwordHash : undefined,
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
    if (mongoose.connection.listenerCount('error') === 0) {
      mongoose.connection.on('error', (err) => {
        console.warn('[MongoDB] Connection error (auto-recovering):', err.message);
      });
      mongoose.connection.on('disconnected', () => {
        console.warn('[MongoDB] Connection lost; driver will reconnect automatically.');
      });
      mongoose.connection.on('reconnected', () => {
        console.log('[MongoDB] Connection restored.');
      });
    }
    await mongoose.connect(this.mongoUri, {
      serverSelectionTimeoutMS: 10000,
      maxIdleTimeMS: 45000,
      socketTimeoutMS: 45000,
      heartbeatFrequencyMS: 10000,
      retryWrites: true,
      retryReads: true,
    });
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
    const existingGuest = await GuestModel.findOne({
      usernameLower: input.username.trim().toLowerCase(),
    });
    if (existingGuest) throw new Error('USERNAME_EXISTS');

    if (input.email) {
      const existingEmail = await UserModel.findOne({ email: input.email.toLowerCase() });
      if (existingEmail) throw new Error('EMAIL_EXISTS');
    }

    try {
      const doc = await UserModel.create({
        username: input.username,
        email: input.email ? input.email.toLowerCase() : undefined,
        passwordHash: input.passwordHash,
        role: input.role ?? 'player',
        isActive: true,
        tokenVersion: 0,
        customization: { ...DEFAULT_CUSTOMIZATION },
      });
      return mapUserDoc(doc, false);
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
    return doc ? mapUserDoc(doc, false) : null;
  }

  async findUserAuthRecordById(id: string): Promise<StoredUserRecord | null> {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    const doc = await UserModel.findById(id).select('+passwordHash');
    return doc ? mapUserDoc(doc, true) : null;
  }

  async findUserAuthRecordByUsernameOrEmail(identifier: string): Promise<StoredUserRecord | null> {
    const trimmed = identifier.trim();
    const doc = await UserModel.findOne({
      $or: [
        { username: { $regex: `^${escapeRegex(trimmed)}$`, $options: 'i' } },
        { email: trimmed.toLowerCase() },
      ],
    }).select('+passwordHash');
    return doc ? mapUserDoc(doc, true) : null;
  }

  async findUserByUsernameOrEmail(identifier: string): Promise<StoredUserRecord | null> {
    return this.findUserAuthRecordByUsernameOrEmail(identifier);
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
    return doc ? mapUserDoc(doc, false) : null;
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
    return doc ? mapUserDoc(doc, false) : null;
  }

  async updateUserPasswordHash(
    id: string,
    passwordHash: string,
    incrementTokenVersion = true,
  ): Promise<StoredUserRecord | null> {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    const update: Record<string, unknown> = {
      $set: { passwordHash, passwordChangedAt: new Date() },
    };
    if (incrementTokenVersion) {
      update.$inc = { tokenVersion: 1 };
    }
    const doc = await UserModel.findByIdAndUpdate(id, update, { new: true });
    return doc ? mapUserDoc(doc, false) : null;
  }

  async updateUserAccess(
    id: string,
    patch: { role?: UserRole; isActive?: boolean },
  ): Promise<StoredUserRecord | null> {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    const setFields: Record<string, unknown> = {};
    let bumpVersion = false;
    if (patch.role !== undefined) {
      setFields.role = patch.role;
      bumpVersion = true;
    }
    if (patch.isActive !== undefined) {
      setFields.isActive = patch.isActive;
      if (!patch.isActive) bumpVersion = true;
    }
    const update: Record<string, unknown> = { $set: setFields };
    if (bumpVersion) {
      update.$inc = { tokenVersion: 1 };
    }
    const doc = await UserModel.findByIdAndUpdate(id, update, { new: true });
    return doc ? mapUserDoc(doc, false) : null;
  }

  async incrementTokenVersion(id: string): Promise<number> {
    if (!mongoose.Types.ObjectId.isValid(id)) return 0;
    const doc = await UserModel.findByIdAndUpdate(
      id,
      { $inc: { tokenVersion: 1 } },
      { new: true },
    );
    return doc?.tokenVersion ?? 0;
  }

  async saveRefreshToken(input: CreateRefreshTokenInput): Promise<void> {
    await RefreshTokenModel.create({
      userId: input.userId,
      tokenHash: input.tokenHash,
      familyId: input.familyId,
      expiresAt: input.expiresAt,
    });
  }

  async findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    const doc = await RefreshTokenModel.findOne({ tokenHash }).lean();
    if (!doc) return null;
    return {
      userId: doc.userId,
      tokenHash: doc.tokenHash,
      familyId: doc.familyId,
      expiresAt: doc.expiresAt,
      revokedAt: doc.revokedAt,
      replacedByHash: doc.replacedByHash,
      createdAt: doc.createdAt,
    };
  }

  async consumeRefreshToken(
    tokenHash: string,
    replacedByHash: string,
    now: Date,
  ): Promise<boolean> {
    const consumed = await RefreshTokenModel.findOneAndUpdate(
      {
        tokenHash,
        revokedAt: { $exists: false },
        expiresAt: { $gt: now },
      },
      {
        $set: { revokedAt: now, replacedByHash },
      },
      { new: false },
    );
    return Boolean(consumed);
  }

  async revokeRefreshTokenByHash(tokenHash: string, now: Date): Promise<void> {
    await RefreshTokenModel.updateOne(
      { tokenHash, revokedAt: { $exists: false } },
      { $set: { revokedAt: now } },
    );
  }

  async revokeRefreshTokenFamily(familyId: string, now: Date): Promise<void> {
    await RefreshTokenModel.updateMany(
      { familyId, revokedAt: { $exists: false } },
      { $set: { revokedAt: now } },
    );
  }

  async revokeAllUserRefreshTokens(userId: string, now: Date): Promise<void> {
    await RefreshTokenModel.updateMany(
      { userId, revokedAt: { $exists: false } },
      { $set: { revokedAt: now } },
    );
  }

  async createPasswordResetToken(input: CreatePasswordResetTokenInput): Promise<void> {
    await PasswordResetTokenModel.create({
      userId: input.userId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
    });
  }

  async consumePasswordResetToken(
    tokenHash: string,
    now: Date,
  ): Promise<{ userId: string } | null> {
    const consumed = await PasswordResetTokenModel.findOneAndUpdate(
      {
        tokenHash,
        usedAt: { $exists: false },
        expiresAt: { $gt: now },
      },
      { $set: { usedAt: now } },
      { new: true },
    );
    return consumed ? { userId: consumed.userId } : null;
  }

  async invalidateUserPasswordResetTokens(userId: string, now: Date): Promise<void> {
    await PasswordResetTokenModel.updateMany(
      { userId, usedAt: { $exists: false } },
      { $set: { usedAt: now } },
    );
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

    const guestBulkOps = results.players
      .filter((p) => p.isGuest)
      .map((p) => ({
        updateOne: {
          filter: { guestId: p.userId },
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
    if (guestBulkOps.length > 0) {
      await GuestModel.bulkWrite(guestBulkOps);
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

  async listAllUsers(limit = 200): Promise<StoredUserRecord[]> {
    const docs = await UserModel.find({}).sort({ createdAt: -1 }).limit(limit);
    return docs.map((doc) => mapUserDoc(doc, false));
  }

  async listAllGuests(limit = 200): Promise<StoredGuestRecord[]> {
    const docs = await GuestModel.find({}).sort({ createdAt: -1 }).limit(limit);
    return docs.map((doc) => this.mapGuestDoc(doc));
  }

  async listRecentMatches(limit = 50): Promise<AdminRecentMatchSummary[]> {
    const docs = await MatchModel.find({}).sort({ startedAt: -1 }).limit(limit).lean();
    return docs.map((doc) => ({
      matchId: doc.matchId,
      roomCode: doc.roomCode,
      mapId: doc.mapId as MapId,
      winningTeam: doc.winningTeam ?? 'barf',
      reason: doc.reason ?? 'timer_expired',
      durationSec: doc.durationSec,
      playerCount: doc.players.length,
      startedAt: doc.startedAt.toISOString(),
      endedAt: doc.endedAt ? doc.endedAt.toISOString() : doc.startedAt.toISOString(),
    }));
  }

  private mapGuestDoc(doc: GuestDocument): StoredGuestRecord {
    return {
      id: doc.guestId,
      username: doc.username,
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

  private async assertUsernameAvailable(username: string, excludeGuestId?: string): Promise<void> {
    const trimmed = username.trim();
    const lower = trimmed.toLowerCase();
    const [existingUser, existingGuest] = await Promise.all([
      UserModel.findOne({ username: { $regex: `^${escapeRegex(trimmed)}$`, $options: 'i' } }),
      GuestModel.findOne({
        usernameLower: lower,
        ...(excludeGuestId ? { guestId: { $ne: excludeGuestId } } : {}),
      }),
    ]);
    if (existingUser || existingGuest) {
      throw new Error('USERNAME_EXISTS');
    }
  }

  async createGuestRecord(username: string): Promise<StoredGuestRecord> {
    const trimmed = username.trim();
    await this.assertUsernameAvailable(trimmed);
    const guestId = `guest_${crypto.randomUUID()}`;
    try {
      const doc = await GuestModel.create({
        guestId,
        username: trimmed,
        usernameLower: trimmed.toLowerCase(),
        customization: { ...DEFAULT_CUSTOMIZATION },
      });
      return this.mapGuestDoc(doc);
    } catch (err: unknown) {
      const mongoErr = err as { code?: number };
      if (mongoErr?.code === 11000) throw new Error('USERNAME_EXISTS');
      throw err;
    }
  }

  async findGuestById(guestId: string): Promise<StoredGuestRecord | null> {
    const doc = await GuestModel.findOne({ guestId });
    return doc ? this.mapGuestDoc(doc) : null;
  }

  async updateGuestUsername(
    guestId: string,
    newUsername: string,
  ): Promise<StoredGuestRecord | null> {
    const trimmed = newUsername.trim();
    await this.assertUsernameAvailable(trimmed, guestId);
    try {
      const doc = await GuestModel.findOneAndUpdate(
        { guestId },
        { $set: { username: trimmed, usernameLower: trimmed.toLowerCase() } },
        { new: true },
      );
      return doc ? this.mapGuestDoc(doc) : null;
    } catch (err: unknown) {
      const mongoErr = err as { code?: number };
      if (mongoErr?.code === 11000) throw new Error('USERNAME_EXISTS');
      throw err;
    }
  }

  async updateGuestCustomization(
    guestId: string,
    customization: Partial<MascotCustomization>,
  ): Promise<StoredGuestRecord | null> {
    const updates: Record<string, string> = {};
    if (customization.barfColor) updates['customization.barfColor'] = customization.barfColor;
    if (customization.paniColor) updates['customization.paniColor'] = customization.paniColor;
    const doc = await GuestModel.findOneAndUpdate(
      { guestId },
      { $set: updates },
      { new: true },
    );
    return doc ? this.mapGuestDoc(doc) : null;
  }

  async deleteUsersByIds(ids: string[]): Promise<number> {
    const validIds = ids.filter((id) => mongoose.Types.ObjectId.isValid(id));
    if (validIds.length === 0) return 0;

    // Never allow deleting superadmin accounts
    const deletableDocs = await UserModel.find({
      _id: { $in: validIds },
      role: { $ne: 'superadmin' },
    })
      .select('_id')
      .lean();
    const deletableIds = deletableDocs.map((d) => String(d._id));
    if (deletableIds.length === 0) return 0;

    const [res] = await Promise.all([
      UserModel.deleteMany({ _id: { $in: deletableIds } }),
      RefreshTokenModel.deleteMany({ userId: { $in: deletableIds } }),
      PasswordResetTokenModel.deleteMany({ userId: { $in: deletableIds } }),
    ]);
    return res.deletedCount ?? 0;
  }

  async deleteGuestsByIds(ids: string[]): Promise<number> {
    if (ids.length === 0) return 0;
    const res = await GuestModel.deleteMany({ guestId: { $in: ids } });
    return res.deletedCount ?? 0;
  }

  async deleteMatchesByIds(matchIds: string[]): Promise<number> {
    if (matchIds.length === 0) return 0;
    const [res] = await Promise.all([
      MatchModel.deleteMany({ matchId: { $in: matchIds } }),
      MatchEventModel.deleteMany({ matchId: { $in: matchIds } }),
    ]);
    return res.deletedCount ?? 0;
  }
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
