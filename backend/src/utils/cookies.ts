import type { CookieOptions, Request } from 'express';
import { env } from '../config/env.ts';

export const AUTH_COOKIE_NAME = 'ptodo_auth';
export const SHORT_SESSION_SECONDS = 24 * 60 * 60; // 24h when rememberMe is false
export const REMEMBER_SESSION_SECONDS = 30 * 24 * 60 * 60; // 30d when rememberMe is true

/**
 * Builds consistent cookie flags for both session issuance and cookie clearing.
 * Marks Secure in production or when Vercel's edge forwards X-Forwarded-Proto: https.
 */
export function buildAuthCookieOptions(
  req: Request,
  { rememberMe = false, forClear = false }: { rememberMe?: boolean; forClear?: boolean } = {}
): CookieOptions {
  // Never force Secure cookies on plain http://localhost even when NODE_ENV=production.
  const host = (req.hostname || '').toLowerCase();
  const isLocalHost = host === 'localhost' || host === '127.0.0.1' || host === '::1';
  const isSecureRequest =
    Boolean(req.secure) || env.isVercel || (env.isProduction && !isLocalHost);

  const opts: CookieOptions = {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: isSecureRequest,
  };

  // Non-persistent browser session cookie omits maxAge when rememberMe is false.
  if (!forClear && rememberMe) {
    opts.maxAge = REMEMBER_SESSION_SECONDS * 1000;
  }

  return opts;
}
