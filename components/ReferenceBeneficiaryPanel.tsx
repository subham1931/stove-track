import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, Text, TextInput, View, TouchableOpacity } from 'react-native';

import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { pushBeneficiaryDetail } from '@/lib/pushBeneficiaryDetail';
import {
  aadharDigits12FromRow,
  beneficiaryIdentityKey,
  cookstoveNumberFromRow,
  type FullBeneficiaryRow,
  rowSubtitle,
  rowTitle,
  type SampleProgramKind,
  SAMPLE_PROGRAM_LABELS,
  sampleRowsForProgram,
} from '@/lib/sampleDataset';
import { checkSurveyCompletion } from '@/lib/surveyApi';
import { completedSurveyHouseholdKeysForUser } from '@/lib/surveyRepository';
import { useAuthStore } from '@/store/authStore';

const PROGRAM_OPTIONS: SampleProgramKind[] = ['all', 'pkpt', 'y1', 'y2'];

type MembershipFilter = {
  requirePkpt: boolean;
  requireY1: boolean;
  requireY2: boolean;
};

const EMPTY_MEMBERSHIP_FILTER: MembershipFilter = {
  requirePkpt: false,
  requireY1: false,
  requireY2: false,
};

function formatFlags(row: FullBeneficiaryRow): string[] {
  const tags: string[] = [];
  if (row.pkpt === true) tags.push('PKPT');
  if (row.y1 === true) tags.push('Y1');
  if (row.y2 === true) tags.push('Y2');
  return tags;
}

function rowSearchHaystack(row: FullBeneficiaryRow): string {
  const parts = [
    row.Name,
    row.Phone,
    row.Village,
    row.Block,
    row.Dist,
    row.Aadhar,
    row['Cookstove Number'],
    row.Gender,
    row.Panchayat,
    row['Post Office'],
  ];
  return parts
    .map((v) => (v != null ? String(v) : ''))
    .join(' ')
    .toLowerCase();
}

function rowMatchesMembership(row: FullBeneficiaryRow, f: MembershipFilter): boolean {
  if (f.requirePkpt && row.pkpt !== true) return false;
  if (f.requireY1 && row.y1 !== true) return false;
  if (f.requireY2 && row.y2 !== true) return false;
  return true;
}

function filterActiveCount(f: MembershipFilter): number {
  return (f.requirePkpt ? 1 : 0) + (f.requireY1 ? 1 : 0) + (f.requireY2 ? 1 : 0);
}

const SERVER_CHECK_CHUNK_ENTRIES = 80;
const SERVER_CHECK_CHUNK_AADHAR = 100;

function chunkArray<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    out.push(arr.slice(i, i + size));
  }
  return out;
}

function normAadhar12(s: string): string {
  return s.replace(/\D/g, '').slice(0, 12);
}

function pairCompleteKey(aadhar12: string, cookstove: string): string {
  return `${aadhar12}|${cookstove.trim().toLowerCase()}`;
}

function buildServerCheckPayloads(rows: FullBeneficiaryRow[]): {
  entries: Array<{ aadhar_number: string; cookstove_number: string }>;
  aadharOnly: string[];
} {
  const entryDedup = new Map<
    string,
    { aadhar_number: string; cookstove_number: string }
  >();
  const aadharOnlyDedup = new Set<string>();

  for (const row of rows) {
    const a = aadharDigits12FromRow(row);
    if (!a) continue;
    // Always check by Aadhaar: the server can mark complete per Aadhaar while the
    // entries (Aadhaar + cookstove) response may still be false (e.g. stove id mismatch).
    aadharOnlyDedup.add(a);
    const c = cookstoveNumberFromRow(row);
    if (c) {
      const pk = pairCompleteKey(a, c);
      if (!entryDedup.has(pk)) {
        entryDedup.set(pk, { aadhar_number: a, cookstove_number: c });
      }
    }
  }

  return {
    entries: [...entryDedup.values()],
    aadharOnly: [...aadharOnlyDedup],
  };
}

