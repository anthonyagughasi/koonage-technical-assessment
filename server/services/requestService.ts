import { getDb } from '../db/database';
import { AppError } from '../middleware/errorHandler';
import type { AuthenticatedUser } from '../middleware/auth';
import { generateId } from '../utils/token';
import {
  type RequestPriority,
  type RequestStatus,
  validateStatusTransition,
} from '../utils/statusTransitions';

export interface RequestListParams {
  search?: string;
  status?: RequestStatus;
  priority?: RequestPriority;
  category_id?: string;
  assigned_admin_id?: string;
  unassigned?: boolean;
  date_from?: string;
  date_to?: string;
  sort_by?: 'created_at' | 'updated_at' | 'priority' | 'status' | 'request_number' | 'title';
  sort_order?: 'asc' | 'desc';
  page?: number;
  page_size?: number;
}

const REQUEST_SELECT_SQL = `
  SELECT
    r.id,
    r.request_number,
    r.title,
    r.description,
    r.category_id,
    c.name AS category_name,
    r.priority,
    r.status,
    r.customer_id,
    cust.full_name AS customer_name,
    cust.email AS customer_email,
    cust.company AS customer_company,
    cust.avatar_url AS customer_avatar_url,
    r.assigned_admin_id,
    adm.full_name AS assigned_admin_name,
    adm.email AS assigned_admin_email,
    adm.avatar_url AS assigned_admin_avatar_url,
    r.created_at,
    r.updated_at,
    r.resolved_at,
    (SELECT COUNT(*) FROM request_comments rc
      WHERE rc.request_id = r.id
      AND (? = 'ADMINISTRATOR' OR rc.visibility = 'PUBLIC')) AS comment_count
  FROM service_requests r
  INNER JOIN categories c ON c.id = r.category_id
  INNER JOIN profiles cust ON cust.id = r.customer_id
  LEFT JOIN profiles adm ON adm.id = r.assigned_admin_id
`;

const SORT_COLUMN_MAP: Record<string, string> = {
  created_at: 'r.created_at',
  updated_at: 'r.updated_at',
  priority:
    "CASE r.priority WHEN 'URGENT' THEN 4 WHEN 'HIGH' THEN 3 WHEN 'MEDIUM' THEN 2 ELSE 1 END",
  status:
    "CASE r.status WHEN 'OPEN' THEN 1 WHEN 'ASSIGNED' THEN 2 WHEN 'IN_PROGRESS' THEN 3 WHEN 'ON_HOLD' THEN 4 WHEN 'RESOLVED' THEN 5 ELSE 6 END",
  request_number: 'r.request_number',
  title: 'LOWER(r.title)',
};

function nextRequestNumber(): string {
  const db = getDb();
  const year = new Date().getUTCFullYear();
  db.prepare(
    `INSERT INTO request_sequences (year, last_value) VALUES (?, 1)
     ON CONFLICT(year) DO UPDATE SET last_value = last_value + 1`
  ).run(year);

  const row = db
    .prepare('SELECT last_value FROM request_sequences WHERE year = ?')
    .get(year) as { last_value: number };

  return `KNG-${year}-${String(row.last_value).padStart(4, '0')}`;
}

export function getRawRequest(id: string) {
  const db = getDb();
  return db
    .prepare('SELECT * FROM service_requests WHERE id = ?')
    .get(id) as
    | {
        id: string;
        request_number: string;
        title: string;
        description: string;
        category_id: string;
        priority: RequestPriority;
        status: RequestStatus;
        customer_id: string;
        assigned_admin_id: string | null;
        created_at: string;
        updated_at: string;
        resolved_at: string | null;
      }
    | undefined;
}

export function ensureRequestAccess(requestId: string, user: AuthenticatedUser) {
  const reqRow = getRawRequest(requestId);
  if (!reqRow) {
    throw new AppError(404, 'Service request not found.');
  }
  if (user.role === 'CUSTOMER' && reqRow.customer_id !== user.id) {
    throw new AppError(403, 'You do not have permission to access this service request.');
  }
  return reqRow;
}

