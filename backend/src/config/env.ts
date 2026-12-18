import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load root workspace .env for local runs; Vercel injects env vars directly into process.env.
if (!process.env.VERCEL) {
  dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
}

export interface AppEnv {
  readonly nodeEnv: string;
  readonly isProduction: boolean;
  readonly isVercel: boolean;
  readonly trustProxy: boolean;
  readonly port: number;
  readonly corsOrigin: string;
  readonly mongodbUrl: string;
  readonly mongodbDbName: string;
  readonly jwtSecret: string;
}

/**
 * Validate and normalize required runtime configuration once at module startup.
 * Fails fast on missing secrets while never logging raw secret values.
 */
export function loadEnv(): AppEnv {
  const mongodbUrl = process.env.MONGODB_URL?.trim();
  const jwtSecret = process.env.JWT_SECRET?.trim();

  if (!mongodbUrl) {
    throw new Error('Missing required environment variable: MONGODB_URL');
  }
  if (!jwtSecret || jwtSecret.length < 32) {
    throw new Error('Missing or weak JWT_SECRET (minimum 32 characters required)');
  }

  return Object.freeze({
    nodeEnv: process.env.NODE_ENV || 'development',
    isProduction: process.env.NODE_ENV === 'production',
    isVercel: Boolean(process.env.VERCEL),
    trustProxy: Boolean(process.env.VERCEL) || process.env.TRUST_PROXY === 'true',
    port: Number(process.env.PORT) || 5000,
    corsOrigin:
      process.env.CORS_ORIGIN || process.env.FRONTEND_ORIGIN || 'http://localhost:5173',
    mongodbUrl,
    mongodbDbName: process.env.MONGODB_DB_NAME?.trim() || 'personal_todo_app',
    jwtSecret,
  });
}

export const env: AppEnv = loadEnv();
