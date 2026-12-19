import { getDb } from '../db/database';
import { AppError } from '../middleware/errorHandler';
import { generateId } from '../utils/token';

export function listCategories(options: { includeInactive?: boolean } = {}) {
  const db = getDb();
  const where = options.includeInactive ? '' : 'WHERE c.is_active = 1';
  return db
    .prepare(
      `SELECT
        c.id,
        c.name,
        c.description,
        c.is_active,
        c.created_at,
        c.updated_at,
        (SELECT COUNT(*) FROM service_requests r WHERE r.category_id = c.id) AS request_count
      FROM categories c
      ${where}
      ORDER BY LOWER(c.name) ASC`
    )
    .all();
}

export function createCategory(input: {
  name: string;
  description?: string;
  is_active?: boolean;
}) {
  const db = getDb();
  const existing = db
    .prepare('SELECT id FROM categories WHERE name = ?')
    .get(input.name) as { id: string } | undefined;
  if (existing) {
    throw new AppError(409, 'A category with this name already exists.');
  }

  const id = generateId();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO categories (id, name, description, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, input.name, input.description || '', input.is_active === false ? 0 : 1, now, now);

  return db
    .prepare(
      `SELECT id, name, description, is_active, created_at, updated_at, 0 AS request_count
       FROM categories WHERE id = ?`
    )
    .get(id);
}

export function updateCategory(
  id: string,
  input: { name?: string; description?: string; is_active?: boolean }
) {
  const db = getDb();
  const current = db
    .prepare('SELECT * FROM categories WHERE id = ?')
    .get(id) as
    | { id: string; name: string; description: string; is_active: number }
    | undefined;

  if (!current) {
    throw new AppError(404, 'Category not found.');
  }

  if (input.name && input.name.toLowerCase() !== current.name.toLowerCase()) {
    const conflict = db
      .prepare('SELECT id FROM categories WHERE name = ? AND id != ?')
      .get(input.name, id) as { id: string } | undefined;
    if (conflict) {
      throw new AppError(409, 'Another category already uses this name.');
    }
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE categories SET name = ?, description = ?, is_active = ?, updated_at = ? WHERE id = ?`
  ).run(
    input.name ?? current.name,
    input.description ?? current.description,
    input.is_active === undefined ? current.is_active : input.is_active ? 1 : 0,
    now,
    id
  );

  return db
    .prepare(
      `SELECT
        c.id, c.name, c.description, c.is_active, c.created_at, c.updated_at,
        (SELECT COUNT(*) FROM service_requests r WHERE r.category_id = c.id) AS request_count
       FROM categories c WHERE c.id = ?`
    )
    .get(id);
}

export function deleteCategory(id: string): void {
  const db = getDb();
  const existing = db
    .prepare('SELECT id FROM categories WHERE id = ?')
    .get(id) as { id: string } | undefined;

  if (!existing) {
    throw new AppError(404, 'Category not found.');
  }

  const usage = db
    .prepare('SELECT COUNT(*) AS count FROM service_requests WHERE category_id = ?')
    .get(id) as { count: number };

  if (usage.count > 0) {
    throw new AppError(
      409,
      'Cannot delete a category that has linked service requests. Deactivate it instead.'
    );
  }

  db.prepare('DELETE FROM categories WHERE id = ?').run(id);
}
