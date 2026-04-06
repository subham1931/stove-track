import * as FileSystemLegacy from 'expo-file-system/legacy';

import { decryptAadhaarDigits } from './aadhaarCrypto';
import { getOrCreateFieldEncryptionKey } from './fieldEncryptionKey';
import { getSurveyApiBaseUrl } from './surveyApi';
import { listPendingSync, markSurveySynced, recordSyncFailure } from './surveyRepository';
import type { LocalSurveyRow } from './types';

/**
 * Called **only** from the Sync tab (`runSync`) — never automatically.
 * Pending surveys stay in SQLite until the user runs a manual upload.
 */
export type SyncResult = {
  ok: number;
  failed: number;
  errors: string[];
  /** True when no remote API is wired up (nothing was uploaded). */
  cloudDisabled?: boolean;
};

type SubmitSurveyResponse = {
  success?: boolean;
  message?: string;
  data?: {
    entry_id?: number | string;
    aadhar_number?: string;
    cookstove_number?: string;
    photos_uploaded?: number;
    photos?: {
      certificate_photo?: string;
      cookstove_photo_1?: string;
      cookstove_photo_2?: string;
      cookstove_photo_3?: string;
    };
  };
};

async function decryptAadhaar(encryptedAadhaar: string | null): Promise<string | null> {
  if (!encryptedAadhaar) return null;
  try {
    const key = await getOrCreateFieldEncryptionKey();
    return decryptAadhaarDigits(encryptedAadhaar, key);
  } catch {
    return null;
  }
}

async function readFileAsBase64(uri: string): Promise<string | null> {
  try {
    const info = await FileSystemLegacy.getInfoAsync(uri);
    if (!info.exists) return null;
    const base64 = await FileSystemLegacy.readAsStringAsync(uri, {
      encoding: FileSystemLegacy.EncodingType.Base64,
    });
    return `data:image/jpeg;base64,${base64}`;
  } catch {
    return null;
  }
}

async function uploadSingleSurvey(
  survey: LocalSurveyRow,
  userEmail: string
): Promise<{ ok: true; remotePhotoPath: string | null; cookstovePhotos: string[] | null } | { ok: false; error: string }> {
  const base = getSurveyApiBaseUrl();
  const url = `${base}/api/submit_survey.php`;

  const decryptedAadhaar = await decryptAadhaar(survey.aadhaar_encrypted);

  const payload: Record<string, string | null> = {
    aadhar_number: decryptedAadhaar ?? '',
    cookstove_number: survey.stove_type ?? '',
    latitude: survey.latitude != null ? String(survey.latitude) : '',
    longitude: survey.longitude != null ? String(survey.longitude) : '',
    remarks: survey.stove_notes ?? '',
    submitted_by: userEmail,
    certificate_photo: null,
    cookstove_photo_1: null,
    cookstove_photo_2: null,
    cookstove_photo_3: null,
  };

  if (survey.photo_local_uri) {
    payload.certificate_photo = await readFileAsBase64(survey.photo_local_uri);
  }

  if (survey.cookstove_photos) {
    try {
      const uris = JSON.parse(survey.cookstove_photos) as string[];
      for (let i = 0; i < Math.min(uris.length, 3); i++) {
        const base64 = await readFileAsBase64(uris[i]!);
        if (base64) {
          payload[`cookstove_photo_${i + 1}`] = base64;
        }
      }
    } catch {
      // Invalid JSON, skip
    }
  }

  const headers: Record<string, string> = {
    'Accept': 'application/json',
    'Content-Type': 'application/json',
  };

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 60000);

    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    const text = await res.text();

    let json: SubmitSurveyResponse;
    try {
      json = JSON.parse(text) as SubmitSurveyResponse;
    } catch {
      return {
        ok: false,
        error: res.ok ? `Unexpected response: ${text.slice(0, 100)}` : `Server error (${res.status}): ${text.slice(0, 100)}`,
      };
    }

    if (!json.success) {
      const msg =
        typeof json.message === 'string' && json.message.trim().length > 0
          ? json.message.trim()
          : 'Upload failed.';
      return { ok: false, error: msg };
    }

    const photos = json.data?.photos;
    const cookstovePhotos: string[] = [];
    if (photos?.cookstove_photo_1) cookstovePhotos.push(photos.cookstove_photo_1);
    if (photos?.cookstove_photo_2) cookstovePhotos.push(photos.cookstove_photo_2);
    if (photos?.cookstove_photo_3) cookstovePhotos.push(photos.cookstove_photo_3);

    return { 
      ok: true, 
      remotePhotoPath: photos?.certificate_photo ?? null,
      cookstovePhotos: cookstovePhotos.length > 0 ? cookstovePhotos : null,
    };
  } catch (e) {
    if (e instanceof Error) {
      if (e.name === 'AbortError') {
        return { ok: false, error: 'Request timed out after 60s.' };
      }
      return { ok: false, error: `${e.name}: ${e.message}` };
    }
    return { ok: false, error: 'Network request failed.' };
  }
}

export async function syncPendingSurveys(
  userId: string,
  userEmail: string,
  onProgress?: (label: string) => void
): Promise<SyncResult> {
  const pending = await listPendingSync();

  if (pending.length === 0) {
    return { ok: 0, failed: 0, errors: [] };
  }

  let ok = 0;
  let failed = 0;
  const errors: string[] = [];

  for (let i = 0; i < pending.length; i++) {
    const survey = pending[i]!;
    const label = `Uploading ${i + 1} of ${pending.length}…`;
    onProgress?.(label);

    const result = await uploadSingleSurvey(survey, userEmail);

    if (result.ok) {
      await markSurveySynced(survey.id, result.remotePhotoPath, result.cookstovePhotos);
      ok++;
    } else {
      await recordSyncFailure(survey.id, result.error);
      errors.push(`${survey.household_name ?? survey.id}: ${result.error}`);
      failed++;
    }
  }

  return { ok, failed, errors };
}