export function createServiceRequest(
  user: AuthenticatedUser,
  input: {
    title: string;
    description: string;
    category_id: string;
    priority: RequestPriority;
  }
) {
  const db = getDb();

  const category = db
    .prepare('SELECT id, is_active FROM categories WHERE id = ?')
    .get(input.category_id) as { id: string; is_active: number } | undefined;

  if (!category || !category.is_active) {
    throw new AppError(400, 'Please select an active service category.');
  }

  const requestId = generateId();
  const now = new Date().toISOString();

  db.transaction(() => {
    const requestNumber = nextRequestNumber();

    db.prepare(
      `INSERT INTO service_requests (
        id, request_number, title, description, category_id, priority, status,
        customer_id, assigned_admin_id, created_at, updated_at, resolved_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'OPEN', ?, NULL, ?, ?, NULL)`
    ).run(
      requestId,
      requestNumber,
      input.title,
      input.description,
      input.category_id,
      input.priority,
      user.id,
      now,
      now
    );

    db.prepare(
      `INSERT INTO request_status_history (
        id, request_id, previous_status, new_status, changed_by, comment, created_at
      ) VALUES (?, ?, NULL, 'OPEN', ?, 'Request submitted via customer portal.', ?)`
    ).run(generateId(), requestId, user.id, now);

    // Notify active administrators about the new request
    const admins = db
      .prepare("SELECT id FROM profiles WHERE role = 'ADMINISTRATOR' AND is_active = 1")
      .all() as Array<{ id: string }>;

    const insertNotif = db.prepare(
      `INSERT INTO notifications (id, user_id, request_id, title, message, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, 0, ?)`
    );

    for (const admin of admins) {
      if (admin.id === user.id) continue;
      insertNotif.run(
        generateId(),
        admin.id,
        requestId,
        input.priority === 'URGENT' ? 'New urgent request' : 'New service request',
        `${user.full_name} submitted ${requestNumber}: ${input.title}`,
        now
      );
    }
  })();

  return getServiceRequestById(requestId, user);
}

