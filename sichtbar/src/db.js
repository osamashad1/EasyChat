import { DatabaseSync } from "node:sqlite";

export function openDb(file = process.env.DB_FILE || "sichtbar.db") {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS clients (
      id INTEGER PRIMARY KEY,
      data TEXT NOT NULL,               -- JSON business details
      plan TEXT NOT NULL DEFAULT 'check', -- check | fix | care
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS runs (
      id INTEGER PRIMARY KEY,
      client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,               -- mini | full
      status TEXT NOT NULL DEFAULT 'running', -- running | done | failed
      progress TEXT,
      result TEXT,                      -- JSON
      error TEXT,
      demo INTEGER NOT NULL DEFAULT 0,
      share TEXT UNIQUE,                -- random token for the public report link
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      finished_at TEXT
    );
  `);
  return db;
}

export const parseClient = (row) => row && { id: row.id, plan: row.plan, created_at: row.created_at, ...JSON.parse(row.data) };
export const parseRun = (row) => row && { ...row, demo: !!row.demo, result: row.result ? JSON.parse(row.result) : null };
