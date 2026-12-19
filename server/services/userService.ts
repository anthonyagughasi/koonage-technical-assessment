import { getDb } from '../db/database';
import { env } from '../config/env';
import { AppError } from '../middleware/errorHandler';

export function listAdmins() {
  const db = getDb();
  return db
    .prepare(
      `SELECT id, full_name, email, company, avatar_url
       FROM profiles
       WHERE role = 'ADMINISTRATOR' AND is_active = 1
       ORDER BY LOWER(full_name) ASC`
    )
    .all();
}

export function listCustomers(search = '') {
  const db = getDb();
  const hasSearch = search.trim().length > 0;
  const term = `%${search.trim()}%`;
  const whereClause = hasSearch
    ? "WHERE p.role = 'CUSTOMER' AND (p.full_name LIKE ? COLLATE NOCASE OR p.email LIKE ? COLLATE NOCASE OR p.company LIKE ? COLLATE NOCASE)"
    : "WHERE p.role = 'CUSTOMER'";

  const params = hasSearch ? [term, term, term] : [];

  return db
    .prepare(
      `SELECT
        p.id,
        p.full_name,
        p.email,
        p.company,
        p.phone,
        p.avatar_url,
        p.is_active,
        p.created_at,
        p.updated_at,
        (SELECT COUNT(*) FROM service_requests r WHERE r.customer_id = p.id) AS total_requests,
        (SELECT COUNT(*) FROM service_requests r WHERE r.customer_id = p.id AND r.status NOT IN ('RESOLVED', 'CLOSED')) AS open_requests
      FROM profiles p
      ${whereClause}
      ORDER BY p.created_at DESC`
    )
    .all(...params);
}

export function updateCustomerActiveState(customerId: string, isActive: boolean) {
  const db = getDb();
  const row = db
    .prepare("SELECT id, email, role FROM profiles WHERE id = ?")
    .get(customerId) as { id: string; email: string; role: string } | undefined;

  if (!row || row.role !== 'CUSTOMER') {
    throw new AppError(404, 'Customer account not found.');
  }

  if (!isActive && env.seedDemoData && row.email.toLowerCase() === env.demoCustomerEmail) {
    throw new AppError(403, 'The built-in demo customer account cannot be deactivated.');
  }

  const now = new Date().toISOString();
  db.transaction(() => {
    db.prepare('UPDATE profiles SET is_active = ?, updated_at = ? WHERE id = ?').run(
      isActive ? 1 : 0,
      now,
      customerId
    );
    if (!isActive) {
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(customerId);
    }
  })();

  return db
    .prepare(
      `SELECT
        p.id, p.full_name, p.email, p.company, p.phone, p.avatar_url, p.is_active, p.created_at, p.updated_at,
        (SELECT COUNT(*) FROM service_requests r WHERE r.customer_id = p.id) AS total_requests,
        (SELECT COUNT(*) FROM service_requests r WHERE r.customer_id = p.id AND r.status NOT IN ('RESOLVED', 'CLOSED')) AS open_requests
      FROM profiles p WHERE p.id = ?`
    )
    .get(customerId);
}
