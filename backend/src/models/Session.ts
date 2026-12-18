import mongoose, { Schema, type Model, type Types } from 'mongoose';

export interface ISession {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  jtiHash: string;
  tokenVersion: number;
  userAgent: string;
  rememberMe: boolean;
  expiresAt: Date;
  createdAt: Date;
}

export type SessionModel = Model<ISession>;

const sessionSchema = new Schema<ISession, SessionModel>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    // SHA-256 hash of JWT jti so raw token identifiers are never persisted in DB.
    jtiHash: {
      type: String,
      required: true,
      immutable: true,
    },
    tokenVersion: {
      type: Number,
      required: true,
    },
    userAgent: {
      type: String,
      default: '',
      maxlength: 256,
    },
    rememberMe: {
      type: Boolean,
      default: false,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

// O(log n) unique lookup on authenticated requests and single-session /logout revocation.
sessionSchema.index({ jtiHash: 1 }, { unique: true, name: 'idx_sessions_jti_unique' });
// Fast batch deletion across all devices when changing password.
sessionSchema.index({ userId: 1 }, { name: 'idx_sessions_userId' });
// MongoDB TTL reaper automatically removes expired sessions at expiresAt.
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'idx_sessions_ttl' });

export const Session: SessionModel =
  (mongoose.models.Session as SessionModel | undefined) ||
  mongoose.model<ISession, SessionModel>('Session', sessionSchema);
