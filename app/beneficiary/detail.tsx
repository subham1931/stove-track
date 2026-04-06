import { Ionicons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import { Stack, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { APP_NAV_TITLE } from '@/constants/appNav';
import { BeneficiaryStartSurveyModal } from '@/components/BeneficiaryStartSurveyModal';
import { type CellValue, orderedRowEntries, rowSubtitle, rowTitle } from '@/lib/sampleDataset';
import { useBeneficiaryDetailStore } from '@/store/beneficiaryDetailStore';

function isCertificateFieldKey(key: string): boolean {
  return key.trim().toLowerCase() === 'certificate';
}

function asImageUrl(val: CellValue): string | null {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  if (!/^https?:\/\//i.test(s)) return null;
  return s;
}

function getFieldIcon(key: string): keyof typeof Ionicons.glyphMap {
  const k = key.toLowerCase();
  if (k.includes('aadhar')) return 'id-card-outline';
  if (k.includes('name')) return 'person-outline';
  if (k.includes('phone')) return 'call-outline';
  if (k.includes('gender')) return 'male-female-outline';
  if (k.includes('village')) return 'home-outline';
  if (k.includes('block')) return 'business-outline';
  if (k.includes('panchayat')) return 'map-outline';
  if (k.includes('post office')) return 'mail-outline';
  if (k.includes('dist')) return 'location-outline';
  if (k.includes('lat') || k.includes('long')) return 'globe-outline';
  if (k.includes('cookstove')) return 'flame-outline';
  if (k.includes('date')) return 'calendar-outline';
  if (k.includes('s.no')) return 'list-outline';
  return 'information-circle-outline';
}

function SectionHeader({ title, icon }: { title: string; icon: keyof typeof Ionicons.glyphMap }) {
  return (
    <View className="mb-4 mt-6 flex-row items-center px-2">
      <View className="mr-3 h-8 w-8 items-center justify-center rounded-lg bg-brand/10">
        <Ionicons name={icon} size={18} color="#0d9488" />
      </View>
      <Text className="text-sm font-bold uppercase tracking-wider text-slate-500">{title}</Text>
    </View>
  );
}

function CertificateImage({ url }: { url: string }) {
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const openInBrowser = useCallback(() => {
    void WebBrowser.openBrowserAsync(url);
  }, [url]);

  if (failed) {
    return (
      <View className="mt-2 rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <View className="mb-2 flex-row items-center">
          <Ionicons name="warning-outline" size={20} color="#92400e" className="mr-2" />
          <Text className="text-sm font-medium text-amber-800">Could not load preview</Text>
        </View>
        <Text numberOfLines={1} className="text-xs text-slate-500">
          Source: {url}
        </Text>
        <Pressable 
          onPress={openInBrowser} 
          className="mt-4 flex-row items-center justify-center rounded-xl bg-brand py-3 active:opacity-90"
        >
          <Ionicons name="open-outline" size={18} color="white" className="mr-2" />
          <Text className="text-sm font-semibold text-white">View in Browser</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View className="mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
      <Pressable
        onPress={openInBrowser}
        className="active:opacity-95">
        <View className="relative min-h-[220px] w-full">
          {loading ? (
            <View className="absolute inset-0 z-10 items-center justify-center bg-slate-100">
              <ActivityIndicator size="large" color="#0d9488" />
            </View>
          ) : null}
          <Image
            source={{ uri: url }}
            accessibilityLabel="Certificate"
            className="h-64 w-full"
            style={{ width: '100%', height: 256 }}
            resizeMode="cover"
            onLoad={() => setLoading(false)}
            onError={() => {
              setLoading(false);
              setFailed(true);
            }}
          />
          <View className="absolute bottom-4 right-4 rounded-full bg-black/40 p-2 backdrop-blur-md">
            <Ionicons name="expand-outline" size={20} color="white" />
          </View>
        </View>
      </Pressable>
      <View className="bg-white p-3">
        <Text className="text-xs text-slate-500 italic">Tap photo to view original document</Text>
      </View>
    </View>
  );
}

function DetailFieldRow({ fieldKey, val }: { fieldKey: string; val: CellValue }) {
  const empty = val === null || val === undefined || val === '';
  const str = empty ? '' : String(val);
  const certUrl = !empty && isCertificateFieldKey(fieldKey) ? asImageUrl(val) : null;
  const icon = getFieldIcon(fieldKey);

  if (certUrl) {
    return (
      <View className="mb-6 px-1">
        <View className="mb-2 flex-row items-center">
          <Ionicons name="document-text-outline" size={16} color="#64748b" className="mr-2" />
          <Text className="text-xs font-semibold uppercase text-slate-500">{fieldKey}</Text>
        </View>
        <CertificateImage url={certUrl} />
      </View>
    );
  }

  return (
    <View className="mb-4 flex-row items-start rounded-2xl bg-slate-50 p-4 border border-slate-100">
      <View className="mr-4 mt-1">
        <Ionicons name={icon} size={20} color="#94a3b8" />
      </View>
      <View className="flex-1">
        <Text className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{fieldKey}</Text>
        <Text selectable className="mt-1 text-base font-medium text-slate-900">
          {empty ? '—' : str}
        </Text>
      </View>
    </View>
  );
}

export default function BeneficiaryDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const row = useBeneficiaryDetailStore((s) => s.row);
  const [surveyOpen, setSurveyOpen] = useState(false);

  useEffect(() => {
    return () => {
      useBeneficiaryDetailStore.getState().clear();
    };
  }, []);

  if (!row) {
    return (
      <>
        <Stack.Screen
          options={{
            headerTitle: APP_NAV_TITLE,
            headerBackTitle: 'Back',
            headerShadowVisible: false,
          }}
        />
        <View className="flex-1 items-center justify-center bg-surface px-6">
          <Ionicons name="search-outline" size={64} color="#cbd5e1" className="mb-4" />
          <Text className="mb-6 text-center text-lg font-medium text-slate-400">
            No beneficiary data found
          </Text>
          <Pressable
            onPress={() => router.back()}
            className="rounded-2xl bg-brand px-8 py-4 shadow-sm active:opacity-90">
            <Text className="text-base font-semibold text-white">Go back</Text>
          </Pressable>
        </View>
      </>
    );
  }

  const title = rowTitle(row);
  const subtitle = rowSubtitle(row);
  const initials = title.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);

  const personalKeys = ['Aadhar', 'Name', 'Gender', 'Phone'];
  const locationKeys = ['Village', 'Block', 'Panchayat', 'Post Office', 'Dist', 'Latitude', 'Longitude'];
  const technicalKeys = ['Cookstove Number', 'S.No', 'Benefited Date', 'Certificate'];
  /** Sheet merge flags — not shown on the detail screen. */
  const hiddenKeys = new Set(['pkpt', 'y1', 'y2']);

  const allEntries = orderedRowEntries(row);
  const categorization: Record<string, [string, CellValue][]> = {
    'Personal Info': [],
    'Location': [],
    'Technical & Identity': [],
  };

  allEntries.forEach(([key, val]) => {
    if (hiddenKeys.has(key.trim().toLowerCase())) return;
    if (personalKeys.some(pk => key.toLowerCase().includes(pk.toLowerCase()))) {
      categorization['Personal Info'].push([key, val]);
    } else if (locationKeys.some(lk => key.toLowerCase().includes(lk.toLowerCase()))) {
      categorization['Location'].push([key, val]);
    } else if (technicalKeys.some(tk => key.toLowerCase().includes(tk.toLowerCase()))) {
      categorization['Technical & Identity'].push([key, val]);
    }
  });

  return (
    <View className="flex-1 bg-white">
      <Stack.Screen
        options={{
          headerTitle: APP_NAV_TITLE,
          headerBackTitle: 'Back',
          headerShadowVisible: false,
          headerStyle: { backgroundColor: '#f8fafc' },
        }}
      />

      <BeneficiaryStartSurveyModal
        visible={surveyOpen}
        onClose={() => setSurveyOpen(false)}
        beneficiaryRow={row}
      />

      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerClassName="pb-32"
        keyboardShouldPersistTaps="handled">
        
        {/* Profile Header Block */}
        <View className="bg-surface px-6 pb-8 pt-4">
          <View className="flex-row items-center">
            <View className="h-16 w-16 items-center justify-center rounded-2xl bg-brand">
              <Text className="text-xl font-bold text-white">{initials}</Text>
            </View>
            <View className="ml-4 flex-1">
              <Text numberOfLines={1} className="text-2xl font-bold text-slate-900">{title}</Text>
              <Text numberOfLines={1} className="mt-0.5 text-sm font-medium text-slate-500">
                {subtitle}
              </Text>
            </View>
          </View>
        </View>

        <View className="px-5">
          {categorization['Personal Info'].length > 0 && (
            <>
              <SectionHeader title="Personal Information" icon="person-outline" />
              {categorization['Personal Info'].map(([key, val]) => (
                <DetailFieldRow key={key} fieldKey={key} val={val} />
              ))}
            </>
          )}

          {categorization['Location'].length > 0 && (
            <>
              <SectionHeader title="Location Details" icon="location-outline" />
              <View className="rounded-3xl bg-slate-50 p-2 py-4 border border-slate-100">
                {categorization['Location'].map(([key, val], idx) => (
                   <View key={key} className={`flex-row items-center px-4 py-3 ${idx < categorization['Location'].length - 1 ? 'border-b border-slate-100/50' : ''}`}>
                      <View className="mr-4">
                        <Ionicons name={getFieldIcon(key)} size={18} color="#94a3b8" />
                      </View>
                      <View className="flex-1">
                        <Text className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{key}</Text>
                        <Text selectable className="mt-0.5 text-base font-medium text-slate-900">{String(val)}</Text>
                      </View>
                   </View>
                ))}
              </View>
            </>
          )}

          {categorization['Technical & Identity'].length > 0 && (
            <>
              <SectionHeader title="Record & Status" icon="shield-checkmark-outline" />
              {categorization['Technical & Identity'].map(([key, val]) => (
                <DetailFieldRow key={key} fieldKey={key} val={val} />
              ))}
            </>
          )}
        </View>
      </ScrollView>

      <Pressable
        onPress={() => setSurveyOpen(true)}
        style={{
          position: 'absolute',
          right: 20,
          bottom: Math.max(insets.bottom, 12) + 8,
          elevation: 12,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: 0.2,
          shadowRadius: 10,
        }}
        className="flex-row items-center gap-2 rounded-full bg-brand px-5 py-3.5 active:opacity-90">
        <Ionicons name="clipboard-outline" size={22} color="white" />
        <Text className="text-base font-bold text-white">Start survey</Text>
      </Pressable>
    </View>
  );
}
