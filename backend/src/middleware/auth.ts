import type { NextFunction, Request, Response } from 'express';
import { Session, type ISession } from '../models/Session.ts';
import { User, type IUser } from '../models/User.ts';
import type { RequestAuthContext } from '../types/express.d.ts';
import { AUTH_COOKIE_NAME } from '../utils/cookies.ts';
import { sha256Hex, verifyAuthToken, type AuthTokenClaims } from '../utils/crypto.ts';
import { AppError } from '../utils/errors.ts';

export function getAuth(req: Request): RequestAuthContext {
  if (!req.auth) {
    throw new AppError(401, 'AUTH_REQUIRED', 'Authentication required');
  }
  return req.auth;
}

function extractToken(req: Request): string | null {
  const cookies = req.cookies as Record<string, unknown> | undefined;
  const cookieToken = cookies?.[AUTH_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }

  const authHeader = req.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }

  return null;
}

/**
 * Authenticates requests via httpOnly cookie (primary) or Bearer header (fallback),
 * then verifies both the active MongoDB session jtiHash and User.tokenVersion epoch.
 */
export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = extractToken(req);
    if (!token) {
      throw new AppError(401, 'AUTH_REQUIRED', 'Authentication required');
    }

    let payload: AuthTokenClaims;
    try {
      payload = verifyAuthToken(token);
    } catch {
      throw new AppError(401, 'INVALID_TOKEN', 'Invalid or expired authentication token');
    }

    if (!payload?.sub || !payload?.jti || typeof payload.tv !== 'number') {
      throw new AppError(401, 'INVALID_TOKEN', 'Malformed authentication token');
    }

    const jtiHash = sha256Hex(payload.jti);
    const now = new Date();

    const [session, user] = await Promise.all([
      Session.findOne({
        jtiHash,
        userId: payload.sub,
        expiresAt: { $gt: now },
      }).lean<ISession>(),
      User.findById(payload.sub)
        .select('name email tokenVersion version createdAt updatedAt')
        .lean<IUser>(),
    ]);

    if (
      !session ||
      !user ||
      user.tokenVersion !== payload.tv ||
      session.tokenVersion !== payload.tv
    ) {
      throw new AppError(401, 'SESSION_REVOKED', 'Session has been revoked or expired');
    }

    req.auth = {
      userId: String(user._id),
      objectId: user._id,
      jtiHash,
      tokenVersion: user.tokenVersion,
      rememberMe: Boolean(session.rememberMe),
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        version: user.version,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
    };

    next();
  } catch (err) {
    next(err);
  }
}
