import { Router, type Request, type Response } from 'express';
import {
  adminBulkDeleteSchema,
  adminForceEndSchema,
  adminSpeedBoostSchema,
  adminUpdateUserAccessSchema,
  changePasswordSchema,
  customizationSchema,
  forgotPasswordSchema,
  guestAuthSchema,
  loginSchema,
  MAP_LIST,
  MASCOT_COLORS,
  registerSchema,
  resetPasswordSchema,
  roomCreateSchema,
  updateProfileSchema,
  type AdminOverviewResponse,
} from '@barf-pani/shared';
import { env } from '../config/env.js';
import {
  REFRESH_TOKEN_TTL_MS,
  type AuthService,
} from '../modules/auth/AuthService.js';
import { generateSecureToken } from '../modules/auth/PasswordHasher.js';
import type { MatchManager } from '../modules/game/MatchManager.js';
import type { MatchmakingManager } from '../modules/matchmaking/MatchmakingManager.js';
import { RoomError, type RoomManager } from '../modules/rooms/RoomManager.js';
import type { UserService } from '../modules/users/UserService.js';
import type { IStorageRepository } from '../repositories/StorageRepository.js';
import type { TypedIO } from '../sockets/registerSocketHandlers.js';
import {
  createAuthMiddleware,
  CSRF_COOKIE_NAME,
  extractTokenFromRequest,
  REFRESH_COOKIE_NAME,
  requireCsrf,
  requireRegistered,
  requireRole,
  type AuthenticatedRequest,
} from '../middleware/authMiddleware.js';
import { createRateLimiters } from '../middleware/securityMiddleware.js';

export interface ApiRouterDeps {
  authService: AuthService;
  userService: UserService;
  roomManager: RoomManager;
  matchmakingManager: MatchmakingManager;
  matchManager?: MatchManager;
  io?: TypedIO;
  storage: IStorageRepository;
  enableRateLimit?: boolean;
}

function isCookieSecure(req: Request): boolean {
  if (env.COOKIE_SECURE === 'true') return true;
  if (env.COOKIE_SECURE === 'false') return false;
  return Boolean(req.secure || req.headers['x-forwarded-proto'] === 'https');
}

function setSessionCookies(req: Request, res: Response, refreshToken: string): string {
  const secure = isCookieSecure(req);
  const csrfToken = generateSecureToken(24);
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/api/auth',
    maxAge: REFRESH_TOKEN_TTL_MS,
  });
  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: REFRESH_TOKEN_TTL_MS,
  });
  return csrfToken;
}

function clearSessionCookies(req: Request, res: Response): void {
  const secure = isCookieSecure(req);
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/api/auth',
  });
  res.clearCookie('barf_pani_token');
}

