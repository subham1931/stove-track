import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { APP_NAV_TITLE } from '@/constants/appNav';
import { getOrCreateFieldEncryptionKey } from '@/lib/fieldEncryptionKey';
import { getSurveyById } from '@/lib/surveyRepository';
import type { LocalSurveyRow } from '@/lib/types';

function formatAadhaarSpaced(digits: string): string {
  const d = digits.replace(/\D/g, '').slice(0, 12);
  if (d.length !== 12) return d;
  return `${d.slice(0, 4)} ${d.slice(4, 8)} ${d.slice(8, 12)}`;
}

async function decryptAadhaarForDisplay(encrypted: string | null): Promise<string> {
  if (!encrypted) return '—';
  try {
    const { decryptAadhaarDigits } = await import('@/lib/aadhaarCrypto');
    const key = await getOrCreateFieldEncryptionKey();
    const digits = decryptAadhaarDigits(encrypted, key);
    return formatAadhaarSpaced(digits);
  } catch {
    return '—';
  }
}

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

function surveyTitle(row: LocalSurveyRow): string {
  const n = row.household_name?.trim();
  if (n && n.length > 0) return n;
  if (row.is_draft) return 'Draft';
  return `Survey ${row.id.slice(-8)}`;
}

export default function SurveyDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [survey, setSurvey] = useState<LocalSurveyRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [aadhaar, setAadhaar] = useState<string>('—');

  useEffect(() => {
    if (!id) return;
    void (async () => {
      const row = await getSurveyById(id);
      setSurvey(row);
      setLoading(false);
      if (row?.aadhaar_encrypted) {
        const masked = await decryptAadhaarForDisplay(row.aadhaar_encrypted);
        setAadhaar(masked);
      }
    })();
  }, [id]);

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-white">
        <Text className="text-slate-400">Loading…</Text>
      </View>
    );
  }

  if (!survey) {
    return (
      <View className="flex-1 items-center justify-center bg-white">
        <Text className="text-slate-400">Survey not found</Text>
      </View>
    );
  }

  const status = statusLabel(survey);
  const statusIcon = getStatusIcon(status);
  const statusColor = getStatusColor(status);

  const fields: Array<[string, string, keyof typeof Ionicons.glyphMap]> = [
    ['Aadhaar number', aadhaar, 'id-card-outline'],
    ['Cookstove number', survey.stove_type?.trim() || '—', 'flame-outline'],
    ['Household name', survey.household_name?.trim() || '—', 'person-outline'],
    ['Latitude', survey.latitude != null ? String(survey.latitude) : '—', 'location-outline'],
    ['Longitude', survey.longitude != null ? String(survey.longitude) : '—', 'location-outline'],
    ['Remark', survey.stove_notes?.trim() || '—', 'chatbox-outline'],
    ['Created At', formatShortDate(survey.created_at), 'calendar-outline'],
    ['Last Updated', formatShortDate(survey.updated_at), 'time-outline'],
  ];

  return (
    <View className="flex-1 bg-white">
      <Stack.Screen
        options={{
          headerTitle: APP_NAV_TITLE,
          headerShown: true,
          headerBackTitle: 'Surveys',
          headerTintColor: '#0d9488',
          headerShadowVisible: false,
          headerStyle: { backgroundColor: '#f8fafc' },
        }}
      />

      <ScrollView
        className="flex-1"
        contentContainerClassName="px-5 pb-12 pt-4"
        showsVerticalScrollIndicator={false}
      >
        {/* Header Card */}
        <View className="mb-6 rounded-3xl bg-slate-50 border border-slate-100 p-5">
          <Text className="text-xl font-bold text-slate-900" numberOfLines={2}>
            {surveyTitle(survey)}
          </Text>
          <Text className="mt-1 text-xs font-medium text-slate-400">
            ID: {survey.id.slice(0, 12)}…
          </Text>
          <View className="mt-4 flex-row">
            <View
              className="flex-row items-center rounded-xl px-3 py-2"
              style={{ backgroundColor: `${statusColor}15`, borderColor: `${statusColor}30`, borderWidth: 1 }}
            >
              <Ionicons name={statusIcon} size={14} color={statusColor} />
              <Text className="ml-2 text-xs font-bold uppercase" style={{ color: statusColor }}>
                {status}
              </Text>
            </View>
          </View>
        </View>

        {/* Fields */}
        {fields.map(([label, value, icon]) => (
          <View
            key={label}
            className="mb-4 flex-row items-start rounded-2xl bg-slate-50 p-4 border border-slate-100"
          >
            <View className="mr-4 mt-1">
              <Ionicons name={icon} size={18} color="#94a3b8" />
            </View>
            <View className="flex-1">
              <Text className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                {label}
              </Text>
              <Text selectable className="mt-1 text-base font-medium text-slate-900">
                {value}
              </Text>
            </View>
          </View>
        ))}

        {/* Certificate Photo */}
        {survey.photo_local_uri ? (
          <View className="mb-4">
            <Text className="mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-400">
              Certificate photo
            </Text>
            <Image
              source={{ uri: survey.photo_local_uri }}
              className="h-56 w-full rounded-2xl"
              resizeMode="cover"
            />
          </View>
        ) : null}

        {/* Cookstove Photos */}
        {(() => {
          if (!survey.cookstove_photos) return null;
          try {
            const photos = JSON.parse(survey.cookstove_photos) as string[];
            if (photos.length === 0) return null;
            return (
              <View className="mb-4">
                <Text className="mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  Cookstove photos ({photos.length})
                </Text>
                <View className="flex-row flex-wrap gap-3">
                  {photos.map((uri, idx) => (
                    <Image
                      key={`cookstove-${idx}`}
                      source={{ uri }}
                      className="h-24 w-24 rounded-xl"
                      resizeMode="cover"
                    />
                  ))}
                </View>
              </View>
            );
          } catch {
            return null;
          }
        })()}

        {/* Sync Error */}
        {survey.sync_error ? (
          <View className="mt-2 rounded-2xl bg-red-50 p-4 border border-red-100">
            <View className="flex-row items-center mb-1">
              <Ionicons name="alert-circle-outline" size={16} color="#ef4444" />
              <Text className="ml-2 text-xs font-bold text-red-700 uppercase">Upload error</Text>
            </View>
            <Text className="text-sm font-medium text-red-600">{survey.sync_error}</Text>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}