async function fetchServerCompletionSets(rows: FullBeneficiaryRow[]): Promise<{
  pairKeys: Set<string>;
  aadharKeys: Set<string>;
}> {
  const pairKeys = new Set<string>();
  const aadharKeys = new Set<string>();
  const { entries, aadharOnly } = buildServerCheckPayloads(rows);

  for (const part of chunkArray(entries, SERVER_CHECK_CHUNK_ENTRIES)) {
    const res = await checkSurveyCompletion({ entries: part });
    if (!res.ok) continue;
    for (const r of res.results) {
      if (!r.survey_completed) continue;
      const a = normAadhar12(String(r.aadhar_number ?? ''));
      const c = String(r.cookstove_number ?? '').trim();
      if (a.length === 12 && c) pairKeys.add(pairCompleteKey(a, c));
    }
  }

  for (const part of chunkArray(aadharOnly, SERVER_CHECK_CHUNK_AADHAR)) {
    const res = await checkSurveyCompletion({ aadhar_numbers: part });
    if (!res.ok) continue;
    for (const r of res.results) {
      if (!r.survey_completed) continue;
      const a = normAadhar12(String(r.aadhar_number ?? ''));
      if (a.length === 12) aadharKeys.add(a);
    }
  }

  return { pairKeys, aadharKeys };
}

function rowServerSurveyComplete(
  row: FullBeneficiaryRow,
  pairKeys: Set<string>,
  aadharKeys: Set<string>
): boolean {
  const a = aadharDigits12FromRow(row);
  if (!a) return false;
  if (aadharKeys.has(a)) return true;
  const c = cookstoveNumberFromRow(row);
  return c ? pairKeys.has(pairCompleteKey(a, c)) : false;
}

type ReferenceListItem =
  | { kind: 'heading'; key: string; title: string; showTopDivider: boolean }
  | { kind: 'row'; row: FullBeneficiaryRow; inSurveyedSection: boolean };

function buildReferenceListItems(
  rows: FullBeneficiaryRow[],
  pairKeys: Set<string>,
  aadharKeys: Set<string>
): { items: ReferenceListItem[]; activeCount: number; surveyedCount: number } {
  const active: FullBeneficiaryRow[] = [];
  const surveyed: FullBeneficiaryRow[] = [];
  for (const row of rows) {
    if (rowServerSurveyComplete(row, pairKeys, aadharKeys)) surveyed.push(row);
    else active.push(row);
  }
  const items: ReferenceListItem[] = active.map((row) => ({
    kind: 'row',
    row,
    inSurveyedSection: false,
  }));
  if (surveyed.length > 0) {
    items.push({
      kind: 'heading',
      key: 'already-surveyed',
      title: 'Already surveyed',
      showTopDivider: active.length > 0,
    });
    items.push(
      ...surveyed.map((row) => ({
        kind: 'row' as const,
        row,
        inSurveyedSection: true,
      }))
    );
  }
  return { items, activeCount: active.length, surveyedCount: surveyed.length };
}

type FilterToggleRowProps = {
  label: string;
  value: boolean;
  onToggle: () => void;
};

function FilterToggleRow({ label, value, onToggle }: FilterToggleRowProps) {
  return (
    <Pressable
      onPress={onToggle}
      className={`mb-3 flex-row items-center justify-between rounded-2xl border px-5 py-4 ${
        value ? 'border-brand bg-teal-50/50' : 'border-slate-100 bg-slate-50'
      }`}>
      <Text className={`text-base font-medium ${value ? 'text-brand' : 'text-slate-700'}`}>{label}</Text>
      <View
        className={`h-6 w-11 rounded-full p-0.5 ${value ? 'bg-brand' : 'bg-slate-200'}`}>
        <View className={`h-5 w-5 rounded-full bg-white shadow-sm ${value ? 'translate-x-5' : ''}`} style={{ transitionDuration: '150ms' }} />
      </View>
    </Pressable>
  );
}

