import initSqlJs from 'sql.js';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DB_PATH = join(__dirname, '..', 'data.db');

let db = null;
let sqlReady = null;

async function ensureDb() {
  if (db) return;
  if (!sqlReady) {
    sqlReady = initSqlJs();
  }
  const SQL = await sqlReady;
  try {
    const buf = fs.readFileSync(DB_PATH);
    db = new SQL.Database(buf);
  } catch {
    db = new SQL.Database();
  }
  db.run('PRAGMA journal_mode = WAL');
  db.run('PRAGMA foreign_keys = ON');
}

function save() {
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

async function run(sql, ...params) {
  await ensureDb();
  const stmt = db.prepare(sql);
  if (params.length > 0) stmt.bind(params);
  stmt.step();
  stmt.free();
  save();
}

async function get(sql, ...params) {
  await ensureDb();
  const stmt = db.prepare(sql);
  if (params.length > 0) stmt.bind(params);
  if (stmt.step()) {
    const row = stmt.getAsObject();
    stmt.free();
    return row;
  }
  stmt.free();
  return null;
}

async function all(sql, ...params) {
  await ensureDb();
  const stmt = db.prepare(sql);
  if (params.length > 0) stmt.bind(params);
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

async function exec(sql) {
  await ensureDb();
  db.run(sql);
  save();
}

// Init schema on first call
let _initialized = false;
async function initSchema() {
  if (_initialized) return;
  _initialized = true;
  await ensureDb();

  await exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      username TEXT NOT NULL,
      password TEXT NOT NULL,
      account_type TEXT NOT NULL DEFAULT 'personal',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS subscriptions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      plan TEXT NOT NULL DEFAULT 'empresa_monthly',
      status TEXT NOT NULL DEFAULT 'active',
      purchase_token TEXT,
      product_id TEXT,
      auto_renewing INTEGER NOT NULL DEFAULT 1,
      current_period_start INTEGER NOT NULL,
      current_period_end INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS receipts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      subscription_id TEXT,
      purchase_token TEXT NOT NULL,
      product_id TEXT NOT NULL,
      verified INTEGER NOT NULL DEFAULT 0,
      verification_response TEXT,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (subscription_id) REFERENCES subscriptions(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS industries (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      is_paid INTEGER NOT NULL DEFAULT 0
    );
  `);

  const count = await get('SELECT COUNT(*) as count FROM industries');
  if (count.count === 0) {
    await run('INSERT INTO industries (id, name, is_paid) VALUES (?, ?, ?)', 'pharmacy', 'Farmacia', 1);
    await run('INSERT INTO industries (id, name, is_paid) VALUES (?, ?, ?)', 'markets', 'Mercados', 1);
    await run('INSERT INTO industries (id, name, is_paid) VALUES (?, ?, ?)', 'general', 'General', 1);
  }
}

export { run, get, all, exec, initSchema };
