// server.ts
import path4 from "node:path";
import fs3 from "node:fs";
import express2 from "express";
import { createServer as createViteServer } from "vite";

// server/config/env.ts
import path from "node:path";
import dotenv from "dotenv";
dotenv.config();
var parseOrigins = (raw) => {
  if (!raw) return [];
  return raw.split(",").map((o) => o.trim()).filter(Boolean);
};
var isVercel = Boolean(process.env.VERCEL);
var env = {
  nodeEnv: process.env.NODE_ENV || "development",
  isProd: process.env.NODE_ENV === "production",
  isTest: process.env.NODE_ENV === "test" || Boolean(process.env.VITEST),
  isVercel,
  port: Number(process.env.PORT || 3e3),
  appUrl: process.env.APP_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000"),
  databasePath: process.env.DATABASE_PATH || (isVercel ? "/tmp/koonage.db" : path.resolve(process.cwd(), "data", "koonage.db")),
  corsOrigins: parseOrigins(process.env.CORS_ORIGINS),
  sessionTtlHours: Math.max(1, Number(process.env.SESSION_TTL_HOURS || 24)),
  seedDemoData: process.env.SEED_DEMO_DATA !== "false",
  demoAdminEmail: (process.env.DEMO_ADMIN_EMAIL || "admin@koonage.com").toLowerCase(),
  demoAdminPassword: process.env.DEMO_ADMIN_PASSWORD || "KoonageAdmin2026!",
  demoCustomerEmail: (process.env.DEMO_CUSTOMER_EMAIL || "marcus.cole@acmelogistics.com").toLowerCase(),
  demoCustomerPassword: process.env.DEMO_CUSTOMER_PASSWORD || "Customer2026!"
};

// server/db/database.ts
import fs from "node:fs";
import path2 from "node:path";
import Database from "better-sqlite3";

