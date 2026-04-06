import type { Href } from 'expo-router';

import type { FullBeneficiaryRow } from '@/lib/sampleDataset';
import { useBeneficiaryDetailStore } from '@/store/beneficiaryDetailStore';

/** Call before `router.push` so the detail screen can read the selected row. */
export function pushBeneficiaryDetail(push: (href: Href) => void, row: FullBeneficiaryRow) {
  useBeneficiaryDetailStore.getState().setRow(row);
  push('/beneficiary/detail');
}
