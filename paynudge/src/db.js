import { DatabaseSync } from "node:sqlite";

export function openDb(file = process.env.DB_FILE || "paynudge.db") {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      phone TEXT,                       -- E.164 without '+', e.g. 4915212345678
      email TEXT,
      lang TEXT NOT NULL DEFAULT 'en',
      tz TEXT NOT NULL DEFAULT 'Europe/Berlin',
      weekend_days TEXT,                -- JSON array, e.g. [5]; NULL = default for tz
      whatsapp_consent INTEGER NOT NULL DEFAULT 0,
      opted_out INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS invoices (
      id INTEGER PRIMARY KEY,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      number TEXT NOT NULL,
      amount_cents INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'EUR',
      issue_date TEXT,
      due_date TEXT NOT NULL,
      payment_url TEXT,
      status TEXT NOT NULL DEFAULT 'open', -- open | claimed_paid | paid | disputed | paused | escalated | cancelled
      promise_date TEXT,
      last_step INTEGER NOT NULL DEFAULT -1,
      last_sent_at TEXT,
      paid_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY,
      invoice_id INTEGER REFERENCES invoices(id) ON DELETE CASCADE,
      customer_id INTEGER REFERENCES customers(id) ON DELETE CASCADE,
      direction TEXT NOT NULL,          -- out | in
      channel TEXT NOT NULL,            -- whatsapp | email | dry_run
      step TEXT,
      body TEXT,
      status TEXT,                      -- sent | failed | dry_run | received
      intent TEXT,
      meta TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY,
      invoice_id INTEGER REFERENCES invoices(id) ON DELETE CASCADE,
      type TEXT NOT NULL,               -- call_customer | claimed_paid | dispute | redirect | plan | opt_out | unclear_reply | escalated | paid
      detail TEXT,
      done INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);
    CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone);
  `);
  return db;
}

export function getSetting(db, key, fallback = "") {
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(key);
  return row ? row.value : fallback;
}

export function setSetting(db, key, value) {
  db.prepare("INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, String(value));
}

export function addEvent(db, invoiceId, type, detail = "") {
  db.prepare("INSERT INTO events(invoice_id, type, detail) VALUES(?, ?, ?)").run(invoiceId, type, detail);
}
