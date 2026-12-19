import type Database from 'better-sqlite3';

interface Migration {
  version: string;
  name: string;
  up: string;
}

const migrations: Migration[] = [
  {
    version: '001',
    name: 'initial_schema',
    up: `
      CREATE TABLE IF NOT EXISTS profiles (
        id TEXT PRIMARY KEY,
        full_name TEXT NOT NULL CHECK(length(trim(full_name)) >= 2),
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'CUSTOMER' CHECK(role IN ('CUSTOMER', 'ADMINISTRATOR')),
        company TEXT NOT NULL DEFAULT '',
        phone TEXT NOT NULL DEFAULT '',
        avatar_url TEXT,
        is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0, 1)),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        expires_at TEXT NOT NULL,
        user_agent TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS password_resets (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        expires_at TEXT NOT NULL,
        used_at TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE COLLATE NOCASE,
        description TEXT NOT NULL DEFAULT '',
        is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0, 1)),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS service_requests (
        id TEXT PRIMARY KEY,
        request_number TEXT NOT NULL UNIQUE,
        title TEXT NOT NULL CHECK(length(trim(title)) >= 4),
        description TEXT NOT NULL CHECK(length(trim(description)) >= 10),
        category_id TEXT NOT NULL,
        priority TEXT NOT NULL DEFAULT 'MEDIUM' CHECK(priority IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT')),
        status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN', 'ASSIGNED', 'IN_PROGRESS', 'ON_HOLD', 'RESOLVED', 'CLOSED')),
        customer_id TEXT NOT NULL,
        assigned_admin_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        resolved_at TEXT,
        FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT,
        FOREIGN KEY (customer_id) REFERENCES profiles(id) ON DELETE RESTRICT,
        FOREIGN KEY (assigned_admin_id) REFERENCES profiles(id) ON DELETE SET NULL
      );

      CREATE TABLE IF NOT EXISTS request_status_history (
        id TEXT PRIMARY KEY,
        request_id TEXT NOT NULL,
        previous_status TEXT CHECK(previous_status IS NULL OR previous_status IN ('OPEN', 'ASSIGNED', 'IN_PROGRESS', 'ON_HOLD', 'RESOLVED', 'CLOSED')),
        new_status TEXT NOT NULL CHECK(new_status IN ('OPEN', 'ASSIGNED', 'IN_PROGRESS', 'ON_HOLD', 'RESOLVED', 'CLOSED')),
        changed_by TEXT NOT NULL,
        comment TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        FOREIGN KEY (request_id) REFERENCES service_requests(id) ON DELETE CASCADE,
        FOREIGN KEY (changed_by) REFERENCES profiles(id) ON DELETE RESTRICT
      );

      CREATE TABLE IF NOT EXISTS request_comments (
        id TEXT PRIMARY KEY,
        request_id TEXT NOT NULL,
        author_id TEXT NOT NULL,
        content TEXT NOT NULL CHECK(length(trim(content)) >= 1),
        visibility TEXT NOT NULL DEFAULT 'PUBLIC' CHECK(visibility IN ('PUBLIC', 'INTERNAL')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (request_id) REFERENCES service_requests(id) ON DELETE CASCADE,
        FOREIGN KEY (author_id) REFERENCES profiles(id) ON DELETE RESTRICT
      );

      CREATE TABLE IF NOT EXISTS notifications (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        request_id TEXT,
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        is_read INTEGER NOT NULL DEFAULT 0 CHECK(is_read IN (0, 1)),
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE,
        FOREIGN KEY (request_id) REFERENCES service_requests(id) ON DELETE CASCADE
      );

      -- Sequence table for human-readable KNG-YYYY-XXXX request numbers
      CREATE TABLE IF NOT EXISTS request_sequences (
        year INTEGER PRIMARY KEY,
        last_value INTEGER NOT NULL DEFAULT 0
      );

      -- Performance indexes for frequently queried columns
      CREATE INDEX IF NOT EXISTS idx_profiles_role ON profiles(role);
      CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
      CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);
      CREATE INDEX IF NOT EXISTS idx_requests_customer_id ON service_requests(customer_id);
      CREATE INDEX IF NOT EXISTS idx_requests_assigned_admin_id ON service_requests(assigned_admin_id);
      CREATE INDEX IF NOT EXISTS idx_requests_status ON service_requests(status);
      CREATE INDEX IF NOT EXISTS idx_requests_priority ON service_requests(priority);
      CREATE INDEX IF NOT EXISTS idx_requests_category_id ON service_requests(category_id);
      CREATE INDEX IF NOT EXISTS idx_requests_created_at ON service_requests(created_at);
      CREATE INDEX IF NOT EXISTS idx_requests_request_number ON service_requests(request_number);
      CREATE INDEX IF NOT EXISTS idx_history_request_id ON request_status_history(request_id, created_at);
      CREATE INDEX IF NOT EXISTS idx_comments_request_id ON request_comments(request_id, visibility, created_at);
      CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, is_read, created_at);
    `,
  },
];

export function runMigrations(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const appliedRows = db
    .prepare('SELECT version FROM schema_migrations')
    .all() as { version: string }[];
  const applied = new Set(appliedRows.map((r) => r.version));

  const insertMigration = db.prepare(
    'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)'
  );

  for (const migration of migrations) {
    if (applied.has(migration.version)) continue;
    const apply = db.transaction(() => {
      db.exec(migration.up);
      insertMigration.run(migration.version, migration.name, new Date().toISOString());
    });
    apply();
  }
}
