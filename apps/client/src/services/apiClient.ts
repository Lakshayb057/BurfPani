import type {
  AuthResponse,
  GlobalLeaderboardEntry,
  MapDefinition,
  MascotColorSpec,
  MascotCustomization,
  MatchHistoryItem,
  MatchResultsPayload,
  PublicRoomSummary,
  RoomInfo,
  RoomSettings,
  RoomVisibility,
  UserProfile,
  UserStatistics,
} from '@barf-pani/shared';

const TOKEN_KEY = 'barf_pani_token';
const GUEST_CUSTOMIZATION_KEY = 'barf_pani_guest_customization';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export function getLocalCustomization(): MascotCustomization | null {
  try {
    const raw = localStorage.getItem(GUEST_CUSTOMIZATION_KEY);
    return raw ? (JSON.parse(raw) as MascotCustomization) : null;
  } catch {
    return null;
  }
}

export function setLocalCustomization(customization: MascotCustomization): void {
  localStorage.setItem(GUEST_CUSTOMIZATION_KEY, JSON.stringify(customization));
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`/api${path}`, {
    ...init,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = typeof data?.error === 'string' ? data.error : `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

export const apiClient = {
  register(payload: { username: string; email?: string; password: string }): Promise<AuthResponse> {
    return request<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: { usernameOrEmail: string; password: string }): Promise<AuthResponse> {
    return request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  guest(username: string): Promise<AuthResponse> {
    return request<AuthResponse>('/auth/guest', {
      method: 'POST',
      body: JSON.stringify({ username }),
    });
  },

  logout(): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>('/auth/logout', { method: 'POST' });
  },

  me(): Promise<{ user: UserProfile }> {
    return request<{ user: UserProfile }>('/auth/me');
  },

  updateProfile(patch: { username?: string; avatar?: string }): Promise<{ user: UserProfile }> {
    return request<{ user: UserProfile }>('/users/me', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  updateCustomization(
    customization: Partial<MascotCustomization>,
  ): Promise<{ user: UserProfile }> {
    return request<{ user: UserProfile }>('/users/me/customization', {
      method: 'PATCH',
      body: JSON.stringify(customization),
    });
  },

  getStatistics(): Promise<{ statistics: UserStatistics }> {
    return request<{ statistics: UserStatistics }>('/users/me/statistics');
  },

  getMatchHistory(): Promise<{ matches: MatchHistoryItem[] }> {
    return request<{ matches: MatchHistoryItem[] }>('/users/me/matches');
  },

  getPublicRooms(): Promise<{ rooms: PublicRoomSummary[] }> {
    return request<{ rooms: PublicRoomSummary[] }>('/rooms');
  },

  createRoom(
    visibility: RoomVisibility,
    settings?: Partial<RoomSettings>,
  ): Promise<{ room: RoomInfo }> {
    return request<{ room: RoomInfo }>('/rooms', {
      method: 'POST',
      body: JSON.stringify({ visibility, settings }),
    });
  },

  getRoom(code: string): Promise<{ room: RoomInfo }> {
    return request<{ room: RoomInfo }>(`/rooms/${encodeURIComponent(code)}`);
  },

  getMatchResults(matchId: string): Promise<{ results: MatchResultsPayload }> {
    return request<{ results: MatchResultsPayload }>(`/matches/${encodeURIComponent(matchId)}/results`);
  },

  getLeaderboard(): Promise<{ leaderboard: GlobalLeaderboardEntry[] }> {
    return request<{ leaderboard: GlobalLeaderboardEntry[] }>('/leaderboard');
  },

  getMaps(): Promise<{ maps: MapDefinition[]; colors: MascotColorSpec[] }> {
    return request<{ maps: MapDefinition[]; colors: MascotColorSpec[] }>('/maps');
  },
};
