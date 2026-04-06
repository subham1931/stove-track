import { useEffect } from 'react';

import { useAuthStore } from '@/store/authStore';
import { useSyncStore } from '@/store/syncStore';

/**
 * Refreshes local pending/failed **counts** for the Sync tab badge and UI.
 * Does **not** upload anything — cloud sync is manual via Sync → “Sync records” only.
 */
export function usePendingSurveyCounts(): void {
  const session = useAuthStore((s) => s.session);
  const refreshCounts = useSyncStore((s) => s.refreshCounts);

  useEffect(() => {
    void refreshCounts();
  }, [refreshCounts, session?.user?.id]);
}
