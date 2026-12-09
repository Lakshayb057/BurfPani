import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { Server as SocketIOServer } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '@barf-pani/shared';
import { env } from './config/env.js';
import {
  createCorsOriginDelegate,
  extraSecurityHeadersMiddleware,
  isOriginAllowed,
  sanitizeInputMiddleware,
} from './middleware/securityMiddleware.js';
import { AuthService } from './modules/auth/AuthService.js';
import { MatchManager } from './modules/game/MatchManager.js';
import { MatchmakingManager } from './modules/matchmaking/MatchmakingManager.js';
import { RoomManager } from './modules/rooms/RoomManager.js';
import { UserService } from './modules/users/UserService.js';
import { MemoryStorage } from './repositories/MemoryStorage.js';
import { MongoStorage } from './repositories/MongoStorage.js';
import type { IStorageRepository } from './repositories/StorageRepository.js';
import { createApiRouter } from './routes/api.js';
import { registerSocketHandlers, type TypedIO } from './sockets/registerSocketHandlers.js';

export interface AppInstance {
  app: Express;
  httpServer: http.Server;
  io: TypedIO;
  storage: IStorageRepository;
  authService: AuthService;
  userService: UserService;
  roomManager: RoomManager;
  matchmakingManager: MatchmakingManager;
  matchManager: MatchManager;
}

export interface CreateAppOptions {
  storage?: IStorageRepository;
  enableRateLimit?: boolean;
}

export function createApp(options: CreateAppOptions = {}): AppInstance {
  const storage: IStorageRepository =
    options.storage ??
    (env.STORAGE_MODE === 'database'
      ? new MongoStorage(env.MONGO_URI)
      : new MemoryStorage());

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(extraSecurityHeadersMiddleware);
  app.use(
    helmet({
      crossOriginResourcePolicy: false,
      referrerPolicy: { policy: 'no-referrer' },
      frameguard: { action: 'deny' },
      contentSecurityPolicy: {
        directives: {
          ...helmet.contentSecurityPolicy.getDefaultDirectives(),
          'default-src': ["'self'"],
          'script-src': ["'self'"],
          'style-src': ["'self'", "'unsafe-inline'"],
          'img-src': ["'self'", 'data:', 'blob:'],
          'media-src': ["'self'", 'data:', 'blob:'],
          'connect-src': ["'self'", 'ws:', 'wss:'],
          'worker-src': ["'self'", 'blob:'],
          'object-src': ["'none'"],
          'base-uri': ["'self'"],
          'form-action': ["'self'"],
          'frame-ancestors': ["'none'"],
          'upgrade-insecure-requests': env.NODE_ENV === 'production' ? [] : null,
        },
      },
    }),
  );
  app.use(cors(createCorsOriginDelegate(env.CORS_ORIGIN, env.NODE_ENV)));
  app.use(express.json({ limit: '100kb' }));
  app.use(sanitizeInputMiddleware);
  app.use(cookieParser());

  const httpServer = http.createServer(app);
  const io: TypedIO = new SocketIOServer<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: {
      origin: true,
      credentials: true,
    },
    allowRequest: (req, callback) => {
      const origin = req.headers.origin;
      const host = req.headers.host;
      if (!isOriginAllowed(origin, host, env.CORS_ORIGIN, env.NODE_ENV)) {
        callback('Origin not allowed', false);
        return;
      }
      callback(null, true);
    },
    pingInterval: 15000,
    pingTimeout: 20000,
    perMessageDeflate: false,
  });

  const authService = new AuthService(storage);
  const userService = new UserService(storage, authService);
  const roomManager = new RoomManager();
  const matchmakingManager = new MatchmakingManager(roomManager);

  const matchManager = new MatchManager(roomManager, storage, {
    onCountdown: (roomCode, payload) => {
      io.to(roomCode).emit('game:countdown', payload);
    },
    onGameStart: (roomCode, snapshot) => {
      io.to(roomCode).emit('game:start', snapshot);
    },
    onSnapshot: (roomCode, snapshot) => {
      io.to(roomCode).emit('game:state', snapshot);
    },
    onTimer: (roomCode, remainingSec) => {
      io.to(roomCode).emit('game:timer', { remainingSec });
    },
    onLeaderboard: (roomCode, entries) => {
      io.to(roomCode).emit('game:leaderboard', entries);
    },
    onFreeze: (roomCode, matchId, outcome) => {
      io.to(roomCode).emit('player:frozen', { matchId, ...outcome });
    },
    onRescue: (roomCode, matchId, outcome) => {
      io.to(roomCode).emit('player:rescued', { matchId, ...outcome });
    },
    onPlayerDisconnected: (roomCode, payload) => {
      io.to(roomCode).emit('player:disconnected', payload);
    },
    onPlayerReconnected: (roomCode, payload) => {
      io.to(roomCode).emit('player:reconnected', payload);
    },
    onRoomUpdated: (roomCode) => {
      const room = roomManager.getRoomByCode(roomCode);
      if (room) io.to(roomCode).emit('room:update', room);
    },
    onMatchEnd: (roomCode, results) => {
      io.to(roomCode).emit('game:end', {
        matchId: results.matchId,
        winningTeam: results.winningTeam,
        reason: results.reason,
      });
      io.to(roomCode).emit('game:results', results);
    },
  });

  app.use(
    '/api',
    createApiRouter({
      authService,
      userService,
      roomManager,
      matchmakingManager,
      matchManager,
      io,
      storage,
      enableRateLimit: options.enableRateLimit,
    }),
  );

  registerSocketHandlers(io, {
    authService,
    userService,
    roomManager,
    matchmakingManager,
    matchManager,
  });

  // Serve built React/Phaser client when bundled (single-host production deploy on Render)
  const serverDir = path.dirname(fileURLToPath(import.meta.url));
  const clientDistDir = path.resolve(serverDir, '../../client/dist');
  const clientIndexHtml = path.join(clientDistDir, 'index.html');
  if (fs.existsSync(clientIndexHtml)) {
    app.use(
      express.static(clientDistDir, {
        index: false,
        maxAge: '1d',
        setHeaders(res, filePath) {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-store');
          }
        },
      }),
    );

    app.use((req, res, next) => {
      if (
        (req.method !== 'GET' && req.method !== 'HEAD') ||
        req.path.startsWith('/api') ||
        req.path.startsWith('/socket.io')
      ) {
        next();
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      if (req.method === 'HEAD') {
        res.status(200).end();
        return;
      }
      res.sendFile(clientIndexHtml);
    });
  } else {
    // Fallback root health response if client dist is not bundled
    app.get('/', (_req, res) => {
      res.status(200).json({ ok: true, service: 'barf-pani-server' });
    });
    app.head('/', (_req, res) => {
      res.status(200).end();
    });
  }

  // Global error handler — never expose internal stack traces or DB internals to clients
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status =
      typeof (err as { status?: unknown })?.status === 'number'
        ? (err as { status: number }).status
        : 500;
    if (status === 400 && err instanceof SyntaxError) {
      res.status(400).json({ error: 'Malformed JSON payload', code: 'INVALID_JSON' });
      return;
    }
    res.status(status >= 400 && status < 600 ? status : 500).json({
      error: status < 500 ? 'Request rejected' : 'Internal server error',
      code: status < 500 ? 'BAD_REQUEST' : 'INTERNAL_ERROR',
    });
  });

  return {
    app,
    httpServer,
    io,
    storage,
    authService,
    userService,
    roomManager,
    matchmakingManager,
    matchManager,
  };
}
