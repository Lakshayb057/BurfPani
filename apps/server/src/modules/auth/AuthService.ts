import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import {
  DEFAULT_CUSTOMIZATION,
  type AuthResponse,
  type MascotCustomization,
  type UserProfile,
  type UserRole,
} from '@barf-pani/shared';
import { env } from '../../config/env.js';
import {
  toPublicUserProfile,
  type IStorageRepository,
} from '../../repositories/StorageRepository.js';
import {
  generateSecureToken,
  hashOpaqueToken,
  hashPassword,
  verifyPassword,
} from './PasswordHasher.js';

export const ACCESS_TOKEN_TTL_SEC = 15 * 60; // 15 minutes
export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
export const RESET_TOKEN_TTL_MS = 15 * 60 * 1000; // 15 minutes
const JWT_ISSUER = 'barf-pani-api';
const JWT_AUDIENCE = 'barf-pani-client';

export interface AuthTokenPayload {
  sub: string;
  username: string;
  isGuest: boolean;
  role: UserRole;
  tv: number;
}

export interface SessionIssueResult extends AuthResponse {
  refreshToken: string;
}

export type PasswordResetHook = (event: {
  userId: string;
  username: string;
  email?: string;
  resetToken: string;
  expiresAt: Date;
}) => void | Promise<void>;

interface GuestRefreshRecord {
  userId: string;
  expiresAt: number;
}

export class AuthService {
  private guestProfiles = new Map<string, UserProfile>();
  private guestRefreshTokens = new Map<string, GuestRefreshRecord>();
  private onPasswordResetToken?: PasswordResetHook;

  constructor(
    private readonly storage: IStorageRepository,
    options?: { onPasswordResetToken?: PasswordResetHook },
  ) {
    this.onPasswordResetToken = options?.onPasswordResetToken;
  }

  setPasswordResetHook(hook?: PasswordResetHook): void {
    this.onPasswordResetToken = hook;
  }

  async ensureSuperadminSeeded(
    username = process.env.SUPERADMIN_USERNAME?.trim() || 'Superlucky@burf.pani',
    password = process.env.SUPERADMIN_PASSWORD || 'Lakshay@123',
  ): Promise<void> {
    const existing = await this.storage.findUserAuthRecordByUsernameOrEmail(username);
    if (!existing) {
      const passwordHash = await hashPassword(password);
      await this.storage.createUser({
        username,
        passwordHash,
        role: 'superadmin',
      });
      return;
    }

    if (existing.role !== 'superadmin' || !existing.isActive) {
      await this.storage.updateUserAccess(existing.id, {
        role: 'superadmin',
        isActive: true,
      });
    }

    const check = await verifyPassword(password, existing.passwordHash);
    if (!check.valid || check.needsRehash) {
      const upgradedHash = await hashPassword(password);
      await this.storage.updateUserPasswordHash(existing.id, upgradedHash, false);
    }
  }

  getActiveGuestProfiles(): UserProfile[] {
    return Array.from(this.guestProfiles.values()).map((g) => ({
      ...g,
      customization: { ...g.customization },
      statistics: { ...g.statistics },
    }));
  }

  kickGuestSession(guestId: string): boolean {
    const existed = this.guestProfiles.delete(guestId);
    for (const [tokenHash, entry] of this.guestRefreshTokens.entries()) {
      if (entry.userId === guestId) {
        this.guestRefreshTokens.delete(tokenHash);
      }
    }
    return existed;
  }

  async register(input: {
    username: string;
    email?: string;
    password: string;
  }): Promise<SessionIssueResult> {
    const passwordHash = await hashPassword(input.password);
    const created = await this.storage.createUser({
      username: input.username.trim(),
      email: input.email?.trim().toLowerCase() || undefined,
      passwordHash,
      role: 'player',
    });
    const user = toPublicUserProfile(created, false);
    const payload: AuthTokenPayload = {
      sub: user.id,
      username: user.username,
      isGuest: false,
      role: user.role,
      tv: created.tokenVersion,
    };
    const token = this.signToken(payload);
    const refreshToken = await this.issueDbRefreshToken(user.id);
    return { token, user, refreshToken };
  }

