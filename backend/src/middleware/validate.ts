import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { z } from 'zod';
import { AppError } from '../utils/errors.ts';

interface ValidationSchemas {
  params?: z.ZodType<unknown>;
  query?: z.ZodType<unknown>;
  body?: z.ZodType<unknown>;
}

/**
 * Validates params, query, and body at the route boundary using Zod schemas.
 * Stores sanitized outputs on req.validated so handlers never touch raw inputs.
 */
export function validate(schemas: ValidationSchemas): RequestHandler {
  return function validateMiddleware(req: Request, _res: Response, next: NextFunction): void {
    const validated: { params: unknown; query: unknown; body: unknown } = {
      params: req.params,
      query: req.query,
      body: req.body,
    };

    for (const part of ['params', 'query', 'body'] as const) {
      const schema = schemas[part];
      if (!schema) continue;

      const raw = req[part] ?? {};
      const parsed = schema.safeParse(raw);
      if (!parsed.success) {
        const issues = parsed.error.issues.map((issue) => ({
          field: issue.path.join('.') || part,
          message: issue.message,
        }));
        next(new AppError(400, 'VALIDATION_ERROR', 'Request validation failed', issues));
        return;
      }

      validated[part] = parsed.data;
    }

    req.validated = validated;
    next();
  };
}
