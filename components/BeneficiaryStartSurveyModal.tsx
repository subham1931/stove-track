import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/PrimaryButton';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { encryptAadhaarDigits } from '@/lib/aadhaarCrypto';
import { getOrCreateFieldEncryptionKey } from '@/lib/fieldEncryptionKey';
import { formatCoord, haversineDistanceMeters, parseCoordinateString } from '@/lib/geo';
import type { FullBeneficiaryRow } from '@/lib/sampleDataset';
import {
  checkSurveyCompletion,
  resultShowsCompletedForPair,
} from '@/lib/surveyApi';
import { markSurveyComplete, upsertSurveyDraft } from '@/lib/surveyRepository';
import { useAuthStore } from '@/store/authStore';
import { useSyncStore } from '@/store/syncStore';

const LOCATION_MISMATCH_METERS = 10;

function makeLocalId(): string {
  return `svy_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 11)}`;
}

function getCellString(row: FullBeneficiaryRow, ...names: string[]): string {
  const want = new Set(names.map((n) => n.toLowerCase()));
  for (const key of Object.keys(row)) {
    if (want.has(key.trim().toLowerCase())) {
      const v = row[key];
      if (v == null || v === '') continue;
      return String(v).trim();
    }
  }
  return '';
}

type Props = {
  visible: boolean;
  onClose: () => void;
  beneficiaryRow: FullBeneficiaryRow;
};

