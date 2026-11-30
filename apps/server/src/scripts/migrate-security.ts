import 'dotenv/config';
import { env } from '../config/env.js';
import { MongoStorage } from '../repositories/MongoStorage.js';
import { UserModel } from '../models/UserModel.js';
import {
  PasswordResetTokenModel,
  RefreshTokenModel,
} from '../models/AuthSecurityModels.js';

/**
 * One-time safe migration helper for MongoDB deployments:
 * - Backfills role, isActive, and tokenVersion defaults on pre-existing User documents
 * - Synchronizes unique & TTL indexes on User, RefreshToken, and PasswordResetToken
 *
 * Legacy bcrypt ($2a$/$2b$) password hashes are preserved untouched and automatically
 * rehashed to Argon2id on each user's next successful login.
 */
async function main() {
  if (env.STORAGE_MODE !== 'database') {
    console.log('[Migration] STORAGE_MODE is not "database"; skipping MongoDB migration.');
    return;
  }

  const storage = new MongoStorage(env.MONGO_URI);
  await storage.init();

  const backfill = await UserModel.updateMany(
    {
      $or: [
        { role: { $exists: false } },
        { isActive: { $exists: false } },
        { tokenVersion: { $exists: false } },
      ],
    },
    [
      {
        $set: {
          role: { $ifNull: ['$role', 'player'] },
          isActive: { $ifNull: ['$isActive', true] },
          tokenVersion: { $ifNull: ['$tokenVersion', 0] },
        },
      },
    ],
  );

  await Promise.all([
    UserModel.syncIndexes(),
    RefreshTokenModel.syncIndexes(),
    PasswordResetTokenModel.syncIndexes(),
  ]);

  console.log(
    `[Migration] Backfilled ${backfill.modifiedCount} user(s) and synchronized security indexes.`,
  );
  await storage.close();
}

void main();
