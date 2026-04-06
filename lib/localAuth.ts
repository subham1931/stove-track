import CryptoJS from 'crypto-js';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export type LocalUser = {
  id: string;
  email: string | null;
  phone: string | null;
  displayName: string | null;
};

export type AuthSession = {
  user: LocalUser;
  /** How the current session was established (omitted in stored JSON = treated as local). */
  authSource?: 'local' | 'api';
};

const SESSION_STORAGE_KEY = 'stovetrack.localSession.v1';
const CREDENTIALS_STORAGE_KEY = 'stovetrack.localCredentials.v1';
/** Preserves pre–email/password `user.id` until the user completes first local sign-up (same physical device). */
const LEGACY_USER_KEY = 'stovetrack.legacyLocalUser.v1';

const PBKDF2_ITERATIONS = 10_000;
const MIN_PASSWORD_LENGTH = 6;

type StoredCredentialsV1 = {
  v: 1;
  userId: string;
  email: string;
  salt: string;
  passwordHash: string;
};

export type LocalSignInResult =
  | { ok: true; session: AuthSession }
  | { ok: false; message: string };

async function storageGet(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined') return null;
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }
  return SecureStore.getItemAsync(key);
}

async function storageSet(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(key, value);
    } catch (e) {
      console.warn('[StoveTrack] Storage write failed (web)', e);
    }
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function storageDelete(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

function parseStoredSessionJson(raw: string): AuthSession | null {
  try {
    const data = JSON.parse(raw) as { user?: Partial<LocalUser>; authSource?: string };
    const u = data?.user;
    if (!u || typeof u.id !== 'string' || u.id.length === 0) return null;
    const authSource =
      data.authSource === 'api' || data.authSource === 'local' ? data.authSource : undefined;
    return {
      user: {
        id: u.id,
        email: typeof u.email === 'string' || u.email === null ? u.email : null,
        phone: typeof u.phone === 'string' || u.phone === null ? u.phone : null,
        displayName: typeof u.displayName === 'string' || u.displayName === null ? u.displayName : null,
      },
      ...(authSource ? { authSource } : {}),
    };
  } catch {
    return null;
  }
}

function parseStoredCredentialsJson(raw: string): StoredCredentialsV1 | null {
  try {
    const data = JSON.parse(raw) as StoredCredentialsV1;
    if (data?.v !== 1) return null;
    if (typeof data.userId !== 'string' || !data.userId) return null;
    if (typeof data.email !== 'string' || !data.email) return null;
    if (typeof data.salt !== 'string' || !data.salt) return null;
    if (typeof data.passwordHash !== 'string' || !data.passwordHash) return null;
    return data;
  } catch {
    return null;
  }
}

/** Restore the last local session from device storage (if any). */
export async function loadPersistedSession(): Promise<AuthSession | null> {
  const raw = await storageGet(SESSION_STORAGE_KEY);
  if (!raw) return null;
  return parseStoredSessionJson(raw);
}

export async function persistSession(session: AuthSession): Promise<void> {
  await storageSet(SESSION_STORAGE_KEY, JSON.stringify(session));
}

export async function clearPersistedSession(): Promise<void> {
  await storageDelete(SESSION_STORAGE_KEY);
}

export async function rememberLegacyUserIfNeeded(session: AuthSession): Promise<void> {
  if (await loadPersistedCredentials()) {
    await storageDelete(LEGACY_USER_KEY);
    return;
  }
  await storageSet(LEGACY_USER_KEY, JSON.stringify({ userId: session.user.id }));
}

async function readLegacyUserId(): Promise<string | null> {
  const raw = await storageGet(LEGACY_USER_KEY);
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as { userId?: string };
    return typeof data.userId === 'string' && data.userId.length > 0 ? data.userId : null;
  } catch {
    return null;
  }
}

async function clearLegacyUserId(): Promise<void> {
  await storageDelete(LEGACY_USER_KEY);
}

async function loadPersistedCredentials(): Promise<StoredCredentialsV1 | null> {
  const raw = await storageGet(CREDENTIALS_STORAGE_KEY);
  if (!raw) return null;
  return parseStoredCredentialsJson(raw);
}

async function savePersistedCredentials(creds: StoredCredentialsV1): Promise<void> {
  await storageSet(CREDENTIALS_STORAGE_KEY, JSON.stringify(creds));
}

function newUserId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `user-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function isValidEmail(email: string): boolean {
  const t = email.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t);
}

function randomSalt(): string {
  return CryptoJS.lib.WordArray.random(128 / 8).toString();
}

function hashPassword(password: string, salt: string): string {
  return CryptoJS.PBKDF2(password, salt, {
    keySize: 256 / 32,
    iterations: PBKDF2_ITERATIONS,
  }).toString();
}

function displayNameFromEmail(email: string): string {
  const local = email.split('@')[0]?.trim();
  return local && local.length > 0 ? local : email;
}

/**
 * Sign in with email/password. First successful use on this device registers the account locally.
 * There is no server — verification uses a hash stored on the device only.
 */
export async function signInWithLocalEmailPassword(
  emailRaw: string,
  password: string
): Promise<LocalSignInResult> {
  const email = normalizeEmail(emailRaw);
  if (!isValidEmail(emailRaw)) {
    return { ok: false, message: 'Enter a valid email address.' };
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return { ok: false, message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.` };
  }

  const existing = await loadPersistedCredentials();

  if (!existing) {
    const legacyUserId = await readLegacyUserId();
    const userId = legacyUserId ?? newUserId();
    const salt = randomSalt();
    const passwordHash = hashPassword(password, salt);
    await savePersistedCredentials({
      v: 1,
      userId,
      email,
      salt,
      passwordHash,
    });
    if (legacyUserId) await clearLegacyUserId();
    const session: AuthSession = {
      user: {
        id: userId,
        email,
        phone: null,
        displayName: displayNameFromEmail(email),
      },
      authSource: 'local',
    };
    return { ok: true, session };
  }

  if (email !== existing.email) {
    return {
      ok: false,
      message: 'This device is already registered to a different email.',
    };
  }

  if (hashPassword(password, existing.salt) !== existing.passwordHash) {
    return { ok: false, message: 'Incorrect password.' };
  }

  const session: AuthSession = {
    user: {
      id: existing.userId,
      email: existing.email,
      phone: null,
      displayName: displayNameFromEmail(existing.email),
    },
    authSource: 'local',
  };
  return { ok: true, session };
}

