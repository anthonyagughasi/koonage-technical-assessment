import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();
const rules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
const blueprint = JSON.parse(
  fs.readFileSync(path.join(root, 'firebase-blueprint.json'), 'utf8')
) as {
  entities: Record<string, { required: string[] }>;
  firestore: Record<string, { schema: { $ref: string } }>;
};
const firebaseConfig = JSON.parse(
  fs.readFileSync(path.join(root, 'firebase-applet-config.json'), 'utf8')
) as {
  projectId: string;
  firestoreDatabaseId: string;
  authDomain: string;
};
const firebaseInit = fs.readFileSync(path.join(root, 'src/lib/firebase.ts'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as {
  scripts: Record<string, string>;
  dependencies: Record<string, string>;
};
const vercel = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8')) as {
  framework: string;
  rewrites: Array<{ source: string; destination: string }>;
  functions?: Record<string, unknown>;
};

describe('Firebase Configuration & SQLite Removal', () => {
  it('configures explicit named Firestore database ID in firebase-applet-config.json and SDK init', () => {
    expect(firebaseConfig.projectId).toBeTruthy();
    expect(firebaseConfig.firestoreDatabaseId).toBeTruthy();
    expect(firebaseConfig.authDomain).toBeTruthy();
    expect(firebaseInit).toContain('getFirestore(app, firebaseConfig.firestoreDatabaseId)');
  });

  it('removes better-sqlite3 and SQLite serverless backend dependencies', () => {
    expect(pkg.dependencies['better-sqlite3']).toBeUndefined();
    expect(pkg.dependencies['@types/better-sqlite3']).toBeUndefined();
    expect(pkg.scripts.seed).toBeUndefined();
    expect(pkg.scripts.build).toBe('vite build');
    expect(fs.existsSync(path.join(root, 'server'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'api/index.js'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'data/koonage.db'))).toBe(false);
  });

  it('configures Vercel as a Vite SPA without legacy /api/index rewrites', () => {
    expect(vercel.framework).toBe('vite');
    expect(vercel.functions).toBeUndefined();
    expect(vercel.rewrites).toEqual([{ source: '/(.*)', destination: '/index.html' }]);
  });
});

describe('Firestore Blueprint Schema Completeness', () => {
  const requiredCollections = [
    '/profiles/{userId}',
    '/admins/{userId}',
    '/categories/{categoryId}',
    '/serviceRequests/{requestId}',
    '/requestStatusHistory/{historyId}',
    '/requestComments/{commentId}',
    '/notifications/{notificationId}',
    '/counters/{yearId}',
    '/meta/{docId}',
  ];

  it('declares every required Firestore collection in firebase-blueprint.json', () => {
    for (const colPath of requiredCollections) {
      expect(blueprint.firestore[colPath]).toBeDefined();
      const ref = blueprint.firestore[colPath].schema.$ref.replace('#/entities/', '');
      expect(blueprint.entities[ref]).toBeDefined();
      expect(blueprint.entities[ref].required.length).toBeGreaterThan(0);
    }
  });
});

describe('Firestore Security Rules Hardening', () => {
  it('enforces a global default-deny safety net', () => {
    expect(rules).toMatch(/match \/\{\w+=\*\*\}[\s\S]*?allow read, write: if false;/);
  });

  it('never trusts client-editable profile role or custom claims for RBAC', () => {
    expect(rules).toContain('request.auth.token.email_verified == true');
    expect(rules).toContain('exists(/databases/$(database)/documents/admins/$(request.auth.uid))');
    // isAdmin() must not read profiles/{uid}.role
    const isAdminFn = rules.match(/function isAdmin\(\) \{[\s\S]*?\}/)?.[0] || '';
    expect(isAdminFn).not.toContain('profiles');
    expect(isAdminFn).not.toContain('.role');
  });

  it('prevents self-elevation during public registration and profile updates', () => {
    expect(rules).toContain("(incoming().role == 'CUSTOMER') ||");
    expect(rules).toContain("(incoming().role == 'ADMINISTRATOR' && isAdmin())");
    expect(rules).toContain('incoming().role == existing().role');
    expect(rules).toContain('incoming().is_active == existing().is_active');
    expect(rules).toContain('incoming().email == existing().email');
  });

  it('isolates profile PII listing to administrators only', () => {
    const profilesBlock = rules.match(/match \/profiles\/\{userId\} \{[\s\S]*?\n    \}/)?.[0] || '';
    expect(profilesBlock).toContain('allow get: if isValidId(userId) && (isOwner(userId) || isAdmin());');
    expect(profilesBlock).toContain('allow list: if isAdmin();');
    expect(profilesBlock).toContain('allow delete: if false;');
  });

  it('seals INTERNAL comments from customer reads and writes', () => {
    const commentsBlock =
      rules.match(/match \/requestComments\/\{commentId\} \{[\s\S]*?\n    \}/)?.[0] || '';
    expect(commentsBlock).toContain("existing().customer_id == request.auth.uid && existing().visibility == 'PUBLIC'");
    expect(commentsBlock).toContain("incoming().visibility == 'PUBLIC'");
    expect(commentsBlock).toContain('allow update: if false;');
    expect(commentsBlock).toContain('allow delete: if false;');
  });

  it('keeps requestStatusHistory immutable and enforces server timestamps', () => {
    const histBlock =
      rules.match(/match \/requestStatusHistory\/\{historyId\} \{[\s\S]*?\n    \}/)?.[0] || '';
    expect(histBlock).toContain('incoming().created_at == request.time');
    expect(histBlock).toContain('allow update: if false;');
    expect(histBlock).toContain('allow delete: if false;');
  });

  it('guards notifications against cross-customer spam and validates nullable IDs', () => {
    expect(rules).toContain('function isNullableId(val)');
    const notifBlock =
      rules.match(/match \/notifications\/\{notificationId\} \{[\s\S]*?\n    \}/)?.[0] || '';
    expect(notifBlock).toContain('data.assigned_admin_id == incoming().user_id');
    expect(notifBlock).toContain('incoming().diff(existing()).affectedKeys().hasOnly([\'is_read\'])');
  });

  it('bounds request numbers, counters, and enforces monotonic sequence updates', () => {
    expect(rules).toContain("data.request_number.matches('^KNG-[0-9]{4}-[0-9]{4,}$')");
    expect(rules).toContain('incoming().last_value == existing().last_value + 1');
    expect(rules).toContain('incoming().last_value == 1');
  });

  it('locks non-admin category creation strictly to canonical defaults on an unseeded database', () => {
    const categoriesBlock =
      rules.match(/match \/categories\/\{categoryId\} \{[\s\S]*?\n    \}/)?.[0] || '';
    expect(rules).toContain('function isDefaultCategorySeed(categoryId, data)');
    expect(categoriesBlock).toContain('!exists(/databases/$(database)/documents/meta/seed_v1)');
    expect(categoriesBlock).toContain('isDefaultCategorySeed(categoryId, incoming())');
    expect(categoriesBlock).toContain('allow update: if isValidId(categoryId)\n        && isAdmin()');
    expect(categoriesBlock).toContain('allow delete: if isValidId(categoryId) && isAdmin();');
  });
});
