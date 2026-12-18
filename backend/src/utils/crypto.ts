import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import { env } from '../config/env.ts';

const BCRYPT_ROUNDS = 12;

export interface AuthTokenClaims extends JwtPayload {
  sub: string;
  tv: number;
  jti: string;
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export function hashPassword(plainText: string): Promise<string> {
  return bcrypt.hash(plainText, BCRYPT_ROUNDS);
}

export function verifyPassword(plainText: string, passwordHash: string): Promise<boolean> {
  return bcrypt.compare(plainText, passwordHash);
}

/**
 * Escapes regex metacharacters for bounded user-scoped partial-word task searches.
 */
export function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Signs a session-bound JWT containing user subject, tokenVersion, and unique jti.
 */
export function signAuthToken({
  userId,
  tokenVersion,
  jti,
  expiresInSeconds,
}: {
  userId: unknown;
  tokenVersion: number;
  jti: string;
  expiresInSeconds: number;
}): string {
  return jwt.sign(
    {
      sub: String(userId),
      tv: tokenVersion,
      jti,
    },
    env.jwtSecret,
    {
      algorithm: 'HS256',
      expiresIn: expiresInSeconds,
    }
  );
}

export function verifyAuthToken(token: string): AuthTokenClaims {
  const decoded = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
  if (typeof decoded === 'string') {
    throw new Error('Unexpected string JWT payload');
  }
  return decoded as AuthTokenClaims;
}
