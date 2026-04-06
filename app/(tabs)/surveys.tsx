import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  Text,
  TextInput,
  View,
} from 'react-native';
import { listSurveysForUser } from '@/lib/surveyRepository';
import type { LocalSurveyRow } from '@/lib/types';
import { useAuthStore } from '@/store/authStore';

function statusLabel(row: LocalSurveyRow): string {
  if (row.is_draft) return 'Draft';
  if (row.synced) return 'Uploaded';
  if (row.sync_error) return `Upload failed (${row.sync_attempts} tries)`;
  return 'Saved locally';
}

function getStatusIcon(status: string): keyof typeof Ionicons.glyphMap {
  switch (status) {
    case 'Uploaded':
      return 'cloud-done-outline';
    case 'Draft':
      return 'create-outline';
    case 'Saved locally':
      return 'phone-portrait-outline';
    default:
      return 'warning-outline';
  }
}

function getStatusColor(status: string): string {
  if (status === 'Uploaded') return '#0d9488';
  if (status === 'Draft') return '#64748b';
  if (status.includes('failed')) return '#ef4444';
  return '#0d9488';
}

function formatShortDate(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

function surveyListTitle(row: LocalSurveyRow): string {
  const n = row.household_name?.trim();
  if (n && n.length > 0) return n;
  if (row.is_draft) return 'Draft — add household name on step 1';
  return `Survey ${row.id.slice(-8)}`;
}

function surveySearchHaystack(row: LocalSurveyRow): string {
  const parts = [
    row.household_name,
    surveyListTitle(row),
    statusLabel(row),
    row.updated_at,
    row.created_at,
    row.sync_error,
  ];
  return parts
    .map((v) => (v != null ? String(v) : ''))
    .join(' ')
    .toLowerCase();
}

function isSurveyListable(row: LocalSurveyRow): boolean {
  if (row.is_draft !== 1) return true;
  return (row.household_name?.trim().length ?? 0) >= 2;
}

export default function SurveysScreen() {
  const router = useRouter();
  const userId = useAuthStore((s) => s.session?.user?.id ?? '');
  const [local, setLocal] = useState<LocalSurveyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const firstFocus = useRef(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const listable = useMemo(() => local.filter(isSurveyListable), [local]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return listable;
    return listable.filter((row) => surveySearchHaystack(row).includes(q));
  }, [listable, searchQuery]);

  const load = useCallback(async () => {
    if (!userId) {
      setLocal([]);
      setLoading(false);
      return;
    }
    const rows = await listSurveysForUser(userId);
    setLocal(rows);
    setLoading(false);
  }, [userId]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  useEffect(() => {
    void load();
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void load();
    }, [load])
  );

  const renderItem = useCallback(
    ({ item }: { item: LocalSurveyRow }) => {
      const status = statusLabel(item);
      const icon = getStatusIcon(status);
      const color = getStatusColor(status);
      const date = formatShortDate(item.updated_at);
      const name = surveyListTitle(item);
      const initials = name
        .split(/\s+/)
        .filter(Boolean)
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2) || '·';

      return (
        <Pressable
          onPress={() => router.push(`/survey/${item.id}`)}
          className="mb-4 flex-row items-center rounded-3xl border border-slate-100 bg-white p-4 shadow-sm shadow-slate-100 active:opacity-90">
          
          <View className="mr-4 h-12 w-12 items-center justify-center rounded-2xl bg-surface border border-slate-50">
            <Text className="text-sm font-bold text-slate-400">{initials}</Text>
          </View>
          
          <View className="min-w-0 flex-1 pr-1">
            <Text className="text-base font-bold text-slate-900" numberOfLines={1}>
              {name}
            </Text>
            <View className="mt-1 flex-row items-center">
              <Ionicons name="calendar-outline" size={12} color="#94a3b8" />
              <Text className="ml-1 text-xs font-medium text-slate-500">{date}</Text>
            </View>
            
            <View className="mt-2.5 flex-row">
               <View 
                className="flex-row items-center rounded-lg px-2 py-1"
                style={{ backgroundColor: `${color}10`, borderColor: `${color}20`, borderWidth: 1 }}
               >
                 <Ionicons name={icon} size={10} color={color} />
                 <Text className="ml-1 text-[10px] font-bold uppercase tracking-tight" style={{ color }}>{status}</Text>
               </View>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={14} color="#cbd5e1" />
        </Pressable>
      );
    },
    [router]
  );

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-white">
        <ActivityIndicator size="large" color="#0d9488" />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-white">
      <View className="px-5 pb-4 pt-2">
        <Text className="mb-2 text-[10px] font-bold uppercase tracking-[2px] text-slate-400">Your surveys</Text>
        <View className="flex-row items-center rounded-2xl border border-slate-100 bg-slate-50 px-4 py-2">
          <Ionicons name="search-outline" size={18} color="#94a3b8" />
          <TextInput
            className="ml-2 flex-1 py-1.5 text-sm font-medium text-slate-900"
            placeholder="Search house, status, date…"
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
        data={filtered}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor="#0d9488" />}
        showsVerticalScrollIndicator={false}
        contentContainerClassName="pb-32 pt-2"
        ListHeaderComponent={
          <View className="mb-4">
            <Text className="text-[10px] font-bold uppercase tracking-[2px] text-slate-400">
              {filtered.length} SURVEYS ON THIS DEVICE
            </Text>
          </View>
        }
        ListEmptyComponent={
          <View className="mt-12 items-center justify-center px-10">
            <View className="mb-4 h-16 w-16 items-center justify-center rounded-3xl bg-slate-50">
               <Ionicons name="document-text-outline" size={32} color="#cbd5e1" />
            </View>
            <Text className="text-center text-sm font-semibold text-slate-400 leading-5">
              {listable.length === 0
                ? 'No surveys on this device yet.\nEach finished survey is saved here locally first. Start one from Full survey on the Dashboard tab.'
                : 'No results found matching your search.'}
            </Text>
          </View>
        }
      />
    </View>
  );
}
