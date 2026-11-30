import type {
  GlobalLeaderboardEntry,
  MascotCustomization,
  MatchHistoryItem,
  UserProfile,
  UserStatistics,
} from '@barf-pani/shared';
import {
  toPublicUserProfile,
  type IStorageRepository,
} from '../../repositories/StorageRepository.js';
import type { AuthService, AuthTokenPayload } from '../auth/AuthService.js';

export class UserService {
  constructor(
    private readonly storage: IStorageRepository,
    private readonly authService: AuthService,
  ) {}

  async getProfile(auth: AuthTokenPayload): Promise<UserProfile | null> {
    return this.authService.getCurrentUser(auth);
  }

  async updateProfile(
    auth: AuthTokenPayload,
    patch: { username?: string; avatar?: string },
  ): Promise<UserProfile | null> {
    if (auth.isGuest) {
      const guest = await this.authService.getCurrentUser(auth);
      if (!guest) return null;
      if (patch.username) guest.username = patch.username;
      if (patch.avatar !== undefined) guest.avatar = patch.avatar;
      return guest;
    }
    const updated = await this.storage.updateUserProfile(auth.sub, patch);
    return updated ? toPublicUserProfile(updated, false) : null;
  }

  async updateCustomization(
    auth: AuthTokenPayload,
    customization: Partial<MascotCustomization>,
  ): Promise<UserProfile | null> {
    if (auth.isGuest) {
      return this.authService.updateGuestCustomization(auth.sub, customization);
    }
    const updated = await this.storage.updateUserCustomization(auth.sub, customization);
    return updated ? toPublicUserProfile(updated, false) : null;
  }

  async getStatistics(auth: AuthTokenPayload): Promise<UserStatistics | null> {
    const profile = await this.getProfile(auth);
    return profile ? profile.statistics : null;
  }

  async getMatchHistory(userId: string, limit = 20): Promise<MatchHistoryItem[]> {
    return this.storage.getUserMatchHistory(userId, limit);
  }

  async getGlobalLeaderboard(limit = 50): Promise<GlobalLeaderboardEntry[]> {
    return this.storage.getGlobalLeaderboard(limit);
  }
}
