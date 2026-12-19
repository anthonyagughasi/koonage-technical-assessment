import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { env } from '../config/env';
import { runMigrations } from './migrations';

let dbInstance: Database.Database | null = null;

export function createDatabase(filePath: string): Database.Database {
  if (filePath !== ':memory:') {
    const dir = path.dirname(path.resolve(filePath));
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new Database(filePath);
  if (filePath !== ':memory:') {
    try {
      db.pragma('journal_mode = WAL');
    } catch {
      db.pragma('journal_mode = DELETE');
    }
  }
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');

  runMigrations(db);
  return db;
}

export function getDb(): Database.Database {
  if (!dbInstance) {
    dbInstance = createDatabase(env.databasePath);
  }
  return dbInstance;
}

export function setDb(db: Database.Database | null): void {
  dbInstance = db;
}

export function closeDb(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}
