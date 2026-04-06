import * as SQLite from 'expo-sqlite';
import type { LocalSurveyRow } from './types';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync('stovetrack.db');
  }
  return dbPromise;
}

const DDL = `
CREATE TABLE IF NOT EXISTS surveys_local (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT,
  household_name TEXT,
  aadhaar_encrypted TEXT,
  latitude REAL,
  longitude REAL,
  stove_type TEXT,
  stove_notes TEXT,
  photo_local_uri TEXT,
  photo_remote_path TEXT,
  cookstove_photos TEXT,
  is_draft INTEGER NOT NULL DEFAULT 0,
  synced INTEGER NOT NULL DEFAULT 0,
  sync_error TEXT,
  sync_attempts INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_surveys_synced ON surveys_local (synced, is_draft);
CREATE INDEX IF NOT EXISTS idx_surveys_user ON surveys_local (user_id);
`;

export async function initLocalDatabase(): Promise<void> {
  const db = await getDatabase();
  await db.execAsync(DDL);
  
  try {
    await db.runAsync('ALTER TABLE surveys_local ADD COLUMN cookstove_photos TEXT');
  } catch {
    // Column already exists
  }
}

export function rowToSurvey(r: Record<string, unknown>): LocalSurveyRow {
  return {
    id: String(r.id),
    user_id: r.user_id != null ? String(r.user_id) : null,
    household_name: r.household_name != null ? String(r.household_name) : null,
    aadhaar_encrypted: r.aadhaar_encrypted != null ? String(r.aadhaar_encrypted) : null,
    latitude: r.latitude != null ? Number(r.latitude) : null,
    longitude: r.longitude != null ? Number(r.longitude) : null,
    stove_type: r.stove_type != null ? String(r.stove_type) : null,
    stove_notes: r.stove_notes != null ? String(r.stove_notes) : null,
    photo_local_uri: r.photo_local_uri != null ? String(r.photo_local_uri) : null,
    photo_remote_path: r.photo_remote_path != null ? String(r.photo_remote_path) : null,
    cookstove_photos: r.cookstove_photos != null ? String(r.cookstove_photos) : null,
    is_draft: Number(r.is_draft) || 0,
    synced: Number(r.synced) || 0,
    sync_error: r.sync_error != null ? String(r.sync_error) : null,
    sync_attempts: Number(r.sync_attempts) || 0,
    created_at: String(r.created_at),
    updated_at: String(r.updated_at),
  };
}
