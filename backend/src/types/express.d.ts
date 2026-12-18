import type { Types } from 'mongoose';

export interface PublicUserShape {
  id: string;
  name: string;
  email: string;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface RequestAuthContext {
  userId: string;
  objectId: Types.ObjectId;
  jtiHash: string;
  tokenVersion: number;
  rememberMe: boolean;
  user: PublicUserShape;
}

export interface ValidatedRequestData {
  params: unknown;
  query: unknown;
  body: unknown;
}

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
      auth?: RequestAuthContext;
      validated?: ValidatedRequestData;
    }
  }
}

export {};
