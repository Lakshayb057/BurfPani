import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ path: '../../.env' });
dotenv.config();

const DEV_JWT_DEFAULT = 'dev-barf-pani-super-secret-change-in-production';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    CORS_ORIGIN: z.string().default('http://localhost:5173'),
    JWT_SECRET: z.string().min(8).default(DEV_JWT_DEFAULT),
    COOKIE_SECURE: z
      .enum(['true', 'false', 'auto'])
      .default('auto'),
    STORAGE_MODE: z.enum(['memory', 'database']).default('memory'),
    MONGO_URI: z.string().default('mongodb://localhost:27017/barf_pani'),
    REDIS_URL: z.string().optional(),
    MATCH_DURATION_SEC: z.coerce.number().int().positive().default(180),
    LOBBY_COUNTDOWN_SEC: z.coerce.number().int().positive().default(5),
    MAX_PLAYERS_PER_ROOM: z.coerce
      .number()
      .int()
      .default(12)
      .transform((v) => Math.min(12, Math.max(4, v))),
    MIN_PLAYERS_PER_ROOM: z.coerce
      .number()
      .int()
      .default(4)
      .transform((v) => Math.min(12, Math.max(4, v))),
    CHASER_RATIO: z.coerce.number().min(0.1).max(0.5).default(0.3),
    RECONNECT_GRACE_SEC: z.coerce.number().int().positive().default(20),
    MOVE_SPEED: z.coerce.number().positive().default(235),
    TICK_RATE: z.coerce.number().int().min(10).max(60).default(30),
    SNAPSHOT_RATE: z.coerce.number().int().min(10).max(30).default(20),
    TURN_URLS: z.string().optional(),
    TURN_USERNAME: z.string().optional(),
    TURN_CREDENTIAL: z.string().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.NODE_ENV === 'production') {
      if (val.JWT_SECRET === DEV_JWT_DEFAULT || val.JWT_SECRET.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_SECRET'],
          message:
            'In production, JWT_SECRET must be at least 32 characters and must not use the dev placeholder.',
        });
      }
    }
  });

export const env = envSchema.parse(process.env);
