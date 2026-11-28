import * as SQLite from 'expo-sqlite';

export type Database = SQLite.SQLiteDatabase;

const DB_NAME = 'studysprint.db';

/**
 * Schema Room wale version 1 jaisa hi hai (+ ek chhota `settings` table, DataStore ki jagah).
 * Koi destructive reset nahi: future mein schema badle to yahan naya `if (current < 2)` migration jodo.
 */
const SCHEMA_V1 = `
CREATE TABLE IF NOT EXISTS subjects (
  id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  name TEXT NOT NULL,
  colorIndex INTEGER NOT NULL,
  createdAt INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  subjectId INTEGER NOT NULL,
  title TEXT NOT NULL,
  priority TEXT NOT NULL,
  estimatedMinutes INTEGER NOT NULL,
  isCompleted INTEGER NOT NULL DEFAULT 0,
  completedAt INTEGER,
  createdAt INTEGER NOT NULL,
  FOREIGN KEY (subjectId) REFERENCES subjects(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS index_tasks_subjectId ON tasks(subjectId);
CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  status TEXT NOT NULL,
  startedAt INTEGER NOT NULL,
  endedAt INTEGER,
  currentSegmentIndex INTEGER NOT NULL DEFAULT 0,
  accumulatedActiveMs INTEGER NOT NULL DEFAULT 0,
  lastResumedAt INTEGER,
  plannedTotalMs INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS segments (
  id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  sessionId INTEGER NOT NULL,
  orderIndex INTEGER NOT NULL,
  type TEXT NOT NULL,
  taskId INTEGER,
  subjectId INTEGER,
  label TEXT NOT NULL,
  plannedMs INTEGER NOT NULL,
  actualMs INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'PENDING',
  FOREIGN KEY (sessionId) REFERENCES sessions(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS index_segments_sessionId ON segments(sessionId);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);
`;

let dbPromise: Promise<Database> | null = null;

/** App mein database ek hi baar khulta hai; baaki sab isi promise ko await karte hain. */
export function getDatabase(): Promise<Database> {
  if (dbPromise === null) {
    dbPromise = openAndMigrate().catch((e) => {
      dbPromise = null; // agli baar dobara koshish ho sake
      throw e;
    });
  }
  return dbPromise;
}

async function openAndMigrate(): Promise<Database> {
  const db = await SQLite.openDatabaseAsync(DB_NAME);
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;

  if (current < 1) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(SCHEMA_V1);
      await db.execAsync('PRAGMA user_version = 1');
    });
  }
  return db;
}
