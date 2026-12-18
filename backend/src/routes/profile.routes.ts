import express from 'express';
import mongoose from 'mongoose';
import { getAuth, requireAuth } from '../middleware/auth.ts';
import { validate } from '../middleware/validate.ts';
import { Session } from '../models/Session.ts';
import { Task } from '../models/Task.ts';
import { User } from '../models/User.ts';
import { AUTH_COOKIE_NAME, buildAuthCookieOptions } from '../utils/cookies.ts';
import { hashPassword, verifyPassword } from '../utils/crypto.ts';
import { AppError, asyncHandler, hasMongoDuplicateKey } from '../utils/errors.ts';
import {
  changePasswordSchema,
  deleteProfileSchema,
  updateProfileSchema,
  type ChangePasswordInput,
  type DeleteProfileInput,
  type UpdateProfileInput,
} from '../validators/profile.validators.ts';

const router = express.Router();

router.use(requireAuth);

router.get('/', (req, res) => {
  const auth = getAuth(req);
  res.status(200).json({ user: auth.user });
});

router.patch(
  '/',
  validate({ body: updateProfileSchema }),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const { name, email, version } = req.validated?.body as UpdateProfileInput;
    const updates: Partial<{ name: string; email: string }> = {};
    if (name !== undefined) updates.name = name;
    if (email !== undefined) updates.email = email;

    let updated;
    try {
      updated = await User.findOneAndUpdate(
        { _id: auth.objectId, version },
        { $set: updates, $inc: { version: 1 } },
        { returnDocument: 'after', runValidators: true }
      );
    } catch (err) {
      if (hasMongoDuplicateKey(err)) {
        throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
      }
      throw err;
    }

    if (!updated) {
      const exists = await User.exists({ _id: auth.objectId });
      if (exists) {
        throw new AppError(
          409,
          'VERSION_CONFLICT',
          'Your profile was updated in another tab or device. Reload to get the latest details.'
        );
      }
      throw new AppError(404, 'USER_NOT_FOUND', 'User account not found');
    }

    res.status(200).json({ user: updated.toPublicJSON() });
  })
);

router.patch(
  '/password',
  validate({ body: changePasswordSchema }),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const { currentPassword, newPassword } = req.validated?.body as ChangePasswordInput;

    const user = await User.findById(auth.objectId).select('+passwordHash tokenVersion');
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User account not found');
    }

    const valid = await verifyPassword(currentPassword, user.passwordHash);
    if (!valid) {
      throw new AppError(401, 'INVALID_PASSWORD', 'Current password is incorrect');
    }

    if (currentPassword === newPassword) {
      throw new AppError(
        422,
        'SAME_PASSWORD',
        'New password must be different from your current password'
      );
    }

    const passwordHash = await hashPassword(newPassword);
    const mongoSession = await mongoose.startSession();
    try {
      await mongoSession.withTransaction(async () => {
        const result = await User.updateOne(
          { _id: auth.objectId, tokenVersion: user.tokenVersion },
          {
            $set: { passwordHash },
            $inc: { tokenVersion: 1, version: 1 },
          },
          { session: mongoSession }
        );
        if (result.matchedCount === 0) {
          throw new AppError(
            409,
            'VERSION_CONFLICT',
            'Account security state changed concurrently. Please retry.'
          );
        }
        await Session.deleteMany({ userId: auth.objectId }, { session: mongoSession });
      });
    } finally {
      await mongoSession.endSession();
    }

    res.clearCookie(AUTH_COOKIE_NAME, buildAuthCookieOptions(req, { forClear: true }));
    res.status(200).json({
      passwordChanged: true,
      message: 'Password changed. Please sign in again on your devices.',
    });
  })
);

router.delete(
  '/',
  validate({ body: deleteProfileSchema }),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const { currentPassword } = req.validated?.body as DeleteProfileInput;

    const user = await User.findById(auth.objectId).select('+passwordHash');
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User account not found');
    }

    const valid = await verifyPassword(currentPassword, user.passwordHash);
    if (!valid) {
      throw new AppError(401, 'INVALID_PASSWORD', 'Current password is incorrect');
    }

    const mongoSession = await mongoose.startSession();
    try {
      await mongoSession.withTransaction(async () => {
        await Task.deleteMany({ userId: auth.objectId }, { session: mongoSession });
        await Session.deleteMany({ userId: auth.objectId }, { session: mongoSession });
        await User.deleteOne({ _id: auth.objectId }, { session: mongoSession });
      });
    } finally {
      await mongoSession.endSession();
    }

    res.clearCookie(AUTH_COOKIE_NAME, buildAuthCookieOptions(req, { forClear: true }));
    res.status(200).json({ deleted: true });
  })
);

export default router;
