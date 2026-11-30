import { describe, expect, it } from 'vitest';
import { DEFAULT_CUSTOMIZATION, type UserProfile } from '@barf-pani/shared';
import { buildScreenUrl, parseRouteFromLocation } from './appRoutes';

function makeUser(isGuest: boolean): UserProfile {
  return {
    id: isGuest ? 'guest_12345' : 'user_999',
    username: isGuest ? 'Runner42' : 'HeroPlayer1',
    role: 'player',
    isActive: true,
    isGuest,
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
    createdAt: '2026-12-01T00:00:00.000Z',
  };
}

describe('appRoutes URL alignment', () => {
  it('maps welcome, guest, and auth pages to clean dedicated URLs', () => {
    expect(buildScreenUrl('welcome', { user: null, room: null, snapshot: null, results: null })).toBe('/');
    expect(buildScreenUrl('guest', { user: null, room: null, snapshot: null, results: null })).toBe('/guest');
    expect(buildScreenUrl('auth', { user: null, room: null, snapshot: null, results: null })).toBe('/auth');

    expect(parseRouteFromLocation('/guest')).toEqual({ screen: 'guest' });
    expect(parseRouteFromLocation('/auth')).toEqual({ screen: 'auth' });
    expect(parseRouteFromLocation('/admin')).toEqual({ screen: 'admin' });
    expect(parseRouteFromLocation('/room/ab12cd')).toEqual({
      screen: 'join-room',
      roomCode: 'AB12CD',
    });
  });

  it('separates room code, room id, match id, guest id/name, and username in game URLs', () => {
    const guest = makeUser(true);
    const registered = makeUser(false);

    const guestGameUrl = buildScreenUrl('arena', {
      user: guest,
      room: {
        id: 'room-uuid-1',
        roomCode: 'PUB777',
        hostId: guest.id,
        visibility: 'public',
        status: 'playing',
        autoStartAt: null,
        settings: {
          matchDurationSec: 180,
          lobbyCountdownSec: 5,
          postMatchDurationSec: 15,
          maxPlayers: 16,
          minPlayers: 2,
          chaserRatio: 0.3,
          mapId: 'random',
        },
        players: [],
        createdAt: '2026-12-01T00:00:00.000Z',
      },
      snapshot: {
        matchId: 'match-uuid-9',
        roomCode: 'PUB777',
        mapId: 'city_street',
        tick: 1,
        serverTime: 1000,
        remainingSec: 180,
        status: 'playing',
        players: [],
        counts: { barfActive: 1, paniActive: 1, paniFrozen: 0, paniDisconnected: 0 },
      },
      results: null,
    });

    expect(guestGameUrl).toBe(
      '/game/PUB777/match-uuid-9?guestId=guest_12345&guestName=Runner42&roomId=room-uuid-1',
    );

    const regLobbyUrl = buildScreenUrl('lobby', {
      user: registered,
      room: {
        id: 'room-uuid-2',
        roomCode: 'PRV888',
        hostId: registered.id,
        visibility: 'private',
        status: 'waiting',
        autoStartAt: null,
        settings: {
          matchDurationSec: 180,
          lobbyCountdownSec: 5,
          postMatchDurationSec: 15,
          maxPlayers: 16,
          minPlayers: 4,
          chaserRatio: 0.3,
          mapId: 'random',
        },
        players: [],
        createdAt: '2026-12-01T00:00:00.000Z',
      },
      snapshot: null,
      results: null,
    });

    expect(regLobbyUrl).toBe(
      '/lobby/PRV888?username=HeroPlayer1&userId=user_999&roomId=room-uuid-2',
    );
  });
});
