import type {
  AdminOverviewResponse,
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
  Team,
  UserProfile,
  UserRole,
  UserStatistics,
} from '@barf-pani/shared';

const LEGACY_TOKEN_KEY = 'barf_pani_token';
const GUEST_CUSTOMIZATION_KEY = 'barf_pani_guest_customization';
const CSRF_COOKIE_NAME = 'barf_pani_csrf';

// Access JWT stays strictly in volatile JS memory (preserved across Vite HMR reloads, never in localStorage/sessionStorage)
const globalStore = globalThis as unknown as { __barfPaniAccessToken?: string | null };
let inflightRefreshPromise: Promise<AuthResponse | null> | null = null;

export function getStoredToken(): string | null {
  return globalStore.__barfPaniAccessToken ?? null;
}

export function setStoredToken(token: string | null): void {
  globalStore.__barfPaniAccessToken = token;
  try {
    localStorage.removeItem(LEGACY_TOKEN_KEY);
  } catch {
    // ignore storage restriction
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

function readCsrfCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const prefix = `${CSRF_COOKIE_NAME}=`;
  for (const part of document.cookie.split(';')) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return null;
}

async function fetchWithStartupRetry(
  input: RequestInfo | URL,
  init: RequestInit,
  retries = 2,
): Promise<Response> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(input, init);
      if (res.status >= 500 && attempt < retries) {
        await new Promise((r) => setTimeout(r, 700));
        continue;
      }
      return res;
    } catch (err) {
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 700));
        continue;
      }
      throw err;
    }
  }
  return fetch(input, init);
}

async function ensureCsrfToken(): Promise<string | null> {
  const existing = readCsrfCookie();
  if (existing) return existing;
  const res = await fetchWithStartupRetry('/api/auth/csrf', { credentials: 'include' });
  if (!res.ok) return null;
  const data = (await res.json().catch(() => ({}))) as { csrfToken?: string };
  return data.csrfToken ?? readCsrfCookie();
}

async function tryRefreshSession(): Promise<AuthResponse | null> {
  if (inflightRefreshPromise) return inflightRefreshPromise;
  inflightRefreshPromise = (async () => {
    try {
      const csrf = await ensureCsrfToken();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (csrf) headers['X-CSRF-Token'] = csrf;
      const res = await fetchWithStartupRetry('/api/auth/refresh', {
        method: 'POST',
        credentials: 'include',
        headers,
      });
      if (!res.ok) {
        setStoredToken(null);
        return null;
      }
      const data = (await res.json()) as AuthResponse;
      setStoredToken(data.token);
      return data;
    } catch {
      return null;
    } finally {
      inflightRefreshPromise = null;
    }
  })();
  return inflightRefreshPromise;
}

