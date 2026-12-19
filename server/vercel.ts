import type { Request, Response } from 'express';
import { env } from './config/env';
import { getDb } from './db/database';
import { seedDatabase } from './db/seed';
import { createApp } from './app';
import { sendError } from './utils/response';

const app = createApp();
let initialized = false;

function ensureInitialized(): void {
  if (initialized) return;
  const db = getDb();
  if (env.seedDemoData) {
    seedDatabase(db);
  }
  initialized = true;
}

function normalizeRewrittenUrl(rawUrl: string | undefined): string {
  if (!rawUrl) return '/';
  try {
    const parsed = new URL(rawUrl, 'http://localhost');
    if (parsed.searchParams.has('__path')) {
      const subPath = parsed.searchParams.get('__path') || '';
      parsed.searchParams.delete('__path');
      const qs = parsed.searchParams.toString();
      const cleanedSub = subPath.replace(/^\/+/, '');
      return `${cleanedSub ? `/api/${cleanedSub}` : '/api'}${qs ? `?${qs}` : ''}`;
    }
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return rawUrl;
  }
}

export default function handler(req: Request, res: Response) {
  try {
    ensureInitialized();
  } catch (err) {
    initialized = false;
    console.error('[Vercel API Init Error]', err);
    sendError(res, 500, 'Database initialization failed on the server.');
    return;
  }

  req.url = normalizeRewrittenUrl(req.url);
  return app(req, res);
}

export { app };