export function ReferenceBeneficiaryPanel() {
  const router = useRouter();
  const userId = useAuthStore((s) => s.session?.user?.id ?? '');
  const { isConnected } = useNetworkStatus();
  const [completedHouseholdKeys, setCompletedHouseholdKeys] = useState<Set<string>>(() => new Set());
  const [serverPairCompleteKeys, setServerPairCompleteKeys] = useState<Set<string>>(() => new Set());
  const [serverAadharCompleteKeys, setServerAadharCompleteKeys] = useState<Set<string>>(() => new Set());
  const [serverCheckLoading, setServerCheckLoading] = useState(false);
  const [programKind, setProgramKind] = useState<SampleProgramKind>('all');
  const [typePickerOpen, setTypePickerOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [selectedDistrict, setSelectedDistrict] = useState<string | null>(null);

  const baseSampleRows = useMemo(() => sampleRowsForProgram(programKind), [programKind]);

  const uniqueDistricts = useMemo(() => {
    const districts = new Set<string>();
    baseSampleRows.forEach((row) => {
      if (row.Dist) districts.add(String(row.Dist).trim());
    });
    return Array.from(districts).sort();
  }, [baseSampleRows]);

  const filteredSampleRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return baseSampleRows.filter((row) => {
      if (selectedDistrict && row.Dist !== selectedDistrict) return false;
      if (!q) return true;
      return rowSearchHaystack(row).includes(q);
    });
  }, [baseSampleRows, searchQuery, selectedDistrict]);

  const { referenceListItems, referenceActiveCount, referenceSurveyedCount } = useMemo(() => {
    const { items, activeCount, surveyedCount } = buildReferenceListItems(
      filteredSampleRows,
      serverPairCompleteKeys,
      serverAadharCompleteKeys
    );
    return {
      referenceListItems: items,
      referenceActiveCount: activeCount,
      referenceSurveyedCount: surveyedCount,
    };
  }, [filteredSampleRows, serverPairCompleteKeys, serverAadharCompleteKeys]);

  const filterCount = selectedDistrict ? 1 : 0;

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        const keys = await completedSurveyHouseholdKeysForUser(userId);
        if (!cancelled) setCompletedHouseholdKeys(keys);

        if (!isConnected) {
          if (!cancelled) {
            setServerPairCompleteKeys(new Set());
            setServerAadharCompleteKeys(new Set());
            setServerCheckLoading(false);
          }
          return;
        }

        if (!cancelled) setServerCheckLoading(true);
        try {
          const { pairKeys, aadharKeys } = await fetchServerCompletionSets(baseSampleRows);
          if (!cancelled) {
            setServerPairCompleteKeys(pairKeys);
            setServerAadharCompleteKeys(aadharKeys);
          }
        } finally {
          if (!cancelled) setServerCheckLoading(false);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [userId, isConnected, baseSampleRows])
  );

  const renderItem = useCallback(
    ({ item }: { item: ReferenceListItem }) => {
      if (item.kind === 'heading') {
        return (
          <View
            className={`mb-3 ${item.showTopDivider ? 'mt-2 border-t border-slate-100 pt-6' : 'mt-1 pt-2'}`}>
            <Text className="text-[10px] font-bold uppercase tracking-[2px] text-slate-400">{item.title}</Text>
          </View>
        );
      }

      const rowItem = item.row;
      const flags = formatFlags(rowItem);
      const title = rowTitle(rowItem);
      const subtitle = rowSubtitle(rowItem);
      const initials = title.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
      const nameNorm = title.trim().toLowerCase();
      const localComplete = nameNorm.length > 0 && completedHouseholdKeys.has(nameNorm);
      const serverComplete = rowServerSurveyComplete(rowItem, serverPairCompleteKeys, serverAadharCompleteKeys);
      const surveyDone = localComplete || serverComplete;
      const showSurveyedPill = serverComplete && !item.inSurveyedSection;

      return (
        <Pressable
          disabled={surveyDone}
          onPress={() => pushBeneficiaryDetail(router.push, rowItem)}
          className={`mb-4 flex-row items-center rounded-3xl border p-4 shadow-sm ${
            surveyDone
              ? 'border-slate-100 bg-slate-50 opacity-60'
              : 'border-slate-100 bg-white shadow-slate-100 active:opacity-90'
          }`}>
          
          <View
            className={`mr-4 h-12 w-12 items-center justify-center rounded-2xl border ${
              surveyDone ? 'border-slate-200 bg-slate-100' : 'border-slate-100 bg-slate-50'
            }`}>
            <Text className={`text-sm font-bold ${surveyDone ? 'text-slate-400' : 'text-slate-400'}`}>
              {initials}
            </Text>
          </View>
          
          <View className="min-w-0 flex-1 pr-1">
            <Text
              className={`text-base font-bold ${surveyDone ? 'text-slate-500' : 'text-slate-900'}`}
              numberOfLines={1}>
              {title}
            </Text>
            {subtitle ? (
              <Text className="mt-0.5 text-xs font-medium text-slate-500" numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
            <View className="mt-2.5 flex-row flex-wrap gap-1.5">
              {showSurveyedPill ? (
                <View className="flex-row items-center rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1">
                  <Ionicons name="cloud-done-outline" size={12} color="#0369a1" style={{ marginRight: 4 }} />
                  <Text className="text-[10px] font-bold uppercase tracking-tight text-sky-900">
                    Surveyed
                  </Text>
                </View>
              ) : null}
              {localComplete ? (
                <View className="flex-row items-center rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1">
                  <Ionicons name="phone-portrait-outline" size={12} color="#047857" style={{ marginRight: 4 }} />
                  <Text className="text-[10px] font-bold uppercase tracking-tight text-emerald-800">
                    On device
                  </Text>
                </View>
              ) : null}
              {flags.map((f) => (
                <View key={f} className="rounded-lg bg-teal-50/80 border border-teal-100 px-2.5 py-1">
                  <Text className="text-[10px] font-bold text-brand uppercase tracking-tight">{f}</Text>
                </View>
              ))}
            </View>
          </View>
          <Ionicons name="chevron-forward" size={14} color={surveyDone ? '#e2e8f0' : '#cbd5e1'} />
        </Pressable>
      );
    },
    [router, completedHouseholdKeys, serverPairCompleteKeys, serverAadharCompleteKeys]
  );

  return (
    <View className="flex-1 bg-white">
      <View className="px-5 pb-4 pt-2">
        <Text className="mb-2 text-[10px] font-bold uppercase tracking-[2px] text-slate-400">Filter by Program</Text>
        
        <View className="flex-row gap-2">
          <Pressable
            onPress={() => setTypePickerOpen(true)}
            className="flex-1 flex-row items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 px-5 py-3.5 active:bg-slate-100">
            <View className="flex-row items-center">
              <View className="mr-3 h-6 w-6 items-center justify-center rounded-lg bg-brand/10">
                 <Ionicons name="apps-outline" size={14} color="#0d9488" />
              </View>
              <Text className="text-sm font-bold text-slate-900">
                {SAMPLE_PROGRAM_LABELS[programKind]}
              </Text>
            </View>
            <Ionicons name="chevron-down" size={16} color="#94a3b8" />
          </Pressable>

          <Pressable
            onPress={() => setFilterModalOpen(true)}
            className="relative h-[52px] w-[52px] items-center justify-center rounded-2xl border border-slate-100 bg-slate-50 active:bg-slate-100">
            <Ionicons name="options-outline" size={20} color="#0d9488" />
            {filterCount > 0 ? (
              <View className="absolute -right-1 -top-1 h-5 w-5 items-center justify-center rounded-full bg-brand">
                <Text className="text-[10px] font-bold text-white">{filterCount}</Text>
              </View>
            ) : null}
          </Pressable>
        </View>

        <View className="mt-4 flex-row items-center rounded-2xl border border-slate-100 bg-slate-50 px-4 py-2">
          <Ionicons name="search-outline" size={18} color="#94a3b8" />
          <TextInput
            className="ml-2 flex-1 py-1.5 text-sm font-medium text-slate-900"
            placeholder="Search records..."
            placeholderTextColor="#94a3b8"
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoCorrect={false}
            autoCapitalize="none"
            clearButtonMode="while-editing"
          />
        </View>
      </View>

      <FlatList
        className="flex-1 px-5"
        data={referenceListItems}
        keyExtractor={(item, index) => {
          if (item.kind === 'heading') return `h-${programKind}-${item.key}`;
          const id = beneficiaryIdentityKey(item.row);
          if (id) return `ref-${programKind}-${id}-${item.inSurveyedSection ? 's' : 'a'}`;
          return `ref-${programKind}-${index}-${String(item.row['S.No'] ?? index)}-${item.inSurveyedSection ? 's' : 'a'}`;
        }}
        contentContainerClassName="pb-32 pt-2"
        showsVerticalScrollIndicator={false}
        extraData={{
          completedHouseholdKeys,
          serverPairCompleteKeys,
          serverAadharCompleteKeys,
          serverCheckLoading,
          referenceListItems,
        }}
        ListHeaderComponent={
          <View className="mb-4 flex-row items-center justify-between gap-3">
            <View className="min-w-0 flex-1">
              <Text className="text-[10px] font-bold uppercase tracking-[2px] text-slate-400">
                {filteredSampleRows.length} RECORDS FOUND
              </Text>
              {referenceSurveyedCount > 0 && !serverCheckLoading ? (
                <Text className="mt-1 text-[10px] font-medium uppercase tracking-wide text-slate-400">
                  {referenceActiveCount} open · {referenceSurveyedCount} already surveyed
                </Text>
              ) : null}
            </View>
            {serverCheckLoading ? (
              <View className="flex-row items-center gap-2">
                <ActivityIndicator size="small" color="#0d9488" />
                <Text className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Checking server…
                </Text>
              </View>
            ) : null}
          </View>
        }
        renderItem={renderItem}
        ListEmptyComponent={
          <View className="mt-12 items-center justify-center px-10">
            <View className="mb-4 h-16 w-16 items-center justify-center rounded-full bg-slate-50">
               <Ionicons name="search-outline" size={32} color="#cbd5e1" />
            </View>
            <Text className="text-center text-sm font-semibold text-slate-400">
              No beneficiaries match your current search or filters.
            </Text>
          </View>
        }
      />

      <Modal visible={typePickerOpen} transparent animationType="slide" onRequestClose={() => setTypePickerOpen(false)}>
        <Pressable
          className="flex-1 justify-end bg-black/40"
          onPress={() => setTypePickerOpen(false)}>
          <Pressable onPress={(e) => e.stopPropagation()} className="rounded-t-[40px] bg-white px-6 pb-10 pt-4">
            <View className="mb-6 items-center">
              <View className="h-1 w-12 rounded-full bg-slate-200" />
            </View>
            <Text className="mb-6 text-center text-lg font-bold text-slate-900">Program Selection</Text>
            <View className="flex-row flex-wrap justify-between">
              {PROGRAM_OPTIONS.map((k) => (
                <Pressable
                  key={k}
                  onPress={() => {
                    setProgramKind(k);
                    setTypePickerOpen(false);
                  }}
                  className={`mb-4 w-[48%] rounded-3xl border px-4 py-5 items-center justify-center ${
                    programKind === k ? 'border-brand bg-teal-50/50' : 'border-slate-100 bg-slate-50'
                  }`}>
                  <View className={`mb-2 h-10 w-10 items-center justify-center rounded-2xl ${programKind === k ? 'bg-brand' : 'bg-white'}`}>
                     <Ionicons name={k === 'all' ? 'layers-outline' : 'grid-outline'} size={18} color={programKind === k ? 'white' : '#94a3b8'} />
                  </View>
                  <Text
                    className={`text-sm font-bold ${programKind === k ? 'text-brand' : 'text-slate-600'}`}>
                    {SAMPLE_PROGRAM_LABELS[k]}
                  </Text>
                </Pressable>
              ))}
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={filterModalOpen} transparent animationType="slide" onRequestClose={() => setFilterModalOpen(false)}>
        <Pressable
          className="flex-1 justify-end bg-black/40"
          onPress={() => setFilterModalOpen(false)}>
          <Pressable onPress={(e) => e.stopPropagation()} className="rounded-t-[40px] bg-white px-6 pb-12 pt-4 h-[70%]">
            <View className="mb-6 items-center">
              <View className="h-1 w-12 rounded-full bg-slate-200" />
            </View>
            <Text className="mb-1 text-center text-lg font-bold text-slate-900">Filter by District</Text>
            <Text className="mb-8 text-center text-xs font-medium text-slate-400">
              Select a district to narrow down your field survey records.
            </Text>
            
            <FlatList
              data={uniqueDistricts}
              keyExtractor={(item) => item}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => (
                <TouchableOpacity
                  onPress={() => setSelectedDistrict(selectedDistrict === item ? null : item)}
                  activeOpacity={0.7}
                  className={`mb-3 flex-row items-center justify-between rounded-2xl border px-5 py-4 ${
                    selectedDistrict === item ? 'border-brand bg-teal-50/50' : 'border-slate-100 bg-slate-50'
                  }`}>
                  <Text className={`text-base font-medium ${selectedDistrict === item ? 'text-brand' : 'text-slate-700'}`}>
                    {item}
                  </Text>
                  {selectedDistrict === item && (
                    <Ionicons name="checkmark-circle" size={22} color="#0d9488" />
                  )}
                </TouchableOpacity>
              )}
            />
            
            <View className="mt-6 flex-row gap-3">
              <Pressable
                onPress={() => {
                  setSelectedDistrict(null);
                  setFilterModalOpen(false);
                }}
                className="flex-1 rounded-2xl border border-slate-100 bg-slate-50 py-4 active:bg-slate-100">
                <Text className="text-center text-sm font-bold text-slate-500">Reset</Text>
              </Pressable>
              <Pressable
                onPress={() => setFilterModalOpen(false)}
                className="flex-[2] rounded-2xl bg-brand py-4 shadow-sm shadow-brand/20 active:opacity-90">
                <Text className="text-center text-sm font-bold text-white">Done</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
