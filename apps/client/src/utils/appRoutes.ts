import type {
  GameStateSnapshot,
  MatchResultsPayload,
  RoomInfo,
  UserProfile,
} from '@barf-pani/shared';
import type { ScreenId } from '../context/GameContext';

export interface ParsedAppRoute {
  screen: ScreenId;
  roomCode?: string;
}

const ROOM_CODE_REGEX = /^[A-Z0-9]{6}$/i;

export function buildIdentityParams(user: UserProfile | null): URLSearchParams {
  const params = new URLSearchParams();
  if (!user) return params;
  if (user.isGuest) {
    params.set('guestId', user.id);
    params.set('guestName', user.username);
  } else {
    params.set('username', user.username);
    params.set('userId', user.id);
  }
  return params;
}

export function buildScreenUrl(
  screen: ScreenId,
  ctx: {
    user: UserProfile | null;
    room: RoomInfo | null;
    snapshot: GameStateSnapshot | null;
    results: MatchResultsPayload | null;
  },
): string | null {
  if (screen === 'loading') return null;

  const { user, room, snapshot, results } = ctx;
  const identity = buildIdentityParams(user);
  const query = (extra?: Record<string, string | undefined>) => {
    const p = new URLSearchParams(identity);
    if (extra) {
      for (const [k, v] of Object.entries(extra)) {
        if (v) p.set(k, v);
      }
    }
    const qs = p.toString();
    return qs ? `?${qs}` : '';
  };

  switch (screen) {
    case 'welcome':
      return '/';
    case 'guest':
      return '/guest';
    case 'auth':
      return '/auth';
    case 'menu':
      return `/menu${query()}`;
    case 'customize':
      return `/customize${query()}`;
    case 'profile':
      return user && !user.isGuest
        ? `/profile/${encodeURIComponent(user.username)}${query()}`
        : `/profile${query()}`;
    case 'create-room':
      return `/create-room${query()}`;
    case 'join-room':
      return `/join-room${query()}`;
    case 'matchmaking':
      return `/matchmaking${query()}`;
    case 'lobby':
      if (room) {
        return `/lobby/${encodeURIComponent(room.roomCode)}${query({ roomId: room.id })}`;
      }
      return `/menu${query()}`;
    case 'arena':
      if (snapshot) {
        return `/game/${encodeURIComponent(snapshot.roomCode)}/${encodeURIComponent(snapshot.matchId)}${query({
          roomId: room?.id,
        })}`;
      }
      return `/menu${query()}`;
    case 'results':
      if (results) {
        return `/results/${encodeURIComponent(results.roomCode)}/${encodeURIComponent(results.matchId)}${query({
          roomId: room?.id,
        })}`;
      }
      return `/menu${query()}`;
    case 'history':
      return `/history${query()}`;
    case 'leaderboard':
      return `/leaderboard${query()}`;
    case 'admin':
      return `/admin${query()}`;
  }
}

export function parseRouteFromLocation(pathname: string): ParsedAppRoute {
  const parts = pathname
    .replace(/\/+$/, '')
    .split('/')
    .filter(Boolean);

  if (parts.length === 0) return { screen: 'welcome' };

  const head = parts[0].toLowerCase();
  const second = parts[1];

  if (head === 'guest') return { screen: 'guest' };
  if (head === 'auth' || head === 'login' || head === 'register') return { screen: 'auth' };
  if (head === 'menu') return { screen: 'menu' };
  if (head === 'customize') return { screen: 'customize' };
  if (head === 'profile') return { screen: 'profile' };
  if (head === 'create-room') return { screen: 'create-room' };
  if (head === 'matchmaking') return { screen: 'matchmaking' };
  if (head === 'history') return { screen: 'history' };
  if (head === 'leaderboard') return { screen: 'leaderboard' };
  if (head === 'admin' || head === 'command-center') return { screen: 'admin' };

  if (head === 'join-room' || head === 'join' || head === 'room' || head === 'lobby') {
    if (second && ROOM_CODE_REGEX.test(second)) {
      return { screen: 'join-room', roomCode: second.toUpperCase() };
    }
    return { screen: 'join-room' };
  }

  if (head === 'game' || head === 'results') {
    return { screen: 'menu' };
  }

  return { screen: 'welcome' };
}

