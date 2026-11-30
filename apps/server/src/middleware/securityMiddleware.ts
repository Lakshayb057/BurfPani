import type { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item));
  }
  if (value && typeof value === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      // Strip MongoDB query operators ($gt, $ne, $where, etc.), dotted paths, and prototype keys
      if (key.startsWith('$') || key.includes('.') || FORBIDDEN_KEYS.has(key)) {
        continue;
      }
      clean[key] = sanitizeValue(val);
    }
    return clean;
  }
  return value;
}

/**
 * Strips MongoDB operator keys (`$...`), dotted nested keys, and prototype-pollution keys
 * from incoming JSON bodies and query objects before validation handlers execute.
 */
export function sanitizeInputMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeValue(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    const sanitizedQuery = sanitizeValue(req.query) as Record<string, unknown>;
    for (const key of Object.keys(req.query)) {
      if (!(key in sanitizedQuery)) {
        delete req.query[key];
      }
    }
  }
  next();
}

/**
 * Security headers beyond Helmet defaults.
 */
export function extraSecurityHeadersMiddleware(
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), payment=(), usb=(), magnetometer=()',
  );
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  next();
}

export function isOriginAllowed(
  origin: string | undefined,
  host: string | undefined,
  corsOriginEnv: string,
  nodeEnv: string,
): boolean {
  if (!origin) return true;

  const configured = corsOriginEnv
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter((s) => s && s !== '*');

  if (process.env.RENDER_EXTERNAL_URL) {
    configured.push(process.env.RENDER_EXTERNAL_URL.replace(/\/+$/, ''));
  }

  const normalizedOrigin = origin.replace(/\/+$/, '');
  const sameOriginHttp = host ? `http://${host}` : '';
  const sameOriginHttps = host ? `https://${host}` : '';

  if (normalizedOrigin === sameOriginHttps || normalizedOrigin === sameOriginHttp) {
    return true;
  }
  if (configured.includes(normalizedOrigin)) {
    return true;
  }
  if (
    nodeEnv !== 'production' &&
    (corsOriginEnv === '*' ||
      /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(normalizedOrigin))
  ) {
    return true;
  }
  return false;
}

export function createCorsOriginDelegate(corsOriginEnv: string, nodeEnv: string) {
  return (
    req: Request,
    callback: (err: Error | null, options?: { origin: boolean; credentials: boolean }) => void,
  ) => {
    const origin = req.headers.origin;
    if (!origin) {
      callback(null, { origin: false, credentials: true });
      return;
    }
    const allowed = isOriginAllowed(origin, req.get('host'), corsOriginEnv, nodeEnv);
    callback(null, { origin: allowed, credentials: true });
  };
}

export function createRateLimiters(enabled = true) {
  const passthrough = (_req: unknown, _res: unknown, next: () => void) => next();
  if (!enabled) {
    return {
      loginLimiter: passthrough,
      registerLimiter: passthrough,
      recoveryLimiter: passthrough,
      apiLimiter: passthrough,
    };
  }

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 12,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    message: {
      error: 'Too many failed login attempts. Please wait 15 minutes and try again.',
      code: 'RATE_LIMITED',
    },
  });

  const registerLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: 'Too many registration requests from this IP. Please try again later.',
      code: 'RATE_LIMITED',
    },
  });

  const recoveryLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 6,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: 'Too many password recovery attempts. Please wait 15 minutes.',
      code: 'RATE_LIMITED',
    },
  });

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 180,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: 'Too many requests. Please slow down.',
      code: 'RATE_LIMITED',
    },
  });

  return { loginLimiter, registerLimiter, recoveryLimiter, apiLimiter };
}
