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
        const humanCount = Array.from(room.players.values()).filter((p) => !p.isBot).length;
        if (humanCount >= room.settings.maxPlayers) return false;
        if (preferredMapId !== 'random' && room.settings.mapId !== preferredMapId) {
          return false;
        }
        return true;
      })
      // Lowest/earliest created ground first so any ground that drops below 12 humans is backfilled first
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

    for (const ground of candidates) {
      try {
        if (ground.players.size >= ground.settings.maxPlayers) {
          this.roomManager.removeOneBot(ground.roomCode);
        }
        return this.roomManager.joinRoom(ground.roomCode, user);
      } catch {
        // Try next available ground if full or closed concurrently
      }
    }

    return this.roomManager.createRoom(user, 'public', {
      minPlayers: 4,
      maxPlayers: 12,
      matchDurationSec: 300,
      mapId: preferredMapId,
    });
  }
}
