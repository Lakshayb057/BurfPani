import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface RoomDocument extends Document {
  roomCode: string;
  hostId: string;
  visibility: 'public' | 'private';
  maxPlayers: number;
  minPlayers: number;
  status: 'created' | 'waiting' | 'starting' | 'playing' | 'finished' | 'closed';
  settings: {
    matchDurationSec: number;
    chaserRatio: number;
    mapId: string;
  };
  createdAt: Date;
}

const roomSchema = new Schema<RoomDocument>({
  roomCode: { type: String, required: true },
  hostId: { type: String, required: true },
  visibility: { type: String, enum: ['public', 'private'], default: 'private' },
  maxPlayers: { type: Number, default: 12 },
  minPlayers: { type: Number, default: 3 },
  status: {
    type: String,
    enum: ['created', 'waiting', 'starting', 'playing', 'finished', 'closed'],
    default: 'waiting',
  },
  settings: {
    matchDurationSec: { type: Number, default: 180 },
    chaserRatio: { type: Number, default: 0.3 },
    mapId: { type: String, default: 'random' },
  },
  createdAt: { type: Date, default: Date.now },
});

roomSchema.index({ roomCode: 1 }, { unique: true });
roomSchema.index({ status: 1, visibility: 1 });

export const RoomModel = mongoose.model<RoomDocument>('Room', roomSchema);

export interface MatchDocument extends Document {
  matchId: string;
  roomCode: string;
  roomId?: Types.ObjectId;
  mapId: string;
  startedAt: Date;
  endedAt?: Date;
  durationSec: number;
  elapsedSec: number;
  winningTeam?: 'barf' | 'pani';
  reason?: 'timer_expired' | 'all_runners_frozen';
  players: {
    userId: string;
    username: string;
    isGuest: boolean;
    team: 'barf' | 'pani';
    color: string;
    freezes: number;
    uniqueFreezes: number;
    rescues: number;
    survived: boolean;
    disconnected: boolean;
    score: number;
    isMvpChaser: boolean;
    isWinner: boolean;
  }[];
  mvpChaserId?: string;
  mvpChaserName?: string;
}

const matchSchema = new Schema<MatchDocument>({
  matchId: { type: String, required: true, unique: true },
  roomCode: { type: String, required: true },
  roomId: { type: Schema.Types.ObjectId, ref: 'Room' },
  mapId: { type: String, required: true },
  startedAt: { type: Date, required: true },
  endedAt: { type: Date },
  durationSec: { type: Number, required: true },
  elapsedSec: { type: Number, default: 0 },
  winningTeam: { type: String, enum: ['barf', 'pani'] },
  reason: { type: String, enum: ['timer_expired', 'all_runners_frozen'] },
  players: [
    {
      userId: { type: String, required: true },
      username: { type: String, required: true },
      isGuest: { type: Boolean, default: false },
      team: { type: String, enum: ['barf', 'pani'], required: true },
      color: { type: String, required: true },
      freezes: { type: Number, default: 0 },
      uniqueFreezes: { type: Number, default: 0 },
      rescues: { type: Number, default: 0 },
      survived: { type: Boolean, default: false },
      disconnected: { type: Boolean, default: false },
      score: { type: Number, default: 0 },
      isMvpChaser: { type: Boolean, default: false },
      isWinner: { type: Boolean, default: false },
    },
  ],
  mvpChaserId: { type: String },
  mvpChaserName: { type: String },
});

matchSchema.index({ roomCode: 1, startedAt: -1 });
matchSchema.index({ 'players.userId': 1 });

export const MatchModel = mongoose.model<MatchDocument>('Match', matchSchema);

export interface MatchEventDocument extends Document {
  matchId: string;
  eventType: 'freeze' | 'rescue' | 'disconnect' | 'reconnect';
  actorId: string;
  actorName: string;
  targetId?: string;
  targetName?: string;
  timestamp: Date;
}

const matchEventSchema = new Schema<MatchEventDocument>({
  matchId: { type: String, required: true },
  eventType: {
    type: String,
    enum: ['freeze', 'rescue', 'disconnect', 'reconnect'],
    required: true,
  },
  actorId: { type: String, required: true },
  actorName: { type: String, required: true },
  targetId: { type: String },
  targetName: { type: String },
  timestamp: { type: Date, default: Date.now },
});

matchEventSchema.index({ matchId: 1, timestamp: 1 });

export const MatchEventModel = mongoose.model<MatchEventDocument>('MatchEvent', matchEventSchema);

export interface MapDocument extends Document<string> {
  _id: string;
  name: string;
  description: string;
  dimensions: { width: number; height: number };
  assetPath: string;
  collisionData: object;
  isActive: boolean;
}

const mapSchema = new Schema<MapDocument>({
  _id: { type: String, required: true },
  name: { type: String, required: true },
  description: { type: String, required: true },
  dimensions: {
    width: { type: Number, required: true },
    height: { type: Number, required: true },
  },
  assetPath: { type: String, required: true },
  collisionData: { type: Schema.Types.Mixed, required: true },
  isActive: { type: Boolean, default: true },
});

mapSchema.index({ isActive: 1 });

export const MapModel = mongoose.model<MapDocument>('Map', mapSchema);
