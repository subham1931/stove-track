import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

const KEY_NAME = 'stovetrack_field_encryption_key_v1';

/** Random key in SecureStore — local SQLite field encryption (e.g. Aadhaar ciphertext). */
export async function getOrCreateFieldEncryptionKey(): Promise<string> {
  const existing = await SecureStore.getItemAsync(KEY_NAME);
  if (existing) return existing;
  const bytes = await Crypto.getRandomBytesAsync(32);
  const key = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  await SecureStore.setItemAsync(KEY_NAME, key);
  return key;
}