  async login(input: {
    usernameOrEmail: string;
    password: string;
  }): Promise<SessionIssueResult> {
    const record = await this.storage.findUserAuthRecordByUsernameOrEmail(input.usernameOrEmail);
    const check = await verifyPassword(input.password, record?.passwordHash);

    if (!record || !record.passwordHash || !check.valid) {
      throw new Error('INVALID_CREDENTIALS');
    }

    if (!record.isActive) {
      throw new Error('ACCOUNT_DISABLED');
    }

    // Transparently upgrade legacy bcrypt ($2a$/$2b$) or outdated Argon2 parameters to current Argon2id
    if (check.needsRehash) {
      const upgradedHash = await hashPassword(input.password);
      await this.storage.updateUserPasswordHash(record.id, upgradedHash, false);
    }

    const user = toPublicUserProfile(record, false);
    const token = this.signToken({
      sub: user.id,
      username: user.username,
      isGuest: false,
      role: user.role,
      tv: record.tokenVersion,
    });
    const refreshToken = await this.issueDbRefreshToken(user.id);
    return { token, user, refreshToken };
  }

  async createGuestSession(username: string): Promise<SessionIssueResult> {
    const created = await this.storage.createGuestRecord(username);
    const user: UserProfile = {
      id: created.id,
      username: created.username,
      role: 'player',
      isActive: true,
      isGuest: true,
      customization: { ...created.customization },
      statistics: { ...created.statistics },
      createdAt: created.createdAt.toISOString(),
    };
    this.guestProfiles.set(user.id, user);
    const token = this.signToken({
      sub: user.id,
      username: user.username,
      isGuest: true,
      role: 'player',
      tv: 0,
    });
    const refreshToken = this.issueGuestRefreshToken(user.id);
    return { token, user, refreshToken };
  }

  async updateGuestName(guestId: string, newUsername: string): Promise<SessionIssueResult> {
    const updated = await this.storage.updateGuestUsername(guestId, newUsername);
    if (!updated) {
      throw new Error('GUEST_NOT_FOUND');
    }
    const user: UserProfile = {
      id: updated.id,
      username: updated.username,
      role: 'player',
      isActive: true,
      isGuest: true,
      customization: { ...updated.customization },
      statistics: { ...updated.statistics },
      createdAt: updated.createdAt.toISOString(),
    };
    this.guestProfiles.set(user.id, user);
    const token = this.signToken({
      sub: user.id,
      username: user.username,
      isGuest: true,
      role: 'player',
      tv: 0,
    });
    const refreshToken = this.issueGuestRefreshToken(user.id);
    return { token, user, refreshToken };
  }

  async refreshSession(rawRefreshToken: string): Promise<SessionIssueResult> {
    const tokenHash = hashOpaqueToken(rawRefreshToken);

    const guestEntry = this.guestRefreshTokens.get(tokenHash);
    if (guestEntry) {
      this.guestRefreshTokens.delete(tokenHash);
      if (guestEntry.expiresAt <= Date.now()) {
        throw new Error('REFRESH_TOKEN_EXPIRED');
      }
      const guest = this.guestProfiles.get(guestEntry.userId);
      if (!guest) {
        throw new Error('INVALID_REFRESH_TOKEN');
      }
      const token = this.signToken({
        sub: guest.id,
        username: guest.username,
        isGuest: true,
        role: 'player',
        tv: 0,
      });
      const refreshToken = this.issueGuestRefreshToken(guest.id);
      return { token, user: guest, refreshToken };
    }

    const existing = await this.storage.findRefreshTokenByHash(tokenHash);
    if (!existing) {
      throw new Error('INVALID_REFRESH_TOKEN');
    }

    const now = new Date();
    if (existing.revokedAt) {
      // Refresh token reuse attack detected — revoke entire session family immediately
      await this.storage.revokeRefreshTokenFamily(existing.familyId, now);
      await this.storage.incrementTokenVersion(existing.userId);
      throw new Error('REFRESH_TOKEN_REUSED');
    }

    if (existing.expiresAt.getTime() <= now.getTime()) {
      await this.storage.revokeRefreshTokenByHash(tokenHash, now);
      throw new Error('REFRESH_TOKEN_EXPIRED');
    }

    const nextRawToken = generateSecureToken(48);
    const nextTokenHash = hashOpaqueToken(nextRawToken);
    const consumed = await this.storage.consumeRefreshToken(tokenHash, nextTokenHash, now);
    if (!consumed) {
      await this.storage.revokeRefreshTokenFamily(existing.familyId, now);
      throw new Error('REFRESH_TOKEN_REUSED');
    }

    const record = await this.storage.findUserById(existing.userId);
    if (!record || !record.isActive) {
      await this.storage.revokeRefreshTokenFamily(existing.familyId, now);
      throw new Error(record ? 'ACCOUNT_DISABLED' : 'INVALID_REFRESH_TOKEN');
    }

    await this.storage.saveRefreshToken({
      userId: record.id,
      tokenHash: nextTokenHash,
      familyId: existing.familyId,
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    });

    const user = toPublicUserProfile(record, false);
    const token = this.signToken({
      sub: user.id,
      username: user.username,
      isGuest: false,
      role: user.role,
      tv: record.tokenVersion,
    });
    return { token, user, refreshToken: nextRawToken };
  }

