import { createClient } from '@libsql/client';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS loans(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  lender TEXT NOT NULL,
  principal REAL NOT NULL,
  interest_rate REAL NOT NULL,
  interest_type TEXT NOT NULL CHECK(interest_type IN ('flat','reducing')),
  term_count INTEGER NOT NULL,
  frequency TEXT NOT NULL CHECK(frequency IN ('daily','weekly','monthly')),
  start_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  notes TEXT,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS installments(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  loan_id INTEGER NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,
  due_date TEXT NOT NULL,
  amount_due REAL NOT NULL,
  amount_paid REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending'
);
CREATE TABLE IF NOT EXISTS payments(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  loan_id INTEGER NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  amount REAL NOT NULL,
  paid_on TEXT NOT NULL,
  note TEXT,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS cash_entries(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  date TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('income','expense')),
  category TEXT,
  amount REAL NOT NULL,
  note TEXT,
  created_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_cash_user_date ON cash_entries(user_id, date);
CREATE INDEX IF NOT EXISTS idx_inst_loan ON installments(loan_id);
`;

/** Columns added after the first release; applied to existing databases (SQLite has no ADD COLUMN IF NOT EXISTS). */
const MIGRATIONS = {
  loans: [['notes', 'TEXT'], ['created_at', 'TEXT'], ['lender_phone', 'TEXT'], ['late_fee_type', 'TEXT'], ['late_fee_value', 'REAL']],
  cash_entries: [['created_at', 'TEXT']],
  payments: [['created_at', 'TEXT']],
};

const toRows = (rs) => rs.rows.map((r) => Object.fromEntries(rs.columns.map((c, i) => [c, r[i]])));

/** Small promise-based wrapper: all / get / run, plus tx() for atomic work. */
function wrap(exec) {
  const api = {
    all: async (sql, args = []) => toRows(await exec({ sql, args })),
    get: async (sql, args = []) => (await api.all(sql, args))[0],
    run: async (sql, args = []) => {
      const rs = await exec({ sql, args });
      return { lastInsertRowid: Number(rs.lastInsertRowid ?? 0), changes: rs.rowsAffected };
    },
  };
  return api;
}

export function defaultUrl() {
  if (process.env.TURSO_DATABASE_URL) return process.env.TURSO_DATABASE_URL;
  if (process.env.DB_URL) return process.env.DB_URL;
  if (process.env.VERCEL) return 'file:/tmp/vendor-loans.db'; // ephemeral demo fallback
  const here = path.dirname(fileURLToPath(import.meta.url));
  fs.mkdirSync(path.join(here, 'data'), { recursive: true });
  return 'file:' + path.join(here, 'data', 'app.db').replace(/\\/g, '/');
}

export const isEphemeral = (url) => url.startsWith('file:/tmp');

export async function openDb(url = defaultUrl()) {
  const client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
  await client.executeMultiple(SCHEMA);
  for (const [table, cols] of Object.entries(MIGRATIONS)) {
    const have = new Set(toRows(await client.execute(`PRAGMA table_info(${table})`)).map((c) => c.name));
    for (const [col, type] of cols) {
      if (have.has(col)) continue;
      try { await client.execute(`ALTER TABLE ${table} ADD COLUMN ${col} ${type}`); }
      catch (e) { if (!/duplicate column/i.test(String(e.message))) throw e; } // concurrent cold start already added it
    }
  }
  const db = wrap((q) => client.execute(q));
  db.url = url;
  db.tx = async (fn) => {
    const t = await client.transaction('write');
    try {
      const out = await fn(wrap((q) => t.execute(q)));
      await t.commit();
      return out;
    } catch (e) {
      await t.rollback();
      throw e;
    } finally { t.close(); }
  };
  db.close = () => client.close();
  return db;
}
