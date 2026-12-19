import { getDb } from '../db/database';
import { AppError } from '../middleware/errorHandler';

export function listNotifications(userId: string) {
  const db = getDb();
  const items = db
    .prepare(
      `SELECT
        n.id,
        n.user_id,
        n.request_id,
        r.request_number,
        n.title,
        n.message,
        n.is_read,
        n.created_at
      FROM notifications n
      LEFT JOIN service_requests r ON r.id = n.request_id
      WHERE n.user_id = ?
      ORDER BY n.created_at DESC
      LIMIT 60`
    )
    .all(userId);

  const unread = db
    .prepare(
      'SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND is_read = 0'
    )
    .get(userId) as { count: number };

  return {
    items,
    unread_count: unread.count,
  };
}

export function markNotificationRead(notificationId: string, userId: string) {
  const db = getDb();
  const existing = db
    .prepare('SELECT id, user_id FROM notifications WHERE id = ?')
    .get(notificationId) as { id: string; user_id: string } | undefined;

  if (!existing) {
    throw new AppError(404, 'Notification not found.');
  }
  if (existing.user_id !== userId) {
    throw new AppError(403, 'You do not have permission to modify this notification.');
  }

  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(notificationId);

  return db
    .prepare(
      `SELECT id, user_id, request_id, title, message, is_read, created_at
       FROM notifications WHERE id = ?`
    )
    .get(notificationId);
}

export function markAllNotificationsRead(userId: string): void {
  const db = getDb();
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0').run(
    userId
  );
}
