import { Router, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import {
  customizationSchema,
  guestAuthSchema,
  loginSchema,
  MAP_LIST,
  MASCOT_COLORS,
  registerSchema,
  roomCreateSchema,
  updateProfileSchema,
} from '@barf-pani/shared';
import type { AuthService } from '../modules/auth/AuthService.js';
import type { MatchmakingManager } from '../modules/matchmaking/MatchmakingManager.js';
import { RoomError, type RoomManager } from '../modules/rooms/RoomManager.js';
import type { UserService } from '../modules/users/UserService.js';
import type { IStorageRepository } from '../repositories/StorageRepository.js';
import {
  createAuthMiddleware,
  type AuthenticatedRequest,
} from '../middleware/authMiddleware.js';

export interface ApiRouterDeps {
  authService: AuthService;
  userService: UserService;
  roomManager: RoomManager;
  matchmakingManager: MatchmakingManager;
  storage: IStorageRepository;
  enableRateLimit?: boolean;
}

export function createApiRouter(deps: ApiRouterDeps): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(deps.authService);

  const authLimiter = deps.enableRateLimit === false
    ? (_req: unknown, _res: unknown, next: () => void) => next()
    : rateLimit({
        windowMs: 60 * 1000,
        limit: 40,
        standardHeaders: true,
        legacyHeaders: false,
        message: { error: 'Too many authentication attempts', code: 'RATE_LIMITED' },
      });

  // Health & config
  router.get('/health', (_req, res) => {
    res.json({ ok: true, service: 'barf-pani-server', timestamp: new Date().toISOString() });
  });

  // 13.1 Authentication APIs
  router.post('/auth/register', authLimiter, async (req, res: Response) => {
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
      const result = await deps.authService.register(parsed.data);
      res.status(201).json(result);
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

  router.post('/auth/login', authLimiter, async (req, res: Response) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid login credentials',
        code: 'VALIDATION_ERROR',
      });
      return;
    }

    try {
      const result = await deps.authService.login(parsed.data);
      res.json(result);
    } catch {
      res.status(401).json({ error: 'Invalid username/email or password', code: 'INVALID_CREDENTIALS' });
    }
  });

  router.post('/auth/guest', authLimiter, (req, res: Response) => {
    const parsed = guestAuthSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid guest display name',
        code: 'VALIDATION_ERROR',
      });
      return;
    }
    const result = deps.authService.createGuestSession(parsed.data.username);
    res.status(201).json(result);
  });

  router.post('/auth/logout', (_req, res: Response) => {
    res.clearCookie('barf_pani_token');
    res.json({ ok: true });
  });

  router.get('/auth/me', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const user = await deps.authService.getCurrentUser(req.auth!);
    if (!user) {
      res.status(404).json({ error: 'User not found', code: 'NOT_FOUND' });
      return;
    }
    res.json({ user });
  });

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