export function BeneficiaryStartSurveyModal({ visible, onClose, beneficiaryRow }: Props) {
  const insets = useSafeAreaInsets();
  const { isConnected } = useNetworkStatus();
  const userId = useAuthStore((s) => s.session?.user?.id ?? '');
  const refreshCounts = useSyncStore((s) => s.refreshCounts);
  const [saving, setSaving] = useState(false);
  const [aadhar, setAadhar] = useState('');
  const [cookstoveNo, setCookstoveNo] = useState('');
  const [certUri, setCertUri] = useState<string | null>(null);
  const [cookstoveUris, setCookstoveUris] = useState<string[]>([]);
  const [remark, setRemark] = useState('');
  const cookstoveUrisRef = useRef<string[]>([]);

  const defaults = useMemo(
    () => ({
      aadhar: getCellString(beneficiaryRow, 'Aadhar', 'aadhar'),
      cookstove: getCellString(beneficiaryRow, 'Cookstove Number'),
    }),
    [beneficiaryRow]
  );

  const recordCoords = useMemo(() => {
    const lat = parseCoordinateString(getCellString(beneficiaryRow, 'Latitude'));
    const lng = parseCoordinateString(getCellString(beneficiaryRow, 'Longitude'));
    return { lat, lng };
  }, [beneficiaryRow]);

  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [locLoading, setLocLoading] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const [currentGps, setCurrentGps] = useState<{ lat: number; lng: number } | null>(null);
  const [appliedGpsUpdate, setAppliedGpsUpdate] = useState(false);
  const [serverCheckPending, setServerCheckPending] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setAadhar(defaults.aadhar);
    setCookstoveNo(defaults.cookstove);
    setCertUri(null);
    setCookstoveUris([]);
    setRemark('');
    setLatitude(recordCoords.lat != null ? formatCoord(recordCoords.lat) : '');
    setLongitude(recordCoords.lng != null ? formatCoord(recordCoords.lng) : '');
    setLocError(null);
    setCurrentGps(null);
    setAppliedGpsUpdate(false);
  }, [visible, defaults.aadhar, defaults.cookstove, recordCoords.lat, recordCoords.lng]);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    setLocLoading(true);
    setLocError(null);
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (cancelled) return;
        if (status !== 'granted') {
          setLocError(
            'Location permission denied — you can still type latitude and longitude, or enable location in settings.'
          );
          setLocLoading(false);
          return;
        }
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (cancelled) return;
        const clat = pos.coords.latitude;
        const clng = pos.coords.longitude;
        setCurrentGps({ lat: clat, lng: clng });
        if (recordCoords.lat == null || recordCoords.lng == null) {
          setLatitude(formatCoord(clat));
          setLongitude(formatCoord(clng));
        }
      } catch (e) {
        if (!cancelled) {
          setLocError(e instanceof Error ? e.message : 'Could not read GPS');
        }
      } finally {
        if (!cancelled) setLocLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [visible, recordCoords.lat, recordCoords.lng]);

  const gpsVsRecordM =
    currentGps && recordCoords.lat != null && recordCoords.lng != null
      ? haversineDistanceMeters(recordCoords.lat, recordCoords.lng, currentGps.lat, currentGps.lng)
      : null;

  const showLocationUpdate =
    !appliedGpsUpdate &&
    currentGps != null &&
    recordCoords.lat != null &&
    recordCoords.lng != null &&
    gpsVsRecordM != null &&
    gpsVsRecordM > LOCATION_MISMATCH_METERS;

  const applyCurrentGps = () => {
    if (!currentGps) return;
    setLatitude(formatCoord(currentGps.lat));
    setLongitude(formatCoord(currentGps.lng));
    setAppliedGpsUpdate(true);
  };

  const refreshGps = useCallback(async () => {
    setLocLoading(true);
    setLocError(null);
    try {
      const { status } = await Location.getForegroundPermissionsAsync();
      if (status !== 'granted') {
        const req = await Location.requestForegroundPermissionsAsync();
        if (req.status !== 'granted') {
          setLocError('Location permission denied.');
          setLocLoading(false);
          return;
        }
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const clat = pos.coords.latitude;
      const clng = pos.coords.longitude;
      setCurrentGps({ lat: clat, lng: clng });
    } catch (e) {
      setLocError(e instanceof Error ? e.message : 'Could not read GPS');
    } finally {
      setLocLoading(false);
    }
  }, []);

  useEffect(() => {
    cookstoveUrisRef.current = cookstoveUris;
  }, [cookstoveUris]);

  const MAX_COOKSTOVE_PHOTOS = 20;

  const ensureCameraPermission = useCallback(async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Allow camera access to take photos.');
      return false;
    }
    return true;
  }, []);

  const captureCertificatePhoto = async () => {
    if (!(await ensureCameraPermission())) return;
    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 0.85,
    });
    if (!res.canceled && res.assets[0]?.uri) setCertUri(res.assets[0].uri);
  };

  const captureCookstovePhoto = async () => {
    if (cookstoveUrisRef.current.length >= MAX_COOKSTOVE_PHOTOS) {
      Alert.alert('Limit reached', `You can add up to ${MAX_COOKSTOVE_PHOTOS} cookstove photos.`);
      return;
    }
    if (!(await ensureCameraPermission())) return;
    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 0.85,
    });
    if (!res.canceled && res.assets[0]?.uri) {
      const uri = res.assets[0].uri;
      setCookstoveUris((prev) =>
        prev.length >= MAX_COOKSTOVE_PHOTOS ? prev : [...prev, uri]
      );
    }
  };

  const removeCookstoveAt = (index: number) => {
    setCookstoveUris((prev) => prev.filter((_, i) => i !== index));
  };

  const submit = async () => {
    const digits = aadhar.replace(/\D/g, '');
    if (digits.length !== 12) {
      Alert.alert('Invalid Aadhaar', 'Enter a valid 12-digit Aadhaar number.');
      return;
    }
    if (!cookstoveNo.trim()) {
      Alert.alert('Cookstove number', 'Enter the cookstove number.');
      return;
    }
    const latN = parseCoordinateString(latitude);
    const lngN = parseCoordinateString(longitude);
    if (latN == null || lngN == null) {
      Alert.alert('Location', 'Enter valid latitude and longitude.');
      return;
    }
    if (latN < -90 || latN > 90 || lngN < -180 || lngN > 180) {
      Alert.alert('Location', 'Latitude must be between −90 and 90, longitude between −180 and 180.');
      return;
    }
    if (!certUri) {
      Alert.alert('Certificate photo', 'Please capture the certificate photo.');
      return;
    }
    if (cookstoveUris.length < 3) {
      Alert.alert('Cookstove photos', `Please capture at least 3 cookstove photos. You have ${cookstoveUris.length}.`);
      return;
    }

    if (isConnected) {
      setServerCheckPending(true);
      try {
        const check = await checkSurveyCompletion({
          entries: [{ aadhar_number: digits, cookstove_number: cookstoveNo.trim() }],
        });
        if (check.ok && resultShowsCompletedForPair(check.results, digits, cookstoveNo)) {
          const proceed = await new Promise<boolean>((resolve) => {
            Alert.alert(
              'Survey already complete',
              'The server reports a completed survey for this Aadhaar and cookstove number. Continue anyway?',
              [
                { text: 'Go back', style: 'cancel', onPress: () => resolve(false) },
                { text: 'Continue', onPress: () => resolve(true) },
              ]
            );
          });
          if (!proceed) return;
        }
      } finally {
        setServerCheckPending(false);
      }
    }

    const remarkTrim = remark.trim();
    const householdName = getCellString(beneficiaryRow, 'Name', 'name') || 'Beneficiary survey';
    const surveyId = makeLocalId();

    setSaving(true);
    try {
      const key = await getOrCreateFieldEncryptionKey();
      const encAadhaar = await encryptAadhaarDigits(digits, key);

      await upsertSurveyDraft({
        id: surveyId,
        user_id: userId,
        household_name: householdName,
        aadhaar_encrypted: encAadhaar,
        latitude: latN,
        longitude: lngN,
        stove_type: cookstoveNo.trim(),
        stove_notes: remarkTrim || null,
        photo_local_uri: certUri,
        cookstove_photos: cookstoveUris.length > 0 ? JSON.stringify(cookstoveUris) : null,
        is_draft: 1,
      });

      await markSurveyComplete(surveyId, householdName);
      await refreshCounts();

      Alert.alert(
        'Survey saved',
        `Survey for ${householdName} has been saved locally. You can upload it from the Sync tab.`,
        [{ text: 'OK', onPress: onClose }]
      );
    } catch (err) {
      Alert.alert('Save failed', err instanceof Error ? err.message : 'Could not save survey locally.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView
        className="flex-1 bg-white"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View className="border-b border-slate-100 bg-white" style={{ paddingTop: Math.max(insets.top, 10) }}>
          <View className="relative min-h-[48px] flex-row items-center px-3 pb-3 pt-1">
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close survey form"
              hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
              className="z-10 flex-row items-center rounded-lg py-2 pl-1 pr-2 active:opacity-70">
              <Ionicons name="chevron-back" size={24} color="#0d9488" />
              <Text
                className="text-[17px] font-semibold text-brand"
                style={Platform.OS === 'android' ? { includeFontPadding: false } : undefined}>
                Close
              </Text>
            </Pressable>
            <View
              className="absolute bottom-3 left-0 right-0 top-3 items-center justify-center px-24"
              pointerEvents="none">
              <Text
                numberOfLines={1}
                className="text-center text-[17px] font-bold text-slate-900"
                style={Platform.OS === 'android' ? { includeFontPadding: false } : undefined}>
                Start survey
              </Text>
            </View>
          </View>
        </View>

        <ScrollView
          className="flex-1 px-5"
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="pb-8 pt-4"
          showsVerticalScrollIndicator={false}>
          <Text className="mb-6 text-sm text-slate-600">
            Confirm details, location, and photos (camera only). If your GPS is more than {LOCATION_MISMATCH_METERS} m
            from the saved record, you will be asked to update coordinates.
          </Text>

          <Text className="mb-1 text-sm font-semibold text-slate-800">Aadhaar number</Text>
          <TextInput
            className="mb-5 min-h-[52px] rounded-xl border border-slate-200 bg-slate-50 px-4 text-base text-slate-900"
            keyboardType="number-pad"
            maxLength={14}
            placeholder="12-digit Aadhaar"
            placeholderTextColor="#94a3b8"
            value={aadhar}
            onChangeText={setAadhar}
          />

          <Text className="mb-1 text-sm font-semibold text-slate-800">Cookstove number</Text>
          <TextInput
            className="mb-5 min-h-[52px] rounded-xl border border-slate-200 bg-slate-50 px-4 text-base text-slate-900"
            placeholder="e.g. V1-01442"
            placeholderTextColor="#94a3b8"
            value={cookstoveNo}
            onChangeText={setCookstoveNo}
            autoCapitalize="characters"
          />

          <Text className="mb-1 text-sm font-semibold text-slate-800">Location</Text>
          <Text className="mb-2 text-xs text-slate-500">
            Record coordinates are prefilled when available. Your current GPS is read automatically for comparison.
          </Text>
          {locLoading ? (
            <View className="mb-3 flex-row items-center">
              <ActivityIndicator color="#0d9488" />
              <Text className="ml-2 text-sm text-slate-500">Reading GPS…</Text>
            </View>
          ) : null}
          {locError ? (
            <View className="mb-3 rounded-xl border border-red-100 bg-red-50 px-3 py-2">
              <Text className="text-sm text-red-800">{locError}</Text>
            </View>
          ) : null}
          {showLocationUpdate && gpsVsRecordM != null ? (
            <View className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-3">
              <View className="mb-2 flex-row items-start">
                <Ionicons name="warning-outline" size={20} color="#b45309" style={{ marginRight: 8, marginTop: 2 }} />
                <Text className="flex-1 text-sm font-medium leading-5 text-amber-900">
                  You are about {Math.round(gpsVsRecordM)} m from the saved record. Update latitude and longitude to your
                  current position?
                </Text>
              </View>
              <PrimaryButton label="Update to current GPS" onPress={applyCurrentGps} />
            </View>
          ) : null}
          {currentGps && !locLoading ? (
            <Text className="mb-2 text-xs tabular-nums text-slate-500">
              Current device GPS: {formatCoord(currentGps.lat)}, {formatCoord(currentGps.lng)}
            </Text>
          ) : null}
          <Text className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Latitude</Text>
          <TextInput
            className="mb-3 min-h-[48px] rounded-xl border border-slate-200 bg-slate-50 px-4 text-base text-slate-900"
            keyboardType="decimal-pad"
            placeholder="e.g. 20.29279"
            placeholderTextColor="#94a3b8"
            value={latitude}
            onChangeText={setLatitude}
          />
          <Text className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Longitude</Text>
          <TextInput
            className="mb-2 min-h-[48px] rounded-xl border border-slate-200 bg-slate-50 px-4 text-base text-slate-900"
            keyboardType="decimal-pad"
            placeholder="e.g. 83.40728"
            placeholderTextColor="#94a3b8"
            value={longitude}
            onChangeText={setLongitude}
          />
          <Pressable
            onPress={() => void refreshGps()}
            disabled={locLoading}
            className="mb-5 flex-row items-center justify-center rounded-xl border border-slate-200 py-2.5 active:bg-slate-50 disabled:opacity-50">
            <Ionicons name="locate-outline" size={18} color="#0d9488" />
            <Text className="ml-2 text-sm font-semibold text-brand">Refresh GPS</Text>
          </Pressable>

          <Text className="mb-2 text-sm font-semibold text-slate-800">
            Certificate photo <Text className="text-danger">*</Text>
          </Text>
          <Text className="mb-2 text-xs text-slate-500">Required. Taken with the device camera only (no gallery).</Text>
          <Pressable
            onPress={() => void captureCertificatePhoto()}
            className="mb-2 min-h-[120px] items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 active:bg-slate-100">
            {certUri ? (
              <Image source={{ uri: certUri }} className="h-40 w-full rounded-xl" resizeMode="cover" />
            ) : (
              <View className="items-center px-4 py-6">
                <Ionicons name="camera-outline" size={36} color="#94a3b8" />
                <Text className="mt-2 text-center text-sm font-medium text-slate-500">
                  Tap to take photo with camera
                </Text>
              </View>
            )}
          </Pressable>
          {certUri ? (
            <Pressable onPress={() => setCertUri(null)} className="mb-6 self-start py-2 active:opacity-70">
              <Text className="text-sm font-semibold text-danger">Remove certificate photo</Text>
            </Pressable>
          ) : (
            <View className="mb-6" />
          )}

          <Text className="mb-2 text-sm font-semibold text-slate-800">
            Cookstove photos <Text className="text-danger">*</Text>
          </Text>
          <Text className="mb-2 text-xs text-slate-500">
            Minimum 3 photos required ({cookstoveUris.length}/3). Tap the button to add more (up to {MAX_COOKSTOVE_PHOTOS}).
          </Text>
          <PrimaryButton
            label="Take cookstove photo"
            variant="secondary"
            onPress={() => void captureCookstovePhoto()}
          />

          {cookstoveUris.length > 0 ? (
            <View className="mt-4 flex-row flex-wrap gap-3">
              {cookstoveUris.map((uri, index) => (
                <View key={`${uri}-${index}`} className="relative">
                  <Image source={{ uri }} className="h-24 w-24 rounded-xl" resizeMode="cover" />
                  <Pressable
                    onPress={() => removeCookstoveAt(index)}
                    className="absolute -right-2 -top-2 h-7 w-7 items-center justify-center rounded-full bg-slate-900 active:opacity-80"
                    hitSlop={8}>
                    <Ionicons name="close" size={16} color="white" />
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}

          <Text className="mb-1 mt-8 text-sm font-semibold text-slate-800">Remark</Text>
          <Text className="mb-2 text-xs text-slate-500">Optional notes for this visit or survey.</Text>
          <TextInput
            className="mb-2 min-h-[100px] rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-base text-slate-900"
            placeholder="Observations, follow-up, issues…"
            placeholderTextColor="#94a3b8"
            multiline
            textAlignVertical="top"
            value={remark}
            onChangeText={setRemark}
            maxLength={2000}
          />

          <View className="mt-6">
            <PrimaryButton
              label={saving ? 'Saving…' : 'Submit'}
              onPress={() => void submit()}
              loading={serverCheckPending || saving}
              disabled={serverCheckPending || saving}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