  async logout(rawRefreshToken?: string | null, auth?: AuthTokenPayload | null): Promise<void> {
    if (rawRefreshToken) {
      const tokenHash = hashOpaqueToken(rawRefreshToken);
      this.guestRefreshTokens.delete(tokenHash);
      await this.storage.revokeRefreshTokenByHash(tokenHash, new Date());
    }
    if (auth) {
      if (auth.isGuest) {
        this.guestProfiles.delete(auth.sub);
      } else {
        await this.storage.incrementTokenVersion(auth.sub);
      }
    }
  }

  async requestPasswordReset(usernameOrEmail: string): Promise<void> {
    const record = await this.storage.findUserAuthRecordByUsernameOrEmail(usernameOrEmail);
    if (!record || !record.isActive) {
      return;
    }

    const now = new Date();
    await this.storage.invalidateUserPasswordResetTokens(record.id, now);
    const resetToken = generateSecureToken(32);
    const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

    await this.storage.createPasswordResetToken({
      userId: record.id,
      tokenHash: hashOpaqueToken(resetToken),
      expiresAt,
    });

    if (this.onPasswordResetToken) {
      await this.onPasswordResetToken({
        userId: record.id,
        username: record.username,
        email: record.email,
        resetToken,
        expiresAt,
      });
    }
  }

  async adminIssuePasswordResetToken(
    targetUserId: string,
  ): Promise<{ resetToken: string; expiresAt: Date } | null> {
    const record = await this.storage.findUserById(targetUserId);
    if (!record) return null;

    const now = new Date();
    await this.storage.invalidateUserPasswordResetTokens(record.id, now);
    const resetToken = generateSecureToken(32);
    const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

    await this.storage.createPasswordResetToken({
      userId: record.id,
      tokenHash: hashOpaqueToken(resetToken),
      expiresAt,
    });

    return { resetToken, expiresAt };
  }