export function createApiRouter(deps: ApiRouterDeps): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(deps.authService);
  const { loginLimiter, registerLimiter, recoveryLimiter, apiLimiter } = createRateLimiters(
    deps.enableRateLimit !== false,
  );

  // Health check (exempt from rate limiting so UptimeRobot / Render probes never fail)
  router.get('/health', (_req, res) => {
    res.json({ ok: true, service: 'barf-pani-server', timestamp: new Date().toISOString() });
  });
  router.head('/health', (_req, res) => {
    res.status(200).end();
  });

  router.use(apiLimiter);

  // CSRF bootstrap & Voice ICE configuration
  router.get('/voice/ice-servers', requireAuth, (_req, res: Response) => {
    const iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }> = [
      { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
    ];
    if (env.TURN_URLS) {
      const urls = env.TURN_URLS.split(',')
        .map((u) => u.trim())
        .filter(Boolean);
      if (urls.length > 0) {
        iceServers.push({
          urls,
          ...(env.TURN_USERNAME ? { username: env.TURN_USERNAME } : {}),
          ...(env.TURN_CREDENTIAL ? { credential: env.TURN_CREDENTIAL } : {}),
        });
      }
    }
    res.json({ iceServers });
  });

  router.get('/auth/csrf', (req, res: Response) => {
    const existing = (req.cookies as Record<string, string> | undefined)?.[CSRF_COOKIE_NAME];
    const csrfToken = existing || generateSecureToken(24);
    if (!existing) {
      res.cookie(CSRF_COOKIE_NAME, csrfToken, {
        httpOnly: false,
        secure: isCookieSecure(req),
        sameSite: 'lax',
        path: '/',
        maxAge: REFRESH_TOKEN_TTL_MS,
      });
    }
    res.json({ csrfToken });
  });

  router.get('/auth/session', (req, res: Response) => {
    const refreshCookie = (req.cookies as Record<string, string> | undefined)?.[REFRESH_COOKIE_NAME];
    res.json({ hasSession: Boolean(refreshCookie) });
  });

  // 13.1 Authentication APIs
  router.post('/auth/register', registerLimiter, async (req, res: Response) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid registration data',
        code: 'VALIDATION_ERROR',
        details: parsed.error.issues,
      });
      return;
    }

    try {
      const session = await deps.authService.register(parsed.data);
      setSessionCookies(req, res, session.refreshToken);
      res.status(201).json({ token: session.token, user: session.user });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'USERNAME_EXISTS') {
        res.status(409).json({ error: 'Username is already taken', code: 'USERNAME_EXISTS' });
        return;
      }
      if (msg === 'EMAIL_EXISTS') {
        res.status(409).json({ error: 'Email is already registered', code: 'EMAIL_EXISTS' });
        return;
      }
      res.status(500).json({ error: 'Registration failed', code: 'INTERNAL_ERROR' });
    }
  });

  router.post('/auth/login', loginLimiter, async (req, res: Response) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid login credentials',
        code: 'VALIDATION_ERROR',
      });
      return;
    }

    try {
      const session = await deps.authService.login(parsed.data);
      setSessionCookies(req, res, session.refreshToken);
      res.json({ token: session.token, user: session.user });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'ACCOUNT_DISABLED') {
        res.status(403).json({
          error: 'This account has been deactivated',
          code: 'ACCOUNT_DISABLED',
        });
        return;
      }
      res.status(401).json({ error: 'Invalid credentials', code: 'INVALID_CREDENTIALS' });
    }
  });

  router.post('/auth/guest', registerLimiter, async (req, res: Response) => {
    const parsed = guestAuthSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid guest display name',
        code: 'VALIDATION_ERROR',
      });
      return;
    }
    try {
      const session = await deps.authService.createGuestSession(parsed.data.username);
      setSessionCookies(req, res, session.refreshToken);
      res.status(201).json({ token: session.token, user: session.user });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'USERNAME_EXISTS') {
        res.status(409).json({
          error: 'This name is already taken. Please choose a unique name.',
          code: 'USERNAME_EXISTS',
        });
        return;
      }
      res.status(500).json({ error: 'Could not create guest session', code: 'INTERNAL_ERROR' });
    }
  });

  router.patch(
    '/auth/guest/name',
    requireAuth,
    requireCsrf,
    async (req: AuthenticatedRequest, res: Response) => {
      if (!req.auth?.isGuest) {
        res.status(403).json({
          error: 'Only guest sessions can use guest name updates',
          code: 'FORBIDDEN',
        });
        return;
      }
      const parsed = guestAuthSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Invalid guest display name',
          code: 'VALIDATION_ERROR',
        });
        return;
      }
      try {
        const session = await deps.authService.updateGuestName(req.auth.sub, parsed.data.username);
        setSessionCookies(req, res, session.refreshToken);
        const updatedRoom = deps.roomManager.updatePlayerUsername(
          req.auth.sub,
          session.user.username,
        );
        if (updatedRoom && deps.io) {
          deps.io.to(updatedRoom.roomCode).emit('room:update', updatedRoom);
        }
        res.json({ token: session.token, user: session.user });
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg === 'USERNAME_EXISTS') {
          res.status(409).json({
            error: 'This name is already taken. Please choose a unique name.',
            code: 'USERNAME_EXISTS',
          });
          return;
        }
        res.status(404).json({ error: 'Guest session not found', code: 'NOT_FOUND' });
      }
    },
  );

  router.post('/auth/refresh', requireCsrf, async (req, res: Response) => {
    const refreshCookie = (req.cookies as Record<string, string> | undefined)?.[REFRESH_COOKIE_NAME];
    if (!refreshCookie) {
      res.status(401).json({ error: 'No active session cookie', code: 'NO_REFRESH_TOKEN' });
      return;
    }

    try {
      const session = await deps.authService.refreshSession(refreshCookie);
      setSessionCookies(req, res, session.refreshToken);
      res.json({ token: session.token, user: session.user });
    } catch (err) {
      clearSessionCookies(req, res);
      const code = err instanceof Error ? err.message : 'INVALID_REFRESH_TOKEN';
      if (code === 'ACCOUNT_DISABLED') {
        res.status(403).json({ error: 'This account has been deactivated', code });
        return;
      }
      res.status(401).json({ error: 'Session expired or revoked', code });
    }
  });

  router.post('/auth/logout', requireCsrf, async (req, res: Response) => {
    const refreshCookie = (req.cookies as Record<string, string> | undefined)?.[REFRESH_COOKIE_NAME];
    const bearer = extractTokenFromRequest(req);
    let auth = null;
    if (bearer) {
      try {
        auth = await deps.authService.verifyActiveToken(bearer);
      } catch {
        auth = null;
      }
    }
    await deps.authService.logout(refreshCookie, auth);
    clearSessionCookies(req, res);
    res.json({ ok: true });
  });

  router.post('/auth/forgot-password', recoveryLimiter, async (req, res: Response) => {
    const parsed = forgotPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid request',
        code: 'VALIDATION_ERROR',
      });
      return;
    }
    await deps.authService.requestPasswordReset(parsed.data.usernameOrEmail);
    res.json({
      ok: true,
      message:
        'If an active matching account exists, a single-use password reset token has been generated.',
    });
  });

  router.post('/auth/reset-password', recoveryLimiter, async (req, res: Response) => {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid reset payload',
        code: 'VALIDATION_ERROR',
      });
      return;
    }

    try {
      await deps.authService.resetPassword(parsed.data.token, parsed.data.newPassword);
      clearSessionCookies(req, res);
      res.json({
        ok: true,
        message: 'Password updated securely. All previous sessions have been logged out.',
      });
    } catch {
      res.status(400).json({
        error: 'Reset token is invalid, expired, or has already been used.',
        code: 'INVALID_RESET_TOKEN',
      });
    }
  });

  router.post(
    '/auth/change-password',
    requireAuth,
    requireRegistered,
    requireCsrf,
    async (req: AuthenticatedRequest, res: Response) => {
      const parsed = changePasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Invalid password change payload',
          code: 'VALIDATION_ERROR',
        });
        return;
      }

      try {
        const session = await deps.authService.changePassword(
          req.auth!.sub,
          parsed.data.currentPassword,
          parsed.data.newPassword,
        );
        setSessionCookies(req, res, session.refreshToken);
        res.json({ token: session.token, user: session.user });
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg === 'INVALID_CREDENTIALS') {
          res.status(401).json({
            error: 'Current password is incorrect',
            code: 'INVALID_CREDENTIALS',
          });
          return;
        }
        res.status(400).json({ error: 'Could not change password', code: 'CHANGE_PASSWORD_FAILED' });
      }
    },
  );

  router.get('/auth/me', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const user = await deps.authService.getCurrentUser(req.auth!);
    if (!user) {
      res.status(404).json({ error: 'User not found', code: 'NOT_FOUND' });
      return;
    }
    res.json({ user });
  });

  // RBAC Admin & Superadmin Command Center endpoints
  router.get(
    '/admin/overview',
    requireAuth,
    requireRole('admin', 'superadmin'),
    async (_req: AuthenticatedRequest, res: Response) => {
      const now = Date.now();
      const internalRooms = deps.roomManager.getAllInternalRooms();
      const rooms = internalRooms.map((room) => {
        const activeMatch = deps.matchManager?.getActiveMatch(room.roomCode);
        const matchPlayers = activeMatch?.players;
        const host = room.players.get(room.hostId);
        const counts = activeMatch
          ? deps.matchManager!.gameEngine.getCounts(activeMatch)
          : undefined;

        return {
          id: room.id,
          roomCode: room.roomCode,
          visibility: room.visibility,
          status: room.status,
          hostId: room.hostId,
          hostUsername:
            host?.username ?? (room.visibility === 'public' ? 'Public Arena' : 'Unknown'),
          mapId: room.settings.mapId,
          maxPlayers: room.settings.maxPlayers,
          minPlayers: room.settings.minPlayers,
          matchDurationSec: room.settings.matchDurationSec,
          playerCount: room.players.size,
          players: Array.from(room.players.values())
            .sort((a, b) => a.joinedAt - b.joinedAt)
            .map((p) => {
              const mp = matchPlayers?.get(p.userId);
              return {
                userId: p.userId,
                username: p.username,
                isGuest: p.isGuest,
                isHost: p.isHost,
                isReady: p.isReady,
                connected: p.connected,
                team: mp?.team,
                state: mp?.state,
                freezes: mp?.freezes,
                rescues: mp?.rescues,
                score: mp?.score,
              };
            }),
          activeMatch: activeMatch
            ? {
                matchId: activeMatch.matchId,
                remainingSec: Math.max(0, Math.ceil((activeMatch.endsAt - now) / 1000)),
                barfActive: counts?.barfActive ?? 0,
                paniActive: counts?.paniActive ?? 0,
                paniFrozen: counts?.paniFrozen ?? 0,
                speedBoostTeam: activeMatch.speedBoostTeam,
              }
            : undefined,
          createdAt: room.createdAt.toISOString(),
        };
      });

      const liveGuests = deps.authService.getActiveGuestProfiles();
      const liveGuestMap = new Map(liveGuests.map((g) => [g.id, g]));

      const [storedUsers, storedGuests, recentMatches] = await Promise.all([
        deps.storage.listAllUsers(200),
        deps.storage.listAllGuests(200),
        deps.storage.listRecentMatches(30),
      ]);

      const guestMap = new Map<string, AdminOverviewResponse['guests'][number]>();
      for (const g of storedGuests) {
        const isOnline = liveGuestMap.has(g.id);
        guestMap.set(g.id, {
          id: g.id,
          username: g.username,
          roomCode: deps.roomManager.getRoomCodeForUser(g.id),
          isOnline,
          customization: g.customization,
          statistics: g.statistics,
          createdAt: g.createdAt.toISOString(),
        });
      }
      for (const g of liveGuests) {
        if (!guestMap.has(g.id)) {
          guestMap.set(g.id, {
            id: g.id,
            username: g.username,
            roomCode: deps.roomManager.getRoomCodeForUser(g.id),
            isOnline: true,
            customization: g.customization,
            statistics: g.statistics,
            createdAt: g.createdAt,
          });
        }
      }
      const guests = Array.from(guestMap.values());

      const users = storedUsers.map((u) => ({
        id: u.id,
        username: u.username,
        email: u.email,
        role: u.role,
        isActive: u.isActive,
        customization: u.customization,
        statistics: u.statistics,
        createdAt: u.createdAt.toISOString(),
        updatedAt: u.updatedAt.toISOString(),
      }));

      const overview: AdminOverviewResponse = {
        counts: {
          totalRooms: rooms.length,
          liveMatches: rooms.filter((r) => Boolean(r.activeMatch)).length,
          activeGuests: guests.length,
          registeredUsers: users.length,
        },
        rooms,
        guests,
        users,
        recentMatches,
        serverTime: new Date(now).toISOString(),
      };

      res.json(overview);
    },
  );

  router.post(
    '/admin/rooms/:code/force-start',
    requireAuth,
    requireRole('admin', 'superadmin'),
    requireCsrf,
    (req: AuthenticatedRequest, res: Response) => {
      if (!deps.matchManager) {
        res.status(503).json({ error: 'Match manager unavailable', code: 'UNAVAILABLE' });
        return;
      }
      const code = String(req.params.code ?? '').trim().toUpperCase();
      try {
        const match = deps.matchManager.forceStartMatch(code);
        res.json({ ok: true, matchId: match.matchId, roomCode: match.roomCode });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'FORCE_START_FAILED';
        const status = msg === 'ROOM_NOT_FOUND' ? 404 : 400;
        res.status(status).json({ error: msg, code: msg });
      }
    },
  );

  router.post(
    '/admin/rooms/:code/speed-boost',
    requireAuth,
    requireRole('admin', 'superadmin'),
    requireCsrf,
    (req: AuthenticatedRequest, res: Response) => {
      if (!deps.matchManager) {
        res.status(503).json({ error: 'Match manager unavailable', code: 'UNAVAILABLE' });
        return;
      }
      const parsed = adminSpeedBoostSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid team for speed boost', code: 'VALIDATION_ERROR' });
        return;
      }
      const code = String(req.params.code ?? '').trim().toUpperCase();
      const ok = deps.matchManager.triggerAdminSpeedBoost(code, parsed.data.team, 5000);
      if (!ok) {
        res.status(404).json({ error: 'No active match in this room', code: 'MATCH_NOT_FOUND' });
        return;
      }
      res.json({ ok: true, roomCode: code, team: parsed.data.team });
    },
  );

  router.post(
    '/admin/rooms/:code/force-end',
    requireAuth,
    requireRole('admin', 'superadmin'),
    requireCsrf,
    (req: AuthenticatedRequest, res: Response) => {
      if (!deps.matchManager) {
        res.status(503).json({ error: 'Match manager unavailable', code: 'UNAVAILABLE' });
        return;
      }
      const parsed = adminForceEndSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid winning team', code: 'VALIDATION_ERROR' });
        return;
      }
      const code = String(req.params.code ?? '').trim().toUpperCase();
      const ok = deps.matchManager.forceEndMatch(code, parsed.data.winningTeam);
      if (!ok) {
        res.status(404).json({ error: 'No active match in this room', code: 'MATCH_NOT_FOUND' });
        return;
      }
      res.json({ ok: true, roomCode: code, winningTeam: parsed.data.winningTeam });
    },
  );

  router.post(
    '/admin/rooms/:code/close',
    requireAuth,
    requireRole('admin', 'superadmin'),
    requireCsrf,
    (req: AuthenticatedRequest, res: Response) => {
      const code = String(req.params.code ?? '').trim().toUpperCase();
      deps.matchManager?.cleanupMatch(code);
      const closed = deps.roomManager.forceCloseRoom(code);
      if (!closed) {
        res.status(404).json({ error: 'Room not found', code: 'ROOM_NOT_FOUND' });
        return;
      }
      if (deps.io) {
        deps.io.to(code).emit('room:error', {
          code: 'ROOM_CLOSED_BY_ADMIN',
          message: 'This room was closed by the Superadmin.',
        });
        deps.io.in(code).socketsLeave(code);
      }
      res.json({ ok: true, roomCode: code, removedPlayers: closed.playerIds.length });
    },
  );

  const disconnectRemovedPlayer = (targetUserId: string, noticeMessage: string): string | null => {
    const roomCode = deps.roomManager.getRoomCodeForUser(targetUserId);
    if (roomCode) {
      deps.matchManager?.kickPlayerFromMatch(roomCode, targetUserId);
      const result = deps.roomManager.leaveRoom(targetUserId);
      if (result?.closed) {
        deps.matchManager?.cleanupMatch(roomCode);
      } else if (result?.room && deps.io) {
        deps.io.to(roomCode).emit('room:update', result.room);
      }
    }
    if (targetUserId.startsWith('guest_')) {
      deps.authService.kickGuestSession(targetUserId);
    }
    if (deps.io) {
      for (const [, socket] of deps.io.sockets.sockets) {
        if (socket.data.auth?.sub === targetUserId) {
          socket.emit('room:error', {
            code: 'KICKED_BY_ADMIN',
            message: noticeMessage,
          });
          if (roomCode) {
            void socket.leave(roomCode);
          }
        }
      }
    }
    return roomCode;
  };

  router.post(
    '/admin/players/:userId/kick',
    requireAuth,
    requireRole('admin', 'superadmin'),
    requireCsrf,
    (req: AuthenticatedRequest, res: Response) => {
      const targetUserId = String(req.params.userId ?? '').trim();
      if (!targetUserId) {
        res.status(400).json({ error: 'Invalid player ID', code: 'VALIDATION_ERROR' });
        return;
      }
      const roomCode = disconnectRemovedPlayer(
        targetUserId,
        'You were removed from the arena by the Superadmin.',
      );
      res.json({ ok: true, userId: targetUserId, roomCode });
    },
  );

  router.delete(
    '/admin/users/:id',
    requireAuth,
    requireRole('admin', 'superadmin'),
    requireCsrf,
    async (req: AuthenticatedRequest, res: Response) => {
      const targetId = String(req.params.id ?? '').trim();
      if (!targetId) {
        res.status(400).json({ error: 'Invalid user ID', code: 'VALIDATION_ERROR' });
        return;
      }
      if (targetId === req.auth!.sub) {
        res.status(400).json({
          error: 'You cannot delete your own active account',
          code: 'INVALID_OPERATION',
        });
        return;
      }
      const existing = await deps.storage.findUserById(targetId);
      if (!existing) {
        res.status(404).json({ error: 'User not found', code: 'NOT_FOUND' });
        return;
      }
      if (existing.role === 'superadmin') {
        res.status(403).json({
          error: 'Superadmin account cannot be deleted',
          code: 'PROTECTED_SUPERADMIN',
        });
        return;
      }
      disconnectRemovedPlayer(targetId, 'Your account was removed by the Superadmin.');
      const deletedCount = await deps.storage.deleteUsersByIds([targetId]);
      res.json({ ok: true, deletedCount });
    },
  );

  router.post(
    '/admin/users/bulk-delete',
    requireAuth,
    requireRole('admin', 'superadmin'),
    requireCsrf,
    async (req: AuthenticatedRequest, res: Response) => {
      const parsed = adminBulkDeleteSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Invalid bulk delete payload',
          code: 'VALIDATION_ERROR',
        });
        return;
      }
      const filteredIds = parsed.data.ids.filter((id) => id !== req.auth!.sub);
      for (const id of filteredIds) {
        const existing = await deps.storage.findUserById(id);
        if (existing && existing.role !== 'superadmin') {
          disconnectRemovedPlayer(id, 'Your account was removed by the Superadmin.');
        }
      }
      const deletedCount = await deps.storage.deleteUsersByIds(filteredIds);
      res.json({ ok: true, deletedCount });
    },
  );

  router.delete(
    '/admin/guests/:id',
    requireAuth,
    requireRole('admin', 'superadmin'),
    requireCsrf,
    async (req: AuthenticatedRequest, res: Response) => {
      const guestId = String(req.params.id ?? '').trim();
      if (!guestId) {
        res.status(400).json({ error: 'Invalid guest ID', code: 'VALIDATION_ERROR' });
        return;
      }
      disconnectRemovedPlayer(guestId, 'Your guest session was removed by the Superadmin.');
      const deletedCount = await deps.storage.deleteGuestsByIds([guestId]);
      if (deletedCount === 0) {
        res.status(404).json({ error: 'Guest record not found', code: 'NOT_FOUND' });
        return;
      }
      res.json({ ok: true, deletedCount });
    },
  );

  router.post(
    '/admin/guests/bulk-delete',
    requireAuth,
    requireRole('admin', 'superadmin'),
    requireCsrf,
    async (req: AuthenticatedRequest, res: Response) => {
      const parsed = adminBulkDeleteSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Invalid bulk delete payload',
          code: 'VALIDATION_ERROR',
        });
        return;
      }
      for (const id of parsed.data.ids) {
        disconnectRemovedPlayer(id, 'Your guest session was removed by the Superadmin.');
      }
      const deletedCount = await deps.storage.deleteGuestsByIds(parsed.data.ids);
      res.json({ ok: true, deletedCount });
    },
  );

  router.delete(
    '/admin/matches/:matchId',
    requireAuth,
    requireRole('admin', 'superadmin'),
    requireCsrf,
    async (req: AuthenticatedRequest, res: Response) => {
      const matchId = String(req.params.matchId ?? '').trim();
      if (!matchId) {
        res.status(400).json({ error: 'Invalid match ID', code: 'VALIDATION_ERROR' });
        return;
      }
      const deletedCount = await deps.storage.deleteMatchesByIds([matchId]);
      if (deletedCount === 0) {
        res.status(404).json({ error: 'Match record not found', code: 'NOT_FOUND' });
        return;
      }
      res.json({ ok: true, deletedCount });
    },
  );

  router.post(
    '/admin/matches/bulk-delete',
    requireAuth,
    requireRole('admin', 'superadmin'),
    requireCsrf,
    async (req: AuthenticatedRequest, res: Response) => {
      const parsed = adminBulkDeleteSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Invalid bulk delete payload',
          code: 'VALIDATION_ERROR',
        });
        return;
      }
      const deletedCount = await deps.storage.deleteMatchesByIds(parsed.data.ids);
      res.json({ ok: true, deletedCount });
    },
  );

  router.patch(
    '/admin/users/:id/access',
    requireAuth,
    requireRole('admin', 'superadmin'),
    requireCsrf,
    async (req: AuthenticatedRequest, res: Response) => {
      const parsed = adminUpdateUserAccessSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Invalid access update payload',
          code: 'VALIDATION_ERROR',
        });
        return;
      }
      const targetId = String(req.params.id ?? '');
      const existingTarget = await deps.storage.findUserById(targetId);
      if (!existingTarget) {
        res.status(404).json({ error: 'User not found', code: 'NOT_FOUND' });
        return;
      }
      if (existingTarget.role === 'superadmin') {
        res.status(403).json({
          error: 'Superadmin account cannot be modified or deactivated',
          code: 'PROTECTED_SUPERADMIN',
        });
        return;
      }
      if (targetId === req.auth!.sub && parsed.data.isActive === false) {
        res.status(400).json({
          error: 'Admins cannot deactivate their own account',
          code: 'INVALID_OPERATION',
        });
        return;
      }
      const updated = await deps.storage.updateUserAccess(targetId, parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'User not found', code: 'NOT_FOUND' });
        return;
      }
      if (parsed.data.isActive === false || parsed.data.role !== undefined) {
        await deps.storage.revokeAllUserRefreshTokens(targetId, new Date());
      }
      const user = await deps.storage.findUserById(targetId);
      res.json({
        user: user
          ? {
              id: user.id,
              username: user.username,
              role: user.role,
              isActive: user.isActive,
            }
          : null,
      });
    },
  );

  router.post(
    '/admin/users/:id/reset-token',
    requireAuth,
    requireRole('admin', 'superadmin'),
    requireCsrf,
    async (req: AuthenticatedRequest, res: Response) => {
      const targetId = String(req.params.id ?? '');
      const issued = await deps.authService.adminIssuePasswordResetToken(targetId);
      if (!issued) {
        res.status(404).json({ error: 'User not found', code: 'NOT_FOUND' });
        return;
      }
      res.status(201).json({
        resetToken: issued.resetToken,
        expiresAt: issued.expiresAt.toISOString(),
      });
    },
  );

  // 13.2 User APIs
  router.get('/users/me', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const user = await deps.userService.getProfile(req.auth!);
    if (!user) {
      res.status(404).json({ error: 'User not found', code: 'NOT_FOUND' });
      return;
    }
    res.json({ user });
  });

  router.patch('/users/me', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid profile update',
        code: 'VALIDATION_ERROR',
      });
      return;
    }
    try {
      const user = await deps.userService.updateProfile(req.auth!, parsed.data);
      if (!user) {
        res.status(404).json({ error: 'User not found', code: 'NOT_FOUND' });
        return;
      }
      res.json({ user });
    } catch (err) {
      if (err instanceof Error && err.message === 'USERNAME_EXISTS') {
        res.status(409).json({ error: 'Username already taken', code: 'USERNAME_EXISTS' });
        return;
      }
      res.status(500).json({ error: 'Failed to update profile', code: 'INTERNAL_ERROR' });
    }
  });

  router.patch(
    '/users/me/customization',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const parsed = customizationSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Invalid color customization',
          code: 'VALIDATION_ERROR',
        });
        return;
      }
      const user = await deps.userService.updateCustomization(req.auth!, parsed.data);
      if (!user) {
        res.status(404).json({ error: 'User not found', code: 'NOT_FOUND' });
        return;
      }
      deps.roomManager.updatePlayerCustomization(req.auth!.sub, parsed.data);
      res.json({ user });
    },
  );

  router.get('/users/me/statistics', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const statistics = await deps.userService.getStatistics(req.auth!);
    if (!statistics) {
      res.status(404).json({ error: 'User not found', code: 'NOT_FOUND' });
      return;
    }
    res.json({ statistics });
  });

  router.get('/users/me/matches', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const matches = await deps.userService.getMatchHistory(req.auth!.sub);
    res.json({ matches });
  });

  // 13.3 Room APIs
  router.post('/rooms', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const parsed = roomCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid room configuration',
        code: 'VALIDATION_ERROR',
      });
      return;
    }
    const user = await deps.authService.getCurrentUser(req.auth!);
    if (!user) {
      res.status(401).json({ error: 'User session invalid', code: 'UNAUTHORIZED' });
      return;
    }
    if (!user.isGuest && parsed.data.visibility === 'public') {
      res.status(403).json({
        error: 'Registered accounts can only create private Room-ID lobbies',
        code: 'FORBIDDEN',
      });
      return;
    }
    try {
      const room = deps.roomManager.createRoom(user, parsed.data.visibility, parsed.data.settings);
      res.status(201).json({ room });
    } catch (err) {
      if (err instanceof RoomError) {
        res.status(400).json({ error: err.message, code: err.code });
        return;
      }
      res.status(500).json({ error: 'Failed to create room', code: 'INTERNAL_ERROR' });
    }
  });

  router.get('/rooms', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (!req.auth?.isGuest) {
      res.status(403).json({
        error: 'Public lobbies are for Guest players. Registered players use private Room IDs.',
        code: 'FORBIDDEN',
      });
      return;
    }
    res.json({ rooms: deps.roomManager.getPublicRooms() });
  });

  router.get('/rooms/:code', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const code = String(req.params.code ?? '');
    const room = deps.roomManager.getRoomByCode(code);
    if (!room) {
      res.status(404).json({ error: 'Room not found', code: 'ROOM_NOT_FOUND' });
      return;
    }
    if (!req.auth?.isGuest && room.visibility === 'public') {
      res.status(403).json({
        error: 'Registered accounts play in private Room-ID lobbies',
        code: 'FORBIDDEN',
      });
      return;
    }
    res.json({ room });
  });

  router.post('/rooms/:code/join', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const user = await deps.authService.getCurrentUser(req.auth!);
    if (!user) {
      res.status(401).json({ error: 'User session invalid', code: 'UNAUTHORIZED' });
      return;
    }
    try {
      const code = String(req.params.code ?? '');
      const target = deps.roomManager.getRoomByCode(code);
      if (!user.isGuest && target?.visibility === 'public') {
        res.status(403).json({
          error: 'Registered accounts play in private Room-ID lobbies',
          code: 'FORBIDDEN',
        });
        return;
      }
      const room = deps.roomManager.joinRoom(code, user);
      res.json({ room });
    } catch (err) {
      if (err instanceof RoomError) {
        const status = err.code === 'ROOM_NOT_FOUND' ? 404 : 400;
        res.status(status).json({ error: err.message, code: err.code });
        return;
      }
      res.status(500).json({ error: 'Failed to join room', code: 'INTERNAL_ERROR' });
    }
  });

  router.post('/rooms/:code/leave', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const result = deps.roomManager.leaveRoom(req.auth!.sub);
    res.json({ ok: true, result });
  });

  // 13.4 Match, Leaderboard, Map & Palette APIs
  router.get('/matches/:id', async (req, res: Response) => {
    const match = await deps.storage.getMatchById(String(req.params.id ?? ''));
    if (!match) {
      res.status(404).json({ error: 'Match not found', code: 'NOT_FOUND' });
      return;
    }
    res.json({ match });
  });

  router.get('/matches/:id/results', async (req, res: Response) => {
    const match = await deps.storage.getMatchById(String(req.params.id ?? ''));
    if (!match) {
      res.status(404).json({ error: 'Match results not found', code: 'NOT_FOUND' });
      return;
    }
    res.json({ results: match });
  });

  router.get('/leaderboard', async (_req, res: Response) => {
    const leaderboard = await deps.userService.getGlobalLeaderboard(50);
    res.json({ leaderboard });
  });

  router.get('/maps', (_req, res: Response) => {
    res.json({ maps: MAP_LIST, colors: Object.values(MASCOT_COLORS) });
  });

  return router;
}
