import type {
  ChaserLeaderboardEntry,
  GameStateSnapshot,
  MapId,
  MascotCustomization,
  MatchResultsPayload,
  PlayerInputPayload,
  RoomInfo,
  RoomSettings,
  RoomVisibility,
  Team,
} from './game.js';

export interface RoomCreatePayload {
  visibility: RoomVisibility;
  settings?: Partial<RoomSettings>;
}

export interface RoomJoinPayload {
  roomCode: string;
}

export interface RoomReadyPayload {
  isReady: boolean;
}

export interface RoomUpdateSettingsPayload {
  visibility?: RoomVisibility;
  settings: Partial<RoomSettings>;
}

export interface MatchmakingJoinPayload {
  mapId?: MapId | 'random';
}

export interface ClientToServerEvents {
  'room:create': (
    payload: RoomCreatePayload,
    ack?: (res: { ok: true; room: RoomInfo } | { ok: false; error: string; code: string }) => void,
  ) => void;
  'room:join': (
    payload: RoomJoinPayload,
    ack?: (res: { ok: true; room: RoomInfo } | { ok: false; error: string; code: string }) => void,
  ) => void;
  'room:leave': (
    ack?: (res: { ok: true } | { ok: false; error: string }) => void,
  ) => void;
  'room:ready': (payload: RoomReadyPayload) => void;
  'room:start': (
    ack?: (res: { ok: true } | { ok: false; error: string; code: string }) => void,
  ) => void;
  'room:update_settings': (
    payload: RoomUpdateSettingsPayload,
    ack?: (res: { ok: true; room: RoomInfo } | { ok: false; error: string }) => void,
  ) => void;
  'matchmaking:join': (
    payload: MatchmakingJoinPayload,
    ack?: (res: { ok: true; room: RoomInfo } | { ok: false; error: string; code: string }) => void,
  ) => void;
  'matchmaking:leave': () => void;
  'player:input': (payload: PlayerInputPayload) => void;
  'player:heartbeat': (
    payload: { clientTime: number },
    ack?: (res: { serverTime: number }) => void,
  ) => void;
  'player:reconnect': (
    payload: { roomCode: string },
    ack?: (
      res:
        | { ok: true; room: RoomInfo; snapshot?: GameStateSnapshot }
        | { ok: false; error: string; code: string },
    ) => void,
  ) => void;
  'player:customize': (payload: Partial<MascotCustomization>) => void;
  'voice:join': (
    payload: { roomCode: string },
    ack?: (res: { ok: true; peers: { userId: string; username: string }[] } | { ok: false; error: string }) => void,
  ) => void;
  'voice:leave': (payload: { roomCode: string }) => void;
  'voice:offer': (payload: { targetUserId: string; sdp: unknown }) => void;
  'voice:answer': (payload: { targetUserId: string; sdp: unknown }) => void;
  'voice:ice': (payload: { targetUserId: string; candidate: unknown }) => void;
  'voice:state': (payload: { muted: boolean; speaking: boolean }) => void;
}

export interface ServerToClientEvents {
  'room:created': (room: RoomInfo) => void;
  'room:joined': (room: RoomInfo) => void;
  'room:update': (room: RoomInfo) => void;
  'room:error': (payload: { code: string; message: string }) => void;
  'game:countdown': (payload: {
    roomCode: string;
    secondsRemaining: number;
    mapId: MapId;
    assignments: { userId: string; team: Team }[];
  }) => void;
  'game:start': (snapshot: GameStateSnapshot) => void;
  'game:state': (snapshot: GameStateSnapshot) => void;
  'player:moved': (payload: {
    userId: string;
    x: number;
    y: number;
    vx: number;
    vy: number;
    seq: number;
  }) => void;
  'player:frozen': (payload: {
    matchId: string;
    runnerId: string;
    runnerName: string;
    chaserId: string;
    chaserName: string;
    isUniqueFreeze: boolean;
    pointsAwarded: number;
    timestamp: string;
  }) => void;
  'player:rescued': (payload: {
    matchId: string;
    runnerId: string;
    runnerName: string;
    rescuerId: string;
    rescuerName: string;
    pointsAwarded: number;
    timestamp: string;
  }) => void;
  'player:disconnected': (payload: {
    userId: string;
    username: string;
    gracePeriodSec: number;
  }) => void;
  'player:reconnected': (payload: {
    userId: string;
    username: string;
  }) => void;
  'game:timer': (payload: { remainingSec: number }) => void;
  'game:leaderboard': (entries: ChaserLeaderboardEntry[]) => void;
  'game:end': (payload: {
    matchId: string;
    winningTeam: Team;
    reason: 'timer_expired' | 'all_runners_frozen';
  }) => void;
  'game:results': (results: MatchResultsPayload) => void;
  'voice:peer_joined': (payload: { userId: string; username: string }) => void;
  'voice:peer_left': (payload: { userId: string }) => void;
  'voice:offer': (payload: { fromUserId: string; sdp: unknown }) => void;
  'voice:answer': (payload: { fromUserId: string; sdp: unknown }) => void;
  'voice:ice': (payload: { fromUserId: string; candidate: unknown }) => void;
  'voice:peer_state': (payload: { userId: string; muted: boolean; speaking: boolean }) => void;
}
