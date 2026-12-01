import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { io as createSocketClient } from 'socket.io-client';
import { createApp, type AppInstance } from '../app.js';
import {
  hashOpaqueToken,
  hashPassword,
  verifyPassword,
} from '../modules/auth/PasswordHasher.js';
import { MemoryStorage } from '../repositories/MemoryStorage.js';

function parseCookies(setCookieHeaders: string[] | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  for (const header of setCookieHeaders ?? []) {
    const [pair] = header.split(';');
    const eqIdx = pair.indexOf('=');
    if (eqIdx > 0) {
      result[pair.slice(0, eqIdx).trim()] = decodeURIComponent(pair.slice(eqIdx + 1).trim());
    }
  }
  return result;
}

function buildCookieHeader(cookies: Record<string, string>): string {
  return Object.entries(cookies)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('; ');
}

function containsSensitiveKey(obj: unknown, depth = 0): boolean {
  if (!obj || typeof obj !== 'object' || depth > 8) return false;
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (k === 'passwordHash' || k === 'tokenVersion' || k === 'refreshToken') {
      return true;
    }
    if (typeof v === 'object' && v !== null && containsSensitiveKey(v, depth + 1)) {
      return true;
    }
  }
  return false;
}

describe('Complete Authentication Security Audit & Encryption Verification', () => {
  let appInstance: AppInstance;
  let storage: MemoryStorage;
  let baseUrl: string;
  let lastDispatchedResetToken: string | null = null;

  beforeAll(async () => {
    storage = new MemoryStorage();
    appInstance = createApp({ storage, enableRateLimit: false });
    appInstance.authService.setPasswordResetHook((evt) => {
      lastDispatchedResetToken = evt.resetToken;
    });
    await storage.init();
    await new Promise<void>((resolve) => {
      appInstance.httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = appInstance.httpServer.address();
    if (!addr || typeof addr === 'string') throw new Error('Failed to bind security test server');
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    appInstance.io.close();
    appInstance.httpServer.closeAllConnections?.();
    appInstance.httpServer.close();
    await storage.close();
  });

  it('hashes passwords with Argon2id, unique salts, and migrates legacy bcrypt hashes cleanly', async () => {
    const h1 = await hashPassword('StrongPass1!');
    const h2 = await hashPassword('StrongPass1!');
    expect(h1.startsWith('$argon2id$')).toBe(true);
    expect(h2.startsWith('$argon2id$')).toBe(true);
    expect(h1).not.toBe(h2); // Unique cryptographic salt per password

    const ok = await verifyPassword('StrongPass1!', h1);
    const bad = await verifyPassword('WrongPass1!', h1);
    expect(ok.valid).toBe(true);
    expect(bad.valid).toBe(false);

    // Seed legacy bcrypt user & verify transparent Argon2id upgrade on login
    const legacyHash = await bcrypt.hash('LegacyPass1', 10);
    const legacyUser = await storage.createUser({
      username: 'Legacy_User1',
      email: 'legacy@example.com',
      passwordHash: legacyHash,
    });

    const loginRes = await request(appInstance.app)
      .post('/api/auth/login')
      .send({ usernameOrEmail: 'LEGACY@EXAMPLE.COM', password: 'LegacyPass1' })
      .expect(200);
    expect(loginRes.body.token).toBeTruthy();

    const upgradedAuthRecord = await storage.findUserAuthRecordById(legacyUser.id);
    expect(upgradedAuthRecord?.passwordHash?.startsWith('$argon2id$')).toBe(true);
  });

  it('never leaks passwordHash in API or repository responses and enforces CSRF + refresh token rotation', async () => {
    const reg = await request(appInstance.app)
      .post('/api/auth/register')
      .send({
        username: 'Secure_Player1',
        email: '  Secure.User@Example.COM  ',
        password: 'MyPassword99',
      })
      .expect(201);

    expect(containsSensitiveKey(reg.body)).toBe(false);
    expect(reg.body.user.email).toBe('secure.user@example.com');
    expect(reg.body.user.role).toBe('player');

    const storedAuth = await storage.findUserAuthRecordById(reg.body.user.id);
    expect(storedAuth?.passwordHash?.startsWith('$argon2id$')).toBe(true);
    expect(storedAuth?.passwordHash).not.toContain('MyPassword99');

    const safeProfile = await storage.findUserById(reg.body.user.id);
    expect(safeProfile?.passwordHash).toBeUndefined();

    const setCookies = reg.headers['set-cookie'] as string[] | undefined;
    expect(setCookies?.some((c) => c.includes('barf_pani_refresh=') && c.includes('HttpOnly'))).toBe(true);

    const cookies = parseCookies(setCookies);
    const refreshRaw = cookies.barf_pani_refresh;
    const csrfToken = cookies.barf_pani_csrf;
    expect(refreshRaw).toBeTruthy();
    expect(csrfToken).toBeTruthy();

    // Missing CSRF header must be blocked (403)
    await request(appInstance.app)
      .post('/api/auth/refresh')
      .set('Cookie', buildCookieHeader(cookies))
      .expect(403);

    // Valid CSRF + refresh cookie rotates token & returns fresh access token
    const ref1 = await request(appInstance.app)
      .post('/api/auth/refresh')
      .set('Cookie', buildCookieHeader(cookies))
      .set('X-CSRF-Token', csrfToken)
      .expect(200);
    expect(ref1.body.token).toBeTruthy();
    expect(containsSensitiveKey(ref1.body)).toBe(false);

    // Replaying already-rotated old refresh cookie detects token reuse and revokes session family
    const nextCookies = parseCookies(ref1.headers['set-cookie'] as string[] | undefined);
    await request(appInstance.app)
      .post('/api/auth/refresh')
      .set('Cookie', buildCookieHeader(cookies))
      .set('X-CSRF-Token', csrfToken)
      .expect(401);

    // Subsequent attempt using the descendant cookie fails because family was revoked
    await request(appInstance.app)
      .post('/api/auth/refresh')
      .set('Cookie', buildCookieHeader(nextCookies))
      .set('X-CSRF-Token', nextCookies.barf_pani_csrf)
      .expect(401);

    // Old access token invalidated cleanly after family revocation bumped tokenVersion
    await request(appInstance.app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${ref1.body.token}`)
      .expect(401);
  });

  it('enforces single-use hashed password reset tokens, change-password session invalidation, and logout revocation', async () => {
    await request(appInstance.app)
      .post('/api/auth/register')
      .send({
        username: 'Recovery_User1',
        email: 'recover@example.com',
        password: 'InitialPass1',
      })
      .expect(201);

    // Non-existent user/email returns identical generic 200 without leaking enumeration info
    const unknownRes = await request(appInstance.app)
      .post('/api/auth/forgot-password')
      .send({ usernameOrEmail: 'does-not-exist@example.com' })
      .expect(200);
    const knownRes = await request(appInstance.app)
      .post('/api/auth/forgot-password')
      .send({ usernameOrEmail: 'recover@example.com' })
      .expect(200);
    expect(unknownRes.body.message).toBe(knownRes.body.message);

    // Dispatched reset token is NOT exposed in HTTP response, and is stored hashed
    expect(JSON.stringify(knownRes.body)).not.toContain(lastDispatchedResetToken ?? 'none');
    expect(lastDispatchedResetToken).toBeTruthy();
    const rawResetToken = lastDispatchedResetToken!;

    // Seed expired token directly to verify expiry rejection
    const userRecord = await storage.findUserAuthRecordByUsernameOrEmail('recover@example.com');
    await storage.createPasswordResetToken({
      userId: userRecord!.id,
      tokenHash: hashOpaqueToken('expired_reset_token_sample_123456'),
      expiresAt: new Date(Date.now() - 10_000),
    });
    await request(appInstance.app)
      .post('/api/auth/reset-password')
      .send({ token: 'expired_reset_token_sample_123456', newPassword: 'NewPassword9' })
      .expect(400);

    // Log in before reset to test old session invalidation
    const beforeLogin = await request(appInstance.app)
      .post('/api/auth/login')
      .send({ usernameOrEmail: 'Recovery_User1', password: 'InitialPass1' })
      .expect(200);
    const preResetJwt = beforeLogin.body.token as string;

    // Valid reset succeeds once, updates Argon2id hash, revokes pre-reset JWT
    await request(appInstance.app)
      .post('/api/auth/reset-password')
      .send({ token: rawResetToken, newPassword: 'UpdatedPass2' })
      .expect(200);

    // Reuse of same reset token must fail
    await request(appInstance.app)
      .post('/api/auth/reset-password')
      .send({ token: rawResetToken, newPassword: 'AnotherPass3' })
      .expect(400);

    // Pre-reset JWT & old password no longer work
    await request(appInstance.app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${preResetJwt}`)
      .expect(401);
    await request(appInstance.app)
      .post('/api/auth/login')
      .send({ usernameOrEmail: 'Recovery_User1', password: 'InitialPass1' })
      .expect(401);

    // New password logs in cleanly
    const postResetLogin = await request(appInstance.app)
      .post('/api/auth/login')
      .send({ usernameOrEmail: 'Recovery_User1', password: 'UpdatedPass2' })
      .expect(200);
    const cookies = parseCookies(postResetLogin.headers['set-cookie'] as string[] | undefined);

    // Change password rejects wrong current password and updates hash + invalidates old JWT on success
    await request(appInstance.app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${postResetLogin.body.token}`)
      .set('Cookie', buildCookieHeader(cookies))
      .set('X-CSRF-Token', cookies.barf_pani_csrf)
      .send({ currentPassword: 'WrongCurrent1', newPassword: 'FinalPass3' })
      .expect(401);

    const changeRes = await request(appInstance.app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${postResetLogin.body.token}`)
      .set('Cookie', buildCookieHeader(cookies))
      .set('X-CSRF-Token', cookies.barf_pani_csrf)
      .send({ currentPassword: 'UpdatedPass2', newPassword: 'FinalPass3' })
      .expect(200);

    // Old JWT is immediately revoked; new JWT works
    await request(appInstance.app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${postResetLogin.body.token}`)
      .expect(401);

    await request(appInstance.app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${changeRes.body.token}`)
      .expect(200);

    // Logout revokes the new JWT too
    const logoutCookies = parseCookies(changeRes.headers['set-cookie'] as string[] | undefined);
    await request(appInstance.app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${changeRes.body.token}`)
      .set('Cookie', buildCookieHeader(logoutCookies))
      .set('X-CSRF-Token', logoutCookies.barf_pani_csrf)
      .expect(200);

    await request(appInstance.app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${changeRes.body.token}`)
      .expect(401);
  });

  it('prevents mass-assignment escalation, enforces RBAC, blocks deactivated users on HTTP & Socket.IO, and sanitizes NoSQL payloads', async () => {
    const regPlayer = await request(appInstance.app)
      .post('/api/auth/register')
      .send({ username: 'Regular_User1', password: 'UserPass123' })
      .expect(201);
    const playerToken = regPlayer.body.token as string;
    const playerId = regPlayer.body.user.id as string;

    // Mass-assignment attempt to elevate own role fails strict schema validation
    await request(appInstance.app)
      .patch('/api/users/me')
      .set('Authorization', `Bearer ${playerToken}`)
      .send({ username: 'Regular_User1', role: 'admin', isActive: false })
      .expect(400);

    // NoSQL operator injection attempt in login fails cleanly
    await request(appInstance.app)
      .post('/api/auth/login')
      .send({ usernameOrEmail: { $gt: '' }, password: { $ne: '' } })
      .expect(400);

    // Player cannot call admin endpoint
    await request(appInstance.app)
      .patch(`/api/admin/users/${playerId}/access`)
      .set('Authorization', `Bearer ${playerToken}`)
      .send({ isActive: false })
      .expect(403);

    // Create admin directly in storage & authenticate
    const adminHash = await hashPassword('AdminPass123');
    await storage.createUser({
      username: 'Super_Admin1',
      email: 'admin@example.com',
      passwordHash: adminHash,
      role: 'admin',
    });
    const adminLogin = await request(appInstance.app)
      .post('/api/auth/login')
      .send({ usernameOrEmail: 'Super_Admin1', password: 'AdminPass123' })
      .expect(200);
    const adminCookies = parseCookies(adminLogin.headers['set-cookie'] as string[] | undefined);

    // Admin deactivates Regular_User1
    await request(appInstance.app)
      .patch(`/api/admin/users/${playerId}/access`)
      .set('Authorization', `Bearer ${adminLogin.body.token}`)
      .set('Cookie', buildCookieHeader(adminCookies))
      .set('X-CSRF-Token', adminCookies.barf_pani_csrf)
      .send({ isActive: false })
      .expect(200);

    // Deactivated user blocked on HTTP /auth/me, login, and Socket.IO handshake
    await request(appInstance.app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${playerToken}`)
      .expect(403);

    await request(appInstance.app)
      .post('/api/auth/login')
      .send({ usernameOrEmail: 'Regular_User1', password: 'UserPass123' })
      .expect(403);

    await expect(
      new Promise<void>((resolve, reject) => {
        const sock = createSocketClient(baseUrl, {
          auth: { token: playerToken },
          transports: ['websocket'],
          forceNew: true,
        });
        sock.once('connect', () => {
          sock.disconnect();
          resolve();
        });
        sock.once('connect_error', (err) => reject(err));
      }),
    ).rejects.toBeTruthy();
  });

  it('enforces login brute-force rate limiting when rate limits are enabled', async () => {
    const limitedStorage = new MemoryStorage();
    const limitedApp = createApp({ storage: limitedStorage, enableRateLimit: true });
    await limitedStorage.init();
    await limitedApp.authService.register({
      username: 'Target_User1',
      password: 'CorrectPass1',
    });

    for (let i = 0; i < 12; i++) {
      await request(limitedApp.app)
        .post('/api/auth/login')
        .send({ usernameOrEmail: 'Target_User1', password: 'WrongPassword1' })
        .expect(401);
    }

    const blocked = await request(limitedApp.app)
      .post('/api/auth/login')
      .send({ usernameOrEmail: 'Target_User1', password: 'WrongPassword1' })
      .expect(429);
    expect(blocked.body.code).toBe('RATE_LIMITED');

    limitedApp.io.close();
    limitedApp.httpServer.close();
    await limitedStorage.close();
  });

  it('seeds superadmin with Argon2id, authenticates Superlucky@burf.pani, and enforces master controls', async () => {
    await appInstance.authService.ensureSuperadminSeeded();

    // Stored hash must be Argon2id
    const storedRoot = await storage.findUserAuthRecordByUsernameOrEmail('Superlucky@burf.pani');
    expect(storedRoot?.role).toBe('superadmin');
    expect(storedRoot?.passwordHash?.startsWith('$argon2id$')).toBe(true);

    // Login with requested Superadmin credentials
    const rootLogin = await request(appInstance.app)
      .post('/api/auth/login')
      .send({ usernameOrEmail: 'Superlucky@burf.pani', password: 'Lakshay@123' })
      .expect(200);
    expect(rootLogin.body.user.role).toBe('superadmin');
    const rootCookies = parseCookies(rootLogin.headers['set-cookie'] as string[] | undefined);

    // Create a guest player & a guest public room + a registered player
    const guestRes = await request(appInstance.app)
      .post('/api/auth/guest')
      .send({ username: 'GuestTester' })
      .expect(201);
    const guestId = guestRes.body.user.id as string;

    const regRes = await request(appInstance.app)
      .post('/api/auth/register')
      .send({ username: 'Player_Inspect1', password: 'Password123' })
      .expect(201);

    // Regular player is blocked from /api/admin/overview
    await request(appInstance.app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${regRes.body.token}`)
      .expect(403);

    // Guest joins/creates a public room
    const roomRes = await request(appInstance.app)
      .post('/api/rooms')
      .set('Authorization', `Bearer ${guestRes.body.token}`)
      .send({ visibility: 'public' })
      .expect(201);
    const roomCode = roomRes.body.room.roomCode as string;

    // Superadmin overview returns rooms, live guests, and sanitized users (no passwordHash)
    const overviewRes = await request(appInstance.app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${rootLogin.body.token}`)
      .expect(200);

    expect(overviewRes.body.counts.totalRooms).toBeGreaterThanOrEqual(1);
    expect(overviewRes.body.counts.activeGuests).toBeGreaterThanOrEqual(1);
    expect(overviewRes.body.counts.registeredUsers).toBeGreaterThanOrEqual(2);
    expect(overviewRes.body.rooms.some((r: { roomCode: string }) => r.roomCode === roomCode)).toBe(true);
    expect(overviewRes.body.guests.some((g: { id: string }) => g.id === guestId)).toBe(true);
    for (const u of overviewRes.body.users as Record<string, unknown>[]) {
      expect(u.passwordHash).toBeUndefined();
    }

    // Superadmin account itself cannot be disabled via /admin/users/:id/access
    await request(appInstance.app)
      .patch(`/api/admin/users/${storedRoot!.id}/access`)
      .set('Authorization', `Bearer ${rootLogin.body.token}`)
      .set('Cookie', buildCookieHeader(rootCookies))
      .set('X-CSRF-Token', rootCookies.barf_pani_csrf)
      .send({ isActive: false })
      .expect(403);

    // Superadmin can kick guest (auto-closes empty room) and close another active room cleanly
    await request(appInstance.app)
      .post(`/api/admin/players/${guestId}/kick`)
      .set('Authorization', `Bearer ${rootLogin.body.token}`)
      .set('Cookie', buildCookieHeader(rootCookies))
      .set('X-CSRF-Token', rootCookies.barf_pani_csrf)
      .expect(200);

    const privRoomRes = await request(appInstance.app)
      .post('/api/rooms')
      .set('Authorization', `Bearer ${regRes.body.token}`)
      .send({ visibility: 'private' })
      .expect(201);

    await request(appInstance.app)
      .post(`/api/admin/rooms/${privRoomRes.body.room.roomCode}/close`)
      .set('Authorization', `Bearer ${rootLogin.body.token}`)
      .set('Cookie', buildCookieHeader(rootCookies))
      .set('X-CSRF-Token', rootCookies.barf_pani_csrf)
      .expect(200);
  });

  it('persists guest players in storage, enforces unique names across guests and users, and supports guest rename', async () => {
    const g1 = await request(appInstance.app)
      .post('/api/auth/guest')
      .send({ username: 'UniqueGuestOne' })
      .expect(201);
    const g1Id = g1.body.user.id as string;
    const g1Cookies = parseCookies(g1.headers['set-cookie'] as string[] | undefined);

    const persisted = await storage.findGuestById(g1Id);
    expect(persisted?.username).toBe('UniqueGuestOne');

    // Duplicate guest name (case-insensitive) is rejected with 409
    await request(appInstance.app)
      .post('/api/auth/guest')
      .send({ username: 'uniqueguestone' })
      .expect(409);

    // Second guest with distinct name succeeds
    const g2 = await request(appInstance.app)
      .post('/api/auth/guest')
      .send({ username: 'UniqueGuestTwo' })
      .expect(201);

    // Renaming g1 to g2's taken name fails with 409
    await request(appInstance.app)
      .patch('/api/auth/guest/name')
      .set('Authorization', `Bearer ${g1.body.token}`)
      .set('Cookie', buildCookieHeader(g1Cookies))
      .set('X-CSRF-Token', g1Cookies.barf_pani_csrf)
      .send({ username: 'UniqueGuestTwo' })
      .expect(409);

    // Renaming g1 to a fresh unique name succeeds and persists
    const renamed = await request(appInstance.app)
      .patch('/api/auth/guest/name')
      .set('Authorization', `Bearer ${g1.body.token}`)
      .set('Cookie', buildCookieHeader(g1Cookies))
      .set('X-CSRF-Token', g1Cookies.barf_pani_csrf)
      .send({ username: 'RenamedGuestOne' })
      .expect(200);
    expect(renamed.body.user.username).toBe('RenamedGuestOne');

    const persistedRenamed = await storage.findGuestById(g1Id);
    expect(persistedRenamed?.username).toBe('RenamedGuestOne');
    expect(g2.body.user.username).toBe('UniqueGuestTwo');
  });

  it('supports single and bulk deletion of guests, registered users, and match logs while protecting superadmin', async () => {
    await appInstance.authService.ensureSuperadminSeeded();
    const rootLogin = await request(appInstance.app)
      .post('/api/auth/login')
      .send({ usernameOrEmail: 'Superlucky@burf.pani', password: 'Lakshay@123' })
      .expect(200);
    const rootCookies = parseCookies(rootLogin.headers['set-cookie'] as string[] | undefined);
    const rootId = rootLogin.body.user.id as string;

    // Create 2 guests, 2 registered users, and 2 matches
    const ga = await request(appInstance.app).post('/api/auth/guest').send({ username: 'DelGuestA' }).expect(201);
    const gb = await request(appInstance.app).post('/api/auth/guest').send({ username: 'DelGuestB' }).expect(201);
    const gc = await request(appInstance.app).post('/api/auth/guest').send({ username: 'DelGuestC' }).expect(201);

    const ua = await request(appInstance.app).post('/api/auth/register').send({ username: 'DelUser_A1', password: 'Password123' }).expect(201);
    const ub = await request(appInstance.app).post('/api/auth/register').send({ username: 'DelUser_B1', password: 'Password123' }).expect(201);
    const uc = await request(appInstance.app).post('/api/auth/register').send({ username: 'DelUser_C1', password: 'Password123' }).expect(201);

    await storage.saveMatchResults(
      {
        matchId: 'match-del-1',
        roomCode: 'RM0001',
        mapId: 'city_street',
        startedAt: new Date().toISOString(),
        endedAt: new Date().toISOString(),
        durationSec: 300,
        elapsedSec: 120,
        winningTeam: 'barf',
        reason: 'all_runners_frozen',
        chaserLeaderboard: [],
        players: [],
      },
      [],
    );
    await storage.saveMatchResults(
      {
        matchId: 'match-del-2',
        roomCode: 'RM0002',
        mapId: 'fun_park',
        startedAt: new Date().toISOString(),
        endedAt: new Date().toISOString(),
        durationSec: 300,
        elapsedSec: 300,
        winningTeam: 'pani',
        reason: 'timer_expired',
        chaserLeaderboard: [],
        players: [],
      },
      [],
    );

    // Superadmin cannot be deleted
    await request(appInstance.app)
      .delete(`/api/admin/users/${rootId}`)
      .set('Authorization', `Bearer ${rootLogin.body.token}`)
      .set('Cookie', buildCookieHeader(rootCookies))
      .set('X-CSRF-Token', rootCookies.barf_pani_csrf)
      .expect(400);

    // Single + bulk delete guests
    await request(appInstance.app)
      .delete(`/api/admin/guests/${ga.body.user.id}`)
      .set('Authorization', `Bearer ${rootLogin.body.token}`)
      .set('Cookie', buildCookieHeader(rootCookies))
      .set('X-CSRF-Token', rootCookies.barf_pani_csrf)
      .expect(200);
    expect(await storage.findGuestById(ga.body.user.id)).toBeNull();

    const bulkGuestDel = await request(appInstance.app)
      .post('/api/admin/guests/bulk-delete')
      .set('Authorization', `Bearer ${rootLogin.body.token}`)
      .set('Cookie', buildCookieHeader(rootCookies))
      .set('X-CSRF-Token', rootCookies.barf_pani_csrf)
      .send({ ids: [gb.body.user.id, gc.body.user.id] })
      .expect(200);
    expect(bulkGuestDel.body.deletedCount).toBe(2);

    // Single + bulk delete users
    await request(appInstance.app)
      .delete(`/api/admin/users/${ua.body.user.id}`)
      .set('Authorization', `Bearer ${rootLogin.body.token}`)
      .set('Cookie', buildCookieHeader(rootCookies))
      .set('X-CSRF-Token', rootCookies.barf_pani_csrf)
      .expect(200);
    expect(await storage.findUserById(ua.body.user.id)).toBeNull();

    const bulkUserDel = await request(appInstance.app)
      .post('/api/admin/users/bulk-delete')
      .set('Authorization', `Bearer ${rootLogin.body.token}`)
      .set('Cookie', buildCookieHeader(rootCookies))
      .set('X-CSRF-Token', rootCookies.barf_pani_csrf)
      .send({ ids: [ub.body.user.id, uc.body.user.id, rootId] })
      .expect(200);
    expect(bulkUserDel.body.deletedCount).toBe(2);
    expect(await storage.findUserById(rootId)).not.toBeNull();

    // Single + bulk delete matches
    await request(appInstance.app)
      .delete('/api/admin/matches/match-del-1')
      .set('Authorization', `Bearer ${rootLogin.body.token}`)
      .set('Cookie', buildCookieHeader(rootCookies))
      .set('X-CSRF-Token', rootCookies.barf_pani_csrf)
      .expect(200);
    expect(await storage.getMatchById('match-del-1')).toBeNull();

    const bulkMatchDel = await request(appInstance.app)
      .post('/api/admin/matches/bulk-delete')
      .set('Authorization', `Bearer ${rootLogin.body.token}`)
      .set('Cookie', buildCookieHeader(rootCookies))
      .set('X-CSRF-Token', rootCookies.barf_pani_csrf)
      .send({ ids: ['match-del-2'] })
      .expect(200);
    expect(bulkMatchDel.body.deletedCount).toBe(1);
    expect(await storage.getMatchById('match-del-2')).toBeNull();
  });
});
