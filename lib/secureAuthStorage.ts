import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export type AuthStorageAdapter = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
};

/** Secure key/value storage (SecureStore on native, localStorage on web). */
export function createSecureAuthStorage(): AuthStorageAdapter {
  if (Platform.OS === 'web') {
    return {
      getItem: (key) =>
        Promise.resolve(typeof window !== 'undefined' ? window.localStorage.getItem(key) : null),
      setItem: (key, value) => {
        if (typeof window !== 'undefined') window.localStorage.setItem(key, value);
        return Promise.resolve();
      },
      removeItem: (key) => {
        if (typeof window !== 'undefined') window.localStorage.removeItem(key);
        return Promise.resolve();
      },
    };
  }

  return {
    getItem: (key) => SecureStore.getItemAsync(key),
    setItem: async (key, value) => {
      await SecureStore.setItemAsync(key, value, {
        keychainAccessible: SecureStore.WHEN_UNLOCKED,
      });
    },
    removeItem: (key) => SecureStore.deleteItemAsync(key),
  };
}