// server/db/migrations.ts
var migrations = [
  {
    version: "001",
    name: "initial_schema",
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
    `
  }
];
function runMigrations(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);
  const appliedRows = db.prepare("SELECT version FROM schema_migrations").all();
  const applied = new Set(appliedRows.map((r) => r.version));
  const insertMigration = db.prepare(
    "INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)"
  );
  for (const migration of migrations) {
    if (applied.has(migration.version)) continue;
    const apply = db.transaction(() => {
      db.exec(migration.up);
      insertMigration.run(migration.version, migration.name, (/* @__PURE__ */ new Date()).toISOString());
    });
    apply();
  }
}

// server/db/database.ts
var dbInstance = null;
function createDatabase(filePath) {
  if (filePath !== ":memory:") {
    const dir = path2.dirname(path2.resolve(filePath));
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new Database(filePath);
  if (filePath !== ":memory:") {
    try {
      db.pragma("journal_mode = WAL");
    } catch {
      db.pragma("journal_mode = DELETE");
    }
  }
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  runMigrations(db);
  return db;
}
function getDb() {
  if (!dbInstance) {
    dbInstance = createDatabase(env.databasePath);
  }
  return dbInstance;
}
function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

// server/utils/password.ts
import crypto from "node:crypto";
var KEY_LENGTH = 64;
var SALT_BYTES = 16;
function hashPassword(password) {
  const salt = crypto.randomBytes(SALT_BYTES).toString("hex");
  const derived = crypto.scryptSync(password, salt, KEY_LENGTH).toString("hex");
  return `${salt}:${derived}`;
}
function verifyPassword(password, storedHash) {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, "hex");
  const derivedBuf = crypto.scryptSync(password, salt, keyBuf.length);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

// server/utils/token.ts
import crypto2 from "node:crypto";
function generateOpaqueToken(bytes = 32) {
  return crypto2.randomBytes(bytes).toString("base64url");
}
function hashToken(token) {
  return crypto2.createHash("sha256").update(token).digest("hex");
}
function generateId() {
  return crypto2.randomUUID();
}

// server/db/seed.ts
function daysAgo(days, hourOffset = 10) {
  const d = /* @__PURE__ */ new Date();
  d.setUTCDate(d.getUTCDate() - days);
  d.setUTCHours(hourOffset, days * 7 % 55, 0, 0);
  return d.toISOString();
}
function seedDatabase(db, options = {}) {
  const existingUsers = db.prepare("SELECT COUNT(*) as count FROM profiles").get();
  if (existingUsers.count > 0 && !options.force) {
    return;
  }
  const transaction = db.transaction(() => {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const insertProfile = db.prepare(`
      INSERT OR IGNORE INTO profiles (
        id, full_name, email, password_hash, role, company, phone, avatar_url, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);
    const adminElenaId = "11111111-1111-4111-8111-111111111101";
    const adminDavidId = "11111111-1111-4111-8111-111111111102";
    const adminHash = hashPassword(env.demoAdminPassword);
    const customerHash = hashPassword(env.demoCustomerPassword);
    insertProfile.run(
      adminElenaId,
      "Elena Vance",
      env.demoAdminEmail,
      adminHash,
      "ADMINISTRATOR",
      "Koonage Operations",
      "+44 20 7946 0101",
      "/src/assets/images/avatar_admin_koonage_1797676434903.jpg",
      daysAgo(60, 9),
      now
    );
    insertProfile.run(
      adminDavidId,
      "David Okafor",
      "david.okafor@koonage.com",
      adminHash,
      "ADMINISTRATOR",
      "Koonage Engineering",
      "+44 20 7946 0104",
      null,
      daysAgo(55, 9),
      now
    );
    const custMarcusId = "22222222-2222-4222-8222-222222222201";
    const custHannahId = "22222222-2222-4222-8222-222222222202";
    const custPriyaId = "22222222-2222-4222-8222-222222222203";
    const custSamuelId = "22222222-2222-4222-8222-222222222204";
    insertProfile.run(
      custMarcusId,
      "Marcus Cole",
      env.demoCustomerEmail,
      customerHash,
      "CUSTOMER",
      "Acme Logistics Ltd",
      "+44 20 7946 0218",
      "/src/assets/images/avatar_customer_koonage_1797676436806.jpg",
      daysAgo(42, 11),
      now
    );
    insertProfile.run(
      custHannahId,
      "Hannah Lindstrom",
      "hannah.lindstrom@nordicfreight.io",
      customerHash,
      "CUSTOMER",
      "Nordic Freight AB",
      "+46 8 501 224 10",
      null,
      daysAgo(38, 10),
      now
    );
    insertProfile.run(
      custPriyaId,
      "Priya Nair",
      "priya.nair@vervehealth.org",
      customerHash,
      "CUSTOMER",
      "Verve Health Systems",
      "+44 161 496 0842",
      null,
      daysAgo(34, 14),
      now
    );
    insertProfile.run(
      custSamuelId,
      "Samuel Boateng",
      "samuel.boateng@meridianpay.com",
      customerHash,
      "CUSTOMER",
      "Meridian Pay",
      "+233 30 274 0190",
      null,
      daysAgo(28, 13),
      now
    );
    const categories = [
      {
        id: "33333333-3333-4333-8333-333333333301",
        name: "Technical Support",
        description: "Platform outages, API errors, integration faults, and performance issues."
      },
      {
        id: "33333333-3333-4333-8333-333333333302",
        name: "Billing and Payments",
        description: "Invoices, payment reconciliation, subscription adjustments, and VAT documents."
      },
      {
        id: "33333333-3333-4333-8333-333333333303",
        name: "Account Management",
        description: "SSO setup, user provisioning, role updates, and workspace configuration."
      },
      {
        id: "33333333-3333-4333-8333-333333333304",
        name: "General Enquiries",
        description: "Product guidance, roadmap questions, and general operational enquiries."
      },
      {
        id: "33333333-3333-4333-8333-333333333305",
        name: "Maintenance",
        description: "Scheduled upgrades, maintenance windows, certificate rotations, and backups."
      },
      {
        id: "33333333-3333-4333-8333-333333333306",
        name: "Other",
        description: "Requests that fall outside standard service desk categories."
      }
    ];
    const insertCategory = db.prepare(`
      INSERT OR IGNORE INTO categories (id, name, description, is_active, created_at, updated_at)
      VALUES (?, ?, ?, 1, ?, ?)
    `);
    for (const cat of categories) {
      insertCategory.run(cat.id, cat.name, cat.description, daysAgo(60, 8), now);
    }
    const catByName = Object.fromEntries(categories.map((c) => [c.name, c.id]));
    const year = (/* @__PURE__ */ new Date()).getUTCFullYear();
    const tickets = [
      {
        num: 1,
        title: "Webhook delivery timeouts on shipment dispatch events",
        description: "Production webhook endpoint at hooks.acmelogistics.com/koonage is receiving HTTP 504 timeouts on roughly 18% of dispatch confirmation events since yesterday afternoon.",
        category: "Technical Support",
        priority: "URGENT",
        status: "IN_PROGRESS",
        customerId: custMarcusId,
        assignedAdminId: adminDavidId,
        createdDaysAgo: 1,
        trail: [
          { status: "OPEN", by: custMarcusId, comment: "Request submitted via customer portal.", daysAgo: 1, hour: 8 },
          { status: "ASSIGNED", by: adminElenaId, comment: "Assigned to David Okafor for immediate webhook queue inspection.", daysAgo: 1, hour: 9 },
          { status: "IN_PROGRESS", by: adminDavidId, comment: "Investigating outbound retry worker latency on EU-West node.", daysAgo: 1, hour: 11 }
        ],
        comments: [
          { by: adminDavidId, visibility: "PUBLIC", content: "We confirmed elevated TLS handshake latency on our EU-West delivery pool. Shifting your webhook traffic to the secondary pool now.", daysAgo: 1, hour: 12 },
          { by: adminDavidId, visibility: "INTERNAL", content: "Root cause looks like connection pool saturation after batch #4821. Escalated pool scaling PR for review.", daysAgo: 1, hour: 13 },
          { by: custMarcusId, visibility: "PUBLIC", content: "Thanks David \u2014 retry queue is draining faster over the last 20 minutes. Please keep us updated.", daysAgo: 0, hour: 9 }
        ]
      },
      {
        num: 2,
        title: "Invoice INV-2026-1142 displays incorrect VAT registration number",
        description: "Our accounts payable team noticed the November invoice lists our previous subsidiary VAT ID. Please reissue the PDF invoice with GB 482 9104 55 so we can settle before the due date.",
        category: "Billing and Payments",
        priority: "HIGH",
        status: "ASSIGNED",
        customerId: custMarcusId,
        assignedAdminId: adminElenaId,
        createdDaysAgo: 2,
        trail: [
          { status: "OPEN", by: custMarcusId, comment: "Request submitted via customer portal.", daysAgo: 2, hour: 14 },
          { status: "ASSIGNED", by: adminElenaId, comment: "Picked up by Elena Vance for billing profile verification and invoice reissue.", daysAgo: 2, hour: 16 }
        ],
        comments: [
          { by: adminElenaId, visibility: "INTERNAL", content: "Finance confirmed updated VAT certificate on file. Waiting for PDF regeneration run.", daysAgo: 1, hour: 10 }
        ]
      },
      {
        num: 3,
        title: "Enable SAML 2.0 SSO for 45 regional warehouse supervisors",
        description: "We are migrating regional warehouse teams onto Okta SSO and need SAML metadata exchanged for the Acme Logistics workspace.",
        category: "Account Management",
        priority: "MEDIUM",
        status: "ON_HOLD",
        customerId: custMarcusId,
        assignedAdminId: adminElenaId,
        createdDaysAgo: 5,
        trail: [
          { status: "OPEN", by: custMarcusId, comment: "Request submitted via customer portal.", daysAgo: 5, hour: 9 },
          { status: "ASSIGNED", by: adminElenaId, comment: "Assigned to Elena Vance.", daysAgo: 5, hour: 11 },
          { status: "IN_PROGRESS", by: adminElenaId, comment: "Sent Koonage SP Entity ID and ACS URL.", daysAgo: 4, hour: 15 },
          { status: "ON_HOLD", by: adminElenaId, comment: "Awaiting signed Okta IdP metadata XML from customer IT team.", daysAgo: 3, hour: 10 }
        ],
        comments: [
          { by: adminElenaId, visibility: "PUBLIC", content: "We have shared the Service Provider metadata in your onboarding sheet. Placing this ticket on hold until your IdP XML is uploaded.", daysAgo: 3, hour: 10 }
        ]
      },
      {
        num: 4,
        title: "Export monthly SLA summary report in CSV format",
        description: "Could you clarify whether scheduled automated CSV exports are supported for executive SLA reviews, or if we should call the reporting endpoint directly?",
        category: "General Enquiries",
        priority: "LOW",
        status: "RESOLVED",
        customerId: custMarcusId,
        assignedAdminId: adminElenaId,
        createdDaysAgo: 9,
        resolvedDaysAgo: 7,
        trail: [
          { status: "OPEN", by: custMarcusId, comment: "Request submitted via customer portal.", daysAgo: 9, hour: 10 },
          { status: "ASSIGNED", by: adminElenaId, comment: "Assigned to Elena Vance.", daysAgo: 9, hour: 12 },
          { status: "IN_PROGRESS", by: adminElenaId, comment: "Drafting response with API reporting examples.", daysAgo: 8, hour: 11 },
          { status: "RESOLVED", by: adminElenaId, comment: "Provided scheduled export steps and direct reporting endpoint documentation.", daysAgo: 7, hour: 15 }
        ],
        comments: [
          { by: adminElenaId, visibility: "PUBLIC", content: "Automated weekly CSV exports are available in the Reporting schedule view, and we also included the REST query parameters for custom BI imports.", daysAgo: 7, hour: 15 },
          { by: custMarcusId, visibility: "PUBLIC", content: "Got everything we needed, appreciate the quick walkthrough.", daysAgo: 7, hour: 17 }
        ]
      },
      {
        num: 5,
        title: "Scheduled certificate rotation for EU telemetry gateway",
        description: "Confirming our planned maintenance window on Sunday between 02:00 and 03:00 UTC for mutual TLS client certificate rotation.",
        category: "Maintenance",
        priority: "MEDIUM",
        status: "CLOSED",
        customerId: custMarcusId,
        assignedAdminId: adminDavidId,
        createdDaysAgo: 18,
        resolvedDaysAgo: 15,
        trail: [
          { status: "OPEN", by: custMarcusId, comment: "Request submitted via customer portal.", daysAgo: 18, hour: 9 },
          { status: "ASSIGNED", by: adminElenaId, comment: "Assigned to David Okafor.", daysAgo: 18, hour: 10 },
          { status: "IN_PROGRESS", by: adminDavidId, comment: "Staged new intermediate CA chain in gateway truststore.", daysAgo: 16, hour: 14 },
          { status: "RESOLVED", by: adminDavidId, comment: "Rotation completed cleanly with zero dropped packets.", daysAgo: 15, hour: 8 },
          { status: "CLOSED", by: adminElenaId, comment: "Confirmed post-change verification passed; closing ticket.", daysAgo: 14, hour: 16 }
        ],
        comments: [
          { by: adminDavidId, visibility: "PUBLIC", content: "TLS rotation completed inside the maintenance window. All telemetry clients reconnected normally.", daysAgo: 15, hour: 8 }
        ]
      },
      {
        num: 6,
        title: "SSO callback returns 403 after domain alias migration",
        description: "After updating our corporate domain alias from nordicfreight.se to nordicfreight.io, three finance users are blocked at the SSO callback step.",
        category: "Technical Support",
        priority: "URGENT",
        status: "OPEN",
        customerId: custHannahId,
        assignedAdminId: null,
        createdDaysAgo: 0,
        trail: [
          { status: "OPEN", by: custHannahId, comment: "Request submitted via customer portal.", daysAgo: 0, hour: 8 }
        ],
        comments: []
      },
      {
        num: 7,
        title: "Bulk archive obsolete tracking endpoints in sandbox workspace",
        description: "We have 19 deprecated test endpoints left over from our Q1 staging migration. Please advise on bulk cleanup or archive them on our behalf.",
        category: "Maintenance",
        priority: "LOW",
        status: "OPEN",
        customerId: custHannahId,
        assignedAdminId: null,
        createdDaysAgo: 1,
        trail: [
          { status: "OPEN", by: custHannahId, comment: "Request submitted via customer portal.", daysAgo: 1, hour: 15 }
        ],
        comments: []
      },
      {
        num: 8,
        title: "Direct debit mandate update for Q1 renewal",
        description: "Nordic Freight has moved treasury banking to SEB. Please send the updated SEPA direct debit authorization form before the renewal cycle begins.",
        category: "Billing and Payments",
        priority: "MEDIUM",
        status: "IN_PROGRESS",
        customerId: custHannahId,
        assignedAdminId: adminElenaId,
        createdDaysAgo: 4,
        trail: [
          { status: "OPEN", by: custHannahId, comment: "Request submitted via customer portal.", daysAgo: 4, hour: 10 },
          { status: "ASSIGNED", by: adminElenaId, comment: "Assigned to Elena Vance.", daysAgo: 4, hour: 11 },
          { status: "IN_PROGRESS", by: adminElenaId, comment: "Preparing SEPA mandate dossier for treasury countersignature.", daysAgo: 3, hour: 14 }
        ],
        comments: [
          { by: adminElenaId, visibility: "PUBLIC", content: "Our finance controller is validating the updated IBAN details and will upload the mandate packet today.", daysAgo: 2, hour: 9 }
        ]
      },
      {
        num: 9,
        title: "Role permissions matrix for external compliance auditors",
        description: "We need read-only audit access for two external ISO 27001 assessors without allowing modifications to open service tickets.",
        category: "Account Management",
        priority: "HIGH",
        status: "RESOLVED",
        customerId: custHannahId,
        assignedAdminId: adminElenaId,
        createdDaysAgo: 11,
        resolvedDaysAgo: 8,
        trail: [
          { status: "OPEN", by: custHannahId, comment: "Request submitted via customer portal.", daysAgo: 11, hour: 9 },
          { status: "ASSIGNED", by: adminElenaId, comment: "Assigned to Elena Vance.", daysAgo: 11, hour: 12 },
          { status: "IN_PROGRESS", by: adminElenaId, comment: "Configured scoped read-only export bundle for assessors.", daysAgo: 10, hour: 14 },
          { status: "RESOLVED", by: adminElenaId, comment: "Delivered verified read-only package and access expiration schedule.", daysAgo: 8, hour: 16 }
        ],
        comments: []
      },
      {
        num: 10,
        title: "Patient scheduling connector missing timezone offset on DST switch",
        description: "Two clinic feeds in Manchester shifted appointment reminder timestamps by one hour following the weekend clock adjustment.",
        category: "Technical Support",
        priority: "URGENT",
        status: "IN_PROGRESS",
        customerId: custPriyaId,
        assignedAdminId: adminDavidId,
        createdDaysAgo: 2,
        trail: [
          { status: "OPEN", by: custPriyaId, comment: "Request submitted via customer portal.", daysAgo: 2, hour: 7 },
          { status: "ASSIGNED", by: adminElenaId, comment: "Escalated immediately to David Okafor.", daysAgo: 2, hour: 8 },
          { status: "IN_PROGRESS", by: adminDavidId, comment: "Reproducing IANA Europe/London parsing edge case in ingestion service.", daysAgo: 1, hour: 10 }
        ],
        comments: [
          { by: adminDavidId, visibility: "INTERNAL", content: "Legacy CSV feed omitted explicit UTC offset. Applying strict IANA normalization patch in staging.", daysAgo: 1, hour: 14 },
          { by: adminDavidId, visibility: "PUBLIC", content: "We isolated the parsing issue to two feeds omitting explicit UTC offsets. A hotfix is undergoing final validation now.", daysAgo: 1, hour: 15 }
        ]
      },
      {
        num: 11,
        title: "Request annual data retention attestation letter",
        description: "Our clinical governance board requires an annual signed statement confirming encrypted backups and 90-day audit retention.",
        category: "General Enquiries",
        priority: "MEDIUM",
        status: "OPEN",
        customerId: custPriyaId,
        assignedAdminId: null,
        createdDaysAgo: 3,
        trail: [
          { status: "OPEN", by: custPriyaId, comment: "Request submitted via customer portal.", daysAgo: 3, hour: 13 }
        ],
        comments: []
      },
      {
        num: 12,
        title: "Duplicate charge reconciliation for October seat expansion",
        description: "Card statement reflects two identical charges of \xA3420.00 on 14 October for five additional clinician licenses.",
        category: "Billing and Payments",
        priority: "HIGH",
        status: "RESOLVED",
        customerId: custPriyaId,
        assignedAdminId: adminElenaId,
        createdDaysAgo: 13,
        resolvedDaysAgo: 11,
        trail: [
          { status: "OPEN", by: custPriyaId, comment: "Request submitted via customer portal.", daysAgo: 13, hour: 9 },
          { status: "ASSIGNED", by: adminElenaId, comment: "Assigned to Elena Vance.", daysAgo: 13, hour: 10 },
          { status: "IN_PROGRESS", by: adminElenaId, comment: "Verified duplicate authorization with payment processor.", daysAgo: 12, hour: 11 },
          { status: "RESOLVED", by: adminElenaId, comment: "Full refund issued for duplicate settlement; credit memo attached.", daysAgo: 11, hour: 14 }
        ],
        comments: [
          { by: adminElenaId, visibility: "PUBLIC", content: "The duplicate charge of \xA3420.00 has been refunded to your corporate card. Please allow 3\u20135 business days for the bank ledger to update.", daysAgo: 11, hour: 14 }
        ]
      },
      {
        num: 13,
        title: "Add secondary disaster recovery contact to escalation roster",
        description: "Please add Dr. Amina Patel as our backup escalation contact for severity-1 incident notifications.",
        category: "Account Management",
        priority: "LOW",
        status: "CLOSED",
        customerId: custPriyaId,
        assignedAdminId: adminElenaId,
        createdDaysAgo: 21,
        resolvedDaysAgo: 20,
        trail: [
          { status: "OPEN", by: custPriyaId, comment: "Request submitted via customer portal.", daysAgo: 21, hour: 11 },
          { status: "ASSIGNED", by: adminElenaId, comment: "Assigned to Elena Vance.", daysAgo: 21, hour: 13 },
          { status: "RESOLVED", by: adminElenaId, comment: "Escalation roster updated and test notification verified.", daysAgo: 20, hour: 10 },
          { status: "CLOSED", by: adminElenaId, comment: "Confirmed receipt by customer; closed.", daysAgo: 19, hour: 9 }
        ],
        comments: []
      },
      {
        num: 14,
        title: "Settlement reconciliation API returning intermittent 429 limits",
        description: "Our nightly treasury batch started hitting HTTP 429 rate-limit responses around 01:15 UTC despite staying below the documented 600 req/min quota.",
        category: "Technical Support",
        priority: "HIGH",
        status: "ASSIGNED",
        customerId: custSamuelId,
        assignedAdminId: adminDavidId,
        createdDaysAgo: 3,
        trail: [
          { status: "OPEN", by: custSamuelId, comment: "Request submitted via customer portal.", daysAgo: 3, hour: 8 },
          { status: "ASSIGNED", by: adminElenaId, comment: "Assigned to David Okafor for rate-limit bucket analysis.", daysAgo: 3, hour: 9 }
        ],
        comments: [
          { by: adminDavidId, visibility: "INTERNAL", content: "Checking burst token refill window \u2014 likely micro-bursting from parallel batch workers.", daysAgo: 2, hour: 11 }
        ]
      },
      {
        num: 15,
        title: "Request custom onboarding briefing for Lagos engineering pod",
        description: "Six new backend engineers are joining our integration team next Monday and would benefit from a 45-minute technical walkthrough.",
        category: "Other",
        priority: "LOW",
        status: "OPEN",
        customerId: custSamuelId,
        assignedAdminId: null,
        createdDaysAgo: 4,
        trail: [
          { status: "OPEN", by: custSamuelId, comment: "Request submitted via customer portal.", daysAgo: 4, hour: 14 }
        ],
        comments: []
      },
      {
        num: 16,
        title: "Database index maintenance confirmation for peak payroll weekend",
        description: "Can we confirm no disruptive schema migrations are scheduled between the 25th and 28th during our high-volume payroll disbursement window?",
        category: "Maintenance",
        priority: "MEDIUM",
        status: "RESOLVED",
        customerId: custSamuelId,
        assignedAdminId: adminDavidId,
        createdDaysAgo: 15,
        resolvedDaysAgo: 14,
        trail: [
          { status: "OPEN", by: custSamuelId, comment: "Request submitted via customer portal.", daysAgo: 15, hour: 10 },
          { status: "ASSIGNED", by: adminElenaId, comment: "Assigned to David Okafor.", daysAgo: 15, hour: 11 },
          { status: "RESOLVED", by: adminDavidId, comment: "Confirmed change-freeze window is registered on the operations calendar.", daysAgo: 14, hour: 15 }
        ],
        comments: []
      },
      {
        num: 17,
        title: "Update billing contact email address for quarterly statements",
        description: "All quarterly billing statements should now go to ap-team@meridianpay.com instead of the legacy finance alias.",
        category: "Billing and Payments",
        priority: "LOW",
        status: "CLOSED",
        customerId: custSamuelId,
        assignedAdminId: adminElenaId,
        createdDaysAgo: 25,
        resolvedDaysAgo: 24,
        trail: [
          { status: "OPEN", by: custSamuelId, comment: "Request submitted via customer portal.", daysAgo: 25, hour: 12 },
          { status: "ASSIGNED", by: adminElenaId, comment: "Assigned to Elena Vance.", daysAgo: 25, hour: 14 },
          { status: "RESOLVED", by: adminElenaId, comment: "Updated billing distribution address.", daysAgo: 24, hour: 9 },
          { status: "CLOSED", by: adminElenaId, comment: "Completed and archived.", daysAgo: 23, hour: 10 }
        ],
        comments: []
      },
      {
        num: 18,
        title: "Clarify IP allowlist CIDR ranges for egress proxy migration",
        description: "We are moving our corporate egress proxies next month and need the complete list of Koonage static ingress IPs to pre-configure firewall rules.",
        category: "Technical Support",
        priority: "MEDIUM",
        status: "ON_HOLD",
        customerId: custHannahId,
        assignedAdminId: adminDavidId,
        createdDaysAgo: 6,
        trail: [
          { status: "OPEN", by: custHannahId, comment: "Request submitted via customer portal.", daysAgo: 6, hour: 10 },
          { status: "ASSIGNED", by: adminElenaId, comment: "Assigned to David Okafor.", daysAgo: 6, hour: 11 },
          { status: "IN_PROGRESS", by: adminDavidId, comment: "Shared current CIDR blocks for EU and UK gateways.", daysAgo: 5, hour: 14 },
          { status: "ON_HOLD", by: adminDavidId, comment: "Waiting on customer network team to confirm cutover date.", daysAgo: 4, hour: 16 }
        ],
        comments: []
      }
    ];
    const insertRequest = db.prepare(`
      INSERT INTO service_requests (
        id, request_number, title, description, category_id, priority, status,
        customer_id, assigned_admin_id, created_at, updated_at, resolved_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertHistory = db.prepare(`
      INSERT INTO request_status_history (
        id, request_id, previous_status, new_status, changed_by, comment, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const insertComment = db.prepare(`
      INSERT INTO request_comments (
        id, request_id, author_id, content, visibility, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const insertNotification = db.prepare(`
      INSERT INTO notifications (
        id, user_id, request_id, title, message, is_read, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const t of tickets) {
      const requestId = `44444444-4444-4444-8444-${String(t.num).padStart(12, "0")}`;
      const requestNumber = `KNG-${year}-${String(t.num).padStart(4, "0")}`;
      const createdAt = daysAgo(t.createdDaysAgo, 8);
      const lastTrail = t.trail[t.trail.length - 1];
      const updatedAt = daysAgo(lastTrail.daysAgo, lastTrail.hour);
      const resolvedAt = t.resolvedDaysAgo !== void 0 ? daysAgo(t.resolvedDaysAgo, 15) : null;
      insertRequest.run(
        requestId,
        requestNumber,
        t.title,
        t.description,
        catByName[t.category],
        t.priority,
        t.status,
        t.customerId,
        t.assignedAdminId,
        createdAt,
        updatedAt,
        resolvedAt
      );
      let prevStatus = null;
      for (const step of t.trail) {
        insertHistory.run(
          generateId(),
          requestId,
          prevStatus,
          step.status,
          step.by,
          step.comment,
          daysAgo(step.daysAgo, step.hour)
        );
        prevStatus = step.status;
      }
      for (const c of t.comments) {
        const ts = daysAgo(c.daysAgo, c.hour);
        insertComment.run(
          generateId(),
          requestId,
          c.by,
          c.content,
          c.visibility,
          ts,
          ts
        );
      }
      if (t.num === 1) {
        insertNotification.run(
          generateId(),
          custMarcusId,
          requestId,
          "Update on KNG-" + year + "-0001",
          "David Okafor responded to your urgent webhook timeout request.",
          0,
          daysAgo(1, 12)
        );
        insertNotification.run(
          generateId(),
          adminDavidId,
          requestId,
          "Customer replied on KNG-" + year + "-0001",
          "Marcus Cole added a comment on webhook delivery timeouts.",
          0,
          daysAgo(0, 9)
        );
      }
      if (t.num === 2) {
        insertNotification.run(
          generateId(),
          custMarcusId,
          requestId,
          "Request assigned",
          "Elena Vance was assigned to KNG-" + year + "-0002 (VAT correction).",
          0,
          daysAgo(2, 16)
        );
      }
      if (t.num === 6) {
        insertNotification.run(
          generateId(),
          adminElenaId,
          requestId,
          "New urgent request",
          "Hannah Lindstrom submitted an urgent SSO callback issue (KNG-" + year + "-0006).",
          0,
          daysAgo(0, 8)
        );
      }
      if (t.num === 10) {
        insertNotification.run(
          generateId(),
          adminElenaId,
          requestId,
          "Urgent healthcare feed escalation",
          "David Okafor updated status to In Progress on KNG-" + year + "-0010.",
          1,
          daysAgo(1, 10)
        );
      }
    }
    db.prepare(`
      INSERT OR REPLACE INTO request_sequences (year, last_value) VALUES (?, ?)
    `).run(year, tickets.length);
  });
  transaction();
}

// server/app.ts
import fs2 from "node:fs";
import path3 from "node:path";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { load as loadYaml } from "js-yaml";

// server/routes/index.ts
import { Router as Router7 } from "express";

// server/routes/authRoutes.ts
import { Router } from "express";

// server/middleware/errorHandler.ts
import { ZodError } from "zod";

// server/utils/response.ts
function sendSuccess(res, statusCode, message, data) {
  return res.status(statusCode).json({
    success: true,
    message,
    data
  });
}
function sendError(res, statusCode, message, errors = []) {
  return res.status(statusCode).json({
    success: false,
    message,
    errors
  });
}

// server/middleware/errorHandler.ts
var AppError = class extends Error {
  constructor(statusCode, message, errors = []) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
    Object.setPrototypeOf(this, new.target.prototype);
  }
};
function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
function notFoundHandler(_req, res) {
  sendError(res, 404, "The requested API endpoint does not exist.");
}
function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    sendError(res, err.statusCode, err.message, err.errors);
    return;
  }
  if (err instanceof ZodError) {
    const errors = err.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message
    }));
    sendError(res, 422, "Validation failed. Please review the highlighted fields.", errors);
    return;
  }
  if (err && typeof err === "object" && "code" in err) {
    const sqliteCode = String(err.code);
    if (sqliteCode === "SQLITE_CONSTRAINT_UNIQUE") {
      sendError(res, 409, "A record with this unique value already exists.");
      return;
    }
    if (sqliteCode === "SQLITE_CONSTRAINT_FOREIGNKEY") {
      sendError(res, 409, "This operation conflicts with related records.");
      return;
    }
    if (sqliteCode === "SQLITE_CONSTRAINT_CHECK") {
      sendError(res, 400, "Provided data violates field constraints.");
      return;
    }
  }
  if (err instanceof SyntaxError && "status" in err && err.status === 400) {
    sendError(res, 400, "Malformed JSON request body.");
    return;
  }
  if (!env.isTest) {
    console.error("[API Error]", err);
  }
  sendError(res, 500, "An unexpected server error occurred. Please try again later.");
}

