import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import {
  DEFAULT_CUSTOMIZATION,
  type AuthResponse,
  type MascotCustomization,
  type UserProfile,
} from '@barf-pani/shared';
import { env } from '../../config/env.js';
import {
  toPublicUserProfile,
  type IStorageRepository,
} from '../../repositories/StorageRepository.js';

export interface AuthTokenPayload {
  sub: string;
  username: string;
  isGuest: boolean;
}

export class AuthService {
  private guestProfiles = new Map<string, UserProfile>();

  constructor(private readonly storage: IStorageRepository) {}

  async register(input: {
    username: string;
    email?: string;
    password: string;
  }): Promise<AuthResponse> {
    const passwordHash = await bcrypt.hash(input.password, 10);
    const created = await this.storage.createUser({
      username: input.username.trim(),
      email: input.email?.trim() || undefined,
      passwordHash,
    });
    const user = toPublicUserProfile(created, false);
    const token = this.signToken({
      sub: user.id,
      username: user.username,
      isGuest: false,
    });
    return { token, user };
  }

  async login(input: {
    usernameOrEmail: string;
    password: string;
  }): Promise<AuthResponse> {
    const record = await this.storage.findUserByUsernameOrEmail(input.usernameOrEmail);
    if (!record || !record.passwordHash) {
      throw new Error('INVALID_CREDENTIALS');
    }
    const valid = await bcrypt.compare(input.password, record.passwordHash);
    if (!valid) {
      throw new Error('INVALID_CREDENTIALS');
    }
    const user = toPublicUserProfile(record, false);
    const token = this.signToken({
      sub: user.id,
      username: user.username,
      isGuest: false,
    });
    return { token, user };
  }

  createGuestSession(username: string): AuthResponse {
    const id = `guest_${crypto.randomUUID()}`;
    const user: UserProfile = {
      id,
      username: username.trim(),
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
    this.guestProfiles.set(id, user);
    const token = this.signToken({
      sub: id,
      username: user.username,
      isGuest: true,
    });
    return { token, user };
  }

  async getCurrentUser(payload: AuthTokenPayload): Promise<UserProfile | null> {
    if (payload.isGuest) {
      const existing = this.guestProfiles.get(payload.sub);
      if (existing) return existing;
      // Rehydrate ephemeral guest profile if server restarted with valid JWT
      const rehydrated: UserProfile = {
        id: payload.sub,
        username: payload.username,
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
    return record ? toPublicUserProfile(record, false) : null;
  }

  updateGuestCustomization(
    userId: string,
    customization: Partial<MascotCustomization>,
  ): UserProfile | null {
    const guest = this.guestProfiles.get(userId);
    if (!guest) return null;
    if (customization.barfColor) guest.customization.barfColor = customization.barfColor;
    if (customization.paniColor) guest.customization.paniColor = customization.paniColor;
    return guest;
  }

  signToken(payload: AuthTokenPayload): string {
    return jwt.sign(payload, env.JWT_SECRET, { expiresIn: '7d' });
  }

  verifyToken(token: string): AuthTokenPayload {
    const decoded = jwt.verify(token, env.JWT_SECRET);
    if (
      typeof decoded !== 'object' ||
      decoded === null ||
      typeof decoded.sub !== 'string' ||
      typeof decoded.username !== 'string'
    ) {
      throw new Error('INVALID_TOKEN');
    }
    return {
      sub: decoded.sub,
      username: decoded.username,
      isGuest: Boolean((decoded as { isGuest?: boolean }).isGuest),
    };
  }
}
