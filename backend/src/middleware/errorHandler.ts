import type { ErrorRequestHandler } from 'express';
import mongoose from 'mongoose';
import { AppError } from '../utils/errors.ts';

function hasErrorType(err: unknown, expectedType: string): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'type' in err &&
    (err as { type?: unknown }).type === expectedType
  );
}

function hasMongoErrorCode(err: unknown, expectedCode: number): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === expectedCode
  );
}

/**
 * Centralized Express error handler mapping validation, payload, conflict, and
 * unexpected runtime errors to consistent JSON payloads without exposing secrets/stacks.
 */
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  let statusCode = 500;
  let code = 'INTERNAL_SERVER_ERROR';
  let message = 'An unexpected error occurred';
  let details: unknown;

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    code = err.code;
    message = err.message;
    details = err.details;
  } else if (hasErrorType(err, 'entity.too.large')) {
    statusCode = 413;
    code = 'PAYLOAD_TOO_LARGE';
    message = 'Request body exceeds the maximum allowed size';
  } else if (hasErrorType(err, 'entity.parse.failed') || err instanceof SyntaxError) {
    statusCode = 400;
    code = 'INVALID_JSON';
    message = 'Malformed JSON request body';
  } else if (err instanceof mongoose.Error.ValidationError) {
    statusCode = 400;
    code = 'VALIDATION_ERROR';
    message = 'Database validation failed';
  } else if (err instanceof mongoose.Error.CastError) {
    statusCode = 400;
    code = 'INVALID_IDENTIFIER';
    message = 'Invalid resource identifier';
  } else if (hasMongoErrorCode(err, 11000)) {
    statusCode = 409;
    code = 'DUPLICATE_RESOURCE';
    message = 'A record with that unique value already exists';
  }

  if (statusCode >= 500 && process.env.LOG_SILENT !== 'true') {
    const errObj = err instanceof Error ? err : null;
    console.error(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        level: 'error',
        requestId: req.requestId || null,
        method: req.method,
        path: req.originalUrl || req.url,
        message: errObj?.message || 'Unknown error',
        stack: errObj?.stack || null,
      })
    );
  }

  res.status(statusCode).json({
    error: {
      code,
      message,
      requestId: req.requestId || null,
      ...(details ? { details } : {}),
    },
  });
};