// server/services/authService.ts
var PUBLIC_PROFILE_COLS = `
  id, full_name, email, role, company, phone, avatar_url, is_active, created_at, updated_at
`;
function createSession(userId, userAgent) {
  const db = getDb();
  const token = generateOpaqueToken(32);
  const tokenHash = hashToken(token);
  const now = /* @__PURE__ */ new Date();
  const expiresAt = new Date(now.getTime() + env.sessionTtlHours * 60 * 60 * 1e3);
  db.prepare(
    `INSERT INTO sessions (id, user_id, token_hash, expires_at, user_agent, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(generateId(), userId, tokenHash, expiresAt.toISOString(), userAgent.slice(0, 250), now.toISOString());
  return { token, expiresAt };
}
function registerCustomer(input, userAgent) {
  const db = getDb();
  const email = input.email.toLowerCase();
  const existing = db.prepare("SELECT id FROM profiles WHERE email = ?").get(email);
  if (existing) {
    throw new AppError(409, "An account with this email address already exists.");
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const id = generateId();
  const passwordHash = hashPassword(input.password);
  db.prepare(
    `INSERT INTO profiles (
      id, full_name, email, password_hash, role, company, phone, avatar_url, is_active, created_at, updated_at
    ) VALUES (?, ?, ?, ?, 'CUSTOMER', ?, ?, NULL, 1, ?, ?)`
  ).run(id, input.full_name, email, passwordHash, input.company || "", input.phone || "", now, now);
  const user = db.prepare(`SELECT ${PUBLIC_PROFILE_COLS} FROM profiles WHERE id = ?`).get(id);
  const session = createSession(id, userAgent);
  return { user, token: session.token, expiresAt: session.expiresAt };
}
function loginUser(input, userAgent) {
  const db = getDb();
  const email = input.email.toLowerCase();
  const row = db.prepare(
    `SELECT ${PUBLIC_PROFILE_COLS}, password_hash FROM profiles WHERE email = ?`
  ).get(email);
  if (!row || !verifyPassword(input.password, row.password_hash)) {
    throw new AppError(401, "Invalid email address or password.");
  }
  if (!row.is_active) {
    throw new AppError(403, "Your account has been deactivated. Contact an administrator.");
  }
  const { password_hash: _ignored, ...user } = row;
  const session = createSession(user.id, userAgent);
  db.prepare("DELETE FROM sessions WHERE user_id = ? AND expires_at <= ?").run(
    user.id,
    (/* @__PURE__ */ new Date()).toISOString()
  );
  return { user, token: session.token, expiresAt: session.expiresAt };
}
function createDemoSession(role) {
  if (!env.seedDemoData) {
    throw new AppError(403, "Demo mode is disabled on this deployment.");
  }
  const db = getDb();
  const targetEmail = role === "ADMINISTRATOR" ? env.demoAdminEmail : env.demoCustomerEmail;
  const user = db.prepare(
    `SELECT ${PUBLIC_PROFILE_COLS} FROM profiles WHERE email = ? AND is_active = 1`
  ).get(targetEmail);
  if (!user) {
    throw new AppError(
      404,
      "Demo workspace account is not available. Please contact an administrator."
    );
  }
  const session = createSession(user.id, "koonage-demo-mode");
  return { user, token: session.token, expiresAt: session.expiresAt, isDemo: true };
}
function logoutSession(tokenHash) {
  if (!tokenHash) return;
  const db = getDb();
  db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
}
function requestPasswordReset(emailRaw) {
  const db = getDb();
  const email = emailRaw.toLowerCase();
  const user = db.prepare("SELECT id, is_active FROM profiles WHERE email = ?").get(email);
  if (!user || !user.is_active) {
    return {
      message: "If an active account matches that email address, a password reset link has been generated.",
      reset_token_preview: void 0
    };
  }
  const rawToken = generateOpaqueToken(24);
  const tokenHash = hashToken(rawToken);
  const now = /* @__PURE__ */ new Date();
  const expiresAt = new Date(now.getTime() + 60 * 60 * 1e3);
  db.transaction(() => {
    db.prepare("DELETE FROM password_resets WHERE user_id = ?").run(user.id);
    db.prepare(
      `INSERT INTO password_resets (id, user_id, token_hash, expires_at, used_at, created_at)
       VALUES (?, ?, ?, ?, NULL, ?)`
    ).run(generateId(), user.id, tokenHash, expiresAt.toISOString(), now.toISOString());
  })();
  return {
    message: "If an active account matches that email address, a password reset link has been generated.",
    reset_token_preview: !env.isProd ? rawToken : void 0
  };
}
function resetPasswordWithToken(rawToken, newPassword) {
  const db = getDb();
  const tokenHash = hashToken(rawToken);
  const row = db.prepare(
    `SELECT id, user_id, expires_at, used_at FROM password_resets WHERE token_hash = ?`
  ).get(tokenHash);
  if (!row || row.used_at || new Date(row.expires_at).getTime() <= Date.now()) {
    throw new AppError(400, "This password reset link is invalid or has expired.");
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const newHash = hashPassword(newPassword);
  db.transaction(() => {
    db.prepare("UPDATE profiles SET password_hash = ?, updated_at = ? WHERE id = ?").run(
      newHash,
      now,
      row.user_id
    );
    db.prepare("UPDATE password_resets SET used_at = ? WHERE id = ?").run(now, row.id);
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(row.user_id);
  })();
}
function updateProfile(userId, input) {
  const db = getDb();
  const current = db.prepare(`SELECT ${PUBLIC_PROFILE_COLS} FROM profiles WHERE id = ?`).get(userId);
  if (!current) {
    throw new AppError(404, "Profile not found.");
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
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
  return db.prepare(`SELECT ${PUBLIC_PROFILE_COLS} FROM profiles WHERE id = ?`).get(userId);
}
function changePassword(userId, currentPassword, newPassword, keepSessionTokenHash) {
  const db = getDb();
  const row = db.prepare("SELECT password_hash FROM profiles WHERE id = ?").get(userId);
  if (!row || !verifyPassword(currentPassword, row.password_hash)) {
    throw new AppError(400, "Current password is incorrect.");
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const newHash = hashPassword(newPassword);
  db.transaction(() => {
    db.prepare("UPDATE profiles SET password_hash = ?, updated_at = ? WHERE id = ?").run(
      newHash,
      now,
      userId
    );
    if (keepSessionTokenHash) {
      db.prepare("DELETE FROM sessions WHERE user_id = ? AND token_hash != ?").run(
        userId,
        keepSessionTokenHash
      );
    }
  })();
}

// server/middleware/auth.ts
var SESSION_COOKIE_NAME = "koonage_session";
function isHttpsRequest(req) {
  const forwardedProto = req.headers["x-forwarded-proto"];
  if (typeof forwardedProto === "string") {
    return forwardedProto.split(",")[0].trim() === "https";
  }
  return req.secure;
}
function setSessionCookie(req, res, token, expiresAt) {
  const secure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    `Expires=${expiresAt.toUTCString()}`,
    `Max-Age=${Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1e3))}`
  ];
  if (secure) {
    parts.push("Secure", "SameSite=None", "Partitioned");
  } else {
    parts.push("SameSite=Lax");
  }
  res.append("Set-Cookie", parts.join("; "));
}
function clearSessionCookie(req, res) {
  const secure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "Expires=Thu, 01 Jan 1970 00:00:00 GMT",
    "Max-Age=0"
  ];
  if (secure) {
    parts.push("Secure", "SameSite=None", "Partitioned");
  } else {
    parts.push("SameSite=Lax");
  }
  res.append("Set-Cookie", parts.join("; "));
}
function extractToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) {
      return { token: bearer, source: "bearer" };
    }
  }
  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof cookieToken === "string" && cookieToken.trim()) {
    return { token: cookieToken.trim(), source: "cookie" };
  }
  return null;
}
function verifyCsrfForCookie(req) {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return true;
  }
  const requestedWith = req.headers["x-requested-with"];
  if (typeof requestedWith === "string" && requestedWith === "KoonageServiceDesk") {
    return true;
  }
  const origin = req.headers.origin;
  const host = (typeof req.headers["x-forwarded-host"] === "string" ? req.headers["x-forwarded-host"].split(",")[0].trim() : void 0) || req.headers.host;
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
function authenticate(req, res, next) {
  const extracted = extractToken(req);
  if (!extracted) {
    sendError(res, 401, "Authentication required. Please sign in to continue.");
    return;
  }
  if (extracted.source === "cookie" && !verifyCsrfForCookie(req)) {
    sendError(res, 403, "Request blocked due to missing CSRF verification.");
    return;
  }
  const tokenHash = hashToken(extracted.token);
  const db = getDb();
  const session = db.prepare(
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
  ).get(tokenHash);
  if (!session) {
    if (extracted.source === "cookie") {
      clearSessionCookie(req, res);
    }
    sendError(res, 401, "Invalid or expired session. Please sign in again.");
    return;
  }
  if (new Date(session.expires_at).getTime() <= Date.now()) {
    db.prepare("DELETE FROM sessions WHERE id = ?").run(session.session_id);
    if (extracted.source === "cookie") {
      clearSessionCookie(req, res);
    }
    sendError(res, 401, "Your session has expired. Please sign in again.");
    return;
  }
  if (!session.is_active) {
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(session.id);
    if (extracted.source === "cookie") {
      clearSessionCookie(req, res);
    }
    sendError(res, 403, "Your account has been deactivated. Contact an administrator.");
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
    updated_at: session.updated_at
  };
  req.sessionTokenHash = tokenHash;
  req.authSource = extracted.source;
  req.isDemo = session.user_agent === "koonage-demo-mode";
  next();
}
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      sendError(res, 401, "Authentication required.");
      return;
    }
    if (!roles.includes(req.user.role)) {
      sendError(res, 403, "You do not have permission to perform this action.");
      return;
    }
    next();
  };
}

// server/controllers/authController.ts
function register(req, res) {
  const userAgent = String(req.headers["user-agent"] || "");
  const { user, token, expiresAt } = registerCustomer(req.body, userAgent);
  setSessionCookie(req, res, token, expiresAt);
  sendSuccess(res, 201, "Account created successfully.", {
    user,
    token,
    expires_at: expiresAt.toISOString()
  });
}
function login(req, res) {
  const userAgent = String(req.headers["user-agent"] || "");
  const { user, token, expiresAt } = loginUser(req.body, userAgent);
  setSessionCookie(req, res, token, expiresAt);
  sendSuccess(res, 200, "Signed in successfully.", {
    user,
    token,
    expires_at: expiresAt.toISOString()
  });
}
function demoLogin(req, res) {
  const { user, token, expiresAt } = createDemoSession(req.body.role);
  setSessionCookie(req, res, token, expiresAt);
  sendSuccess(res, 200, "Demo workspace ready.", {
    user,
    token,
    is_demo: true,
    expires_at: expiresAt.toISOString()
  });
}
function logout(req, res) {
  logoutSession(req.sessionTokenHash);
  clearSessionCookie(req, res);
  sendSuccess(res, 200, "Signed out successfully.", {});
}
function me(req, res) {
  sendSuccess(res, 200, "Profile retrieved successfully.", {
    user: req.user,
    is_demo: Boolean(req.isDemo)
  });
}
function updateMe(req, res) {
  const user = updateProfile(req.user.id, req.body);
  sendSuccess(res, 200, "Profile updated successfully.", { user });
}
function updateMyPassword(req, res) {
  if (req.isDemo) {
    throw new AppError(403, "Password changes are disabled in demo mode.");
  }
  changePassword(
    req.user.id,
    req.body.current_password,
    req.body.new_password,
    req.sessionTokenHash
  );
  sendSuccess(res, 200, "Password updated successfully.", {});
}
function forgotPassword(req, res) {
  const result = requestPasswordReset(req.body.email);
  sendSuccess(res, 200, result.message, {
    reset_token_preview: result.reset_token_preview
  });
}
function resetPassword(req, res) {
  resetPasswordWithToken(req.body.token, req.body.password);
  clearSessionCookie(req, res);
  sendSuccess(res, 200, "Password has been reset. You may now sign in.", {});
}

// server/middleware/rateLimiter.ts
import { rateLimit } from "express-rate-limit";
var noopMiddleware = (_req, _res, next) => next();
var authRateLimiter = env.isTest ? noopMiddleware : rateLimit({
  windowMs: 15 * 60 * 1e3,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { trustProxy: false, xForwardedForHeader: false },
  message: {
    success: false,
    message: "Too many authentication attempts. Please wait a few minutes and try again.",
    errors: []
  }
});
var apiRateLimiter = env.isTest ? noopMiddleware : rateLimit({
  windowMs: 60 * 1e3,
  max: 240,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { trustProxy: false, xForwardedForHeader: false },
  message: {
    success: false,
    message: "Rate limit exceeded. Please slow down and retry shortly.",
    errors: []
  }
});

// server/middleware/validate.ts
function validateBody(schema) {
  return (req, _res, next) => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (err) {
      next(err);
    }
  };
}
function validateQuery(schema) {
  return (req, _res, next) => {
    try {
      const parsed = schema.parse(req.query);
      req.query = parsed;
      next();
    } catch (err) {
      next(err);
    }
  };
}

// server/validators/schemas.ts
import { z } from "zod";

// server/utils/statusTransitions.ts
var REQUEST_STATUSES = [
  "OPEN",
  "ASSIGNED",
  "IN_PROGRESS",
  "ON_HOLD",
  "RESOLVED",
  "CLOSED"
];
var REQUEST_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"];
var COMMENT_VISIBILITIES = ["PUBLIC", "INTERNAL"];
var ALLOWED_STATUS_TRANSITIONS = {
  OPEN: ["ASSIGNED", "IN_PROGRESS", "ON_HOLD", "RESOLVED", "CLOSED"],
  ASSIGNED: ["IN_PROGRESS", "ON_HOLD", "RESOLVED", "CLOSED"],
  IN_PROGRESS: ["ON_HOLD", "RESOLVED", "CLOSED", "ASSIGNED"],
  ON_HOLD: ["IN_PROGRESS", "ASSIGNED", "RESOLVED", "CLOSED"],
  RESOLVED: ["CLOSED", "IN_PROGRESS"],
  CLOSED: []
};
function validateStatusTransition(currentStatus, nextStatus, options = {}) {
  if (currentStatus === nextStatus) {
    return {
      allowed: false,
      reason: `Request is already in ${currentStatus} status.`
    };
  }
  if (currentStatus === "CLOSED") {
    if (options.reopen && nextStatus === "OPEN") {
      if (!options.comment || options.comment.trim().length < 5) {
        return {
          allowed: false,
          reason: "Reopening a closed request requires an explanatory comment (at least 5 characters)."
        };
      }
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: "Closed requests cannot transition directly to another status. Use the explicit reopen action to move a closed request back to OPEN."
    };
  }
  const permitted = ALLOWED_STATUS_TRANSITIONS[currentStatus];
  if (!permitted.includes(nextStatus)) {
    return {
      allowed: false,
      reason: `Invalid status transition from ${currentStatus} to ${nextStatus}.`
    };
  }
  return { allowed: true };
}

// server/validators/schemas.ts
var registerSchema = z.object({
  full_name: z.string().trim().min(2, "Full name must be at least 2 characters.").max(100, "Full name must be 100 characters or fewer."),
  email: z.string().trim().email("Please enter a valid email address.").max(160, "Email must be 160 characters or fewer.").transform((v) => v.toLowerCase()),
  password: z.string().min(8, "Password must be at least 8 characters long.").max(128, "Password must be 128 characters or fewer.").regex(/[A-Za-z]/, "Password must include at least one letter.").regex(/[0-9]/, "Password must include at least one number."),
  company: z.string().trim().max(120).optional().default(""),
  phone: z.string().trim().max(40).optional().default("")
});
var loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address.").transform((v) => v.toLowerCase()),
  password: z.string().min(1, "Password is required.")
});
var demoLoginSchema = z.object({
  role: z.enum(["CUSTOMER", "ADMINISTRATOR"]).default("ADMINISTRATOR")
});
var forgotPasswordSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address.").transform((v) => v.toLowerCase())
});
var resetPasswordSchema = z.object({
  token: z.string().trim().min(10, "Invalid password reset token."),
  password: z.string().min(8, "Password must be at least 8 characters long.").max(128, "Password must be 128 characters or fewer.").regex(/[A-Za-z]/, "Password must include at least one letter.").regex(/[0-9]/, "Password must include at least one number.")
});
var updateProfileSchema = z.object({
  full_name: z.string().trim().min(2, "Full name must be at least 2 characters.").max(100).optional(),
  company: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(40).optional()
});
var changePasswordSchema = z.object({
  current_password: z.string().min(1, "Current password is required."),
  new_password: z.string().min(8, "New password must be at least 8 characters long.").max(128).regex(/[A-Za-z]/, "Password must include at least one letter.").regex(/[0-9]/, "Password must include at least one number.")
});
var createRequestSchema = z.object({
  title: z.string().trim().min(4, "Title must be at least 4 characters.").max(160, "Title must be 160 characters or fewer."),
  description: z.string().trim().min(10, "Please provide at least 10 characters describing the request.").max(4e3, "Description must be 4000 characters or fewer."),
  category_id: z.string().trim().min(1, "Please select a category."),
  priority: z.enum(REQUEST_PRIORITIES).default("MEDIUM")
});
var updateRequestSchema = z.object({
  title: z.string().trim().min(4).max(160).optional(),
  description: z.string().trim().min(10).max(4e3).optional(),
  category_id: z.string().trim().min(1).optional(),
  priority: z.enum(REQUEST_PRIORITIES).optional()
});
var assignRequestSchema = z.object({
  assigned_admin_id: z.string().trim().nullable(),
  comment: z.string().trim().max(500).optional().default("")
});
var updateStatusSchema = z.object({
  status: z.enum(REQUEST_STATUSES),
  comment: z.string().trim().max(1e3).optional().default(""),
  reopen: z.boolean().optional().default(false)
});
var updatePrioritySchema = z.object({
  priority: z.enum(REQUEST_PRIORITIES),
  comment: z.string().trim().max(500).optional().default("")
});
var createCommentSchema = z.object({
  content: z.string().trim().min(1, "Comment cannot be empty.").max(3e3, "Comment must be 3000 characters or fewer."),
  visibility: z.enum(COMMENT_VISIBILITIES).optional().default("PUBLIC")
});
var listRequestsQuerySchema = z.object({
  search: z.string().trim().max(120).optional().default(""),
  status: z.enum(REQUEST_STATUSES).optional(),
  priority: z.enum(REQUEST_PRIORITIES).optional(),
  category_id: z.string().trim().optional(),
  assigned_admin_id: z.string().trim().optional(),
  unassigned: z.enum(["true", "false"]).optional().transform((v) => v === "true"),
  date_from: z.string().trim().optional(),
  date_to: z.string().trim().optional(),
  sort_by: z.enum(["created_at", "updated_at", "priority", "status", "request_number", "title"]).optional().default("created_at"),
  sort_order: z.enum(["asc", "desc"]).optional().default("desc"),
  page: z.coerce.number().int().min(1).optional().default(1),
  page_size: z.coerce.number().int().min(1).max(100).optional().default(10)
});
var createCategorySchema = z.object({
  name: z.string().trim().min(2, "Category name must be at least 2 characters.").max(80, "Category name must be 80 characters or fewer."),
  description: z.string().trim().max(300).optional().default(""),
  is_active: z.boolean().optional().default(true)
});
var updateCategorySchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(300).optional(),
  is_active: z.boolean().optional()
});
var updateCustomerStatusSchema = z.object({
  is_active: z.boolean()
});

// server/routes/authRoutes.ts
var router = Router();
router.post(
  "/register",
  authRateLimiter,
  validateBody(registerSchema),
  asyncHandler(register)
);
router.post(
  "/login",
  authRateLimiter,
  validateBody(loginSchema),
  asyncHandler(login)
);
router.post(
  "/demo",
  authRateLimiter,
  validateBody(demoLoginSchema),
  asyncHandler(demoLogin)
);
router.post("/logout", authenticate, asyncHandler(logout));
router.get("/me", authenticate, asyncHandler(me));
router.patch(
  "/me",
  authenticate,
  validateBody(updateProfileSchema),
  asyncHandler(updateMe)
);
router.post(
  "/change-password",
  authenticate,
  authRateLimiter,
  validateBody(changePasswordSchema),
  asyncHandler(updateMyPassword)
);
router.post(
  "/forgot-password",
  authRateLimiter,
  validateBody(forgotPasswordSchema),
  asyncHandler(forgotPassword)
);
router.post(
  "/reset-password",
  authRateLimiter,
  validateBody(resetPasswordSchema),
  asyncHandler(resetPassword)
);
var authRoutes_default = router;

// server/routes/requestRoutes.ts
import { Router as Router2 } from "express";

// server/services/requestService.ts
var REQUEST_SELECT_SQL = `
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
var SORT_COLUMN_MAP = {
  created_at: "r.created_at",
  updated_at: "r.updated_at",
  priority: "CASE r.priority WHEN 'URGENT' THEN 4 WHEN 'HIGH' THEN 3 WHEN 'MEDIUM' THEN 2 ELSE 1 END",
  status: "CASE r.status WHEN 'OPEN' THEN 1 WHEN 'ASSIGNED' THEN 2 WHEN 'IN_PROGRESS' THEN 3 WHEN 'ON_HOLD' THEN 4 WHEN 'RESOLVED' THEN 5 ELSE 6 END",
  request_number: "r.request_number",
  title: "LOWER(r.title)"
};
function nextRequestNumber() {
  const db = getDb();
  const year = (/* @__PURE__ */ new Date()).getUTCFullYear();
  db.prepare(
    `INSERT INTO request_sequences (year, last_value) VALUES (?, 1)
     ON CONFLICT(year) DO UPDATE SET last_value = last_value + 1`
  ).run(year);
  const row = db.prepare("SELECT last_value FROM request_sequences WHERE year = ?").get(year);
  return `KNG-${year}-${String(row.last_value).padStart(4, "0")}`;
}
function getRawRequest(id) {
  const db = getDb();
  return db.prepare("SELECT * FROM service_requests WHERE id = ?").get(id);
}
function ensureRequestAccess(requestId, user) {
  const reqRow = getRawRequest(requestId);
  if (!reqRow) {
    throw new AppError(404, "Service request not found.");
  }
  if (user.role === "CUSTOMER" && reqRow.customer_id !== user.id) {
    throw new AppError(403, "You do not have permission to access this service request.");
  }
  return reqRow;
}
function createServiceRequest(user, input) {
  const db = getDb();
  const category = db.prepare("SELECT id, is_active FROM categories WHERE id = ?").get(input.category_id);
  if (!category || !category.is_active) {
    throw new AppError(400, "Please select an active service category.");
  }
  const requestId = generateId();
  const now = (/* @__PURE__ */ new Date()).toISOString();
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
    const admins = db.prepare("SELECT id FROM profiles WHERE role = 'ADMINISTRATOR' AND is_active = 1").all();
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
        input.priority === "URGENT" ? "New urgent request" : "New service request",
        `${user.full_name} submitted ${requestNumber}: ${input.title}`,
        now
      );
    }
  })();
  return getServiceRequestById(requestId, user);
}
function listServiceRequests(user, params) {
  const db = getDb();
  const whereClauses = [];
  const bindings = [];
  if (user.role === "CUSTOMER") {
    whereClauses.push("r.customer_id = ?");
    bindings.push(user.id);
  }
  if (params.status) {
    whereClauses.push("r.status = ?");
    bindings.push(params.status);
  }
  if (params.priority) {
    whereClauses.push("r.priority = ?");
    bindings.push(params.priority);
  }
  if (params.category_id) {
    whereClauses.push("r.category_id = ?");
    bindings.push(params.category_id);
  }
  if (user.role === "ADMINISTRATOR") {
    if (params.unassigned) {
      whereClauses.push("r.assigned_admin_id IS NULL");
    } else if (params.assigned_admin_id) {
      whereClauses.push("r.assigned_admin_id = ?");
      bindings.push(params.assigned_admin_id);
    }
  }
  if (params.date_from) {
    whereClauses.push("r.created_at >= ?");
    bindings.push(`${params.date_from}T00:00:00.000Z`);
  }
  if (params.date_to) {
    whereClauses.push("r.created_at <= ?");
    bindings.push(`${params.date_to}T23:59:59.999Z`);
  }
  if (params.search && params.search.trim().length > 0) {
    const likeTerm = `%${params.search.trim()}%`;
    if (user.role === "ADMINISTRATOR") {
      whereClauses.push(
        "(r.request_number LIKE ? COLLATE NOCASE OR r.title LIKE ? COLLATE NOCASE OR cust.full_name LIKE ? COLLATE NOCASE OR cust.email LIKE ? COLLATE NOCASE)"
      );
      bindings.push(likeTerm, likeTerm, likeTerm, likeTerm);
    } else {
      whereClauses.push(
        "(r.request_number LIKE ? COLLATE NOCASE OR r.title LIKE ? COLLATE NOCASE)"
      );
      bindings.push(likeTerm, likeTerm);
    }
  }
  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";
  const sortExpr = SORT_COLUMN_MAP[params.sort_by || "created_at"] || "r.created_at";
  const sortDir = params.sort_order === "asc" ? "ASC" : "DESC";
  const page = Math.max(1, params.page || 1);
  const pageSize = Math.min(100, Math.max(1, params.page_size || 10));
  const offset = (page - 1) * pageSize;
  const countRow = db.prepare(
    `SELECT COUNT(*) AS total
       FROM service_requests r
       INNER JOIN profiles cust ON cust.id = r.customer_id
       ${whereSql}`
  ).get(...bindings);
  const items = db.prepare(
    `${REQUEST_SELECT_SQL}
       ${whereSql}
       ORDER BY ${sortExpr} ${sortDir}, r.created_at DESC
       LIMIT ? OFFSET ?`
  ).all(user.role, ...bindings, pageSize, offset);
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
      has_prev: page > 1
    }
  };
}
function getServiceRequestById(requestId, user) {
  ensureRequestAccess(requestId, user);
  const db = getDb();
  const row = db.prepare(`${REQUEST_SELECT_SQL} WHERE r.id = ?`).get(user.role, requestId);
  if (!row) {
    throw new AppError(404, "Service request not found.");
  }
  return row;
}
function updateServiceRequest(requestId, user, input) {
  const existing = ensureRequestAccess(requestId, user);
  if (user.role === "CUSTOMER") {
    if (existing.status === "CLOSED" || existing.status === "RESOLVED") {
      throw new AppError(
        409,
        "Resolved or closed requests cannot be edited. Add a comment instead."
      );
    }
    if (input.priority !== void 0 && input.priority !== existing.priority) {
      throw new AppError(403, "Only administrators can change priority on an existing request.");
    }
  }
  const db = getDb();
  if (input.category_id) {
    const category = db.prepare("SELECT id, is_active FROM categories WHERE id = ?").get(input.category_id);
    if (!category || !category.is_active) {
      throw new AppError(400, "Please select an active category.");
    }
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  db.prepare(
    `UPDATE service_requests
     SET title = ?, description = ?, category_id = ?, priority = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    input.title ?? existing.title,
    input.description ?? existing.description,
    input.category_id ?? existing.category_id,
    user.role === "ADMINISTRATOR" ? input.priority ?? existing.priority : existing.priority,
    now,
    requestId
  );
  return getServiceRequestById(requestId, user);
}
function deleteServiceRequest(requestId, user) {
  const existing = ensureRequestAccess(requestId, user);
  if (user.role === "CUSTOMER" && existing.status !== "OPEN") {
    throw new AppError(
      403,
      "Customers may only delete requests that are still in OPEN status."
    );
  }
  const db = getDb();
  db.prepare("DELETE FROM service_requests WHERE id = ?").run(requestId);
}
function assignServiceRequest(requestId, admin, assignedAdminId, comment) {
  const existing = ensureRequestAccess(requestId, admin);
  const db = getDb();
  let assigneeName = "Unassigned";
  if (assignedAdminId !== null) {
    const targetAdmin = db.prepare(
      "SELECT id, full_name, role, is_active FROM profiles WHERE id = ?"
    ).get(assignedAdminId);
    if (!targetAdmin || targetAdmin.role !== "ADMINISTRATOR" || !targetAdmin.is_active) {
      throw new AppError(400, "Assigned user must be an active administrator.");
    }
    assigneeName = targetAdmin.full_name;
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  let nextStatus = existing.status;
  if (assignedAdminId !== null && existing.status === "OPEN") {
    nextStatus = "ASSIGNED";
  }
  db.transaction(() => {
    db.prepare(
      `UPDATE service_requests
       SET assigned_admin_id = ?, status = ?, updated_at = ?
       WHERE id = ?`
    ).run(assignedAdminId, nextStatus, now, requestId);
    const auditNote = comment.trim() || (assignedAdminId ? `Assigned request to ${assigneeName}.` : "Removed administrator assignment.");
    if (nextStatus !== existing.status || comment.trim() || existing.assigned_admin_id !== assignedAdminId) {
      db.prepare(
        `INSERT INTO request_status_history (
          id, request_id, previous_status, new_status, changed_by, comment, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(generateId(), requestId, existing.status, nextStatus, admin.id, auditNote, now);
    }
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
    if (assignedAdminId && assignedAdminId !== existing.assigned_admin_id) {
      db.prepare(
        `INSERT INTO notifications (id, user_id, request_id, title, message, is_read, created_at)
         VALUES (?, ?, ?, ?, ?, 0, ?)`
      ).run(
        generateId(),
        existing.customer_id,
        requestId,
        "Request assigned",
        `${assigneeName} was assigned to ${existing.request_number}.`,
        now
      );
    }
  })();
  return getServiceRequestById(requestId, admin);
}
function changeServiceRequestStatus(requestId, admin, input) {
  const existing = ensureRequestAccess(requestId, admin);
  const check = validateStatusTransition(existing.status, input.status, {
    reopen: input.reopen,
    comment: input.comment
  });
  if (!check.allowed) {
    throw new AppError(409, check.reason || "Invalid status transition.");
  }
  const db = getDb();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const resolvedAt = input.status === "RESOLVED" ? now : input.status === "CLOSED" ? existing.resolved_at || now : input.reopen || input.status === "OPEN" || input.status === "IN_PROGRESS" ? null : existing.resolved_at;
  const historyComment = input.comment?.trim() || (input.reopen ? `Request explicitly reopened from ${existing.status} to ${input.status}.` : `Status updated from ${existing.status} to ${input.status}.`);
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
      `Status updated: ${input.status.replace("_", " ")}`,
      `${existing.request_number} moved from ${existing.status.replace("_", " ")} to ${input.status.replace("_", " ")}.`,
      now
    );
  })();
  return getServiceRequestById(requestId, admin);
}
function changeServiceRequestPriority(requestId, admin, input) {
  const existing = ensureRequestAccess(requestId, admin);
  if (existing.priority === input.priority) {
    return getServiceRequestById(requestId, admin);
  }
  const db = getDb();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  db.transaction(() => {
    db.prepare(
      `UPDATE service_requests SET priority = ?, updated_at = ? WHERE id = ?`
    ).run(input.priority, now, requestId);
    const note = input.comment?.trim() || `Priority changed from ${existing.priority} to ${input.priority}.`;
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
function getRequestHistory(requestId, user) {
  ensureRequestAccess(requestId, user);
  const db = getDb();
  return db.prepare(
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
  ).all(requestId);
}

// server/controllers/requestController.ts
function create(req, res) {
  const created = createServiceRequest(req.user, req.body);
  sendSuccess(res, 201, "Service request created successfully.", created);
}
function list(req, res) {
  const result = listServiceRequests(req.user, req.query);
  sendSuccess(res, 200, "Service requests retrieved successfully.", result);
}
function getById(req, res) {
  const request = getServiceRequestById(String(req.params.id), req.user);
  sendSuccess(res, 200, "Service request retrieved successfully.", request);
}
function update(req, res) {
  const updated = updateServiceRequest(String(req.params.id), req.user, req.body);
  sendSuccess(res, 200, "Service request updated successfully.", updated);
}
function remove(req, res) {
  deleteServiceRequest(String(req.params.id), req.user);
  res.status(204).send();
}
function assign(req, res) {
  const updated = assignServiceRequest(
    String(req.params.id),
    req.user,
    req.body.assigned_admin_id,
    req.body.comment || ""
  );
  sendSuccess(res, 200, "Assignment updated successfully.", updated);
}
function updateStatus(req, res) {
  const updated = changeServiceRequestStatus(
    String(req.params.id),
    req.user,
    req.body
  );
  sendSuccess(res, 200, "Status updated successfully.", updated);
}
function updatePriority(req, res) {
  const updated = changeServiceRequestPriority(
    String(req.params.id),
    req.user,
    req.body
  );
  sendSuccess(res, 200, "Priority updated successfully.", updated);
}
function history(req, res) {
  const items = getRequestHistory(String(req.params.id), req.user);
  sendSuccess(res, 200, "Request history retrieved successfully.", items);
}

// server/services/commentService.ts
function listComments(requestId, user) {
  ensureRequestAccess(requestId, user);
  const db = getDb();
  const visibilityFilter = user.role === "ADMINISTRATOR" ? "" : "AND c.visibility = 'PUBLIC'";
  return db.prepare(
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
  ).all(requestId);
}
function createComment(requestId, user, input) {
  const reqRow = ensureRequestAccess(requestId, user);
  const requestedVisibility = input.visibility || "PUBLIC";
  if (requestedVisibility === "INTERNAL" && user.role !== "ADMINISTRATOR") {
    throw new AppError(403, "Only administrators can create internal notes.");
  }
  const db = getDb();
  const commentId = generateId();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  db.transaction(() => {
    db.prepare(
      `INSERT INTO request_comments (id, request_id, author_id, content, visibility, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(commentId, requestId, user.id, input.content, requestedVisibility, now, now);
    db.prepare("UPDATE service_requests SET updated_at = ? WHERE id = ?").run(
      now,
      requestId
    );
    if (requestedVisibility === "PUBLIC") {
      if (user.role === "ADMINISTRATOR") {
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
  return db.prepare(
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
  ).get(commentId);
}

// server/controllers/commentController.ts
function list2(req, res) {
  const items = listComments(String(req.params.id), req.user);
  sendSuccess(res, 200, "Comments retrieved successfully.", items);
}
function create2(req, res) {
  const created = createComment(String(req.params.id), req.user, req.body);
  sendSuccess(res, 201, "Comment posted successfully.", created);
}

// server/routes/requestRoutes.ts
var router2 = Router2();
router2.use(authenticate);
router2.post(
  "/",
  validateBody(createRequestSchema),
  asyncHandler(create)
);
router2.get(
  "/",
  validateQuery(listRequestsQuerySchema),
  asyncHandler(list)
);
router2.get("/:id", asyncHandler(getById));
router2.patch(
  "/:id",
  validateBody(updateRequestSchema),
  asyncHandler(update)
);
router2.delete("/:id", asyncHandler(remove));
router2.patch(
  "/:id/assign",
  requireRole("ADMINISTRATOR"),
  validateBody(assignRequestSchema),
  asyncHandler(assign)
);
router2.patch(
  "/:id/status",
  requireRole("ADMINISTRATOR"),
  validateBody(updateStatusSchema),
  asyncHandler(updateStatus)
);
router2.patch(
  "/:id/priority",
  requireRole("ADMINISTRATOR"),
  validateBody(updatePrioritySchema),
  asyncHandler(updatePriority)
);
router2.get("/:id/history", asyncHandler(history));
router2.get("/:id/comments", asyncHandler(list2));
router2.post(
  "/:id/comments",
  validateBody(createCommentSchema),
  asyncHandler(create2)
);
var requestRoutes_default = router2;

// server/routes/categoryRoutes.ts
import { Router as Router3 } from "express";

// server/services/categoryService.ts
function listCategories(options = {}) {
  const db = getDb();
  const where = options.includeInactive ? "" : "WHERE c.is_active = 1";
  return db.prepare(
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
  ).all();
}
function createCategory(input) {
  const db = getDb();
  const existing = db.prepare("SELECT id FROM categories WHERE name = ?").get(input.name);
  if (existing) {
    throw new AppError(409, "A category with this name already exists.");
  }
  const id = generateId();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  db.prepare(
    `INSERT INTO categories (id, name, description, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, input.name, input.description || "", input.is_active === false ? 0 : 1, now, now);
  return db.prepare(
    `SELECT id, name, description, is_active, created_at, updated_at, 0 AS request_count
       FROM categories WHERE id = ?`
  ).get(id);
}
function updateCategory(id, input) {
  const db = getDb();
  const current = db.prepare("SELECT * FROM categories WHERE id = ?").get(id);
  if (!current) {
    throw new AppError(404, "Category not found.");
  }
  if (input.name && input.name.toLowerCase() !== current.name.toLowerCase()) {
    const conflict = db.prepare("SELECT id FROM categories WHERE name = ? AND id != ?").get(input.name, id);
    if (conflict) {
      throw new AppError(409, "Another category already uses this name.");
    }
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  db.prepare(
    `UPDATE categories SET name = ?, description = ?, is_active = ?, updated_at = ? WHERE id = ?`
  ).run(
    input.name ?? current.name,
    input.description ?? current.description,
    input.is_active === void 0 ? current.is_active : input.is_active ? 1 : 0,
    now,
    id
  );
  return db.prepare(
    `SELECT
        c.id, c.name, c.description, c.is_active, c.created_at, c.updated_at,
        (SELECT COUNT(*) FROM service_requests r WHERE r.category_id = c.id) AS request_count
       FROM categories c WHERE c.id = ?`
  ).get(id);
}
function deleteCategory(id) {
  const db = getDb();
  const existing = db.prepare("SELECT id FROM categories WHERE id = ?").get(id);
  if (!existing) {
    throw new AppError(404, "Category not found.");
  }
  const usage = db.prepare("SELECT COUNT(*) AS count FROM service_requests WHERE category_id = ?").get(id);
  if (usage.count > 0) {
    throw new AppError(
      409,
      "Cannot delete a category that has linked service requests. Deactivate it instead."
    );
  }
  db.prepare("DELETE FROM categories WHERE id = ?").run(id);
}

// server/controllers/categoryController.ts
function list3(req, res) {
  const includeInactive = req.user?.role === "ADMINISTRATOR" && req.query.include_inactive === "true";
  const items = listCategories({ includeInactive });
  sendSuccess(res, 200, "Categories retrieved successfully.", items);
}
function create3(req, res) {
  const created = createCategory(req.body);
  sendSuccess(res, 201, "Category created successfully.", created);
}
function update2(req, res) {
  const updated = updateCategory(String(req.params.id), req.body);
  sendSuccess(res, 200, "Category updated successfully.", updated);
}
function remove2(req, res) {
  deleteCategory(String(req.params.id));
  res.status(204).send();
}

// server/routes/categoryRoutes.ts
var router3 = Router3();
router3.use(authenticate);
router3.get("/", asyncHandler(list3));
router3.post(
  "/",
  requireRole("ADMINISTRATOR"),
  validateBody(createCategorySchema),
  asyncHandler(create3)
);
router3.patch(
  "/:id",
  requireRole("ADMINISTRATOR"),
  validateBody(updateCategorySchema),
  asyncHandler(update2)
);
router3.delete(
  "/:id",
  requireRole("ADMINISTRATOR"),
  asyncHandler(remove2)
);
var categoryRoutes_default = router3;

// server/routes/dashboardRoutes.ts
import { Router as Router4 } from "express";

// server/services/dashboardService.ts
function buildRecentDateBuckets(days) {
  const buckets = [];
  const today = /* @__PURE__ */ new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setUTCDate(today.getUTCDate() - i);
    buckets.push(d.toISOString().slice(0, 10));
  }
  return buckets;
}
function getAdminDashboard() {
  const db = getDb();
  const summary = db.prepare(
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
  ).get();
  const statusRows = db.prepare("SELECT status, COUNT(*) AS count FROM service_requests GROUP BY status").all();
  const statusMap = new Map(statusRows.map((r) => [r.status, r.count]));
  const by_status = REQUEST_STATUSES.map((status) => ({
    status,
    count: statusMap.get(status) || 0
  }));
  const priorityRows = db.prepare("SELECT priority, COUNT(*) AS count FROM service_requests GROUP BY priority").all();
  const priorityMap = new Map(priorityRows.map((r) => [r.priority, r.count]));
  const by_priority = REQUEST_PRIORITIES.map((priority) => ({
    priority,
    count: priorityMap.get(priority) || 0
  }));
  const category_breakdown = db.prepare(
    `SELECT c.id, c.name, COUNT(r.id) AS count
       FROM categories c
       LEFT JOIN service_requests r ON r.category_id = c.id
       WHERE c.is_active = 1
       GROUP BY c.id, c.name
       ORDER BY count DESC, LOWER(c.name) ASC`
  ).all();
  const days = buildRecentDateBuckets(14);
  const earliest = `${days[0]}T00:00:00.000Z`;
  const createdRows = db.prepare(
    `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS count
       FROM service_requests
       WHERE created_at >= ?
       GROUP BY day`
  ).all(earliest);
  const createdMap = new Map(createdRows.map((r) => [r.day, r.count]));
  const resolvedRows = db.prepare(
    `SELECT substr(resolved_at, 1, 10) AS day, COUNT(*) AS count
       FROM service_requests
       WHERE resolved_at IS NOT NULL AND resolved_at >= ?
       GROUP BY day`
  ).all(earliest);
  const resolvedMap = new Map(resolvedRows.map((r) => [r.day, r.count]));
  const trends = days.map((day) => ({
    date: day,
    label: (/* @__PURE__ */ new Date(`${day}T00:00:00Z`)).toLocaleDateString("en-GB", {
      month: "short",
      day: "numeric",
      timeZone: "UTC"
    }),
    created: createdMap.get(day) || 0,
    resolved: resolvedMap.get(day) || 0
  }));
  const recent_activity = db.prepare(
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
  ).all();
  const totalCustomers = db.prepare("SELECT COUNT(*) AS count FROM profiles WHERE role = 'CUSTOMER'").get().count;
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
      customers: totalCustomers
    },
    by_status,
    by_priority,
    category_breakdown,
    trends,
    recent_activity
  };
}
function getCustomerDashboard(customerId) {
  const db = getDb();
  const summary = db.prepare(
    `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status IN ('OPEN', 'ASSIGNED') THEN 1 ELSE 0 END) AS open,
        SUM(CASE WHEN status IN ('IN_PROGRESS', 'ON_HOLD') THEN 1 ELSE 0 END) AS in_progress,
        SUM(CASE WHEN status IN ('RESOLVED', 'CLOSED') THEN 1 ELSE 0 END) AS resolved,
        SUM(CASE WHEN status = 'OPEN' THEN 1 ELSE 0 END) AS status_open,
        SUM(CASE WHEN status = 'CLOSED' THEN 1 ELSE 0 END) AS status_closed
      FROM service_requests
      WHERE customer_id = ?`
  ).get(customerId);
  const recent_requests = db.prepare(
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
  ).all(customerId);
  const by_status_rows = db.prepare(
    `SELECT status, COUNT(*) AS count
       FROM service_requests
       WHERE customer_id = ?
       GROUP BY status`
  ).all(customerId);
  const map = new Map(by_status_rows.map((r) => [r.status, r.count]));
  const by_status = REQUEST_STATUSES.map((status) => ({
    status,
    count: map.get(status) || 0
  }));
  return {
    metrics: {
      total: summary.total || 0,
      open: summary.open || 0,
      in_progress: summary.in_progress || 0,
      resolved: summary.resolved || 0,
      status_open: summary.status_open || 0,
      status_closed: summary.status_closed || 0
    },
    by_status,
    recent_requests
  };
}

// server/controllers/dashboardController.ts
function adminDashboard(_req, res) {
  const data = getAdminDashboard();
  sendSuccess(res, 200, "Administrator dashboard metrics retrieved.", data);
}
function customerDashboard(req, res) {
  const data = getCustomerDashboard(req.user.id);
  sendSuccess(res, 200, "Customer dashboard metrics retrieved.", data);
}

// server/routes/dashboardRoutes.ts
var router4 = Router4();
router4.use(authenticate);
router4.get(
  "/admin",
  requireRole("ADMINISTRATOR"),
  asyncHandler(adminDashboard)
);
router4.get("/customer", asyncHandler(customerDashboard));
var dashboardRoutes_default = router4;

// server/routes/notificationRoutes.ts
import { Router as Router5 } from "express";

// server/services/notificationService.ts
function listNotifications(userId) {
  const db = getDb();
  const items = db.prepare(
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
  ).all(userId);
  const unread = db.prepare(
    "SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND is_read = 0"
  ).get(userId);
  return {
    items,
    unread_count: unread.count
  };
}
function markNotificationRead(notificationId, userId) {
  const db = getDb();
  const existing = db.prepare("SELECT id, user_id FROM notifications WHERE id = ?").get(notificationId);
  if (!existing) {
    throw new AppError(404, "Notification not found.");
  }
  if (existing.user_id !== userId) {
    throw new AppError(403, "You do not have permission to modify this notification.");
  }
  db.prepare("UPDATE notifications SET is_read = 1 WHERE id = ?").run(notificationId);
  return db.prepare(
    `SELECT id, user_id, request_id, title, message, is_read, created_at
       FROM notifications WHERE id = ?`
  ).get(notificationId);
}
function markAllNotificationsRead(userId) {
  const db = getDb();
  db.prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0").run(
    userId
  );
}

// server/controllers/notificationController.ts
function list4(req, res) {
  const result = listNotifications(req.user.id);
  sendSuccess(res, 200, "Notifications retrieved successfully.", result);
}
function markRead(req, res) {
  const updated = markNotificationRead(String(req.params.id), req.user.id);
  sendSuccess(res, 200, "Notification marked as read.", updated);
}
function markAllRead(req, res) {
  markAllNotificationsRead(req.user.id);
  sendSuccess(res, 200, "All notifications marked as read.", {});
}

// server/routes/notificationRoutes.ts
var router5 = Router5();
router5.use(authenticate);
router5.get("/", asyncHandler(list4));
router5.patch("/read-all", asyncHandler(markAllRead));
router5.patch("/:id/read", asyncHandler(markRead));
var notificationRoutes_default = router5;

// server/routes/userRoutes.ts
import { Router as Router6 } from "express";

// server/services/userService.ts
function listAdmins() {
  const db = getDb();
  return db.prepare(
    `SELECT id, full_name, email, company, avatar_url
       FROM profiles
       WHERE role = 'ADMINISTRATOR' AND is_active = 1
       ORDER BY LOWER(full_name) ASC`
  ).all();
}
function listCustomers(search = "") {
  const db = getDb();
  const hasSearch = search.trim().length > 0;
  const term = `%${search.trim()}%`;
  const whereClause = hasSearch ? "WHERE p.role = 'CUSTOMER' AND (p.full_name LIKE ? COLLATE NOCASE OR p.email LIKE ? COLLATE NOCASE OR p.company LIKE ? COLLATE NOCASE)" : "WHERE p.role = 'CUSTOMER'";
  const params = hasSearch ? [term, term, term] : [];
  return db.prepare(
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
  ).all(...params);
}
function updateCustomerActiveState(customerId, isActive) {
  const db = getDb();
  const row = db.prepare("SELECT id, email, role FROM profiles WHERE id = ?").get(customerId);
  if (!row || row.role !== "CUSTOMER") {
    throw new AppError(404, "Customer account not found.");
  }
  if (!isActive && env.seedDemoData && row.email.toLowerCase() === env.demoCustomerEmail) {
    throw new AppError(403, "The built-in demo customer account cannot be deactivated.");
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  db.transaction(() => {
    db.prepare("UPDATE profiles SET is_active = ?, updated_at = ? WHERE id = ?").run(
      isActive ? 1 : 0,
      now,
      customerId
    );
    if (!isActive) {
      db.prepare("DELETE FROM sessions WHERE user_id = ?").run(customerId);
    }
  })();
  return db.prepare(
    `SELECT
        p.id, p.full_name, p.email, p.company, p.phone, p.avatar_url, p.is_active, p.created_at, p.updated_at,
        (SELECT COUNT(*) FROM service_requests r WHERE r.customer_id = p.id) AS total_requests,
        (SELECT COUNT(*) FROM service_requests r WHERE r.customer_id = p.id AND r.status NOT IN ('RESOLVED', 'CLOSED')) AS open_requests
      FROM profiles p WHERE p.id = ?`
  ).get(customerId);
}

// server/controllers/userController.ts
function getAdmins(_req, res) {
  const items = listAdmins();
  sendSuccess(res, 200, "Administrators retrieved successfully.", items);
}
function getCustomers(req, res) {
  const search = typeof req.query.search === "string" ? req.query.search : "";
  const items = listCustomers(search);
  sendSuccess(res, 200, "Customers retrieved successfully.", items);
}
function setCustomerStatus(req, res) {
  const updated = updateCustomerActiveState(String(req.params.id), req.body.is_active);
  sendSuccess(res, 200, "Customer status updated successfully.", updated);
}

// server/routes/userRoutes.ts
var router6 = Router6();
router6.use(authenticate, requireRole("ADMINISTRATOR"));
router6.get("/admins", asyncHandler(getAdmins));
router6.get("/customers", asyncHandler(getCustomers));
router6.patch(
  "/customers/:id/status",
  validateBody(updateCustomerStatusSchema),
  asyncHandler(setCustomerStatus)
);
var userRoutes_default = router6;

// server/routes/index.ts
var router7 = Router7();
router7.get("/health", (_req, res) => {
  sendSuccess(res, 200, "Koonage ServiceDesk API is operational.", {
    status: "ok",
    timestamp: (/* @__PURE__ */ new Date()).toISOString()
  });
});
router7.use("/auth", authRoutes_default);
router7.use("/requests", requestRoutes_default);
router7.use("/categories", categoryRoutes_default);
router7.use("/dashboard", dashboardRoutes_default);
router7.use("/notifications", notificationRoutes_default);
router7.use("/users", userRoutes_default);
var routes_default = router7;

// server/app.ts
function renderApiDocsHtml(specJson) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Koonage ServiceDesk \u2014 API Documentation</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; background: #faf7f2; color: #14162e; line-height: 1.5; }
    header { background: #14162e; color: #faf7f2; padding: 28px 32px; border-bottom: 1px solid #262a59; }
    header h1 { margin: 0 0 6px; font-size: 22px; font-weight: 700; }
    header p { margin: 0; color: #ddd6fe; font-size: 14px; }
    .container { max-width: 1080px; margin: 0 auto; padding: 28px 24px 64px; }
    .toolbar { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between; margin-bottom: 24px; }
    .toolbar a { color: #6d28d9; text-decoration: none; font-size: 14px; font-weight: 600; }
    .toolbar a:hover { text-decoration: underline; }
    .search { padding: 8px 12px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 14px; min-width: 260px; background: #fff; }
    .tag-group { margin-bottom: 28px; }
    .tag-group h2 { font-size: 17px; margin: 0 0 12px; color: #0f172a; border-bottom: 1px solid #e2e8f0; padding-bottom: 8px; }
    .op { background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; margin-bottom: 10px; overflow: hidden; }
    .op summary { list-style: none; cursor: pointer; padding: 12px 16px; display: flex; align-items: center; gap: 12px; font-size: 14px; }
    .op summary::-webkit-details-marker { display: none; }
    .method { font-family: ui-monospace, monospace; font-size: 11px; font-weight: 700; padding: 3px 8px; border-radius: 4px; min-width: 64px; text-align: center; }
    .GET { background: #dbeafe; color: #1e40af; }
    .POST { background: #dcfce7; color: #166534; }
    .PATCH { background: #fef3c7; color: #92400e; }
    .DELETE { background: #fee2e2; color: #991b1b; }
    .path { font-family: ui-monospace, monospace; font-weight: 600; color: #0f172a; }
    .sum { color: #475569; margin-left: auto; font-size: 13px; }
    .op-body { padding: 14px 16px 16px; border-top: 1px solid #f1f5f9; background: #fafcff; font-size: 13px; }
    pre { background: #0f172a; color: #e2e8f0; padding: 12px; border-radius: 6px; overflow-x: auto; font-size: 12px; margin: 8px 0 0; }
    .meta { color: #475569; margin-bottom: 8px; }
    .try-btn { margin-top: 10px; background: #b6f042; color: #14162e; border: 0; border-radius: 6px; padding: 6px 12px; font-size: 12px; font-weight: 700; cursor: pointer; }
    .try-btn:hover { background: #9ee024; }
  </style>
</head>
<body>
  <header>
    <h1>Koonage ServiceDesk \u2014 REST API Reference</h1>
    <p id="api-desc">OpenAPI 3.0 interactive documentation</p>
  </header>
  <div class="container">
    <div class="toolbar">
      <input id="filter" class="search" type="search" placeholder="Filter endpoints by path or summary..." />
      <div style="display:flex;gap:16px;">
        <a href="/api/openapi.yaml" target="_blank" rel="noopener">Download openapi.yaml</a>
        <a href="/api/openapi.json" target="_blank" rel="noopener">View JSON Spec</a>
        <a href="/">Back to App</a>
      </div>
    </div>
    <div id="endpoints"></div>
  </div>
  <script type="application/json" id="openapi-data">${specJson.replace(/</g, "\\u003c")}</script>
  <script>
    const spec = JSON.parse(document.getElementById('openapi-data').textContent);
    document.getElementById('api-desc').textContent = (spec.info?.title || 'API') + ' v' + (spec.info?.version || '1.0.0') + ' \u2014 ' + (spec.info?.description || '');
    const container = document.getElementById('endpoints');
    const filterInput = document.getElementById('filter');

    function el(tag, attrs, text) {
      const node = document.createElement(tag);
      if (attrs) Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
      if (text !== undefined) node.textContent = text;
      return node;
    }

    function render(query) {
      container.replaceChildren();
      const q = (query || '').toLowerCase();
      const groups = new Map();
      Object.entries(spec.paths || {}).forEach(([p, methods]) => {
        Object.entries(methods).forEach(([m, op]) => {
          const upper = m.toUpperCase();
          if (!['GET','POST','PATCH','PUT','DELETE'].includes(upper)) return;
          const hay = (upper + ' ' + p + ' ' + (op.summary || '') + ' ' + (op.description || '')).toLowerCase();
          if (q && !hay.includes(q)) return;
          const tag = (op.tags && op.tags[0]) || 'General';
          if (!groups.has(tag)) groups.set(tag, []);
          groups.get(tag).push({ method: upper, path: p, op });
        });
      });

      groups.forEach((items, tag) => {
        const section = el('section', { class: 'tag-group' });
        section.appendChild(el('h2', null, tag));
        items.forEach(({ method, path, op }) => {
          const details = el('details', { class: 'op' });
          const summary = el('summary');
          summary.appendChild(el('span', { class: 'method ' + method }, method));
          summary.appendChild(el('span', { class: 'path' }, path));
          summary.appendChild(el('span', { class: 'sum' }, op.summary || ''));
          details.appendChild(summary);

          const body = el('div', { class: 'op-body' });
          if (op.description) body.appendChild(el('div', { class: 'meta' }, op.description));
          const authReq = op.security && op.security.length > 0 ? 'Required (Session Cookie or Bearer Token)' : 'Public';
          body.appendChild(el('div', { class: 'meta' }, 'Authentication: ' + authReq));
          if (op.responses) {
            body.appendChild(el('div', { class: 'meta' }, 'Responses: ' + Object.entries(op.responses).map(([c, r]) => c + ' ' + (r.description || '')).join(' \xB7 ')));
          }
          if (op.requestBody?.content?.['application/json']?.example) {
            body.appendChild(el('div', { class: 'meta' }, 'Example Request Body:'));
            body.appendChild(el('pre', null, JSON.stringify(op.requestBody.content['application/json'].example, null, 2)));
          }
          if (method === 'GET' && !path.includes('{')) {
            const btn = el('button', { class: 'try-btn', type: 'button' }, 'Send GET Request');
            const out = el('pre', { style: 'display:none;' });
            btn.addEventListener('click', async () => {
              out.style.display = 'block';
              out.textContent = 'Loading...';
              try {
                const res = await fetch(path, { credentials: 'include' });
                const text = await res.text();
                try { out.textContent = 'HTTP ' + res.status + '\\n' + JSON.stringify(JSON.parse(text), null, 2); }
                catch { out.textContent = 'HTTP ' + res.status + '\\n' + text; }
              } catch (e) { out.textContent = String(e); }
            });
            body.appendChild(btn);
            body.appendChild(out);
          }
          details.appendChild(body);
          section.appendChild(details);
        });
        container.appendChild(section);
      });
    }

    filterInput.addEventListener('input', (e) => render(e.target.value));
    render('');
  </script>
</body>
</html>`;
}
function createApp() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: false,
      frameguard: false
    })
  );
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (env.corsOrigins.includes(origin)) return callback(null, true);
        try {
          const host = new URL(origin).host;
          if (!env.isProd || host.startsWith("localhost") || host.startsWith("127.0.0.1") || host.endsWith(".run.app") || host.endsWith(".vercel.app")) {
            return callback(null, true);
          }
        } catch {
          return callback(null, false);
        }
        return callback(null, false);
      },
      credentials: true
    })
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: false }));
  app.use(cookieParser());
  const openApiPath = path3.resolve(process.cwd(), "docs", "openapi.yaml");
  app.get("/api/openapi.yaml", (_req, res) => {
    if (!fs2.existsSync(openApiPath)) {
      res.status(404).send("OpenAPI specification not found.");
      return;
    }
    res.type("application/yaml").send(fs2.readFileSync(openApiPath, "utf8"));
  });
  app.get("/api/openapi.json", (_req, res) => {
    if (!fs2.existsSync(openApiPath)) {
      res.status(404).json({ success: false, message: "OpenAPI specification not found." });
      return;
    }
    const parsed = loadYaml(fs2.readFileSync(openApiPath, "utf8"));
    res.json(parsed);
  });
  app.get("/api/docs", (_req, res) => {
    if (!fs2.existsSync(openApiPath)) {
      res.status(404).send("OpenAPI specification not found.");
      return;
    }
    const parsed = loadYaml(fs2.readFileSync(openApiPath, "utf8"));
    res.type("html").send(renderApiDocsHtml(JSON.stringify(parsed)));
  });
  app.use("/api/v1", apiRateLimiter, routes_default);
  app.use("/api", notFoundHandler);
  app.use(errorHandler);
  return app;
}

// server.ts
async function bootstrap() {
  const db = getDb();
  if (env.seedDemoData) {
    seedDatabase(db);
  }
  const app = createApp();
  if (!env.isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path4.resolve(process.cwd(), "dist");
    if (fs3.existsSync(distDir)) {
      app.use(express2.static(distDir));
      app.get("*", (req, res, next) => {
        if (req.path.startsWith("/api")) return next();
        res.sendFile(path4.join(distDir, "index.html"));
      });
    }
  }
  app.use(errorHandler);
  const server = app.listen(env.port, "0.0.0.0", () => {
    console.log(
      `Koonage ServiceDesk server running on http://localhost:${env.port} (${env.nodeEnv})`
    );
  });
  const shutdown = () => {
    server.close(() => {
      closeDb();
      process.exit(0);
    });
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
bootstrap().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
