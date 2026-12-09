import crypto from 'node:crypto';
import {
  DEFAULT_ROOM_SETTINGS,
  type LobbyPlayer,
  type MascotCustomization,
  type PublicRoomSummary,
  type RoomInfo,
  type RoomSettings,
  type RoomStatus,
  type RoomVisibility,
  type UserProfile,
} from '@barf-pani/shared';
import { gameConfig } from '../../config/gameConfig.js';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_LENGTH = 6;

export interface InternalRoom {
  id: string;
  roomCode: string;
  hostId: string;
  visibility: RoomVisibility;
  status: RoomStatus;
  settings: RoomSettings;
  players: Map<string, LobbyPlayer>;
  autoStartAt: number | null;
  createdAt: Date;
}

export class RoomError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export class RoomManager {
  private roomsByCode = new Map<string, InternalRoom>();
  private userRoomMap = new Map<string, string>();

  generateRoomCode(): string {
    for (let attempt = 0; attempt < 20; attempt++) {
      const bytes = crypto.randomBytes(ROOM_CODE_LENGTH);
      let code = '';
      for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
        code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
      }
      if (!this.roomsByCode.has(code)) {
        return code;
      }
    }
    throw new RoomError('ROOM_CODE_EXHAUSTED', 'Failed to allocate unique room code');
  }

  createRoom(
    hostUser: UserProfile,
    visibility: RoomVisibility = 'private',
    partialSettings?: Partial<RoomSettings>,
  ): RoomInfo {
    const existingCode = this.userRoomMap.get(hostUser.id);
    if (existingCode) {
      const existing = this.roomsByCode.get(existingCode);
      if (existing && (existing.status === 'playing' || existing.status === 'starting')) {
        throw new RoomError('ALREADY_IN_MATCH', 'You are currently in an active match');
      }
      this.leaveRoom(hostUser.id);
    }

    const roomCode = this.generateRoomCode();
    const settings: RoomSettings = {
      ...DEFAULT_ROOM_SETTINGS,
      matchDurationSec: gameConfig.matchDurationSec,
      lobbyCountdownSec: gameConfig.lobbyCountdownSec,
      maxPlayers: gameConfig.maxPlayers,
      minPlayers: gameConfig.minPlayers,
      chaserRatio: gameConfig.chaserRatio,
      postMatchDurationSec: gameConfig.postMatchDurationSec,
      ...partialSettings,
    };

    // Clamp capacity & minPlayers safely: public guest grounds are fixed 5-min, 4-min-players, 12-max-players
    if (visibility === 'public') {
      settings.maxPlayers = 12;
      settings.minPlayers = 4;
      settings.matchDurationSec = 300;
    } else {
      settings.maxPlayers = Math.min(gameConfig.maxPlayers, Math.max(4, settings.maxPlayers));
      settings.minPlayers = Math.min(settings.maxPlayers, Math.max(4, settings.minPlayers));
    }

    const hostPlayer: LobbyPlayer = {
      userId: hostUser.id,
      username: hostUser.username,
      isGuest: hostUser.isGuest,
      avatar: hostUser.avatar,
      isHost: true,
      isReady: true,
      state: 'ready',
      customization: { ...hostUser.customization },
      connected: true,
      joinedAt: Date.now(),
    };

    const room: InternalRoom = {
      id: crypto.randomUUID(),
      roomCode,
      hostId: hostUser.id,
      visibility,
      status: 'waiting',
      settings,
      players: new Map([[hostUser.id, hostPlayer]]),
      autoStartAt: null,
      createdAt: new Date(),
    };

    this.roomsByCode.set(roomCode, room);
    this.userRoomMap.set(hostUser.id, roomCode);
    return this.toRoomInfo(room);
  }

  joinRoom(roomCodeRaw: string, user: UserProfile): RoomInfo {
    const roomCode = roomCodeRaw.trim().toUpperCase();
    const room = this.roomsByCode.get(roomCode);
    if (!room || room.status === 'closed') {
      throw new RoomError('ROOM_NOT_FOUND', 'Room not found or has closed');
    }

    // Rejoining same room while waiting/finished/playing
    if (room.players.has(user.id)) {
      const existingPlayer = room.players.get(user.id)!;
      existingPlayer.connected = true;
      existingPlayer.customization = { ...user.customization };
      this.userRoomMap.set(user.id, roomCode);
      return this.toRoomInfo(room);
    }

    // Only private rooms block joining once playing; public rooms allow drop-in anytime
    if (room.visibility !== 'public' && (room.status === 'playing' || room.status === 'starting')) {
      throw new RoomError('MATCH_IN_PROGRESS', 'Cannot join while a match is already in progress');
    }

    if (room.players.size >= room.settings.maxPlayers) {
      throw new RoomError('ROOM_FULL', 'Room has reached maximum capacity');
    }

    // Prevent two players with the same name from ever sharing the same ground
    const lowerName = user.username.trim().toLowerCase();
    for (const existing of room.players.values()) {
      if (existing.userId !== user.id && existing.username.trim().toLowerCase() === lowerName) {
        throw new RoomError(
          'DUPLICATE_NAME_IN_GROUND',
          'A player with this name is already in this ground. Please choose a different name.',
        );
      }
    }

    // Leave previous waiting room if any
    const prevCode = this.userRoomMap.get(user.id);
    if (prevCode && prevCode !== roomCode) {
      const prevRoom = this.roomsByCode.get(prevCode);
      if (prevRoom && (prevRoom.status === 'playing' || prevRoom.status === 'starting')) {
        throw new RoomError('ALREADY_IN_MATCH', 'You are currently in an active match');
      }
      this.leaveRoom(user.id);
    }

    const becameHost = room.players.size === 0 || !room.players.has(room.hostId);
    const autoReady = room.visibility === 'public' || becameHost;
    const player: LobbyPlayer = {
      userId: user.id,
      username: user.username,
      isGuest: user.isGuest,
      avatar: user.avatar,
      isHost: becameHost,
      isReady: autoReady,
      state: autoReady ? 'ready' : 'waiting',
      customization: { ...user.customization },
      connected: true,
      joinedAt: Date.now(),
    };

    if (becameHost) {
      room.hostId = user.id;
    }
    room.players.set(user.id, player);
    this.userRoomMap.set(user.id, roomCode);
    return this.toRoomInfo(room);
  }

  leaveRoom(userId: string): { roomCode: string; room: RoomInfo | null; closed: boolean } | null {
    const roomCode = this.userRoomMap.get(userId);
    if (!roomCode) return null;

    this.userRoomMap.delete(userId);
    const room = this.roomsByCode.get(roomCode);
    if (!room) return null;

    room.players.delete(userId);

    const hasRemainingHuman = Array.from(room.players.values()).some((p) => !p.isBot);
    if (room.players.size === 0 || !hasRemainingHuman) {
      room.players.clear();
      room.status = 'closed';
      this.roomsByCode.delete(roomCode);
      return { roomCode, room: null, closed: true };
    }

    if (room.hostId === userId) {
      const candidates = Array.from(room.players.values()).sort((a, b) => a.joinedAt - b.joinedAt);
      const nextHost =
        candidates.find((p) => !p.isBot && p.connected) ??
        candidates.find((p) => p.connected) ??
        candidates[0];
      if (nextHost) {
        room.hostId = nextHost.userId;
        nextHost.isHost = true;
        nextHost.isReady = true;
        nextHost.state = 'ready';
      }
    }

    return { roomCode, room: this.toRoomInfo(room), closed: false };
  }

  ensureBotsForPublicRoom(roomCodeRaw: string, targetBotCount = 3): RoomInfo | null {
    const room = this.roomsByCode.get(roomCodeRaw.trim().toUpperCase());
    if (!room || room.visibility !== 'public' || room.status === 'closed') {
      return null;
    }

    const botRoster: Array<{
      name: string;
      barfColor: LobbyPlayer['customization']['barfColor'];
      paniColor: LobbyPlayer['customization']['paniColor'];
    }> = [
      { name: 'Bot_Frost', barfColor: 'red', paniColor: 'cyan' },
      { name: 'Bot_Aqua', barfColor: 'orange', paniColor: 'blue' },
      { name: 'Bot_Bolt', barfColor: 'purple', paniColor: 'green' },
    ];

    let existingBots = Array.from(room.players.values()).filter((p) => p.isBot).length;
    for (let i = 0; i < botRoster.length && existingBots < targetBotCount; i++) {
      if (room.players.size >= room.settings.maxPlayers) break;
      const spec = botRoster[i];
      const botId = `bot_${room.roomCode}_${i + 1}`;
      if (room.players.has(botId)) continue;

      room.players.set(botId, {
        userId: botId,
        username: spec.name,
        isGuest: true,
        isBot: true,
        isHost: false,
        isReady: true,
        state: 'ready',
        customization: {
          barfColor: spec.barfColor,
          paniColor: spec.paniColor,
        },
        connected: true,
        joinedAt: Date.now() + i,
      });
      existingBots += 1;
    }

    return this.toRoomInfo(room);
  }

  removeOneBot(roomCodeRaw: string): string | null {
    const room = this.roomsByCode.get(roomCodeRaw.trim().toUpperCase());
    if (!room) return null;
    for (const [id, player] of room.players.entries()) {
      if (player.isBot) {
        room.players.delete(id);
        return id;
      }
    }
    return null;
  }

  setPlayerReady(userId: string, isReady: boolean): RoomInfo {
    const room = this.requireRoomForUser(userId);
    if (room.status !== 'waiting' && room.status !== 'finished') {
      throw new RoomError('INVALID_ROOM_STATE', 'Cannot change ready status during active match');
    }
    const player = room.players.get(userId);
    if (!player) {
      throw new RoomError('NOT_IN_ROOM', 'Player is not in room');
    }
    const nextReady = player.isHost ? true : isReady;
    player.isReady = nextReady;
    player.state = nextReady ? 'ready' : 'waiting';
    return this.toRoomInfo(room);
  }

  updateSettings(
    userId: string,
    visibility: RoomVisibility | undefined,
    partial: Partial<RoomSettings>,
  ): RoomInfo {
    const room = this.requireRoomForUser(userId);
    if (room.hostId !== userId) {
      throw new RoomError('FORBIDDEN', 'Only the room host can update settings');
    }
    if (room.status !== 'waiting' && room.status !== 'finished') {
      throw new RoomError('INVALID_ROOM_STATE', 'Cannot update settings while match is running');
    }
    if (visibility) {
      room.visibility = visibility;
    }
    room.settings = {
      ...room.settings,
      ...partial,
    };
    room.settings.maxPlayers = Math.min(
      gameConfig.maxPlayers,
      Math.max(room.players.size, Math.max(gameConfig.minPlayers, room.settings.maxPlayers)),
    );
    room.settings.minPlayers = Math.min(
      room.settings.maxPlayers,
      Math.max(2, room.settings.minPlayers),
    );
    return this.toRoomInfo(room);
  }

  updatePlayerCustomization(
    userId: string,
    customization: Partial<MascotCustomization>,
  ): RoomInfo | null {
    const code = this.userRoomMap.get(userId);
    if (!code) return null;
    const room = this.roomsByCode.get(code);
    if (!room) return null;
    const player = room.players.get(userId);
    if (!player) return null;
    if (customization.barfColor) player.customization.barfColor = customization.barfColor;
    if (customization.paniColor) player.customization.paniColor = customization.paniColor;
    return this.toRoomInfo(room);
  }

  updatePlayerUsername(userId: string, username: string): RoomInfo | null {
    const code = this.userRoomMap.get(userId);
    if (!code) return null;
    const room = this.roomsByCode.get(code);
    if (!room) return null;
    const player = room.players.get(userId);
    if (!player) return null;
    player.username = username;
    return this.toRoomInfo(room);
  }

  setPlayerConnected(userId: string, connected: boolean): RoomInfo | null {
    const code = this.userRoomMap.get(userId);
    if (!code) return null;
    const room = this.roomsByCode.get(code);
    if (!room) return null;
    const player = room.players.get(userId);
    if (!player) return null;
    player.connected = connected;
    return this.toRoomInfo(room);
  }

  getRoomByCode(roomCode: string): RoomInfo | null {
    const room = this.roomsByCode.get(roomCode.trim().toUpperCase());
    return room ? this.toRoomInfo(room) : null;
  }

  getInternalRoom(roomCode: string): InternalRoom | null {
    return this.roomsByCode.get(roomCode.trim().toUpperCase()) ?? null;
  }

  getRoomCodeForUser(userId: string): string | null {
    return this.userRoomMap.get(userId) ?? null;
  }

  getPublicRooms(): PublicRoomSummary[] {
    const list: PublicRoomSummary[] = [];
    for (const room of this.roomsByCode.values()) {
      if (room.visibility !== 'public' || room.status === 'closed') continue;
      const host = room.players.get(room.hostId);
      list.push({
        id: room.id,
        roomCode: room.roomCode,
        hostUsername: host?.username ?? 'Public Host',
        playerCount: room.players.size,
        maxPlayers: room.settings.maxPlayers,
        status: room.status,
        mapId: room.settings.mapId,
        matchDurationSec: room.settings.matchDurationSec,
      });
    }
    return list.sort((a, b) => b.playerCount - a.playerCount);
  }

  getAllInternalRooms(): InternalRoom[] {
    return Array.from(this.roomsByCode.values())
      .filter((r) => r.status !== 'closed')
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  forceCloseRoom(roomCodeRaw: string): { roomCode: string; playerIds: string[] } | null {
    const roomCode = roomCodeRaw.trim().toUpperCase();
    const room = this.roomsByCode.get(roomCode);
    if (!room) return null;
    const playerIds = Array.from(room.players.keys());
    for (const userId of playerIds) {
      this.userRoomMap.delete(userId);
    }
    room.players.clear();
    room.autoStartAt = null;
    room.status = 'closed';
    this.roomsByCode.delete(roomCode);
    return { roomCode, playerIds };
  }

  setRoomStatus(roomCode: string, status: RoomStatus): RoomInfo | null {
    const room = this.roomsByCode.get(roomCode);
    if (!room) return null;
    room.status = status;
    return this.toRoomInfo(room);
  }

  resetRoomToWaiting(roomCode: string): RoomInfo | null {
    const room = this.roomsByCode.get(roomCode);
    if (!room) return null;
    room.status = 'waiting';
    room.autoStartAt = null;
    for (const player of room.players.values()) {
      if (!player.connected) {
        room.players.delete(player.userId);
        this.userRoomMap.delete(player.userId);
        continue;
      }
      const nextReady = player.isHost;
      player.isReady = nextReady;
      player.state = nextReady ? 'ready' : 'waiting';
    }
    if (room.players.size === 0) {
      if (room.visibility === 'public') {
        room.hostId = '';
        return this.toRoomInfo(room);
      }
      room.status = 'closed';
      this.roomsByCode.delete(roomCode);
      return null;
    }
    if (!room.players.has(room.hostId)) {
      const nextHost = Array.from(room.players.values()).sort((a, b) => a.joinedAt - b.joinedAt)[0];
      if (nextHost) {
        room.hostId = nextHost.userId;
        nextHost.isHost = true;
        nextHost.isReady = true;
        nextHost.state = 'ready';
      }
    }
    return this.toRoomInfo(room);
  }

  setAutoStartAt(roomCode: string, autoStartAt: number | null): void {
    const room = this.roomsByCode.get(roomCode);
    if (room) room.autoStartAt = autoStartAt;
  }

  /** Returns true iff every non-host player in the room is marked Ready (not Waiting). */
  areAllPlayersReady(room: InternalRoom): boolean {
    for (const player of room.players.values()) {
      if (player.isHost) continue;
      if (!player.isReady || player.state !== 'ready') {
        return false;
      }
    }
    return true;
  }

  canAutoStart(room: InternalRoom): boolean {
    if (room.status !== 'waiting' && !(room.visibility === 'public' && room.status === 'finished')) {
      return false;
    }
    const connectedCount = Array.from(room.players.values()).filter((p) => p.connected).length;
    if (connectedCount < room.settings.minPlayers) return false;
    return this.areAllPlayersReady(room);
  }

  validateMatchStart(roomCode: string, requesterId: string): InternalRoom {
    const room = this.roomsByCode.get(roomCode);
    if (!room) throw new RoomError('ROOM_NOT_FOUND', 'Room does not exist');
    if (room.hostId !== requesterId) {
      throw new RoomError('FORBIDDEN', 'Only the room host can start the match');
    }
    if (room.status !== 'waiting' && room.status !== 'finished') {
      throw new RoomError('INVALID_ROOM_STATE', 'Room is not ready to start');
    }
    const connectedCount = Array.from(room.players.values()).filter((p) => p.connected).length;
    if (connectedCount < room.settings.minPlayers) {
      throw new RoomError(
        'NOT_ENOUGH_PLAYERS',
        `At least ${room.settings.minPlayers} players are required to start`,
      );
    }
    if (!this.areAllPlayersReady(room)) {
      throw new RoomError(
        'PLAYERS_NOT_READY',
        'Cannot start while any player is Waiting — all players must be Ready',
      );
    }
    if (room.players.size > room.settings.maxPlayers) {
      throw new RoomError('ROOM_FULL', 'Room exceeds maximum player capacity');
    }
    return room;
  }

  private requireRoomForUser(userId: string): InternalRoom {
    const code = this.userRoomMap.get(userId);
    if (!code) throw new RoomError('NOT_IN_ROOM', 'You are not currently in a room');
    const room = this.roomsByCode.get(code);
    if (!room) throw new RoomError('ROOM_NOT_FOUND', 'Room no longer exists');
    return room;
  }

  toRoomInfo(room: InternalRoom): RoomInfo {
    return {
      id: room.id,
      roomCode: room.roomCode,
      hostId: room.hostId,
      visibility: room.visibility,
      status: room.status,
      settings: { ...room.settings },
      players: Array.from(room.players.values()).sort((a, b) => a.joinedAt - b.joinedAt),
      autoStartAt: room.autoStartAt,
      createdAt: room.createdAt.toISOString(),
    };
  }
}
