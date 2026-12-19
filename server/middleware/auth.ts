import type { Request, Response, NextFunction } from 'express';
import { getDb } from '../db/database';
import { hashToken } from '../utils/token';
import { sendError } from '../utils/response';
import type { UserRole } from '../utils/statusTransitions';

export const SESSION_COOKIE_NAME = 'koonage_session';

export interface AuthenticatedUser {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  company: string;
  phone: string;
  avatar_url: string | null;
  is_active: number;
  created_at: string;
  updated_at: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      sessionTokenHash?: string;
      authSource?: 'cookie' | 'bearer';
      isDemo?: boolean;
    }
  }
}

export function isHttpsRequest(req: Request): boolean {
  const forwardedProto = req.headers['x-forwarded-proto'];
  if (typeof forwardedProto === 'string') {
    return forwardedProto.split(',')[0].trim() === 'https';
  }
  return req.secure;
}

export function setSessionCookie(
  req: Request,
  res: Response,
  token: string,
  expiresAt: Date
): void {
  const secure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Expires=${expiresAt.toUTCString()}`,
    `Max-Age=${Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000))}`,
  ];

  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }

  res.append('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(req: Request, res: Response): void {
  const secure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    'Max-Age=0',
  ];

  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }

  res.append('Set-Cookie', parts.join('; '));
}

function extractToken(req: Request): { token: string; source: 'cookie' | 'bearer' } | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) {
      return { token: bearer, source: 'bearer' };
    }
  }

  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    return { token: cookieToken.trim(), source: 'cookie' };
  }

  return null;
}

function verifyCsrfForCookie(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }

  // Custom header required on browser XHR mutations
  const requestedWith = req.headers['x-requested-with'];
  if (typeof requestedWith === 'string' && requestedWith === 'KoonageServiceDesk') {
    return true;
  }

  // Fallback Origin matching forwarded host / host
  const origin = req.headers.origin;
  const host =
    (typeof req.headers['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host'].split(',')[0].trim()
      : undefined) || req.headers.host;

  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) {
        return true;
      }
    } catch {
      return false;
    }
  }

  return false;
}

export function authenticate(req: Request, res: Response, next: NextFunction): void {
  const extracted = extractToken(req);
  if (!extracted) {
    sendError(res, 401, 'Authentication required. Please sign in to continue.');
    return;
  }

  if (extracted.source === 'cookie' && !verifyCsrfForCookie(req)) {
    sendError(res, 403, 'Request blocked due to missing CSRF verification.');
    return;
  }

  const tokenHash = hashToken(extracted.token);
  const db = getDb();

  const session = db
    .prepare(
      `
      SELECT
        s.id AS session_id,
        s.expires_at,
        s.user_agent,
        p.id,
        p.full_name,
        p.email,
        p.role,
        p.company,
        p.phone,
        p.avatar_url,
        p.is_active,
        p.created_at,
        p.updated_at
      FROM sessions s
      INNER JOIN profiles p ON p.id = s.user_id
      WHERE s.token_hash = ?
      `
    )
    .get(tokenHash) as
    | (AuthenticatedUser & {
        session_id: string;
        expires_at: string;
        user_agent: string;
      })
    | undefined;

  if (!session) {
    if (extracted.source === 'cookie') {
      clearSessionCookie(req, res);
    }
    sendError(res, 401, 'Invalid or expired session. Please sign in again.');
    return;
  }

  if (new Date(session.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(session.session_id);
    if (extracted.source === 'cookie') {
      clearSessionCookie(req, res);
    }
    sendError(res, 401, 'Your session has expired. Please sign in again.');
    return;
  }

  if (!session.is_active) {
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(session.id);
    if (extracted.source === 'cookie') {
      clearSessionCookie(req, res);
    }
    sendError(res, 403, 'Your account has been deactivated. Contact an administrator.');
    return;
  }

  req.user = {
    id: session.id,
    full_name: session.full_name,
    email: session.email,
    role: session.role,
    company: session.company,
    phone: session.phone,
    avatar_url: session.avatar_url,
    is_active: session.is_active,
    created_at: session.created_at,
    updated_at: session.updated_at,
  };
  req.sessionTokenHash = tokenHash;
  req.authSource = extracted.source;
  req.isDemo = session.user_agent === 'koonage-demo-mode';

  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      sendError(res, 401, 'Authentication required.');
      return;
    }
    if (!roles.includes(req.user.role)) {
      sendError(res, 403, 'You do not have permission to perform this action.');
      return;
    }
    next();
  };
}
