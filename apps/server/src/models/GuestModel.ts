import mongoose, { Schema, type Document } from 'mongoose';
import type { MascotColorId } from '@barf-pani/shared';

export interface GuestDocument extends Document {
  guestId: string;
  username: string;
  usernameLower: string;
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

const guestSchema = new Schema<GuestDocument>(
  {
    guestId: { type: String, required: true, unique: true, index: true },
    username: { type: String, required: true, trim: true },
    usernameLower: { type: String, required: true, unique: true, lowercase: true, trim: true },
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

export const GuestModel = mongoose.model<GuestDocument>('GuestPlayer', guestSchema);