async function request<T>(path: string, init: RequestInit = {}, allowRetry = true): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> | undefined),
  };

  const token = getStoredToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  if (method !== 'GET' && method !== 'HEAD') {
    const csrf = await ensureCsrfToken();
    if (csrf) {
      headers['X-CSRF-Token'] = csrf;
    }
  }

  const res = await fetch(`/api${path}`, {
    ...init,
    credentials: 'include',
    headers,
  });

  if (
    res.status === 401 &&
    allowRetry &&
    !path.startsWith('/auth/refresh') &&
    !path.startsWith('/auth/login') &&
    !path.startsWith('/auth/register')
  ) {
    const refreshed = await apiClient.restoreSession();
    if (refreshed?.token) {
      return request<T>(path, init, false);
    }
  }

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

  updateGuestName(username: string): Promise<AuthResponse> {
    return request<AuthResponse>('/auth/guest/name', {
      method: 'PATCH',
      body: JSON.stringify({ username }),
    });
  },

  logout(): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>('/auth/logout', { method: 'POST' }, false);
  },

  refreshSession(): Promise<AuthResponse | null> {
    return tryRefreshSession();
  },

  async restoreSession(): Promise<AuthResponse | null> {
    try {
      const res = await fetchWithStartupRetry('/api/auth/session', {
        credentials: 'include',
      });
      if (!res.ok) return null;
      const data = (await res.json().catch(() => ({}))) as { hasSession?: boolean };
      if (!data.hasSession) {
        setStoredToken(null);
        return null;
      }
      return tryRefreshSession();
    } catch {
      return null;
    }
  },

  forgotPassword(usernameOrEmail: string): Promise<{ ok: boolean; message: string }> {
    return request<{ ok: boolean; message: string }>(
      '/auth/forgot-password',
      {
        method: 'POST',
        body: JSON.stringify({ usernameOrEmail }),
      },
      false,
    );
  },

  resetPassword(token: string, newPassword: string): Promise<{ ok: boolean; message: string }> {
    return request<{ ok: boolean; message: string }>(
      '/auth/reset-password',
      {
        method: 'POST',
        body: JSON.stringify({ token, newPassword }),
      },
      false,
    );
  },

  changePassword(currentPassword: string, newPassword: string): Promise<AuthResponse> {
    return request<AuthResponse>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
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

  getVoiceIceServers(): Promise<{ iceServers: RTCIceServer[] }> {
    return request<{ iceServers: RTCIceServer[] }>('/voice/ice-servers');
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

  // Superadmin / Admin Command Center APIs
  getAdminOverview(): Promise<AdminOverviewResponse> {
    return request<AdminOverviewResponse>('/admin/overview');
  },

  adminForceStartRoom(code: string): Promise<{ ok: boolean; matchId: string; roomCode: string }> {
    return request<{ ok: boolean; matchId: string; roomCode: string }>(
      `/admin/rooms/${encodeURIComponent(code)}/force-start`,
      { method: 'POST' },
    );
  },

  adminTriggerSpeedBoost(code: string, team: Team): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>(`/admin/rooms/${encodeURIComponent(code)}/speed-boost`, {
      method: 'POST',
      body: JSON.stringify({ team }),
    });
  },

  adminForceEndMatch(code: string, winningTeam: Team): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>(`/admin/rooms/${encodeURIComponent(code)}/force-end`, {
      method: 'POST',
      body: JSON.stringify({ winningTeam }),
    });
  },

  adminCloseRoom(code: string): Promise<{ ok: boolean; removedPlayers: number }> {
    return request<{ ok: boolean; removedPlayers: number }>(
      `/admin/rooms/${encodeURIComponent(code)}/close`,
      { method: 'POST' },
    );
  },

  adminKickPlayer(userId: string): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>(`/admin/players/${encodeURIComponent(userId)}/kick`, {
      method: 'POST',
    });
  },

  adminUpdateUserAccess(
    userId: string,
    patch: { role?: Exclude<UserRole, 'superadmin'>; isActive?: boolean },
  ): Promise<{ user: { id: string; username: string; role: UserRole; isActive: boolean } | null }> {
    return request(`/admin/users/${encodeURIComponent(userId)}/access`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  adminIssueResetToken(
    userId: string,
  ): Promise<{ resetToken: string; expiresAt: string }> {
    return request<{ resetToken: string; expiresAt: string }>(
      `/admin/users/${encodeURIComponent(userId)}/reset-token`,
      { method: 'POST' },
    );
  },

  adminDeleteUser(userId: string): Promise<{ ok: boolean; deletedCount: number }> {
    return request<{ ok: boolean; deletedCount: number }>(
      `/admin/users/${encodeURIComponent(userId)}`,
      { method: 'DELETE' },
    );
  },

  adminBulkDeleteUsers(ids: string[]): Promise<{ ok: boolean; deletedCount: number }> {
    return request<{ ok: boolean; deletedCount: number }>('/admin/users/bulk-delete', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    });
  },

  adminDeleteGuest(guestId: string): Promise<{ ok: boolean; deletedCount: number }> {
    return request<{ ok: boolean; deletedCount: number }>(
      `/admin/guests/${encodeURIComponent(guestId)}`,
      { method: 'DELETE' },
    );
  },

  adminBulkDeleteGuests(ids: string[]): Promise<{ ok: boolean; deletedCount: number }> {
    return request<{ ok: boolean; deletedCount: number }>('/admin/guests/bulk-delete', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    });
  },

  adminDeleteMatch(matchId: string): Promise<{ ok: boolean; deletedCount: number }> {
    return request<{ ok: boolean; deletedCount: number }>(
      `/admin/matches/${encodeURIComponent(matchId)}`,
      { method: 'DELETE' },
    );
  },

  adminBulkDeleteMatches(ids: string[]): Promise<{ ok: boolean; deletedCount: number }> {
    return request<{ ok: boolean; deletedCount: number }>('/admin/matches/bulk-delete', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    });
  },
};
