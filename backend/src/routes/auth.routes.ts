import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import { getAuth, requireAuth } from '../middleware/auth.ts';
import { validate } from '../middleware/validate.ts';
import { LoginAttempt, type ILoginAttempt } from '../models/LoginAttempt.ts';
import { Session } from '../models/Session.ts';
import { User, formatUserDTO, type IUser } from '../models/User.ts';
import {
  AUTH_COOKIE_NAME,
  REMEMBER_SESSION_SECONDS,
  SHORT_SESSION_SECONDS,
  buildAuthCookieOptions,
} from '../utils/cookies.ts';
import {
  hashPassword,
  sha256Hex,
  signAuthToken,
  verifyAuthToken,
  verifyPassword,
} from '../utils/crypto.ts';
import { AppError, asyncHandler, hasMongoDuplicateKey } from '../utils/errors.ts';
import {
  loginSchema,
  registerSchema,
  type LoginInput,
  type RegisterInput,
} from '../validators/auth.validators.ts';

const router = express.Router();

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const ACCOUNT_MAX_FAILS = 5;
const IP_MAX_FAILS = 30;
// Constant-time fallback hash used when an account does not exist to prevent timing enumeration.
const DUMMY_BCRYPT_HASH = '$2b$12$C6UzMDM.H6dfI/f/IKxGhu6N7xP8b6H8l6e7U7U7U7U7U7U7U7U7W';

type SessionUserInput = Pick<
  IUser,
  '_id' | 'name' | 'email' | 'tokenVersion' | 'version' | 'createdAt' | 'updatedAt'
>;

async function issueUserSession(
  req: Request,
  res: Response,
  user: SessionUserInput,
  rememberMe: boolean
) {
  const jti = crypto.randomUUID();
  const jtiHash = sha256Hex(jti);
  const expiresInSeconds = rememberMe ? REMEMBER_SESSION_SECONDS : SHORT_SESSION_SECONDS;
  const expiresAt = new Date(Date.now() + expiresInSeconds * 1000);

  await Session.create({
    userId: user._id,
    jtiHash,
    tokenVersion: user.tokenVersion,
    userAgent: (req.get('user-agent') || '').slice(0, 256),
    rememberMe,
    expiresAt,
  });

  const token = signAuthToken({
    userId: user._id,
    tokenVersion: user.tokenVersion,
    jti,
    expiresInSeconds,
  });

  res.cookie(AUTH_COOKIE_NAME, token, buildAuthCookieOptions(req, { rememberMe }));

  return {
    user: formatUserDTO(user),
    session: {
      rememberMe,
      expiresAt,
    },
  };
}

async function recordFailedAttempt(key: string, maxFails: number, now: Date): Promise<void> {
  const expiresAt = new Date(now.getTime() + LOGIN_WINDOW_MS);
  const doc = await LoginAttempt.findOneAndUpdate(
    { key },
    {
      $inc: { count: 1 },
      $set: { expiresAt },
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  )
    .select('_id count lockedUntil')
    .lean<Pick<ILoginAttempt, '_id' | 'count' | 'lockedUntil'>>();

  if (doc && doc.count >= maxFails && (!doc.lockedUntil || doc.lockedUntil <= now)) {
    const lockedUntil = new Date(now.getTime() + LOGIN_WINDOW_MS);
    await LoginAttempt.updateOne({ _id: doc._id }, { $set: { lockedUntil, expiresAt: lockedUntil } });
  }
}

router.post(
  '/register',
  validate({ body: registerSchema }),
  asyncHandler(async (req, res) => {
    const { name, email, password, rememberMe } = req.validated?.body as RegisterInput;
    const passwordHash = await hashPassword(password);

    let user;
    try {
      user = await User.create({ name, email, passwordHash });
    } catch (err) {
      if (hasMongoDuplicateKey(err)) {
        throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
      }
      throw err;
    }

    const payload = await issueUserSession(req, res, user, rememberMe);
    res.status(201).json(payload);
  })
);

router.post(
  '/login',
  validate({ body: loginSchema }),
  asyncHandler(async (req, res) => {
    const { email, password, rememberMe } = req.validated?.body as LoginInput;
    const now = new Date();
    const acctKey = `acct:${sha256Hex(email)}`;
    const ipKey = `ip:${sha256Hex(req.ip || 'unknown')}`;

    const attempts = await LoginAttempt.find({ key: { $in: [acctKey, ipKey] } })
      .select('lockedUntil')
      .lean<Pick<ILoginAttempt, 'lockedUntil'>[]>();
    const activeLock = attempts.find((item) => item.lockedUntil && item.lockedUntil > now);
    if (activeLock && activeLock.lockedUntil) {
      const retryAfterSec = Math.max(
        1,
        Math.ceil((new Date(activeLock.lockedUntil).getTime() - now.getTime()) / 1000)
      );
      res.setHeader('Retry-After', String(retryAfterSec));
      throw new AppError(
        429,
        'TOO_MANY_ATTEMPTS',
        'Too many failed login attempts. Please wait before trying again.'
      );
    }

    const user = await User.findOne({ email })
      .select('name email passwordHash tokenVersion version createdAt updatedAt')
      .lean<IUser>();
    const isPasswordValid = user
      ? await verifyPassword(password, user.passwordHash)
      : await verifyPassword(password, DUMMY_BCRYPT_HASH).then(() => false);

    if (!user || !isPasswordValid) {
      await Promise.all([
        recordFailedAttempt(acctKey, ACCOUNT_MAX_FAILS, now),
        recordFailedAttempt(ipKey, IP_MAX_FAILS, now),
      ]);
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    await LoginAttempt.deleteOne({ key: acctKey });
    const payload = await issueUserSession(req, res, user, rememberMe);
    res.status(200).json(payload);
  })
);

router.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const cookies = req.cookies as Record<string, unknown> | undefined;
    const cookieToken =
      typeof cookies?.[AUTH_COOKIE_NAME] === 'string'
        ? (cookies[AUTH_COOKIE_NAME] as string)
        : null;
    const authHeader = req.get('authorization');
    const bearerToken =
      authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    const token = cookieToken || bearerToken;

    if (token) {
      try {
        const payload = verifyAuthToken(token);
        if (payload?.jti && payload?.sub) {
          await Session.deleteOne({
            jtiHash: sha256Hex(payload.jti),
            userId: payload.sub,
          });
        }
      } catch {
        // Expired or invalid tokens still clear client cookies idempotently.
      }
    }

    res.clearCookie(AUTH_COOKIE_NAME, buildAuthCookieOptions(req, { forClear: true }));
    res.status(200).json({ loggedOut: true });
  })
);

router.get('/me', requireAuth, (req, res) => {
  const auth = getAuth(req);
  res.status(200).json({
    user: auth.user,
    session: { rememberMe: auth.rememberMe },
  });
});

export default router;
