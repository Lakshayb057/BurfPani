import type { RoomInfo, UserProfile } from '@barf-pani/shared';
import type { RoomManager } from '../rooms/RoomManager.js';

export class MatchmakingManager {
  constructor(private readonly roomManager: RoomManager) {}

  findOrCreatePublicRoom(user: UserProfile): RoomInfo {
    const publicRooms = this.roomManager.getPublicRooms();
    // Prioritize rooms with open slots that already have the most players waiting
    for (const summary of publicRooms) {
      if (summary.playerCount < summary.maxPlayers) {
        try {
          return this.roomManager.joinRoom(summary.roomCode, user);
        } catch {
          // Try next room if race condition filled or started it
        }
      }
    }
    return this.roomManager.createRoom(user, 'public');
  }
}
