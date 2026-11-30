import type { RoomInfo, UserProfile } from '@barf-pani/shared';
import type { RoomManager } from '../rooms/RoomManager.js';

export class MatchmakingManager {
  constructor(private readonly roomManager: RoomManager) {}

  findOrCreatePublicRoom(user: UserProfile): RoomInfo {
    const openRooms = this.roomManager
      .getPublicRooms()
      .filter((summary) => summary.playerCount < summary.maxPlayers);

    if (openRooms.length > 0) {
      // Pick any random open/active public room so guests drop right into live rooms anytime
      const shuffled = [...openRooms].sort(() => Math.random() - 0.5);
      for (const summary of shuffled) {
        try {
          return this.roomManager.joinRoom(summary.roomCode, user);
        } catch {
          // Try next open public room if full or closed
        }
      }
    }

    return this.roomManager.createRoom(user, 'public', { minPlayers: 2, mapId: 'random' });
  }
}
