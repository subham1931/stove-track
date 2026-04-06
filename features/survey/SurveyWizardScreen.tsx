import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { Alert, Image, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/PrimaryButton';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import {
  checkSurveyCompletion,
  resultShowsCompletedForAadhar,
} from '@/lib/surveyApi';
import { useAuthStore } from '@/store/authStore';
import { useSurveyDraftStore } from '@/store/surveyDraftStore';
import { useSyncStore } from '@/store/syncStore';
import { encryptAadhaarDigits } from '@/lib/aadhaarCrypto';
import { getOrCreateFieldEncryptionKey } from '@/lib/fieldEncryptionKey';
import {
  deleteDraft,
  getSurveyById,
  markSurveyComplete,
  upsertSurveyDraft,
} from '@/lib/surveyRepository';
import { AadhaarField } from './AadhaarField';
import {
  fullSurveySchema,
  householdStepSchema,
  locationStepSchema,
  stoveStepSchema,
  WIZARD_STOVE_TYPE_DISABLED_VALUE,
  type SurveyFormValues,
} from './schemas';

const STEP_LABELS = ['Household', 'Location', 'Stove', 'Photo'] as const;

function makeLocalId(): string {
  return `svy_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 11)}`;
}

export function SurveyWizardScreen() {
  const router = useRouter();
  const session = useAuthStore((s) => s.session);
  const userId = session?.user?.id ?? '';
  const setActiveSurvey = useSurveyDraftStore((s) => s.setActiveSurvey);
  const stepIndex = useSurveyDraftStore((s) => s.stepIndex);
  const setStepIndex = useSurveyDraftStore((s) => s.setStepIndex);
  const refreshCounts = useSyncStore((s) => s.refreshCounts);

  const surveyId = useMemo(() => makeLocalId(), []);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [camPerm, requestCamPerm] = useCameraPermissions();
  const camRef = useRef<CameraView>(null);
  const [capturing, setCapturing] = useState(false);
  const [locLoading, setLocLoading] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [aadharCheckPending, setAadharCheckPending] = useState(false);
  const submitted = useRef(false);
  const { isConnected } = useNetworkStatus();

  const form = useForm<SurveyFormValues>({
    defaultValues: {
      householdName: '',
      aadhaarDigits: '',
      latitude: 0,
      longitude: 0,
      stoveType: WIZARD_STOVE_TYPE_DISABLED_VALUE,
      stoveNotes: '',
      photoUri: '',
    },
    mode: 'onChange',
  });

  const { watch, setValue, trigger, formState, getValues } = form;

  const persistDraft = useCallback(
    async (values: SurveyFormValues) => {
      if (!userId || submitted.current) return;
      try {
        const key = await getOrCreateFieldEncryptionKey();
        let enc: string | null = null;
        if (values.aadhaarDigits.length === 12) {
          enc = await encryptAadhaarDigits(values.aadhaarDigits, key);
        }
        const nameTrim = values.householdName.trim();
        await upsertSurveyDraft({
          id: surveyId,
          user_id: userId,
          household_name: nameTrim.length > 0 ? nameTrim : null,
          aadhaar_encrypted: enc,
          latitude: values.latitude || null,
          longitude: values.longitude || null,
          stove_type: values.stoveType || null,
          stove_notes: values.stoveNotes || null,
          photo_local_uri: values.photoUri || null,
          is_draft: 1,
        });
        await refreshCounts();
      } catch (e) {
        console.warn('[StoveTrack] Draft save failed', e);
      }
    },
    [surveyId, userId, refreshCounts]
  );

  useEffect(() => {
    setStepIndex(0);
    setActiveSurvey(surveyId, 0);
    return () => {
      setActiveSurvey(null, 0);
      if (saveTimer.current) clearTimeout(saveTimer.current);
      const sid = surveyId;
      void (async () => {
        try {
          const row = await getSurveyById(sid);
          if (row && row.is_draft === 1 && !(row.household_name?.trim())) {
            await deleteDraft(sid);
            await refreshCounts();
          }
        } catch (e) {
          console.warn('[StoveTrack] Abandoned draft cleanup failed', e);
        }
      })();
    };
  }, [surveyId, setActiveSurvey, setStepIndex, refreshCounts]);

  useEffect(() => {
    const sub = watch((formValues) => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        void persistDraft(formValues as SurveyFormValues);
      }, 600);
    });
    return () => sub.unsubscribe();
  }, [watch, persistDraft]);

  const captureLocation = async () => {
    setLocError(null);
    setLocLoading(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setLocError('Location permission denied');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setValue('latitude', pos.coords.latitude, { shouldValidate: true });
      setValue('longitude', pos.coords.longitude, { shouldValidate: true });
    } catch (e) {
      setLocError(e instanceof Error ? e.message : 'Could not read GPS');
    } finally {
      setLocLoading(false);
    }
  };

  const takePhoto = async () => {
    if (!camRef.current) return;
    setCapturing(true);
    try {
      const photo = await camRef.current.takePictureAsync({ quality: 0.72 });
      if (photo?.uri) setValue('photoUri', photo.uri, { shouldValidate: true });
    } catch (e) {
      console.warn('[StoveTrack] Camera capture failed', e);
    } finally {
      setCapturing(false);
    }
  };

  const goNext = async () => {
    if (stepIndex === 0) {
      const ok = householdStepSchema.safeParse({
        householdName: watch('householdName'),
        aadhaarDigits: watch('aadhaarDigits'),
      });
      if (!ok.success) {
        await trigger(['householdName', 'aadhaarDigits']);
        return;
      }
      const digits = watch('aadhaarDigits');
      if (isConnected && digits.length === 12) {
        setAadharCheckPending(true);
        try {
          const check = await checkSurveyCompletion({ aadhar_numbers: [digits] });
          if (check.ok && resultShowsCompletedForAadhar(check.results, digits)) {
            const proceed = await new Promise<boolean>((resolve) => {
              Alert.alert(
                'Survey may already exist',
                'The server already has a completed survey for this Aadhaar. Continue with this new local survey?',
                [
                  { text: 'Stay', style: 'cancel', onPress: () => resolve(false) },
                  { text: 'Continue', onPress: () => resolve(true) },
                ]
              );
            });
            if (!proceed) return;
          }
        } finally {
          setAadharCheckPending(false);
        }
      }
    }
    if (stepIndex === 1) {
      const lat = watch('latitude');
      const lng = watch('longitude');
      const ok = locationStepSchema.safeParse({ latitude: lat, longitude: lng });
      if (!ok.success || lat === 0 || lng === 0) {
        setLocError('Capture GPS before continuing');
        return;
      }
    }
    if (stepIndex === 2) {
      const ok = stoveStepSchema.safeParse({
        stoveType: watch('stoveType'),
        stoveNotes: watch('stoveNotes'),
      });
      if (!ok.success) {
        await trigger(['stoveType', 'stoveNotes']);
        return;
      }
    }
    if (stepIndex < STEP_LABELS.length - 1) {
      setStepIndex(stepIndex + 1);
    }
  };

  const goBack = () => {
    if (stepIndex > 0) setStepIndex(stepIndex - 1);
    else router.back();
  };

  const submitFinal = async () => {
    setSubmitError(null);
    const values = getValues();
    const parsed = fullSurveySchema.safeParse(values);
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      setSubmitError(first?.message ?? 'Check all steps');
      return;
    }
    try {
      // Stop auto-save first — prevents the debounced timer from reverting is_draft after completion.
      submitted.current = true;
      if (saveTimer.current) clearTimeout(saveTimer.current);

      await persistDraft(parsed.data);
      await markSurveyComplete(surveyId, parsed.data.householdName);
      await refreshCounts();
      setActiveSurvey(null, 0);
      setStepIndex(0);
      router.replace('/(tabs)/surveys');
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Could not save survey');
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-surface" edges={['bottom']}>
      <ScrollView 
        className="flex-1 px-4" 
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="pb-40"
      >
        <Text className="mb-2 mt-4 text-xs font-bold uppercase tracking-widest text-slate-400">
          Step {stepIndex + 1} of {STEP_LABELS.length} — {STEP_LABELS[stepIndex]}
        </Text>

        <FormProvider {...form}>
          {stepIndex === 0 ? (
            <View className="gap-6 pb-8 pt-2">
              <View className="gap-2">
                <Text className="text-sm font-bold text-slate-900 uppercase tracking-tight">Household name</Text>
                <TextInput
                  className="min-h-[60px] rounded-2xl border border-slate-100 bg-slate-50 px-5 text-lg font-medium text-slate-900 shadow-sm shadow-slate-100"
                  placeholder="Head of household name"
                  placeholderTextColor="#94a3b8"
                  value={watch('householdName')}
                  onChangeText={(t) => setValue('householdName', t, { shouldValidate: true })}
                />
                {formState.errors.householdName ? (
                  <Text className="px-1 text-xs font-semibold text-danger">{formState.errors.householdName.message}</Text>
                ) : null}
              </View>
              <AadhaarField control={form.control} disabled />
            </View>
          ) : null}

          {stepIndex === 1 ? (
            <View className="gap-6 pb-8 pt-2">
              <View className="rounded-3xl bg-slate-50 p-6 border border-slate-100">
                <Text className="text-base font-medium text-slate-600 leading-6">
                  Record the survey location. Use outdoors or near the doorway for a clear GPS fix.
                </Text>
              </View>
              
              {locError ? (
                <View className="flex-row items-center rounded-2xl bg-red-50 p-4 border border-red-100">
                   <Ionicons name="alert-circle-outline" size={18} color="#ef4444" />
                   <Text className="ml-2 text-sm font-medium text-red-700">{locError}</Text>
                </View>
              ) : null}

              <PrimaryButton
                label={locLoading ? 'Getting location…' : 'Capture GPS Position'}
                onPress={() => void captureLocation()}
                loading={locLoading}
              />
              
              <View className="flex-row items-center justify-center rounded-2xl border border-dashed border-slate-200 py-6">
                 <Ionicons name="location-outline" size={20} color="#94a3b8" />
                 <Text className="ml-2 text-sm font-bold text-slate-500 tabular-nums">
                   {watch('latitude').toFixed(6)} , {watch('longitude').toFixed(6)}
                 </Text>
              </View>
            </View>
          ) : null}

          {stepIndex === 2 ? (
            <View className="gap-6 pb-8 pt-2">
              <View className="rounded-3xl border border-slate-200 bg-slate-50 p-5">
                <Text className="text-sm font-bold text-slate-900 uppercase tracking-tight">Stove / cookstove</Text>
                <Text className="mt-2 text-sm font-medium leading-5 text-slate-600">
                  Stove type is not edited in this form. Cookstove details are captured in the beneficiary survey flow.
                </Text>
                <View className="mt-4 rounded-2xl border border-slate-200 bg-white px-4 py-3">
                  <Text className="text-xs font-bold uppercase tracking-widest text-slate-400">Fixed value</Text>
                  <Text className="mt-1 text-base font-semibold text-slate-700">{WIZARD_STOVE_TYPE_DISABLED_VALUE}</Text>
                </View>
              </View>

              <View className="gap-2 opacity-50">
                <Text className="text-sm font-bold text-slate-900 uppercase tracking-tight">Additional Notes</Text>
                <Text className="text-xs font-medium text-slate-500">Disabled — use beneficiary survey for notes.</Text>
                <TextInput
                  editable={false}
                  className="min-h-[120px] rounded-2xl border border-slate-100 bg-slate-100 px-5 py-4 text-base font-medium text-slate-500 shadow-sm shadow-slate-100"
                  multiline
                  textAlignVertical="top"
                  placeholder="—"
                  placeholderTextColor="#94a3b8"
                  value=""
                />
              </View>
            </View>
          ) : null}

          {stepIndex === 3 ? (
            <View className="gap-6 pb-8 pt-2">
              {!camPerm?.granted ? (
                <View className="rounded-3xl bg-slate-50 p-10 items-center justify-center border border-slate-100 border-dashed">
                  <Ionicons name="camera-outline" size={48} color="#cbd5e1" className="mb-4" />
                  <PrimaryButton label="Enable Camera Access" onPress={() => void requestCamPerm()} />
                </View>
              ) : (
                <View className="aspect-[4/3] w-full overflow-hidden rounded-3xl bg-slate-950 border-4 border-slate-100 shadow-xl">
                  <CameraView ref={camRef} style={{ flex: 1 }} facing="back" />
                </View>
              )}
              
              <PrimaryButton
                label={capturing ? 'Processing…' : 'Capture Survey Photo'}
                onPress={() => void takePhoto()}
                loading={capturing}
                disabled={!camPerm?.granted}
              />
              
              {watch('photoUri') ? (
                <View className="rounded-3xl overflow-hidden border border-slate-100 shadow-sm">
                   <Image source={{ uri: watch('photoUri') }} className="h-64 w-full" resizeMode="cover" />
                </View>
              ) : null}
              
              {submitError ? (
                <View className="flex-row items-center rounded-2xl bg-red-50 p-4 border border-red-100">
                   <Ionicons name="alert-circle-outline" size={18} color="#ef4444" />
                   <Text className="ml-2 text-sm font-semibold text-red-700">{submitError}</Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </FormProvider>
      </ScrollView>

      {/* Floating Action Bar above the Tab Bar */}
      <View 
        className="absolute bottom-[104px] left-5 right-5 z-20 flex-row gap-3 rounded-3xl bg-white/95 p-4 border border-slate-100 shadow-2xl" 
        style={{ elevation: 12, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 10 }}
      >
        <View className="flex-1">
          <PrimaryButton label="Cancel" onPress={goBack} variant="secondary" />
        </View>
        <View className="flex-[2]">
          {stepIndex === STEP_LABELS.length - 1 ? (
            <PrimaryButton label="Complete Survey" onPress={() => void submitFinal()} />
          ) : (
            <PrimaryButton
              label="Continue"
              onPress={() => void goNext()}
              loading={stepIndex === 0 && aadharCheckPending}
              disabled={stepIndex === 0 && aadharCheckPending}
            />
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}
