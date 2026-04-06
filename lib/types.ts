export type LocalSurveyRow = {
  id: string;
  user_id: string | null;
  household_name: string | null;
  aadhaar_encrypted: string | null;
  latitude: number | null;
  longitude: number | null;
  stove_type: string | null;
  stove_notes: string | null;
  photo_local_uri: string | null;
  photo_remote_path: string | null;
  cookstove_photos: string | null;
  is_draft: number;
  synced: number;
  sync_error: string | null;
  sync_attempts: number;
  created_at: string;
  updated_at: string;
};

export const STOVE_TYPES = [
  'Improved chulha',
  'Traditional mud/stone',
  'LPG',
  'Electric',
  'Other',
] as const;
