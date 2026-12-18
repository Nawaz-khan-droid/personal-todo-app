import mongoose, { Schema, type Model, type Types } from 'mongoose';

export interface ILoginAttempt {
  _id: Types.ObjectId;
  key: string;
  count: number;
  lockedUntil: Date | null;
  expiresAt: Date;
}

export type LoginAttemptModel = Model<ILoginAttempt>;

const loginAttemptSchema = new Schema<ILoginAttempt, LoginAttemptModel>(
  {
    // Composite throttle key (e.g., "ip:<hash>" or "acct:<emailHash>") for serverless-safe rate limits.
    key: {
      type: String,
      required: true,
      maxlength: 128,
    },
    count: {
      type: Number,
      default: 1,
      min: 1,
    },
    lockedUntil: {
      type: Date,
      default: null,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: false,
    versionKey: false,
  }
);

loginAttemptSchema.index({ key: 1 }, { unique: true, name: 'idx_login_attempts_key_unique' });
// Automatically purges stale lockout records via MongoDB TTL background thread.
loginAttemptSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0, name: 'idx_login_attempts_ttl' }
);

export const LoginAttempt: LoginAttemptModel =
  (mongoose.models.LoginAttempt as LoginAttemptModel | undefined) ||
  mongoose.model<ILoginAttempt, LoginAttemptModel>('LoginAttempt', loginAttemptSchema);
