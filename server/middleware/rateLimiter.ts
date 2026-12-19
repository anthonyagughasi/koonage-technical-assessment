import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env';

const noopMiddleware = (_req: unknown, _res: unknown, next: () => void) => next();

export const authRateLimiter = env.isTest
  ? noopMiddleware
  : rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 40,
      standardHeaders: true,
      legacyHeaders: false,
      validate: { trustProxy: false, xForwardedForHeader: false },
      message: {
        success: false,
        message: 'Too many authentication attempts. Please wait a few minutes and try again.',
        errors: [],
      },
    });

export const apiRateLimiter = env.isTest
  ? noopMiddleware
  : rateLimit({
      windowMs: 60 * 1000,
      max: 240,
      standardHeaders: true,
      legacyHeaders: false,
      validate: { trustProxy: false, xForwardedForHeader: false },
      message: {
        success: false,
        message: 'Rate limit exceeded. Please slow down and retry shortly.',
        errors: [],
      },
    });
