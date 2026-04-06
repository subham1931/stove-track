import { create } from 'zustand';

import type { FullBeneficiaryRow } from '@/lib/sampleDataset';

type State = {
  row: FullBeneficiaryRow | null;
  setRow: (row: FullBeneficiaryRow) => void;
  clear: () => void;
};

export const useBeneficiaryDetailStore = create<State>((set) => ({
  row: null,
  setRow: (row) => set({ row }),
  clear: () => set({ row: null }),
}));
