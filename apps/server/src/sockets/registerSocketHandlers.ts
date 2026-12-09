import type { Server as SocketIOServer, Socket } from 'socket.io';
import {
  customizationSchema,
  matchmakingJoinSchema,
  playerInputSchema,
  roomCreateSchema,
  roomJoinSchema,
  roomUpdateSettingsSchema,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from '@barf-pani/shared';
import { gameConfig } from '../config/gameConfig.js';
import type { AuthService, AuthTokenPayload } from '../modules/auth/AuthService.js';
import type { MatchManager } from '../modules/game/MatchManager.js';
import type { MatchmakingManager } from '../modules/matchmaking/MatchmakingManager.js';
import { RoomError, type RoomManager } from '../modules/rooms/RoomManager.js';
import type { UserService } from '../modules/users/UserService.js';

interface SocketData {
  auth: AuthTokenPayload;
}

export type TypedSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;

export type TypedIO = SocketIOServer<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;

export function registerSocketHandlers(
  io: TypedIO,
  deps: {
    authService: AuthService;
    userService: UserService;
    roomManager: RoomManager;
    matchmakingManager: MatchmakingManager;
    matchManager: MatchManager;
  },
): void {
  const userSockets = new Map<string, string>();
  const voiceRooms = new Map<string, Map<string, { username: string; socketId: string }>>();

  const leaveVoiceRoom = (roomCode: string, userId: string): void => {
    const peers = voiceRooms.get(roomCode);
    if (!peers || !peers.has(userId)) return;
    peers.delete(userId);
    if (peers.size === 0) {
      voiceRooms.delete(roomCode);
    }
    io.to(roomCode).emit('voice:peer_left', { userId });
  };

  io.use(async (socket, next) => {
    const token =
      typeof socket.handshake.auth?.token === 'string'
        ? socket.handshake.auth.token
        : typeof socket.handshake.headers.authorization === 'string' &&
            socket.handshake.headers.authorization.startsWith('Bearer ')
          ? socket.handshake.headers.authorization.slice(7)
          : null;

    if (!token) {
      next(new Error('UNAUTHORIZED'));
      return;
    }
    try {
      socket.data.auth = await deps.authService.verifyActiveToken(token);
      next();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'INVALID_TOKEN';
      next(new Error(msg));
    }
  });

  io.on('connection', (socket: TypedSocket) => {
    const auth = socket.data.auth;
    userSockets.set(auth.sub, socket.id);

    // Per-socket sliding-window rate limiter against console spam / socket flooding
    let controlEvents = 0;
    let controlWindowStart = Date.now();
    let inputEvents = 0;
    let inputWindowStart = Date.now();

    const allowControlEvent = (): boolean => {
      const now = Date.now();
      if (now - controlWindowStart > 5000) {
        controlWindowStart = now;
        controlEvents = 0;
      }
      controlEvents += 1;
      if (controlEvents > 25) {
        socket.emit('room:error', {
          code: 'RATE_LIMITED',
          message: 'Too many room requests sent too quickly',
        });
        return false;
      }
      return true;
    };

    const allowInputEvent = (): boolean => {
      const now = Date.now();
      if (now - inputWindowStart > 1000) {
        inputWindowStart = now;
        inputEvents = 0;
      }
      inputEvents += 1;
      return inputEvents <= 80;
    };

    // If the user is already in a room (e.g. page refresh or reconnect), rejoin socket room
    const existingCode = deps.roomManager.getRoomCodeForUser(auth.sub);
    if (existingCode) {
      void socket.join(existingCode);
      deps.roomManager.setPlayerConnected(auth.sub, true);
      const snapshot = deps.matchManager.handleReconnect(existingCode, auth.sub);
      const room = deps.roomManager.getRoomByCode(existingCode);
      if (room) {
        io.to(existingCode).emit('room:update', room);
      }
      if (snapshot) {
        socket.emit('game:start', snapshot);
      } else if (room) {
        socket.emit('room:joined', room);
      }
    }

    socket.on('room:create', async (rawPayload, ack) => {
      if (!allowControlEvent()) {
        ack?.({ ok: false, error: 'Rate limit exceeded', code: 'RATE_LIMITED' });
        return;
      }
      const parsed = roomCreateSchema.safeParse(rawPayload ?? {});
      if (!parsed.success) {
        const msg = parsed.error.issues[0]?.message ?? 'Invalid room payload';
        socket.emit('room:error', { code: 'VALIDATION_ERROR', message: msg });
        ack?.({ ok: false, error: msg, code: 'VALIDATION_ERROR' });
        return;
      }
      const user = await deps.authService.getCurrentUser(auth);
      if (!user) {
        ack?.({ ok: false, error: 'Invalid session', code: 'UNAUTHORIZED' });
        return;
      }
      if (!user.isGuest && parsed.data.visibility === 'public') {
        const msg = 'Registered accounts can only create private Room-ID lobbies';
        socket.emit('room:error', { code: 'FORBIDDEN', message: msg });
        ack?.({ ok: false, error: msg, code: 'FORBIDDEN' });
        return;
      }
      try {
        const prevCode = deps.roomManager.getRoomCodeForUser(auth.sub);
        const room = deps.roomManager.createRoom(
          user,
          parsed.data.visibility,
          parsed.data.settings,
        );
        if (prevCode && prevCode !== room.roomCode) {
          void socket.leave(prevCode);
          const prevUpdated = deps.roomManager.getRoomByCode(prevCode);
          if (prevUpdated) io.to(prevCode).emit('room:update', prevUpdated);
        }
        void socket.join(room.roomCode);
        socket.emit('room:created', room);
        ack?.({ ok: true, room });
      } catch (err) {
        const code = err instanceof RoomError ? err.code : 'ROOM_ERROR';
        const message = err instanceof Error ? err.message : 'Could not create room';
        socket.emit('room:error', { code, message });
        ack?.({ ok: false, error: message, code });
      }
    });

    socket.on('room:join', async (rawPayload, ack) => {
      if (!allowControlEvent()) {
        ack?.({ ok: false, error: 'Rate limit exceeded', code: 'RATE_LIMITED' });
        return;
      }
      const parsed = roomJoinSchema.safeParse(rawPayload);
      if (!parsed.success) {
        const msg = parsed.error.issues[0]?.message ?? 'Invalid room code';
        socket.emit('room:error', { code: 'INVALID_ROOM_CODE', message: msg });
        ack?.({ ok: false, error: msg, code: 'INVALID_ROOM_CODE' });
        return;
      }
      const user = await deps.authService.getCurrentUser(auth);
      if (!user) {
        ack?.({ ok: false, error: 'Invalid session', code: 'UNAUTHORIZED' });
        return;
      }
      try {
        const targetRoom = deps.roomManager.getRoomByCode(parsed.data.roomCode);
        if (!user.isGuest && targetRoom?.visibility === 'public') {
          const msg =
            'Registered accounts play in private Room-ID lobbies. Create or join a private room instead.';
          socket.emit('room:error', { code: 'FORBIDDEN', message: msg });
          ack?.({ ok: false, error: msg, code: 'FORBIDDEN' });
          return;
        }
        const prevCode = deps.roomManager.getRoomCodeForUser(auth.sub);
        const room = deps.roomManager.joinRoom(parsed.data.roomCode, user);
        if (prevCode && prevCode !== room.roomCode) {
          void socket.leave(prevCode);
          const prevUpdated = deps.roomManager.getRoomByCode(prevCode);
          if (prevUpdated) io.to(prevCode).emit('room:update', prevUpdated);
        }
        void socket.join(room.roomCode);
        socket.emit('room:joined', room);
        io.to(room.roomCode).emit('room:update', room);

        const joinedPlayer = room.players.find((p) => p.userId === user.id);
        const midMatchSnapshot =
          room.visibility === 'public' && room.status === 'playing' && joinedPlayer
            ? deps.matchManager.addMidMatchPlayer(room.roomCode, joinedPlayer)
            : null;
        if (midMatchSnapshot) {
          socket.emit('game:start', midMatchSnapshot);
        } else {
          deps.matchManager.syncRoomAutoStart(room.roomCode);
        }
        const latest = deps.roomManager.getRoomByCode(room.roomCode) ?? room;
        ack?.({ ok: true, room: latest });
      } catch (err) {
        const code = err instanceof RoomError ? err.code : 'ROOM_ERROR';
        const message = err instanceof Error ? err.message : 'Could not join room';
        socket.emit('room:error', { code, message });
        ack?.({ ok: false, error: message, code });
      }
    });

    socket.on('matchmaking:join', async (rawPayloadOrAck, maybeAck) => {
      const ack = typeof rawPayloadOrAck === 'function' ? rawPayloadOrAck : maybeAck;
      const rawPayload = typeof rawPayloadOrAck === 'function' ? {} : (rawPayloadOrAck ?? {});

      if (!allowControlEvent()) {
        ack?.({ ok: false, error: 'Rate limit exceeded', code: 'RATE_LIMITED' });
        return;
      }
      const parsed = matchmakingJoinSchema.safeParse(rawPayload);
      if (!parsed.success) {
        const msg = parsed.error.issues[0]?.message ?? 'Invalid matchmaking payload';
        socket.emit('room:error', { code: 'VALIDATION_ERROR', message: msg });
        ack?.({ ok: false, error: msg, code: 'VALIDATION_ERROR' });
        return;
      }

      const user = await deps.authService.getCurrentUser(auth);
      if (!user) {
        ack?.({ ok: false, error: 'Invalid session', code: 'UNAUTHORIZED' });
        return;
      }
      if (!user.isGuest) {
        const msg =
          'Registered accounts play in private Room-ID lobbies. Use Create Room or Join Room instead.';
        socket.emit('room:error', { code: 'FORBIDDEN', message: msg });
        ack?.({ ok: false, error: msg, code: 'FORBIDDEN' });
        return;
      }
      try {
        const prevCode = deps.roomManager.getRoomCodeForUser(auth.sub);
        let room = deps.matchmakingManager.findOrCreatePublicRoom(
          user,
          parsed.data.mapId ?? 'random',
        );
        if (room.status === 'waiting') {
          room = deps.roomManager.ensureBotsForPublicRoom(room.roomCode, 3) ?? room;
        }
        if (prevCode && prevCode !== room.roomCode) {
          void socket.leave(prevCode);
          const prevUpdated = deps.roomManager.getRoomByCode(prevCode);
          if (prevUpdated) io.to(prevCode).emit('room:update', prevUpdated);
        }
        void socket.join(room.roomCode);
        socket.emit('room:joined', room);
        io.to(room.roomCode).emit('room:update', room);

        const joinedPlayer = room.players.find((p) => p.userId === user.id);
        const midMatchSnapshot =
          room.status === 'playing' && joinedPlayer
            ? deps.matchManager.addMidMatchPlayer(room.roomCode, joinedPlayer)
            : null;
        if (midMatchSnapshot) {
          socket.emit('game:start', midMatchSnapshot);
        } else if (
          room.status === 'waiting' &&
          room.players.filter((p) => p.connected).length >= room.settings.minPlayers
        ) {
          // Auto-launch immediately once 4+ players (e.g. 1 guest + 3 bots) are in the ground
          deps.matchManager.forceStartMatch(room.roomCode);
        }
        const latest = deps.roomManager.getRoomByCode(room.roomCode) ?? room;
        ack?.({ ok: true, room: latest });
      } catch (err) {
        const code = err instanceof RoomError ? err.code : 'MATCHMAKING_ERROR';
        const message = err instanceof Error ? err.message : 'Matchmaking failed';
        socket.emit('room:error', { code, message });
        ack?.({ ok: false, error: message, code });
      }
    });

    socket.on('room:leave', (ack) => {
      const code = deps.roomManager.getRoomCodeForUser(auth.sub);
      if (!code) {
        ack?.({ ok: true });
        return;
      }
      const activeMatch = deps.matchManager.getActiveMatch(code);
      if (activeMatch && !activeMatch.ended) {
        deps.matchManager.handleDisconnect(code, auth.sub, gameConfig.reconnectGraceSec);
      }
      const result = deps.roomManager.leaveRoom(auth.sub);
      leaveVoiceRoom(code, auth.sub);
      void socket.leave(code);
      if (result?.closed) {
        deps.matchManager.cleanupMatch(code);
      } else if (result?.room) {
        io.to(code).emit('room:update', result.room);
        deps.matchManager.syncRoomAutoStart(code);
      }
      ack?.({ ok: true });
    });

    socket.on('room:ready', (rawPayload) => {
      if (typeof rawPayload?.isReady !== 'boolean') return;
      try {
        const room = deps.roomManager.setPlayerReady(auth.sub, rawPayload.isReady);
        io.to(room.roomCode).emit('room:update', room);
        deps.matchManager.syncRoomAutoStart(room.roomCode);
      } catch (err) {
        const code = err instanceof RoomError ? err.code : 'ROOM_ERROR';
        const message = err instanceof Error ? err.message : 'Failed to update ready state';
        socket.emit('room:error', { code, message });
      }
    });

    socket.on('room:update_settings', (rawPayload, ack) => {
      const parsed = roomUpdateSettingsSchema.safeParse(rawPayload);
      if (!parsed.success) {
        const msg = parsed.error.issues[0]?.message ?? 'Invalid room settings';
        ack?.({ ok: false, error: msg });
        return;
      }
      try {
        if (!auth.isGuest && parsed.data.visibility === 'public') {
          ack?.({ ok: false, error: 'Registered rooms must remain private' });
          return;
        }
        const room = deps.roomManager.updateSettings(
          auth.sub,
          parsed.data.visibility,
          parsed.data.settings,
        );
        io.to(room.roomCode).emit('room:update', room);
        deps.matchManager.syncRoomAutoStart(room.roomCode);
        const latest = deps.roomManager.getRoomByCode(room.roomCode) ?? room;
        ack?.({ ok: true, room: latest });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Cannot update settings';
        socket.emit('room:error', { code: 'SETTINGS_ERROR', message });
        ack?.({ ok: false, error: message });
      }
    });

    socket.on('room:start', (ack) => {
      const code = deps.roomManager.getRoomCodeForUser(auth.sub);
      if (!code) {
        ack?.({ ok: false, error: 'Not in a room', code: 'NOT_IN_ROOM' });
        return;
      }
      try {
        deps.matchManager.startMatch(code, auth.sub);
        ack?.({ ok: true });
      } catch (err) {
        const errCode = err instanceof RoomError ? err.code : 'START_ERROR';
        const message = err instanceof Error ? err.message : 'Failed to start match';
        socket.emit('room:error', { code: errCode, message });
        ack?.({ ok: false, error: message, code: errCode });
      }
    });

    socket.on('player:input', (rawPayload) => {
      if (!allowInputEvent()) return;
      const parsed = playerInputSchema.safeParse(rawPayload);
      if (!parsed.success) return;
      const code = deps.roomManager.getRoomCodeForUser(auth.sub);
      if (!code) return;
      deps.matchManager.handleInput(code, auth.sub, parsed.data);
    });

    socket.on('player:customize', async (rawPayload) => {
      const parsed = customizationSchema.safeParse(rawPayload);
      if (!parsed.success) return;
      await deps.userService.updateCustomization(auth, parsed.data);
      const room = deps.roomManager.updatePlayerCustomization(auth.sub, parsed.data);
      if (room) {
        io.to(room.roomCode).emit('room:update', room);
      }
    });

    socket.on('player:reconnect', (rawPayload, ack) => {
      const parsed = roomJoinSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'Invalid room code', code: 'INVALID_ROOM_CODE' });
        return;
      }
      const code = parsed.data.roomCode;
      const room = deps.roomManager.getRoomByCode(code);
      if (!room || !room.players.some((p) => p.userId === auth.sub)) {
        ack?.({ ok: false, error: 'Session not found in room', code: 'NOT_IN_ROOM' });
        return;
      }
      void socket.join(code);
      deps.roomManager.setPlayerConnected(auth.sub, true);
      const snapshot = deps.matchManager.handleReconnect(code, auth.sub);
      const updatedRoom = deps.roomManager.getRoomByCode(code)!;
      io.to(code).emit('room:update', updatedRoom);
      ack?.({ ok: true, room: updatedRoom, snapshot: snapshot ?? undefined });
    });

    socket.on('player:heartbeat', (_payload, ack) => {
      ack?.({ serverTime: Date.now() });
    });

    // In-Arena WebRTC Voice Chat ("Talk Mode") Signaling
    socket.on('voice:join', (payload, ack) => {
      const code = typeof payload?.roomCode === 'string' ? payload.roomCode.trim().toUpperCase() : '';
      const userRoomCode = deps.roomManager.getRoomCodeForUser(auth.sub);
      const room = code ? deps.roomManager.getInternalRoom(code) : undefined;
      if (!room || userRoomCode !== code || room.status !== 'playing') {
        ack?.({ ok: false, error: 'Voice chat is only available during an active arena match' });
        return;
      }
      const member = room.players.get(auth.sub);
      if (!member || member.isBot) {
        ack?.({ ok: false, error: 'Invalid voice participant' });
        return;
      }

      let peers = voiceRooms.get(code);
      if (!peers) {
        peers = new Map();
        voiceRooms.set(code, peers);
      }
      const existingPeers = Array.from(peers.entries())
        .filter(([id]) => id !== auth.sub)
        .map(([userId, info]) => ({ userId, username: info.username }));

      peers.set(auth.sub, { username: member.username, socketId: socket.id });
      socket.to(code).emit('voice:peer_joined', { userId: auth.sub, username: member.username });
      ack?.({ ok: true, peers: existingPeers });
    });

    socket.on('voice:leave', (payload) => {
      const code =
        typeof payload?.roomCode === 'string'
          ? payload.roomCode.trim().toUpperCase()
          : deps.roomManager.getRoomCodeForUser(auth.sub) ?? '';
      if (code) leaveVoiceRoom(code, auth.sub);
    });

    socket.on('voice:offer', (payload) => {
      const code = deps.roomManager.getRoomCodeForUser(auth.sub);
      if (!code || !payload?.targetUserId || !payload?.sdp) return;
      const room = deps.roomManager.getInternalRoom(code);
      if (!room || room.status !== 'playing' || !room.players.has(payload.targetUserId)) return;
      const targetSocketId = userSockets.get(payload.targetUserId);
      if (targetSocketId) {
        io.to(targetSocketId).emit('voice:offer', { fromUserId: auth.sub, sdp: payload.sdp });
      }
    });

    socket.on('voice:answer', (payload) => {
      const code = deps.roomManager.getRoomCodeForUser(auth.sub);
      if (!code || !payload?.targetUserId || !payload?.sdp) return;
      const room = deps.roomManager.getInternalRoom(code);
      if (!room || room.status !== 'playing' || !room.players.has(payload.targetUserId)) return;
      const targetSocketId = userSockets.get(payload.targetUserId);
      if (targetSocketId) {
        io.to(targetSocketId).emit('voice:answer', { fromUserId: auth.sub, sdp: payload.sdp });
      }
    });

    socket.on('voice:ice', (payload) => {
      const code = deps.roomManager.getRoomCodeForUser(auth.sub);
      if (!code || !payload?.targetUserId || !payload?.candidate) return;
      const room = deps.roomManager.getInternalRoom(code);
      if (!room || room.status !== 'playing' || !room.players.has(payload.targetUserId)) return;
      const targetSocketId = userSockets.get(payload.targetUserId);
      if (targetSocketId) {
        io.to(targetSocketId).emit('voice:ice', {
          fromUserId: auth.sub,
          candidate: payload.candidate,
        });
      }
    });

    socket.on('voice:state', (payload) => {
      const code = deps.roomManager.getRoomCodeForUser(auth.sub);
      if (!code) return;
      const room = deps.roomManager.getInternalRoom(code);
      if (!room || room.status !== 'playing') return;
      socket.to(code).emit('voice:peer_state', {
        userId: auth.sub,
        muted: Boolean(payload?.muted),
        speaking: Boolean(payload?.speaking),
      });
    });

    socket.on('disconnect', () => {
      // Only handle if this is still the active socket for the user
      if (userSockets.get(auth.sub) === socket.id) {
        userSockets.delete(auth.sub);
      } else {
        return;
      }

      const code = deps.roomManager.getRoomCodeForUser(auth.sub);
      if (!code) return;
      leaveVoiceRoom(code, auth.sub);

      const room = deps.roomManager.getInternalRoom(code);
      if (!room) return;

      if (room.status === 'playing' || room.status === 'starting') {
        deps.roomManager.setPlayerConnected(auth.sub, false);
        deps.matchManager.handleDisconnect(code, auth.sub, gameConfig.reconnectGraceSec);
        const updated = deps.roomManager.getRoomByCode(code);
        if (updated) io.to(code).emit('room:update', updated);
      } else {
        const result = deps.roomManager.leaveRoom(auth.sub);
        if (result?.closed) {
          deps.matchManager.cleanupMatch(code);
        } else if (result?.room) {
          io.to(code).emit('room:update', result.room);
          deps.matchManager.syncRoomAutoStart(code);
        }
      }
    });
  });
}
