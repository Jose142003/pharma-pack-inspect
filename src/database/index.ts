import * as SQLite from 'expo-sqlite';
import { File } from 'expo-file-system';
import type { InspectionResult } from '../utils/imageAnalysis';

let db: SQLite.SQLiteDatabase | null = null;
let initPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!db) {
    if (!initPromise) {
      initPromise = (async () => {
        try {
          const database = await SQLite.openDatabaseAsync('pharma_inspect.db');
          await runMigrations(database);
          db = database;
          return database;
        } catch (e) {
          db = null;
          initPromise = null;
          throw e;
        }
      })();
    }
    return initPromise;
  }
  return db;
}

async function runMigrations(database: SQLite.SQLiteDatabase): Promise<void> {
  await database.execAsync('PRAGMA journal_mode = WAL');
  await database.execAsync('PRAGMA foreign_keys = ON');

  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY NOT NULL,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      password TEXT NOT NULL,
      profile_photo TEXT,
      created_at INTEGER NOT NULL,
      tutorial_completed INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS inspections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      image_uri TEXT,
      image_local_path TEXT,
      image_uris TEXT,
      width REAL,
      height REAL,
      estimated_width_cm REAL,
      estimated_height_cm REAL,
      dimensions_status TEXT,
      has_defects INTEGER,
      defect_count INTEGER,
      defect_types TEXT,
      defects_status TEXT,
      dominant_color TEXT,
      color_consistency REAL,
      color_status TEXT,
      seal_intact INTEGER,
      seal_confidence REAL,
      seal_status TEXT,
      barcode_detected INTEGER,
      barcode_data TEXT,
      barcode_type TEXT,
      barcode_status TEXT,
      batch_number TEXT,
      product_name TEXT,
      notes TEXT,
      overall_status TEXT,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS settings (
      user_id TEXT NOT NULL,
      key TEXT NOT NULL,
      value TEXT NOT NULL,
      PRIMARY KEY (user_id, key),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS preferences (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );
  `);

  const migrations = [
    `ALTER TABLE inspections ADD COLUMN dosage_strength TEXT`,
    `ALTER TABLE inspections ADD COLUMN dosage_form TEXT`,
    `ALTER TABLE inspections ADD COLUMN active_ingredient TEXT`,
    `ALTER TABLE inspections ADD COLUMN manufacturer TEXT`,
    `ALTER TABLE inspections ADD COLUMN expiration_date TEXT`,
    `ALTER TABLE inspections ADD COLUMN gtin TEXT`,
    `ALTER TABLE inspections ADD COLUMN registration_number TEXT`,
    `ALTER TABLE inspections ADD COLUMN storage_conditions TEXT`,
    `ALTER TABLE inspections ADD COLUMN dominant_color_hex TEXT`,
    `ALTER TABLE inspections ADD COLUMN detected_colors TEXT`,
    `ALTER TABLE inspections ADD COLUMN is_multicolor INTEGER DEFAULT 0`,
    `ALTER TABLE inspections ADD COLUMN net_weight TEXT`,
    `ALTER TABLE inspections ADD COLUMN volume TEXT`,
  ];
  for (const sql of migrations) {
    try {
      await database.execAsync(sql);
    } catch {
      // column already exists - ignore
    }
  }

  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      user_name TEXT NOT NULL,
      content TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'message',
      report_json TEXT,
      created_at INTEGER NOT NULL
    );
  `);

  try {
    await database.execAsync('CREATE INDEX IF NOT EXISTS idx_inspections_user_id ON inspections(user_id)');
    await database.execAsync('CREATE INDEX IF NOT EXISTS idx_inspections_created_at ON inspections(created_at)');
  } catch {
    // index exists
  }

  try {
    await database.execAsync(`ALTER TABLE users ADD COLUMN account_type TEXT NOT NULL DEFAULT 'personal'`);
  } catch {
    // column already exists
  }

  try {
    await database.execAsync('ALTER TABLE inspections ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0');
  } catch { }

  try {
    await database.execAsync('ALTER TABLE users ADD COLUMN parent_user_id TEXT');
  } catch { }

  try {
    await database.execAsync('ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT \"admin\"');
  } catch { }

  try {
    await database.execAsync('CREATE INDEX IF NOT EXISTS idx_users_parent ON users(parent_user_id)');
  } catch { }

  try {
    await database.execAsync(`
      CREATE TABLE IF NOT EXISTS subscriptions (
        user_id TEXT PRIMARY KEY NOT NULL,
        plan_id TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        start_date INTEGER NOT NULL,
        end_date INTEGER NOT NULL,
        auto_renew INTEGER NOT NULL DEFAULT 1,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);
  } catch {
    // table exists
  }

  try {
    await database.execAsync(`
      CREATE TABLE IF NOT EXISTS products (
        barcode TEXT PRIMARY KEY NOT NULL,
        product_name TEXT NOT NULL,
        manufacturer TEXT,
        active_ingredient TEXT,
        dosage_strength TEXT,
        dosage_form TEXT,
        gtin TEXT,
        registration_number TEXT,
        storage_conditions TEXT,
        net_weight TEXT,
        volume TEXT,
        industry TEXT NOT NULL DEFAULT 'pharmacy',
        created_at INTEGER NOT NULL
      )
    `);
  } catch {
    // table exists
  }
}

export interface StoredUser {
  id: string;
  username: string;
  email: string;
  password: string;
  profile_photo: string | null;
  created_at: number;
  tutorial_completed: number;
  account_type: string;
  parent_user_id: string | null;
  role: string;
}

export async function createUser(
  id: string,
  username: string,
  email: string,
  password: string,
  accountType: string = 'personal'
): Promise<void> {
  const database = await getDatabase();
  await database.runAsync(
    `INSERT INTO users (id, username, email, password, created_at, tutorial_completed, account_type)
     VALUES (?, ?, ?, ?, ?, 0, ?)`,
    id,
    username,
    email,
    password,
    Date.now(),
    accountType
  );
}

export async function findUserByEmail(
  email: string
): Promise<StoredUser | null> {
  const database = await getDatabase();
  const row = await database.getFirstAsync<StoredUser>(
    'SELECT * FROM users WHERE email = ?',
    email.toLowerCase()
  );
  return row ?? null;
}

export async function findUserByUsername(
  username: string
): Promise<StoredUser | null> {
  const database = await getDatabase();
  const row = await database.getFirstAsync<StoredUser>(
    'SELECT * FROM users WHERE LOWER(username) = ?',
    username.toLowerCase()
  );
  return row ?? null;
}

export async function findUserById(id: string): Promise<StoredUser | null> {
  const database = await getDatabase();
  const row = await database.getFirstAsync<StoredUser>(
    'SELECT * FROM users WHERE id = ?',
    id
  );
  return row ?? null;
}

export async function updateUser(
  id: string,
  updates: Partial<{
    username: string;
    email: string;
    password: string;
    profile_photo: string | null;
    tutorial_completed: number;
    account_type: string;
    parent_user_id: string | null;
    role: string;
  }>
): Promise<void> {
  const database = await getDatabase();
  const entries = Object.entries(updates).filter(
    ([_, v]) => v !== undefined
  ) as [string, string | number | null][];
  if (entries.length === 0) return;

  const setClauses = entries.map(([k]) => `${k} = ?`);
  const values = entries.map(([_, v]) => v);
  values.push(id);

  await database.runAsync(
    `UPDATE users SET ${setClauses.join(', ')} WHERE id = ?`,
    ...values
  );
}

export async function deleteUser(id: string): Promise<void> {
  const database = await getDatabase();
  await deleteImageFiles(database, id);
  await database.runAsync('DELETE FROM inspections WHERE user_id = ?', id);
  await database.runAsync('DELETE FROM settings WHERE user_id = ?', id);
  await database.runAsync('DELETE FROM users WHERE id = ?', id);
}

export async function saveInspection(
  userId: string,
  imageUri: string,
  width: number,
  height: number,
  result: InspectionResult,
  options?: {
    imageLocalPath?: string;
    imageUris?: string[];
    batchNumber?: string;
    productName?: string;
    notes?: string;
    dosageStrength?: string;
    dosageForm?: string;
    activeIngredient?: string;
    manufacturer?: string;
    expirationDate?: string;
    gtin?: string;
    registrationNumber?: string;
    storageConditions?: string;
    netWeight?: string;
    volume?: string;
  }
): Promise<number> {
  const database = await getDatabase();
  const res = await database.runAsync(
    `INSERT INTO inspections (
      user_id, image_uri, image_local_path, image_uris, width, height,
      estimated_width_cm, estimated_height_cm, dimensions_status,
      has_defects, defect_count, defect_types, defects_status,
      dominant_color, dominant_color_hex, detected_colors, is_multicolor, color_consistency, color_status,
      seal_intact, seal_confidence, seal_status,
      barcode_detected, barcode_data, barcode_type, barcode_status,
      batch_number, product_name, notes,
      dosage_strength, dosage_form, active_ingredient,
      manufacturer, expiration_date, gtin, registration_number, storage_conditions,
      net_weight, volume,
      overall_status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    userId,
    imageUri,
    options?.imageLocalPath ?? null,
    options?.imageUris ? JSON.stringify(options.imageUris) : null,
    width,
    height,
    result.dimensions.estimatedWidth,
    result.dimensions.estimatedHeight,
    result.dimensions.status,
    result.defects.hasDefects ? 1 : 0,
    result.defects.defectCount,
    result.defects.defectTypes.length > 0 ? JSON.stringify(result.defects.defectTypes) : null,
    result.defects.status,
    result.color.dominantColor,
    result.color.dominantColorHex,
    result.color.detectedColors.length > 0 ? JSON.stringify(result.color.detectedColors) : null,
    result.color.isMulticolor ? 1 : 0,
    result.color.colorConsistency,
    result.color.status,
    result.seal.sealIntact ? 1 : 0,
    result.seal.confidence,
    result.seal.status,
    result.barcode.detected ? 1 : 0,
    result.barcode.data,
    result.barcode.type,
    result.barcode.status,
    options?.batchNumber ?? null,
    options?.productName ?? null,
    options?.notes ?? null,
    options?.dosageStrength ?? null,
    options?.dosageForm ?? null,
    options?.activeIngredient ?? null,
    options?.manufacturer ?? null,
    options?.expirationDate ?? null,
    options?.gtin ?? null,
    options?.registrationNumber ?? null,
    options?.storageConditions ?? null,
    options?.netWeight ?? null,
    options?.volume ?? null,
    result.overallStatus,
    Date.now()
  );
  return res.lastInsertRowId;
}

export interface HistoryItem {
  id: number;
  estimated_width_cm: number;
  estimated_height_cm: number;
  overall_status: string;
  created_at: number;
  product_name: string | null;
  batch_number: string | null;
}

export interface ExpiringItem {
  id: number;
  product_name: string | null;
  batch_number: string | null;
  expiration_date: string;
  overall_status: string;
  created_at: number;
}

export async function getExpiringInspections(
  userId: string,
  daysThreshold = 30
): Promise<ExpiringItem[]> {
  const database = await getDatabase();
  return database.getAllAsync(
    `SELECT id, product_name, batch_number, expiration_date, overall_status, created_at
     FROM inspections
     WHERE user_id = ? AND expiration_date IS NOT NULL AND expiration_date != ''
       AND (deleted IS NULL OR deleted = 0)
     ORDER BY expiration_date ASC`,
    userId
  );
}

export async function getInspectionHistory(
  userId: string,
  limit = 20,
  includeDeleted = false
): Promise<HistoryItem[]> {
  const database = await getDatabase();
  const whereDeleted = includeDeleted ? '' : 'AND (deleted IS NULL OR deleted = 0)';
  return database.getAllAsync(
    `SELECT id, estimated_width_cm, estimated_height_cm, overall_status, created_at, product_name, batch_number
     FROM inspections WHERE user_id = ? ${whereDeleted}
     ORDER BY created_at DESC LIMIT ?`,
    userId,
    limit
  );
}

export async function saveSetting(
  userId: string,
  key: string,
  value: string
): Promise<void> {
  const database = await getDatabase();
  await database.runAsync(
    `INSERT OR REPLACE INTO settings (user_id, key, value) VALUES (?, ?, ?)`,
    userId,
    key,
    value
  );
}

export async function getSetting(
  userId: string,
  key: string
): Promise<string | null> {
  const database = await getDatabase();
  const row = await database.getFirstAsync<{ value: string }>(
    'SELECT value FROM settings WHERE user_id = ? AND key = ?',
    userId,
    key
  );
  return row?.value ?? null;
}

export async function savePreference(key: string, value: string): Promise<void> {
  const database = await getDatabase();
  await database.runAsync(
    'INSERT OR REPLACE INTO preferences (key, value) VALUES (?, ?)',
    key,
    value
  );
}

export async function getPreference(key: string): Promise<string | null> {
  const database = await getDatabase();
  const row = await database.getFirstAsync<{ value: string }>(
    'SELECT value FROM preferences WHERE key = ?',
    key
  );
  return row?.value ?? null;
}

export async function deletePreference(key: string): Promise<void> {
  const database = await getDatabase();
  await database.runAsync('DELETE FROM preferences WHERE key = ?', key);
}

async function deleteImageFiles(database: SQLite.SQLiteDatabase, userId: string): Promise<void> {
  try {
    const rows = await database.getAllAsync<{ image_local_path: string | null; image_uris: string | null }>(
      'SELECT image_local_path, image_uris FROM inspections WHERE user_id = ?',
      userId
    );
    for (const row of rows) {
      const uris: string[] = [];
      if (row.image_local_path) uris.push(row.image_local_path);
      if (row.image_uris) {
        try { const parsed = JSON.parse(row.image_uris); if (Array.isArray(parsed)) uris.push(...parsed); } catch {}
      }
      for (const uri of uris) {
        try { const file = new File(uri); if (file.exists) file.delete(); } catch {}
      }
    }
  } catch {}
}

export async function deleteAllInspections(userId: string): Promise<void> {
  const database = await getDatabase();
  await deleteImageFiles(database, userId);
  await database.runAsync('UPDATE inspections SET deleted = 1 WHERE user_id = ?', userId);
}

export async function deleteSingleInspection(id: number): Promise<void> {
  const database = await getDatabase();
  try {
    const row = await database.getFirstAsync<{ image_local_path: string | null; image_uris: string | null }>(
      'SELECT image_local_path, image_uris FROM inspections WHERE id = ?', id
    );
    if (row) {
      const uris: string[] = [];
      if (row.image_local_path) uris.push(row.image_local_path);
      if (row.image_uris) {
        try { const parsed = JSON.parse(row.image_uris); if (Array.isArray(parsed)) uris.push(...parsed); } catch {}
      }
      for (const uri of uris) {
        try { const file = new File(uri); if (file.exists) file.delete(); } catch {}
      }
    }
  } catch {}
  await database.runAsync('UPDATE inspections SET deleted = 1 WHERE id = ?', id);
}

export interface SubscriptionRow {
  user_id: string;
  plan_id: string;
  status: string;
  start_date: number;
  end_date: number;
  auto_renew: number;
}

export async function saveSubscription(
  userId: string,
  planId: string,
  status: string = 'active',
  endDate?: number
): Promise<void> {
  const database = await getDatabase();
  const now = Date.now();
  const end = endDate ?? now + 30 * 24 * 60 * 60 * 1000;
  await database.runAsync(
    `INSERT OR REPLACE INTO subscriptions (user_id, plan_id, status, start_date, end_date, auto_renew)
     VALUES (?, ?, ?, ?, ?, 1)`,
    userId, planId, status, now, end
  );
}

export async function getSubscription(userId: string): Promise<SubscriptionRow | null> {
  const database = await getDatabase();
  const row = await database.getFirstAsync<SubscriptionRow>(
    'SELECT * FROM subscriptions WHERE user_id = ?',
    userId
  );
  return row ?? null;
}

export async function isSubscriptionActive(userId: string): Promise<boolean> {
  const db = await getDatabase();
  const sub = await getSubscription(userId);
  if (!sub) return false;
  if (sub.status !== 'active') return false;
  if (Date.now() > sub.end_date) {
    await db.runAsync(
      "UPDATE subscriptions SET status = 'expired' WHERE user_id = ?",
      userId
    );
    return false;
  }
  return true;
}

export async function cancelSubscription(userId: string): Promise<void> {
  const database = await getDatabase();
  await database.runAsync(
    "UPDATE subscriptions SET auto_renew = 0 WHERE user_id = ?",
    userId
  );
}

export async function getDaysUntilExpiry(userId: string): Promise<number | null> {
  const sub = await getSubscription(userId);
  if (!sub) return null;
  const remaining = sub.end_date - Date.now();
  if (remaining <= 0) return 0;
  return Math.ceil(remaining / (24 * 60 * 60 * 1000));
}

export interface ChatMessageRow {
  id: number;
  user_id: string;
  user_name: string;
  content: string;
  type: string;
  report_json: string | null;
  created_at: number;
}

export async function getChatMessages(limit = 100): Promise<ChatMessageRow[]> {
  const database = await getDatabase();
  return database.getAllAsync<ChatMessageRow>(
    `SELECT * FROM chat_messages ORDER BY created_at ASC LIMIT ?`,
    limit
  );
}

export async function addChatMessage(
  userId: string,
  userName: string,
  content: string,
  type: 'message' | 'report' = 'message',
  reportJson?: object | null
): Promise<number> {
  const database = await getDatabase();
  const result = await database.runAsync(
    `INSERT INTO chat_messages (user_id, user_name, content, type, report_json, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
    userId,
    userName,
    content,
    type,
    reportJson ? JSON.stringify(reportJson) : null,
    Date.now()
  );
  return result.lastInsertRowId;
}

export async function clearChatMessages(): Promise<void> {
  const database = await getDatabase();
  await database.runAsync('DELETE FROM chat_messages');
}

export interface StoredProduct {
  barcode: string;
  product_name: string;
  manufacturer: string | null;
  active_ingredient: string | null;
  dosage_strength: string | null;
  dosage_form: string | null;
  gtin: string | null;
  registration_number: string | null;
  storage_conditions: string | null;
  net_weight: string | null;
  volume: string | null;
  industry: string;
  created_at: number;
}

export async function lookupProduct(barcode: string): Promise<StoredProduct | null> {
  const database = await getDatabase();
  const row = await database.getFirstAsync<StoredProduct>(
    'SELECT * FROM products WHERE barcode = ?',
    barcode
  );
  return row ?? null;
}

export async function saveProduct(
  barcode: string,
  data: {
    product_name: string;
    manufacturer?: string;
    active_ingredient?: string;
    dosage_strength?: string;
    dosage_form?: string;
    gtin?: string;
    registration_number?: string;
    storage_conditions?: string;
    net_weight?: string;
    volume?: string;
    industry?: string;
  }
): Promise<void> {
  const database = await getDatabase();
  await database.runAsync(
    `INSERT OR REPLACE INTO products (barcode, product_name, manufacturer, active_ingredient, dosage_strength, dosage_form, gtin, registration_number, storage_conditions, net_weight, volume, industry, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    barcode,
    data.product_name,
    data.manufacturer ?? null,
    data.active_ingredient ?? null,
    data.dosage_strength ?? null,
    data.dosage_form ?? null,
    data.gtin ?? null,
    data.registration_number ?? null,
    data.storage_conditions ?? null,
    data.net_weight ?? null,
    data.volume ?? null,
    data.industry ?? 'pharmacy',
    Date.now()
  );
}

export interface TeamMember {
  id: string;
  username: string;
  email: string;
  role: string;
  created_at: number;
  inspection_count: number;
}

export async function getTeamMembers(parentUserId: string): Promise<TeamMember[]> {
  const database = await getDatabase();
  const members = await database.getAllAsync<StoredUser>(
    'SELECT * FROM users WHERE parent_user_id = ?',
    parentUserId
  );
  const result: TeamMember[] = [];
  for (const m of members) {
    const count = await database.getFirstAsync<{ cnt: number }>(
      'SELECT COUNT(*) as cnt FROM inspections WHERE user_id = ?',
      m.id
    );
    result.push({
      id: m.id,
      username: m.username,
      email: m.email,
      role: m.role,
      created_at: m.created_at,
      inspection_count: count?.cnt ?? 0,
    });
  }
  return result;
}

export async function getTeamMemberCount(parentUserId: string): Promise<number> {
  const database = await getDatabase();
  const row = await database.getFirstAsync<{ cnt: number }>(
    'SELECT COUNT(*) as cnt FROM users WHERE parent_user_id = ?',
    parentUserId
  );
  return row?.cnt ?? 0;
}

export async function removeTeamMember(memberId: string): Promise<void> {
  const database = await getDatabase();
  await deleteImageFiles(database, memberId);
  await database.runAsync('DELETE FROM inspections WHERE user_id = ?', memberId);
  await database.runAsync('DELETE FROM settings WHERE user_id = ?', memberId);
  await database.runAsync('DELETE FROM chat_messages WHERE user_id = ?', memberId);
  await database.runAsync('DELETE FROM subscriptions WHERE user_id = ?', memberId);
  await database.runAsync('DELETE FROM users WHERE id = ?', memberId);
}
