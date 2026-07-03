import * as SQLite from 'expo-sqlite';
import * as FileSystem from 'expo-file-system';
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
  ];
  for (const sql of migrations) {
    try {
      await database.execAsync(sql);
    } catch {
      // column already exists - ignore
    }
  }

  try {
    await database.execAsync('CREATE INDEX IF NOT EXISTS idx_inspections_user_id ON inspections(user_id)');
    await database.execAsync('CREATE INDEX IF NOT EXISTS idx_inspections_created_at ON inspections(created_at)');
  } catch {
    // index exists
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
}

export async function createUser(
  id: string,
  username: string,
  email: string,
  password: string
): Promise<void> {
  const database = await getDatabase();
  await database.runAsync(
    `INSERT INTO users (id, username, email, password, created_at, tutorial_completed)
     VALUES (?, ?, ?, ?, ?, 0)`,
    id,
    username,
    email,
    password,
    Date.now()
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
  }
): Promise<number> {
  const database = await getDatabase();
  const res = await database.runAsync(
    `INSERT INTO inspections (
      user_id, image_uri, image_local_path, image_uris, width, height,
      estimated_width_cm, estimated_height_cm, dimensions_status,
      has_defects, defect_count, defect_types, defects_status,
      dominant_color, color_consistency, color_status,
      seal_intact, seal_confidence, seal_status,
      barcode_detected, barcode_data, barcode_type, barcode_status,
      batch_number, product_name, notes,
      dosage_strength, dosage_form, active_ingredient,
      manufacturer, expiration_date, gtin, registration_number, storage_conditions,
      overall_status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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

export async function getInspectionHistory(
  userId: string,
  limit = 20
): Promise<HistoryItem[]> {
  const database = await getDatabase();
  return database.getAllAsync(
    `SELECT id, estimated_width_cm, estimated_height_cm, overall_status, created_at, product_name, batch_number
     FROM inspections WHERE user_id = ?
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
        try { const fileInfo = await FileSystem.getInfoAsync(uri); if (fileInfo.exists) await FileSystem.deleteAsync(uri); } catch {}
      }
    }
  } catch {}
}

export async function deleteAllInspections(userId: string): Promise<void> {
  const database = await getDatabase();
  await deleteImageFiles(database, userId);
  await database.runAsync('DELETE FROM inspections WHERE user_id = ?', userId);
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
        try { const fileInfo = await FileSystem.getInfoAsync(uri); if (fileInfo.exists) await FileSystem.deleteAsync(uri); } catch {}
      }
    }
  } catch {}
  await database.runAsync('DELETE FROM inspections WHERE id = ?', id);
}
