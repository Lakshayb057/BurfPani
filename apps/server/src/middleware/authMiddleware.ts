import type { NextFunction, Request, Response } from 'express';
import type { AuthService, AuthTokenPayload } from '../modules/auth/AuthService.js';

export interface AuthenticatedRequest extends Request {
  auth?: AuthTokenPayload;
}

export function extractTokenFromRequest(req: Request): string | null {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  const cookieToken = (req.cookies as Record<string, string> | undefined)?.barf_pani_token;
  return cookieToken ?? null;
}

export function createAuthMiddleware(authService: AuthService) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const token = extractTokenFromRequest(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication required', code: 'UNAUTHORIZED' });
      return;
    }
    try {
      req.auth = authService.verifyToken(token);
      next();
    } catch {
      res.status(401).json({ error: 'Invalid or expired token', code: 'INVALID_TOKEN' });
    }
  };
}
