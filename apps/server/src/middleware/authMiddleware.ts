import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { UserRole } from '@barf-pani/shared';
import type { AuthService, AuthTokenPayload } from '../modules/auth/AuthService.js';

export const REFRESH_COOKIE_NAME = 'barf_pani_refresh';
export const CSRF_COOKIE_NAME = 'barf_pani_csrf';

export interface AuthenticatedRequest extends Request {
  auth?: AuthTokenPayload;
}

export function extractTokenFromRequest(req: Request): string | null {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return null;
}

export function createAuthMiddleware(authService: AuthService) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    const token = extractTokenFromRequest(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication required', code: 'UNAUTHORIZED' });
      return;
    }
    try {
      req.auth = await authService.verifyActiveToken(token);
      next();
    } catch (err) {
      const code = err instanceof Error ? err.message : 'INVALID_TOKEN';
      if (code === 'ACCOUNT_DISABLED') {
        res.status(403).json({ error: 'Account is disabled', code: 'ACCOUNT_DISABLED' });
        return;
      }
      res.status(401).json({ error: 'Invalid or expired session', code });
    }
  };
}

export function requireRegistered(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  if (!req.auth || req.auth.isGuest) {
    res.status(403).json({
      error: 'Registered player account required for this action',
      code: 'FORBIDDEN',
    });
    return;
  }
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.auth || req.auth.isGuest || !allowedRoles.includes(req.auth.role)) {
      res.status(403).json({
        error: 'Insufficient permissions',
        code: 'FORBIDDEN',
      });
      return;
    }
    next();
  };
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verifies CSRF double-submit token whenever cookie-backed session actions execute.
 */
export function requireCsrf(req: Request, res: Response, next: NextFunction): void {
  const refreshCookie = (req.cookies as Record<string, string> | undefined)?.[REFRESH_COOKIE_NAME];
  const csrfCookie = (req.cookies as Record<string, string> | undefined)?.[CSRF_COOKIE_NAME];
  const headerToken = req.header('x-csrf-token');

  // If the request uses a refresh cookie, strict CSRF header verification is mandatory
  if (refreshCookie) {
    if (!csrfCookie || !headerToken || !timingSafeStringEqual(csrfCookie, headerToken)) {
      res.status(403).json({ error: 'CSRF validation failed', code: 'CSRF_INVALID' });
      return;
    }
  }
  next();
}
