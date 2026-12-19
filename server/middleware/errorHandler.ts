import type { Request, Response, NextFunction, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { sendError } from '../utils/response';
import { env } from '../config/env';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly errors: Array<{ field?: string; message: string }>;

  constructor(
    statusCode: number,
    message: string,
    errors: Array<{ field?: string; message: string }> = []
  ) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown> | unknown
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function notFoundHandler(_req: Request, res: Response): void {
  sendError(res, 404, 'The requested API endpoint does not exist.');
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    sendError(res, err.statusCode, err.message, err.errors);
    return;
  }

  if (err instanceof ZodError) {
    const errors = err.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    sendError(res, 422, 'Validation failed. Please review the highlighted fields.', errors);
    return;
  }

  // Handle SQLite constraint errors without exposing internal SQL details
  if (err && typeof err === 'object' && 'code' in err) {
    const sqliteCode = String((err as { code?: string }).code);
    if (sqliteCode === 'SQLITE_CONSTRAINT_UNIQUE') {
      sendError(res, 409, 'A record with this unique value already exists.');
      return;
    }
    if (sqliteCode === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
      sendError(res, 409, 'This operation conflicts with related records.');
      return;
    }
    if (sqliteCode === 'SQLITE_CONSTRAINT_CHECK') {
      sendError(res, 400, 'Provided data violates field constraints.');
      return;
    }
  }

  if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
    sendError(res, 400, 'Malformed JSON request body.');
    return;
  }

  if (!env.isTest) {
    console.error('[API Error]', err);
  }

  sendError(res, 500, 'An unexpected server error occurred. Please try again later.');
}