export function listServiceRequests(
  user: AuthenticatedUser,
  params: RequestListParams
) {
  const db = getDb();
  const whereClauses: string[] = [];
  const bindings: Array<string | number> = [];

  // Strict row-level customer isolation enforced in SQL
  if (user.role === 'CUSTOMER') {
    whereClauses.push('r.customer_id = ?');
    bindings.push(user.id);
  }

  if (params.status) {
    whereClauses.push('r.status = ?');
    bindings.push(params.status);
  }

  if (params.priority) {
    whereClauses.push('r.priority = ?');
    bindings.push(params.priority);
  }

  if (params.category_id) {
    whereClauses.push('r.category_id = ?');
    bindings.push(params.category_id);
  }

  if (user.role === 'ADMINISTRATOR') {
    if (params.unassigned) {
      whereClauses.push('r.assigned_admin_id IS NULL');
    } else if (params.assigned_admin_id) {
      whereClauses.push('r.assigned_admin_id = ?');
      bindings.push(params.assigned_admin_id);
    }
  }

  if (params.date_from) {
    whereClauses.push('r.created_at >= ?');
    bindings.push(`${params.date_from}T00:00:00.000Z`);
  }

  if (params.date_to) {
    whereClauses.push('r.created_at <= ?');
    bindings.push(`${params.date_to}T23:59:59.999Z`);
  }

  if (params.search && params.search.trim().length > 0) {
    const likeTerm = `%${params.search.trim()}%`;
    if (user.role === 'ADMINISTRATOR') {
      whereClauses.push(
        '(r.request_number LIKE ? COLLATE NOCASE OR r.title LIKE ? COLLATE NOCASE OR cust.full_name LIKE ? COLLATE NOCASE OR cust.email LIKE ? COLLATE NOCASE)'
      );
      bindings.push(likeTerm, likeTerm, likeTerm, likeTerm);
    } else {
      whereClauses.push(
        '(r.request_number LIKE ? COLLATE NOCASE OR r.title LIKE ? COLLATE NOCASE)'
      );
      bindings.push(likeTerm, likeTerm);
    }
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
  const sortExpr = SORT_COLUMN_MAP[params.sort_by || 'created_at'] || 'r.created_at';
  const sortDir = params.sort_order === 'asc' ? 'ASC' : 'DESC';

  const page = Math.max(1, params.page || 1);
  const pageSize = Math.min(100, Math.max(1, params.page_size || 10));
  const offset = (page - 1) * pageSize;

  const countRow = db
    .prepare(
      `SELECT COUNT(*) AS total
       FROM service_requests r
       INNER JOIN profiles cust ON cust.id = r.customer_id
       ${whereSql}`
    )
    .get(...bindings) as { total: number };

  const items = db
    .prepare(
      `${REQUEST_SELECT_SQL}
       ${whereSql}
       ORDER BY ${sortExpr} ${sortDir}, r.created_at DESC
       LIMIT ? OFFSET ?`
    )
    .all(user.role, ...bindings, pageSize, offset);

  const total = countRow.total;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return {
    items,
    pagination: {
      page,
      page_size: pageSize,
      total,
      total_pages: totalPages,
      has_next: page < totalPages,
      has_prev: page > 1,
    },
  };
}

export function getServiceRequestById(requestId: string, user: AuthenticatedUser) {
  ensureRequestAccess(requestId, user);
  const db = getDb();
  const row = db
    .prepare(`${REQUEST_SELECT_SQL} WHERE r.id = ?`)
    .get(user.role, requestId);

  if (!row) {
    throw new AppError(404, 'Service request not found.');
  }
  return row;
}

export function updateServiceRequest(
  requestId: string,
  user: AuthenticatedUser,
  input: {
    title?: string;
    description?: string;
    category_id?: string;
    priority?: RequestPriority;
  }
) {
  const existing = ensureRequestAccess(requestId, user);

  if (user.role === 'CUSTOMER') {
    if (existing.status === 'CLOSED' || existing.status === 'RESOLVED') {
      throw new AppError(
        409,
        'Resolved or closed requests cannot be edited. Add a comment instead.'
      );
    }
    if (input.priority !== undefined && input.priority !== existing.priority) {
      throw new AppError(403, 'Only administrators can change priority on an existing request.');
    }
  }

  const db = getDb();
  if (input.category_id) {
    const category = db
      .prepare('SELECT id, is_active FROM categories WHERE id = ?')
      .get(input.category_id) as { id: string; is_active: number } | undefined;
    if (!category || !category.is_active) {
      throw new AppError(400, 'Please select an active category.');
    }
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE service_requests
     SET title = ?, description = ?, category_id = ?, priority = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    input.title ?? existing.title,
    input.description ?? existing.description,
    input.category_id ?? existing.category_id,
    user.role === 'ADMINISTRATOR' ? (input.priority ?? existing.priority) : existing.priority,
    now,
    requestId
  );

  return getServiceRequestById(requestId, user);
}

export function deleteServiceRequest(requestId: string, user: AuthenticatedUser): void {
  const existing = ensureRequestAccess(requestId, user);

  if (user.role === 'CUSTOMER' && existing.status !== 'OPEN') {
    throw new AppError(
      403,
      'Customers may only delete requests that are still in OPEN status.'
    );
  }

  const db = getDb();
  db.prepare('DELETE FROM service_requests WHERE id = ?').run(requestId);
}

export function assignServiceRequest(
  requestId: string,
  admin: AuthenticatedUser,
  assignedAdminId: string | null,
  comment: string
) {
  const existing = ensureRequestAccess(requestId, admin);
  const db = getDb();
  let assigneeName = 'Unassigned';

  if (assignedAdminId !== null) {
    const targetAdmin = db
      .prepare(
        "SELECT id, full_name, role, is_active FROM profiles WHERE id = ?"
      )
      .get(assignedAdminId) as
      | { id: string; full_name: string; role: string; is_active: number }
      | undefined;

    if (!targetAdmin || targetAdmin.role !== 'ADMINISTRATOR' || !targetAdmin.is_active) {
      throw new AppError(400, 'Assigned user must be an active administrator.');
    }
    assigneeName = targetAdmin.full_name;
  }

  const now = new Date().toISOString();
  let nextStatus: RequestStatus = existing.status;

  // Automatically advance OPEN -> ASSIGNED when assigning an admin
  if (assignedAdminId !== null && existing.status === 'OPEN') {
    nextStatus = 'ASSIGNED';
  }

  db.transaction(() => {
    db.prepare(
      `UPDATE service_requests
       SET assigned_admin_id = ?, status = ?, updated_at = ?
       WHERE id = ?`
    ).run(assignedAdminId, nextStatus, now, requestId);

    const auditNote =
      comment.trim() ||
      (assignedAdminId
        ? `Assigned request to ${assigneeName}.`
        : 'Removed administrator assignment.');

    if (nextStatus !== existing.status || comment.trim() || existing.assigned_admin_id !== assignedAdminId) {
      db.prepare(
        `INSERT INTO request_status_history (
          id, request_id, previous_status, new_status, changed_by, comment, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(generateId(), requestId, existing.status, nextStatus, admin.id, auditNote, now);
    }

    // Notify assigned admin if different from actor
    if (assignedAdminId && assignedAdminId !== admin.id) {
      db.prepare(
        `INSERT INTO notifications (id, user_id, request_id, title, message, is_read, created_at)
         VALUES (?, ?, ?, ?, ?, 0, ?)`
      ).run(
        generateId(),
        assignedAdminId,
        requestId,
        `Assigned ${existing.request_number}`,
        `${admin.full_name} assigned "${existing.title}" to you.`,
        now
      );
    }

    // Notify customer when request gets assigned
    if (assignedAdminId && assignedAdminId !== existing.assigned_admin_id) {
      db.prepare(
        `INSERT INTO notifications (id, user_id, request_id, title, message, is_read, created_at)
         VALUES (?, ?, ?, ?, ?, 0, ?)`
      ).run(
        generateId(),
        existing.customer_id,
        requestId,
        'Request assigned',
        `${assigneeName} was assigned to ${existing.request_number}.`,
        now
      );
    }
  })();

  return getServiceRequestById(requestId, admin);
}

export function changeServiceRequestStatus(
  requestId: string,
  admin: AuthenticatedUser,
  input: { status: RequestStatus; comment?: string; reopen?: boolean }
) {
  const existing = ensureRequestAccess(requestId, admin);

  const check = validateStatusTransition(existing.status, input.status, {
    reopen: input.reopen,
    comment: input.comment,
  });

  if (!check.allowed) {
    throw new AppError(409, check.reason || 'Invalid status transition.');
  }

  const db = getDb();
  const now = new Date().toISOString();
  const resolvedAt =
    input.status === 'RESOLVED'
      ? now
      : input.status === 'CLOSED'
        ? existing.resolved_at || now
        : input.reopen || input.status === 'OPEN' || input.status === 'IN_PROGRESS'
          ? null
          : existing.resolved_at;

  const historyComment =
    input.comment?.trim() ||
    (input.reopen
      ? `Request explicitly reopened from ${existing.status} to ${input.status}.`
      : `Status updated from ${existing.status} to ${input.status}.`);

  db.transaction(() => {
    db.prepare(
      `UPDATE service_requests
       SET status = ?, resolved_at = ?, updated_at = ?
       WHERE id = ?`
    ).run(input.status, resolvedAt, now, requestId);

    db.prepare(
      `INSERT INTO request_status_history (
        id, request_id, previous_status, new_status, changed_by, comment, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      generateId(),
      requestId,
      existing.status,
      input.status,
      admin.id,
      historyComment,
      now
    );

    db.prepare(
      `INSERT INTO notifications (id, user_id, request_id, title, message, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, 0, ?)`
    ).run(
      generateId(),
      existing.customer_id,
      requestId,
      `Status updated: ${input.status.replace('_', ' ')}`,
      `${existing.request_number} moved from ${existing.status.replace('_', ' ')} to ${input.status.replace('_', ' ')}.`,
      now
    );
  })();

  return getServiceRequestById(requestId, admin);
}

export function changeServiceRequestPriority(
  requestId: string,
  admin: AuthenticatedUser,
  input: { priority: RequestPriority; comment?: string }
) {
  const existing = ensureRequestAccess(requestId, admin);
  if (existing.priority === input.priority) {
    return getServiceRequestById(requestId, admin);
  }

  const db = getDb();
  const now = new Date().toISOString();

  db.transaction(() => {
    db.prepare(
      `UPDATE service_requests SET priority = ?, updated_at = ? WHERE id = ?`
    ).run(input.priority, now, requestId);

    const note =
      input.comment?.trim() ||
      `Priority changed from ${existing.priority} to ${input.priority}.`;

    db.prepare(
      `INSERT INTO request_status_history (
        id, request_id, previous_status, new_status, changed_by, comment, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      generateId(),
      requestId,
      existing.status,
      existing.status,
      admin.id,
      note,
      now
    );
  })();

  return getServiceRequestById(requestId, admin);
}

export function getRequestHistory(requestId: string, user: AuthenticatedUser) {
  ensureRequestAccess(requestId, user);
  const db = getDb();

  return db
    .prepare(
      `SELECT
        h.id,
        h.request_id,
        h.previous_status,
        h.new_status,
        h.changed_by,
        p.full_name AS changed_by_name,
        p.role AS changed_by_role,
        h.comment,
        h.created_at
      FROM request_status_history h
      INNER JOIN profiles p ON p.id = h.changed_by
      WHERE h.request_id = ?
      ORDER BY h.created_at DESC, h.rowid DESC`
    )
    .all(requestId);
}
