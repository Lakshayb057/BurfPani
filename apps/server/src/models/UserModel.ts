import mongoose, { Schema, type Document } from 'mongoose';
import type { MascotColorId, UserRole } from '@barf-pani/shared';

export interface UserDocument extends Document {
  username: string;
  email?: string;
  passwordHash?: string;
  role: UserRole;
  isActive: boolean;
  tokenVersion: number;
  passwordChangedAt?: Date;
  profile: {
    avatar?: string;
    createdAt: Date;
  };
  customization: {
    barfColor: MascotColorId;
    paniColor: MascotColorId;
  };
  statistics: {
    matchesPlayed: number;
    matchesWon: number;
    totalFreezes: number;
    totalRescues: number;
    totalSurvivals: number;
    totalScore: number;
    mvpCount: number;
  };
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<UserDocument>(
  {
    username: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true },
    passwordHash: { type: String, select: false },
    role: {
      type: String,
      enum: ['player', 'moderator', 'admin', 'superadmin'],
      default: 'player',
      required: true,
    },
    isActive: { type: Boolean, default: true, required: true },
    tokenVersion: { type: Number, default: 0, required: true },
    passwordChangedAt: { type: Date },
    profile: {
      avatar: { type: String },
      createdAt: { type: Date, default: Date.now },
    },
    customization: {
      barfColor: { type: String, default: 'red' },
      paniColor: { type: String, default: 'blue' },
    },
    statistics: {
      matchesPlayed: { type: Number, default: 0 },
      matchesWon: { type: Number, default: 0 },
      totalFreezes: { type: Number, default: 0 },
      totalRescues: { type: Number, default: 0 },
      totalSurvivals: { type: Number, default: 0 },
      totalScore: { type: Number, default: 0 },
      mvpCount: { type: Number, default: 0 },
    },
  },
  { timestamps: true },
);

userSchema.index({ username: 1 }, { unique: true });
userSchema.index({ email: 1 }, { unique: true, sparse: true });

export const UserModel = mongoose.model<UserDocument>('User', userSchema);
