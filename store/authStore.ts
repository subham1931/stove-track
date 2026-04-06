import { create } from 'zustand';

import type { AuthSession } from '@/lib/localAuth';

type AuthState = {
  session: AuthSession | null;
  ready: boolean;
  setSession: (session: AuthSession | null) => void;
  setReady: (ready: boolean) => void;
};

export const useAuthStore = create<AuthState>((set) => ({
  session: null,
  ready: false,
  setSession: (session) => set({ session }),
  setReady: (ready) => set({ ready }),
}));
