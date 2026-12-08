import { z } from 'zod';
import { GAME_CONFIG_DEFAULTS } from '../simulation/config.js';

export const mascotColorSchema = z.enum([
  'blue',
  'red',
  'green',
  'yellow',
  'purple',
  'pink',
  'orange',
  'cyan',
]);

export const mapIdOrRandomSchema = z.enum([
  'city_street',
  'city_road_only',
  'jungle_safari',
  'tropical_jungle',
  'fun_park',
  'carnival_fun_park',
  'ice_valley',
  'frozen_glacier',
  'mohalla_playground',
  'random',
]);

export const USERNAME_ALLOWED_REGEX = /^[a-zA-Z0-9_@.\-!#$%&*]+$/;

export const usernameRuleSchema = z
  .string()
  .trim()
  .min(8, 'Username must be at least 8 characters')
  .max(24, 'Username must be at most 24 characters')
  .regex(
    USERNAME_ALLOWED_REGEX,
    'Username may only contain letters, numbers, and optional special characters (_ @ . - ! # $ % & *)',
  );

export const passwordRuleSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters')
  .regex(/[a-zA-Z]/, 'Password must include at least one letter')
  .regex(/[0-9]/, 'Password must include at least one number');

export const registerSchema = z
  .object({
    username: usernameRuleSchema,
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email('Invalid email address')
      .optional()
      .or(z.literal('')),
    password: passwordRuleSchema,
  })
  .strict();

export const loginSchema = z
  .object({
    usernameOrEmail: z.string().trim().min(1, 'Username or email is required').max(128),
    password: z.string().min(1, 'Password is required').max(128),
  })
  .strict();

export const guestAuthSchema = z
  .object({
    username: z
      .string()
      .trim()
      .min(2, 'Display name must be at least 2 characters')
      .max(20, 'Display name must be at most 20 characters')
      .regex(/^[a-zA-Z0-9_ ]+$/, 'Display name may only contain letters, numbers, spaces, and _'),
  })
  .strict();

export const forgotPasswordSchema = z
  .object({
    usernameOrEmail: z.string().trim().min(1, 'Username or email is required').max(128),
  })
  .strict();

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(20, 'Reset token is invalid').max(256),
    newPassword: passwordRuleSchema,
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required').max(128),
    newPassword: passwordRuleSchema,
  })
  .strict();

export const updateProfileSchema = z
  .object({
    username: usernameRuleSchema.optional(),
    avatar: z.string().max(64).optional(),
  })
  .strict();

export const adminUpdateUserAccessSchema = z
  .object({
    role: z.enum(['player', 'moderator', 'admin']).optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((v) => v.role !== undefined || v.isActive !== undefined, {
    message: 'At least one field (role or isActive) is required',
  });

export const adminSpeedBoostSchema = z
  .object({
    team: z.enum(['barf', 'pani']),
  })
  .strict();

export const adminForceEndSchema = z
  .object({
    winningTeam: z.enum(['barf', 'pani']),
  })
  .strict();

export const adminBulkDeleteSchema = z
  .object({
    ids: z.array(z.string().trim().min(1)).min(1, 'Select at least one record').max(200),
  })
  .strict();

export const customizationSchema = z.object({
  barfColor: mascotColorSchema.optional(),
  paniColor: mascotColorSchema.optional(),
});

export const roomSettingsPartialSchema = z.object({
  matchDurationSec: z
    .number()
    .int()
    .min(60)
    .max(600)
    .optional(),
  lobbyCountdownSec: z.number().int().min(3).max(15).optional(),
  maxPlayers: z
    .number()
    .int()
    .min(GAME_CONFIG_DEFAULTS.MIN_PLAYERS)
    .max(GAME_CONFIG_DEFAULTS.MAX_PLAYERS)
    .optional(),
  minPlayers: z
    .number()
    .int()
    .min(GAME_CONFIG_DEFAULTS.MIN_PLAYERS)
    .max(GAME_CONFIG_DEFAULTS.MAX_PLAYERS)
    .optional(),
  chaserRatio: z.number().min(0.15).max(0.5).optional(),
  mapId: mapIdOrRandomSchema.optional(),
});

export const roomCreateSchema = z.object({
  visibility: z.enum(['public', 'private']).default('private'),
  settings: roomSettingsPartialSchema.optional(),
});

export const roomJoinSchema = z.object({
  roomCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{6}$/, 'Room code must be 6 alphanumeric characters'),
});

export const roomUpdateSettingsSchema = z.object({
  visibility: z.enum(['public', 'private']).optional(),
  settings: roomSettingsPartialSchema,
});

export const matchmakingJoinSchema = z.object({
  mapId: mapIdOrRandomSchema.optional(),
});

export const playerInputSchema = z.object({
  seq: z.number().int().nonnegative(),
  dx: z.number().finite().min(-1.5).max(1.5),
  dy: z.number().finite().min(-1.5).max(1.5),
  dtMs: z.number().finite().min(0).max(200),
  clientTime: z.number().finite(),
});
