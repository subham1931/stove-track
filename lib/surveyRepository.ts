import { getDatabase, rowToSurvey } from './db';
import type { LocalSurveyRow } from './types';

const nowIso = () => new Date().toISOString();

/** Match wizard schema: no DB row until the user has entered at least this many name characters. */
const MIN_HOUSEHOLD_NAME_TO_PERSIST = 2;

export async function upsertSurveyDraft(row: Partial<LocalSurveyRow> & { id: string }): Promise<void> {
  const db = await getDatabase();
  const t = nowIso();
  const existing = await db.getFirstAsync<Record<string, unknown>>(
    'SELECT id FROM surveys_local WHERE id = ?',
    row.id
  );
  if (!existing) {
    const nameLen = row.household_name?.trim().length ?? 0;
    if (nameLen < MIN_HOUSEHOLD_NAME_TO_PERSIST) {
      return;
    }
    await db.runAsync(
      `INSERT INTO surveys_local (
        id, user_id, household_name, aadhaar_encrypted, latitude, longitude,
        stove_type, stove_notes, photo_local_uri, photo_remote_path, cookstove_photos,
        is_draft, synced, sync_error, sync_attempts, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, 0, ?, ?)`,
      row.id,
      row.user_id ?? null,
      row.household_name ?? null,
      row.aadhaar_encrypted ?? null,
      row.latitude ?? null,
      row.longitude ?? null,
      row.stove_type ?? null,
      row.stove_notes ?? null,
      row.photo_local_uri ?? null,
      row.photo_remote_path ?? null,
      row.cookstove_photos ?? null,
      row.is_draft ?? 1,
      t,
      t
    );
    return;
  }
  await db.runAsync(
    `UPDATE surveys_local SET
      user_id = COALESCE(?, user_id),
      household_name = COALESCE(?, household_name),
      aadhaar_encrypted = COALESCE(?, aadhaar_encrypted),
      latitude = COALESCE(?, latitude),
      longitude = COALESCE(?, longitude),
      stove_type = COALESCE(?, stove_type),
      stove_notes = COALESCE(?, stove_notes),
      photo_local_uri = COALESCE(?, photo_local_uri),
      photo_remote_path = COALESCE(?, photo_remote_path),
      cookstove_photos = COALESCE(?, cookstove_photos),
      is_draft = COALESCE(?, is_draft),
      updated_at = ?
    WHERE id = ?`,
    row.user_id ?? null,
    row.household_name ?? null,
    row.aadhaar_encrypted ?? null,
    row.latitude ?? null,
    row.longitude ?? null,
    row.stove_type ?? null,
    row.stove_notes ?? null,
    row.photo_local_uri ?? null,
    row.photo_remote_path ?? null,
    row.cookstove_photos ?? null,
    row.is_draft ?? null,
    t,
    row.id
  );
}

/**
 * Marks survey complete on device only (`synced` stays 0 until an explicit upload).
 * Always persists `householdName` so the list title is never left empty after a finished survey.
 */
export async function markSurveyComplete(id: string, householdName: string): Promise<void> {
  const db = await getDatabase();
  const t = nowIso();
  const name = householdName.trim();
  await db.runAsync(
    'UPDATE surveys_local SET is_draft = 0, synced = 0, household_name = ?, updated_at = ? WHERE id = ?',
    name,
    t,
    id
  );
}

export async function listSurveysForUser(userId: string): Promise<LocalSurveyRow[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<Record<string, unknown>>(
    'SELECT * FROM surveys_local WHERE user_id = ? ORDER BY updated_at DESC',
    userId
  );
  return rows.map(rowToSurvey);
}

/**
 * Lowercased trimmed household names from completed (non-draft) surveys for this user.
 * Used to flag reference beneficiaries that already have a finished survey (name match).
 */
export async function completedSurveyHouseholdKeysForUser(userId: string): Promise<Set<string>> {
  if (!userId) return new Set();
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ key: string }>(
    `SELECT DISTINCT LOWER(TRIM(household_name)) AS key
     FROM surveys_local
     WHERE user_id = ?
       AND is_draft = 0
       AND household_name IS NOT NULL
       AND LENGTH(TRIM(household_name)) > 0`,
    userId
  );
  return new Set(rows.map((r) => r.key).filter((k) => k.length > 0));
}

export async function getSurveyById(id: string): Promise<LocalSurveyRow | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<Record<string, unknown>>(
    'SELECT * FROM surveys_local WHERE id = ?',
    id
  );
  return row ? rowToSurvey(row) : null;
}

export async function listPendingSync(): Promise<LocalSurveyRow[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<Record<string, unknown>>(
    `SELECT * FROM surveys_local
     WHERE is_draft = 0 AND synced = 0
     ORDER BY updated_at ASC`
  );
  return rows.map(rowToSurvey);
}

export async function listFailedSync(): Promise<LocalSurveyRow[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<Record<string, unknown>>(
    `SELECT * FROM surveys_local
     WHERE is_draft = 0 AND synced = 0 AND sync_error IS NOT NULL
     ORDER BY updated_at DESC`
  );
  return rows.map(rowToSurvey);
}

export async function markSurveySynced(
  id: string, 
  remotePhotoPath: string | null,
  remoteCookstovePhotos: string[] | null = null
): Promise<void> {
  const db = await getDatabase();
  const t = nowIso();
  const cookstoveJson = remoteCookstovePhotos && remoteCookstovePhotos.length > 0 
    ? JSON.stringify(remoteCookstovePhotos) 
    : null;
  await db.runAsync(
    `UPDATE surveys_local SET 
      synced = 1, 
      sync_error = NULL, 
      photo_remote_path = COALESCE(?, photo_remote_path),
      updated_at = ? 
    WHERE id = ?`,
    remotePhotoPath,
    t,
    id
  );
}

export async function recordSyncFailure(id: string, message: string): Promise<void> {
  const db = await getDatabase();
  const t = nowIso();
  await db.runAsync(
    `UPDATE surveys_local SET sync_error = ?, sync_attempts = sync_attempts + 1, updated_at = ? WHERE id = ?`,
    message,
    t,
    id
  );
}

export async function countPendingSync(): Promise<number> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ c: number }>(
    'SELECT COUNT(*) as c FROM surveys_local WHERE is_draft = 0 AND synced = 0'
  );
  return row?.c ?? 0;
}

export async function countFailedSync(): Promise<number> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ c: number }>(
    'SELECT COUNT(*) as c FROM surveys_local WHERE is_draft = 0 AND synced = 0 AND sync_error IS NOT NULL'
  );
  return row?.c ?? 0;
}

export async function deleteDraft(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM surveys_local WHERE id = ? AND is_draft = 1', id);
}

export async function deleteFailedSurvey(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM surveys_local WHERE id = ? AND synced = 0 AND sync_error IS NOT NULL', id);
}
