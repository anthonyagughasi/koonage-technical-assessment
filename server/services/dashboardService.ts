import { getDb } from '../db/database';
import { REQUEST_PRIORITIES, REQUEST_STATUSES } from '../utils/statusTransitions';

function buildRecentDateBuckets(days: number): string[] {
  const buckets: string[] = [];
  const today = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setUTCDate(today.getUTCDate() - i);
    buckets.push(d.toISOString().slice(0, 10));
  }
  return buckets;
}

export function getAdminDashboard() {
  const db = getDb();

  const summary = db
    .prepare(
      `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status = 'OPEN' THEN 1 ELSE 0 END) AS open,
        SUM(CASE WHEN status = 'ASSIGNED' THEN 1 ELSE 0 END) AS assigned,
        SUM(CASE WHEN status = 'IN_PROGRESS' THEN 1 ELSE 0 END) AS in_progress,
        SUM(CASE WHEN status = 'ON_HOLD' THEN 1 ELSE 0 END) AS on_hold,
        SUM(CASE WHEN status = 'RESOLVED' THEN 1 ELSE 0 END) AS resolved,
        SUM(CASE WHEN status = 'CLOSED' THEN 1 ELSE 0 END) AS closed,
        SUM(CASE WHEN priority = 'URGENT' THEN 1 ELSE 0 END) AS urgent,
        SUM(CASE WHEN assigned_admin_id IS NULL AND status NOT IN ('RESOLVED', 'CLOSED') THEN 1 ELSE 0 END) AS unassigned
      FROM service_requests`
    )
    .get() as Record<string, number | null>;

  const statusRows = db
    .prepare('SELECT status, COUNT(*) AS count FROM service_requests GROUP BY status')
    .all() as Array<{ status: string; count: number }>;
  const statusMap = new Map(statusRows.map((r) => [r.status, r.count]));
  const by_status = REQUEST_STATUSES.map((status) => ({
    status,
    count: statusMap.get(status) || 0,
  }));

  const priorityRows = db
    .prepare('SELECT priority, COUNT(*) AS count FROM service_requests GROUP BY priority')
    .all() as Array<{ priority: string; count: number }>;
  const priorityMap = new Map(priorityRows.map((r) => [r.priority, r.count]));
  const by_priority = REQUEST_PRIORITIES.map((priority) => ({
    priority,
    count: priorityMap.get(priority) || 0,
  }));

  const category_breakdown = db
    .prepare(
      `SELECT c.id, c.name, COUNT(r.id) AS count
       FROM categories c
       LEFT JOIN service_requests r ON r.category_id = c.id
       WHERE c.is_active = 1
       GROUP BY c.id, c.name
       ORDER BY count DESC, LOWER(c.name) ASC`
    )
    .all();

  const days = buildRecentDateBuckets(14);
  const earliest = `${days[0]}T00:00:00.000Z`;

  const createdRows = db
    .prepare(
      `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS count
       FROM service_requests
       WHERE created_at >= ?
       GROUP BY day`
    )
    .all(earliest) as Array<{ day: string; count: number }>;
  const createdMap = new Map(createdRows.map((r) => [r.day, r.count]));

  const resolvedRows = db
    .prepare(
      `SELECT substr(resolved_at, 1, 10) AS day, COUNT(*) AS count
       FROM service_requests
       WHERE resolved_at IS NOT NULL AND resolved_at >= ?
       GROUP BY day`
    )
    .all(earliest) as Array<{ day: string; count: number }>;
  const resolvedMap = new Map(resolvedRows.map((r) => [r.day, r.count]));

  const trends = days.map((day) => ({
    date: day,
    label: new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    }),
    created: createdMap.get(day) || 0,
    resolved: resolvedMap.get(day) || 0,
  }));

  const recent_activity = db
    .prepare(
      `SELECT
        r.id,
        r.request_number,
        r.title,
        r.priority,
        r.status,
        c.name AS category_name,
        cust.full_name AS customer_name,
        adm.full_name AS assigned_admin_name,
        r.created_at,
        r.updated_at
      FROM service_requests r
      INNER JOIN categories c ON c.id = r.category_id
      INNER JOIN profiles cust ON cust.id = r.customer_id
      LEFT JOIN profiles adm ON adm.id = r.assigned_admin_id
      ORDER BY r.updated_at DESC
      LIMIT 8`
    )
    .all();

  const totalCustomers = (
    db
      .prepare("SELECT COUNT(*) AS count FROM profiles WHERE role = 'CUSTOMER'")
      .get() as { count: number }
  ).count;

  return {
    metrics: {
      total: summary.total || 0,
      open: summary.open || 0,
      assigned: summary.assigned || 0,
      in_progress: summary.in_progress || 0,
      on_hold: summary.on_hold || 0,
      resolved: summary.resolved || 0,
      closed: summary.closed || 0,
      urgent: summary.urgent || 0,
      unassigned: summary.unassigned || 0,
      customers: totalCustomers,
    },
    by_status,
    by_priority,
    category_breakdown,
    trends,
    recent_activity,
  };
}

export function getCustomerDashboard(customerId: string) {
  const db = getDb();

  const summary = db
    .prepare(
      `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status IN ('OPEN', 'ASSIGNED') THEN 1 ELSE 0 END) AS open,
        SUM(CASE WHEN status IN ('IN_PROGRESS', 'ON_HOLD') THEN 1 ELSE 0 END) AS in_progress,
        SUM(CASE WHEN status IN ('RESOLVED', 'CLOSED') THEN 1 ELSE 0 END) AS resolved,
        SUM(CASE WHEN status = 'OPEN' THEN 1 ELSE 0 END) AS status_open,
        SUM(CASE WHEN status = 'CLOSED' THEN 1 ELSE 0 END) AS status_closed
      FROM service_requests
      WHERE customer_id = ?`
    )
    .get(customerId) as Record<string, number | null>;

  const recent_requests = db
    .prepare(
      `SELECT
        r.id,
        r.request_number,
        r.title,
        r.priority,
        r.status,
        c.name AS category_name,
        adm.full_name AS assigned_admin_name,
        r.created_at,
        r.updated_at
      FROM service_requests r
      INNER JOIN categories c ON c.id = r.category_id
      LEFT JOIN profiles adm ON adm.id = r.assigned_admin_id
      WHERE r.customer_id = ?
      ORDER BY r.updated_at DESC
      LIMIT 6`
    )
    .all(customerId);

  const by_status_rows = db
    .prepare(
      `SELECT status, COUNT(*) AS count
       FROM service_requests
       WHERE customer_id = ?
       GROUP BY status`
    )
    .all(customerId) as Array<{ status: string; count: number }>;
  const map = new Map(by_status_rows.map((r) => [r.status, r.count]));
  const by_status = REQUEST_STATUSES.map((status) => ({
    status,
    count: map.get(status) || 0,
  }));

  return {
    metrics: {
      total: summary.total || 0,
      open: summary.open || 0,
      in_progress: summary.in_progress || 0,
      resolved: summary.resolved || 0,
      status_open: summary.status_open || 0,
      status_closed: summary.status_closed || 0,
    },
    by_status,
    recent_requests,
  };
}
