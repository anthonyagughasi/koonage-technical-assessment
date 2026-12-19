import { getDb } from '../db/database';
import { AppError } from '../middleware/errorHandler';
import type { AuthenticatedUser } from '../middleware/auth';
import { ensureRequestAccess } from './requestService';
import { generateId } from '../utils/token';
import type { CommentVisibility } from '../utils/statusTransitions';

export function listComments(requestId: string, user: AuthenticatedUser) {
  ensureRequestAccess(requestId, user);
  const db = getDb();

  // Enforce internal note isolation strictly at the SQL layer
  const visibilityFilter =
    user.role === 'ADMINISTRATOR' ? '' : "AND c.visibility = 'PUBLIC'";

  return db
    .prepare(
      `SELECT
        c.id,
        c.request_id,
        c.author_id,
        p.full_name AS author_name,
        p.role AS author_role,
        p.avatar_url AS author_avatar_url,
        c.content,
        c.visibility,
        c.created_at,
        c.updated_at
      FROM request_comments c
      INNER JOIN profiles p ON p.id = c.author_id
      WHERE c.request_id = ? ${visibilityFilter}
      ORDER BY c.created_at ASC, c.rowid ASC`
    )
    .all(requestId);
}

export function createComment(
  requestId: string,
  user: AuthenticatedUser,
  input: { content: string; visibility?: CommentVisibility }
) {
  const reqRow = ensureRequestAccess(requestId, user);
  const requestedVisibility: CommentVisibility = input.visibility || 'PUBLIC';

  if (requestedVisibility === 'INTERNAL' && user.role !== 'ADMINISTRATOR') {
    throw new AppError(403, 'Only administrators can create internal notes.');
  }

  const db = getDb();
  const commentId = generateId();
  const now = new Date().toISOString();

  db.transaction(() => {
    db.prepare(
      `INSERT INTO request_comments (id, request_id, author_id, content, visibility, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(commentId, requestId, user.id, input.content, requestedVisibility, now, now);

    db.prepare('UPDATE service_requests SET updated_at = ? WHERE id = ?').run(
      now,
      requestId
    );

    // Notify counterpart only for PUBLIC comments
    if (requestedVisibility === 'PUBLIC') {
      if (user.role === 'ADMINISTRATOR') {
        db.prepare(
          `INSERT INTO notifications (id, user_id, request_id, title, message, is_read, created_at)
           VALUES (?, ?, ?, ?, ?, 0, ?)`
        ).run(
          generateId(),
          reqRow.customer_id,
          requestId,
          `Reply on ${reqRow.request_number}`,
          `${user.full_name} replied to "${reqRow.title}".`,
          now
        );
      } else if (reqRow.assigned_admin_id) {
        db.prepare(
          `INSERT INTO notifications (id, user_id, request_id, title, message, is_read, created_at)
           VALUES (?, ?, ?, ?, ?, 0, ?)`
        ).run(
          generateId(),
          reqRow.assigned_admin_id,
          requestId,
          `Customer replied on ${reqRow.request_number}`,
          `${user.full_name} commented on "${reqRow.title}".`,
          now
        );
      }
    }
  })();

  return db
    .prepare(
      `SELECT
        c.id,
        c.request_id,
        c.author_id,
        p.full_name AS author_name,
        p.role AS author_role,
        p.avatar_url AS author_avatar_url,
        c.content,
        c.visibility,
        c.created_at,
        c.updated_at
      FROM request_comments c
      INNER JOIN profiles p ON p.id = c.author_id
      WHERE c.id = ?`
    )
    .get(commentId);
}
