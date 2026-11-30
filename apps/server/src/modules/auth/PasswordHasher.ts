import crypto from 'node:crypto';
import argon2 from 'argon2';
import bcrypt from 'bcryptjs';

/**
 * OWASP-aligned Argon2id configuration tuned safely for 512 MB production containers.
 * argon2.hash automatically generates a unique cryptographically secure random salt.
 */
export const ARGON2_OPTIONS = {
  type: 2 as const, // argon2id (argon2.argon2id === 2)
  memoryCost: 19456, // 19 MiB
  timeCost: 3,
  parallelism: 1,
  hashLength: 32,
  raw: false as const,
};

// Precomputed dummy Argon2id hash used to equalize verification timing when user does not exist
const DUMMY_ARGON2_HASH =
  '$argon2id$v=19$m=19456,t=3,p=1$YWFhYWFhYWFhYWFhYWFhYQ$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

export async function hashPassword(plaintext: string): Promise<string> {
  return argon2.hash(plaintext, ARGON2_OPTIONS);
}

export async function verifyPassword(
  plaintext: string,
  storedHash?: string | null,
): Promise<{ valid: boolean; needsRehash: boolean }> {
  if (!storedHash) {
    try {
      await argon2.verify(DUMMY_ARGON2_HASH, plaintext);
    } catch {
      // ignore timing dummy errors
    }
    return { valid: false, needsRehash: false };
  }

  if (storedHash.startsWith('$argon2')) {
    try {
      const valid = await argon2.verify(storedHash, plaintext);
      if (!valid) return { valid: false, needsRehash: false };
      return {
        valid: true,
        needsRehash: argon2.needsRehash(storedHash, ARGON2_OPTIONS),
      };
    } catch {
      return { valid: false, needsRehash: false };
    }
  }

  // Transparent backwards-compatible verification for legacy bcryptjs records ($2a$ / $2b$ / $2y$)
  if (
    storedHash.startsWith('$2a$') ||
    storedHash.startsWith('$2b$') ||
    storedHash.startsWith('$2y$')
  ) {
    const valid = await bcrypt.compare(plaintext, storedHash);
    return { valid, needsRehash: valid };
  }

  return { valid: false, needsRehash: false };
}

export function generateSecureToken(byteLength = 48): string {
  return crypto.randomBytes(byteLength).toString('base64url');
}

export function hashOpaqueToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');
}
