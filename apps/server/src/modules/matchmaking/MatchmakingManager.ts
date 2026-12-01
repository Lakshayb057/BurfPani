import type { MapId, RoomInfo, UserProfile } from '@barf-pani/shared';
import type { RoomManager } from '../rooms/RoomManager.js';

export class MatchmakingManager {
  constructor(private readonly roomManager: RoomManager) {}

  findOrCreatePublicRoom(
    user: UserProfile,
    preferredMapId: MapId | 'random' = 'random',
  ): RoomInfo {
    const candidates = this.roomManager
      .getAllInternalRooms()
      .filter((room) => {
        if (room.visibility !== 'public') return false;
        if (room.status === 'closed' || room.status === 'finished') return false;
        if (room.players.size >= room.settings.maxPlayers) return false;
        if (preferredMapId !== 'random' && room.settings.mapId !== preferredMapId) {
          return false;
        }
        return true;
      })
      // Lowest/earliest created ground first so any ground that drops below 16 players is backfilled first
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

    for (const ground of candidates) {
      try {
        return this.roomManager.joinRoom(ground.roomCode, user);
      } catch {
        // Try next available ground if full or closed concurrently
      }
    }

    return this.roomManager.createRoom(user, 'public', {
      minPlayers: 4,
      maxPlayers: 16,
      matchDurationSec: 300,
      mapId: preferredMapId,
    });
  }
}
