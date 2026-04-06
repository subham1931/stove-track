import type { AuthSession, LocalUser } from '@/lib/localAuth';

const DEFAULT_SURVEY_API_BASE = 'https://koshal.info/survey';

export function getSurveyApiBaseUrl(): string {
  const raw = process.env.EXPO_PUBLIC_SURVEY_API_URL?.trim();
  const base = raw && raw.length > 0 ? raw : DEFAULT_SURVEY_API_BASE;
  return base.replace(/\/$/, '');
}

function displayNameFromEmail(email: string): string {
  const local = email.split('@')[0]?.trim();
  return local && local.length > 0 ? local : email;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function isValidEmail(email: string): boolean {
  const t = email.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t);
}

const MIN_PASSWORD_LENGTH = 6;

type LoginResponse = {
  success?: boolean;
  message?: string;
  data?: {
    user_id?: number;
    email?: string;
  };
};

export type SurveyApiSignInResult =
  | { ok: true; session: AuthSession }
  | { ok: false; message: string };

/**
 * POST /api/login.php — JSON body `{ email, pwd }`.
 * Success: `{ success, message, data: { user_id, email } }` (no token; identity is used for uploads).
 */
export async function signInWithSurveyApi(
  emailRaw: string,
  password: string
): Promise<SurveyApiSignInResult> {
  const email = normalizeEmail(emailRaw);
  if (!isValidEmail(emailRaw)) {
    return { ok: false, message: 'Enter a valid email address.' };
  }
  if (!password || password.length < MIN_PASSWORD_LENGTH) {
    return {
      ok: false,
      message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
    };
  }

  const base = getSurveyApiBaseUrl();
  const url = `${base}/api/login.php`;

  let json: LoginResponse;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ email, pwd: password }),
    });
    const text = await res.text();
    try {
      json = JSON.parse(text) as LoginResponse;
    } catch {
      return {
        ok: false,
        message: res.ok ? 'Unexpected response from server.' : `Server error (${res.status}).`,
      };
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Network request failed.';
    return { ok: false, message: msg };
  }

  if (!json.success) {
    const msg =
      typeof json.message === 'string' && json.message.trim().length > 0
        ? json.message.trim()
        : 'Sign-in failed.';
    return { ok: false, message: msg };
  }

  const uid = json.data?.user_id;
  const serverEmail = json.data?.email;
  if (typeof uid !== 'number' || !Number.isFinite(uid) || typeof serverEmail !== 'string' || !serverEmail) {
    return { ok: false, message: 'Invalid account response from server.' };
  }

  const user: LocalUser = {
    id: String(uid),
    email: serverEmail.trim().toLowerCase(),
    phone: null,
    displayName: displayNameFromEmail(serverEmail),
  };

  const session: AuthSession = {
    user,
    authSource: 'api',
  };

  return { ok: true, session };
}

/** POST /api/check_surveys.php — JSON body (one of the shapes below). */
export type CheckSurveysRequest =
  | { aadhar_numbers: string[] }
  | { cookstove_numbers: string[] }
  | { entries: Array<{ aadhar_number: string; cookstove_number: string }> };

export type CheckSurveyResultRow = {
  aadhar_number?: string;
  cookstove_number?: string;
  survey_completed?: boolean;
};

type CheckSurveysResponse = {
  success?: boolean;
  message?: string;
  data?: {
    results?: CheckSurveyResultRow[];
    total_checked?: number;
    completed_count?: number;
  };
};

export type CheckSurveyCompletionResult =
  | { ok: true; results: CheckSurveyResultRow[]; total_checked?: number; completed_count?: number }
  | { ok: false; message: string };

export async function checkSurveyCompletion(body: CheckSurveysRequest): Promise<CheckSurveyCompletionResult> {
  const base = getSurveyApiBaseUrl();
  const url = `${base}/api/check_surveys.php`;

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    let json: CheckSurveysResponse;
    try {
      json = JSON.parse(text) as CheckSurveysResponse;
    } catch {
      return {
        ok: false,
        message: res.ok ? 'Unexpected response from server.' : `Server error (${res.status}).`,
      };
    }
    if (!json.success) {
      const msg =
        typeof json.message === 'string' && json.message.trim().length > 0
          ? json.message.trim()
          : 'Could not check survey status.';
      return { ok: false, message: msg };
    }
    const results = Array.isArray(json.data?.results) ? json.data!.results! : [];
    return {
      ok: true,
      results,
      total_checked: json.data?.total_checked,
      completed_count: json.data?.completed_count,
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Network request failed.';
    return { ok: false, message: msg };
  }
}

function normalizeAadhar12(s: string): string {
  return s.replace(/\D/g, '').slice(0, 12);
}

export function resultShowsCompletedForAadhar(results: CheckSurveyResultRow[], aadhar12: string): boolean {
  const want = normalizeAadhar12(aadhar12);
  return results.some(
    (r) => normalizeAadhar12(String(r.aadhar_number ?? '')) === want && r.survey_completed === true
  );
}

export function resultShowsCompletedForPair(
  results: CheckSurveyResultRow[],
  aadhar12: string,
  cookstoveNumber: string
): boolean {
  const wantA = normalizeAadhar12(aadhar12);
  const wantC = cookstoveNumber.trim().toLowerCase();
  return results.some(
    (r) =>
      normalizeAadhar12(String(r.aadhar_number ?? '')) === wantA &&
      String(r.cookstove_number ?? '').trim().toLowerCase() === wantC &&
      r.survey_completed === true
  );
}
