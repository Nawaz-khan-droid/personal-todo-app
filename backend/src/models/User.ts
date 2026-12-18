import mongoose, { Schema, type Model, type Types } from 'mongoose';
import type { PublicUserShape } from '../types/express.d.ts';

export type PublicUserDTO = PublicUserShape;

export interface IUser {
  _id: Types.ObjectId;
  name: string;
  email: string;
  passwordHash: string;
  tokenVersion: number;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface IUserMethods {
  toPublicJSON(): PublicUserDTO;
}

export type UserModel = Model<IUser, Record<string, never>, IUserMethods>;

const userSchema = new Schema<IUser, UserModel, IUserMethods>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    // Monotonic revocation epoch: incremented atomically on password change to invalidate all JWTs.
    tokenVersion: {
      type: Number,
      default: 0,
      min: 0,
    },
    // Explicit optimistic concurrency control counter for profile edits.
    version: {
      type: Number,
      default: 1,
      min: 1,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Unique O(log n) lookup for login and duplicate-email conflict detection (409).
userSchema.index({ email: 1 }, { unique: true, name: 'idx_users_email_unique' });

/**
 * Formats a hydrated or lean User object into a sanitized DTO omitting credentials.
 */
export function formatUserDTO(
  doc: Pick<IUser, '_id' | 'name' | 'email' | 'version' | 'createdAt' | 'updatedAt'>
): PublicUserDTO {
  return {
    id: String(doc._id),
    name: doc.name,
    email: doc.email,
    version: doc.version,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

userSchema.methods.toPublicJSON = function toPublicJSON(): PublicUserDTO {
  return formatUserDTO(this);
};

export const User: UserModel =
  (mongoose.models.User as UserModel | undefined) ||
  mongoose.model<IUser, UserModel>('User', userSchema);
