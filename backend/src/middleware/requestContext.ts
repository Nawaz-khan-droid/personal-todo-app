import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';

const SAFE_REQUEST_ID_RE = /^[A-Za-z0-9._-]{8,64}$/;

/**
 * Attaches a unique correlation ID to every request/response and emits a structured
 * access log on completion without logging sensitive headers, cookies, or payloads.
 */
export function requestContext(req: Request, res: Response, next: NextFunction): void {
  const incomingId = req.get('x-request-id');
  const requestId =
    incomingId && SAFE_REQUEST_ID_RE.test(incomingId) ? incomingId : crypto.randomUUID();

  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  const startedAt = process.hrtime.bigint();

  res.on('finish', () => {
    if (process.env.LOG_SILENT === 'true') return;

    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    const entry = {
      timestamp: new Date().toISOString(),
      level: res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
      requestId,
      method: req.method,
      path: req.originalUrl || req.url,
      statusCode: res.statusCode,
      durationMs: Number(durationMs.toFixed(2)),
      userId: req.auth?.userId || null,
    };

    console.log(JSON.stringify(entry));
  });

  next();
}
