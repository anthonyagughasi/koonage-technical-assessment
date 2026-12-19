import { getDb } from '../db/database';
import { env } from '../config/env';
import { hashPassword, verifyPassword } from '../utils/password';
import { generateId, generateOpaqueToken, hashToken } from '../utils/token';
import { AppError } from '../middleware/errorHandler';
import type { AuthenticatedUser } from '../middleware/auth';

const PUBLIC_PROFILE_COLS = `
  id, full_name, email, role, company, phone, avatar_url, is_active, created_at, updated_at
`;

function createSession(userId: string, userAgent: string) {
  const db = getDb();
  const token = generateOpaqueToken(32);
  const tokenHash = hashToken(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + env.sessionTtlHours * 60 * 60 * 1000);

  db.prepare(
    `INSERT INTO sessions (id, user_id, token_hash, expires_at, user_agent, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(generateId(), userId, tokenHash, expiresAt.toISOString(), userAgent.slice(0, 250), now.toISOString());

  return { token, expiresAt };
}

export function registerCustomer(
  input: {
    full_name: string;
    email: string;
    password: string;
    company?: string;
    phone?: string;
  },
  userAgent: string
) {
  const db = getDb();
  const email = input.email.toLowerCase();

  const existing = db
    .prepare('SELECT id FROM profiles WHERE email = ?')
    .get(email) as { id: string } | undefined;
  if (existing) {
    throw new AppError(409, 'An account with this email address already exists.');
  }

  const now = new Date().toISOString();
  const id = generateId();
  const passwordHash = hashPassword(input.password);

  // Public registration is strictly hardcoded to CUSTOMER role — never trusts client input.
  db.prepare(
    `INSERT INTO profiles (
      id, full_name, email, password_hash, role, company, phone, avatar_url, is_active, created_at, updated_at
    ) VALUES (?, ?, ?, ?, 'CUSTOMER', ?, ?, NULL, 1, ?, ?)`
  ).run(id, input.full_name, email, passwordHash, input.company || '', input.phone || '', now, now);

  const user = db
    .prepare(`SELECT ${PUBLIC_PROFILE_COLS} FROM profiles WHERE id = ?`)
    .get(id) as AuthenticatedUser;

  const session = createSession(id, userAgent);

  return { user, token: session.token, expiresAt: session.expiresAt };
}

export function loginUser(
  input: { email: string; password: string },
  userAgent: string
) {
  const db = getDb();
  const email = input.email.toLowerCase();

  const row = db
    .prepare(
      `SELECT ${PUBLIC_PROFILE_COLS}, password_hash FROM profiles WHERE email = ?`
    )
    .get(email) as (AuthenticatedUser & { password_hash: string }) | undefined;

  if (!row || !verifyPassword(input.password, row.password_hash)) {
    throw new AppError(401, 'Invalid email address or password.');
  }

  if (!row.is_active) {
    throw new AppError(403, 'Your account has been deactivated. Contact an administrator.');
  }

  const { password_hash: _ignored, ...user } = row;
  const session = createSession(user.id, userAgent);

  // Periodically prune expired sessions for this user
  db.prepare('DELETE FROM sessions WHERE user_id = ? AND expires_at <= ?').run(
    user.id,
    new Date().toISOString()
  );

  return { user, token: session.token, expiresAt: session.expiresAt };
}

export function createDemoSession(role: 'CUSTOMER' | 'ADMINISTRATOR') {
  if (!env.seedDemoData) {
    throw new AppError(403, 'Demo mode is disabled on this deployment.');
  }

  const db = getDb();
  const targetEmail =
    role === 'ADMINISTRATOR' ? env.demoAdminEmail : env.demoCustomerEmail;

  const user = db
    .prepare(
      `SELECT ${PUBLIC_PROFILE_COLS} FROM profiles WHERE email = ? AND is_active = 1`
    )
    .get(targetEmail) as AuthenticatedUser | undefined;

  if (!user) {
    throw new AppError(
      404,
      'Demo workspace account is not available. Please contact an administrator.'
    );
  }

  const session = createSession(user.id, 'koonage-demo-mode');
  return { user, token: session.token, expiresAt: session.expiresAt, isDemo: true };
}

export function logoutSession(tokenHash: string | undefined): void {
  if (!tokenHash) return;
  const db = getDb();
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
}

export function requestPasswordReset(emailRaw: string) {
  const db = getDb();
  const email = emailRaw.toLowerCase();
  const user = db
    .prepare('SELECT id, is_active FROM profiles WHERE email = ?')
    .get(email) as { id: string; is_active: number } | undefined;

  // Always return a neutral message to avoid account enumeration
  if (!user || !user.is_active) {
    return {
      message:
        'If an active account matches that email address, a password reset link has been generated.',
      reset_token_preview: undefined as string | undefined,
    };
  }

  const rawToken = generateOpaqueToken(24);
  const tokenHash = hashToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 60 * 60 * 1000); // 1 hour

  db.transaction(() => {
    db.prepare('DELETE FROM password_resets WHERE user_id = ?').run(user.id);
    db.prepare(
      `INSERT INTO password_resets (id, user_id, token_hash, expires_at, used_at, created_at)
       VALUES (?, ?, ?, ?, NULL, ?)`
    ).run(generateId(), user.id, tokenHash, expiresAt.toISOString(), now.toISOString());
  })();

  // In non-production self-contained mode, return the token so the demo user can complete reset without SMTP
  return {
    message:
      'If an active account matches that email address, a password reset link has been generated.',
    reset_token_preview: !env.isProd ? rawToken : undefined,
  };
}

export function resetPasswordWithToken(rawToken: string, newPassword: string): void {
  const db = getDb();
  const tokenHash = hashToken(rawToken);

  const row = db
    .prepare(
      `SELECT id, user_id, expires_at, used_at FROM password_resets WHERE token_hash = ?`
    )
    .get(tokenHash) as
    | { id: string; user_id: string; expires_at: string; used_at: string | null }
    | undefined;

  if (!row || row.used_at || new Date(row.expires_at).getTime() <= Date.now()) {
    throw new AppError(400, 'This password reset link is invalid or has expired.');
  }

  const now = new Date().toISOString();
  const newHash = hashPassword(newPassword);

  db.transaction(() => {
    db.prepare('UPDATE profiles SET password_hash = ?, updated_at = ? WHERE id = ?').run(
      newHash,
      now,
      row.user_id
    );
    db.prepare('UPDATE password_resets SET used_at = ? WHERE id = ?').run(now, row.id);
    // Invalidate all existing sessions on password reset
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.user_id);
  })();
}

export function updateProfile(
  userId: string,
  input: { full_name?: string; company?: string; phone?: string }
): AuthenticatedUser {
  const db = getDb();
  const current = db
    .prepare(`SELECT ${PUBLIC_PROFILE_COLS} FROM profiles WHERE id = ?`)
    .get(userId) as AuthenticatedUser | undefined;

  if (!current) {
    throw new AppError(404, 'Profile not found.');
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE profiles
     SET full_name = ?, company = ?, phone = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    input.full_name ?? current.full_name,
    input.company ?? current.company,
    input.phone ?? current.phone,
    now,
    userId
  );

  return db
    .prepare(`SELECT ${PUBLIC_PROFILE_COLS} FROM profiles WHERE id = ?`)
    .get(userId) as AuthenticatedUser;
}

export function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
  keepSessionTokenHash?: string
): void {
  const db = getDb();
  const row = db
    .prepare('SELECT password_hash FROM profiles WHERE id = ?')
    .get(userId) as { password_hash: string } | undefined;

  if (!row || !verifyPassword(currentPassword, row.password_hash)) {
    throw new AppError(400, 'Current password is incorrect.');
  }

  const now = new Date().toISOString();
  const newHash = hashPassword(newPassword);

  db.transaction(() => {
    db.prepare('UPDATE profiles SET password_hash = ?, updated_at = ? WHERE id = ?').run(
      newHash,
      now,
      userId
    );
    // Revoke other active sessions while preserving the current one
    if (keepSessionTokenHash) {
      db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').run(
        userId,
        keepSessionTokenHash
      );
    }
  })();
}
