import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/errors.ts';

const BODY_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Enforces application/json for any API request carrying a non-empty body
 * before downstream JSON parsing or database access occurs.
 */
export function requireJsonContentType(req: Request, _res: Response, next: NextFunction): void {
  if (!BODY_METHODS.has(req.method)) {
    next();
    return;
  }

  const contentLength = Number(req.headers['content-length'] || 0);
  const hasTransferEncoding = Boolean(req.headers['transfer-encoding']);
  const hasBody = contentLength > 0 || hasTransferEncoding;

  if (hasBody && !req.is('application/json')) {
    next(
      new AppError(
        415,
        'UNSUPPORTED_MEDIA_TYPE',
        'Content-Type header must be application/json when sending a request body'
      )
    );
    return;
  }

  next();
}
