import type { NextFunction, Request, Response } from 'express';
import { dbConnect } from '../config/db.ts';

/**
 * Guarantees MongoDB connectivity is established before executing database-backed routes,
 * protecting cold-start Vercel serverless invocations from buffered query failures.
 */
export async function ensureDb(_req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    await dbConnect();
    next();
  } catch (err) {
    next(err);
  }
}
