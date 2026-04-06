import { create } from 'zustand';
import { syncPendingSurveys } from '@/lib/syncSurveys';
import { countFailedSync, countPendingSync } from '@/lib/surveyRepository';

/**
 * Upload is **manual only**: `runSync` is invoked from the Sync tab button.
 * Nothing else should call `runSync` (no background, focus, or interval sync).
 */
type SyncState = {
  isSyncing: boolean;
  lastSyncAt: string | null;
  lastError: string | null;
  pendingCount: number;
  failedCount: number;
  refreshCounts: () => Promise<void>;
  runSync: (userId: string, userEmail: string) => Promise<void>;
};

export const useSyncStore = create<SyncState>((set, get) => ({
  isSyncing: false,
  lastSyncAt: null,
  lastError: null,
  pendingCount: 0,
  failedCount: 0,

  refreshCounts: async () => {
    const [pendingCount, failedCount] = await Promise.all([countPendingSync(), countFailedSync()]);
    set({ pendingCount, failedCount });
  },

  runSync: async (userId: string, userEmail: string) => {
    if (get().isSyncing) return;
    set({ isSyncing: true, lastError: null });
    try {
      const result = await syncPendingSurveys(userId, userEmail);
      const err =
        result.errors.length > 0 ? result.errors[result.errors.length - 1]! : null;
      set({
        lastSyncAt: new Date().toISOString(),
        lastError: result.cloudDisabled
          ? 'Cloud sync is not configured — surveys stay on this device only.'
          : result.failed > 0
            ? err
            : null,
      });
      await get().refreshCounts();
    } catch (e) {
      set({
        lastError: e instanceof Error ? e.message : 'Sync failed',
      });
    } finally {
      set({ isSyncing: false });
      await get().refreshCounts();
    }
  },
}));