  async resetPassword(rawResetToken: string, newPassword: string): Promise<void> {
    const now = new Date();
    const tokenHash = hashOpaqueToken(rawResetToken);
    const consumed = await this.storage.consumePasswordResetToken(tokenHash, now);
    if (!consumed) {
      throw new Error('INVALID_OR_EXPIRED_RESET_TOKEN');
    }

    const newHash = await hashPassword(newPassword);
    const updated = await this.storage.updateUserPasswordHash(consumed.userId, newHash, true);
    if (!updated) {
      throw new Error('INVALID_OR_EXPIRED_RESET_TOKEN');
    }

    await this.storage.revokeAllUserRefreshTokens(consumed.userId, now);
    await this.storage.invalidateUserPasswordResetTokens(consumed.userId, now);
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<SessionIssueResult> {
    const record = await this.storage.findUserAuthRecordById(userId);
    if (!record || !record.passwordHash) {
      throw new Error('INVALID_CREDENTIALS');
    }
    if (!record.isActive) {
      throw new Error('ACCOUNT_DISABLED');
    }

    const check = await verifyPassword(currentPassword, record.passwordHash);
    if (!check.valid) {
      throw new Error('INVALID_CREDENTIALS');
    }

    const now = new Date();
    const newHash = await hashPassword(newPassword);
    const updated = await this.storage.updateUserPasswordHash(userId, newHash, true);
    if (!updated) {
      throw new Error('USER_NOT_FOUND');
    }

    await this.storage.revokeAllUserRefreshTokens(userId, now);
    await this.storage.invalidateUserPasswordResetTokens(userId, now);

    const user = toPublicUserProfile(updated, false);
    const token = this.signToken({
      sub: user.id,
      username: user.username,
      isGuest: false,
      role: user.role,
      tv: updated.tokenVersion,
    });
    const refreshToken = await this.issueDbRefreshToken(user.id);
    return { token, user, refreshToken };
  }

  async getCurrentUser(payload: AuthTokenPayload): Promise<UserProfile | null> {
    if (payload.isGuest) {
      const existing = this.guestProfiles.get(payload.sub);
      if (existing) return existing;
      // Rehydrate ephemeral guest profile if server restarted with valid JWT
      const rehydrated: UserProfile = {
        id: payload.sub,
        username: payload.username,
        role: 'player',
        isActive: true,
        isGuest: true,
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
        createdAt: new Date().toISOString(),
      };
      this.guestProfiles.set(payload.sub, rehydrated);
      return rehydrated;
    }

    const record = await this.storage.findUserById(payload.sub);
    if (!record || !record.isActive) return null;
    return toPublicUserProfile(record, false);
  }

  updateGuestCustomization(
    userId: string,
    customization: Partial<MascotCustomization>,
  ): UserProfile | null {
    const guest = this.guestProfiles.get(userId);
    if (!guest) return null;
    if (customization.barfColor) guest.customization.barfColor = customization.barfColor;
    if (customization.paniColor) guest.customization.paniColor = customization.paniColor;
    void this.storage.updateGuestCustomization(userId, customization).catch(() => {});
    return guest;
  }

  signToken(payload: AuthTokenPayload): string {
    return jwt.sign(payload, env.JWT_SECRET, {
      algorithm: 'HS256',
      expiresIn: ACCESS_TOKEN_TTL_SEC,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
  }

  verifyToken(token: string): AuthTokenPayload {
    const decoded = jwt.verify(token, env.JWT_SECRET, {
      algorithms: ['HS256'],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
    if (
      typeof decoded !== 'object' ||
      decoded === null ||
      typeof decoded.sub !== 'string' ||
      typeof decoded.username !== 'string'
    ) {
      throw new Error('INVALID_TOKEN');
    }
    const roleValue = (decoded as { role?: unknown }).role;
    const role: UserRole =
      roleValue === 'superadmin' || roleValue === 'admin' || roleValue === 'moderator'
        ? roleValue
        : 'player';
    const tvValue = (decoded as { tv?: unknown }).tv;
    return {
      sub: decoded.sub,
      username: decoded.username,
      isGuest: Boolean((decoded as { isGuest?: boolean }).isGuest),
      role,
      tv: typeof tvValue === 'number' ? tvValue : 0,
    };
  }

  async verifyActiveToken(token: string): Promise<AuthTokenPayload> {
    const payload = this.verifyToken(token);
    if (payload.isGuest) {
      return payload;
    }
    const record = await this.storage.findUserById(payload.sub);
    if (!record) {
      throw new Error('INVALID_TOKEN');
    }
    if (!record.isActive) {
      throw new Error('ACCOUNT_DISABLED');
    }
    if (record.tokenVersion !== payload.tv) {
      throw new Error('SESSION_REVOKED');
    }
    return {
      ...payload,
      role: record.role,
      tv: record.tokenVersion,
    };
  }

  private async issueDbRefreshToken(userId: string): Promise<string> {
    const rawToken = generateSecureToken(48);
    await this.storage.saveRefreshToken({
      userId,
      tokenHash: hashOpaqueToken(rawToken),
      familyId: crypto.randomUUID(),
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    });
    return rawToken;
  }

  private issueGuestRefreshToken(userId: string): string {
    const rawToken = generateSecureToken(32);
    this.guestRefreshTokens.set(hashOpaqueToken(rawToken), {
      userId,
      expiresAt: Date.now() + REFRESH_TOKEN_TTL_MS,
    });
    return rawToken;
  }
}
