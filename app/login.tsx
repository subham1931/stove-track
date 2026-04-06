import { useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/PrimaryButton';
import { persistSession } from '@/lib/localAuth';
import { signInWithSurveyApi } from '@/lib/surveyApi';
import { useAuthStore } from '@/store/authStore';

export default function LoginScreen() {
  const router = useRouter();
  const setSession = useAuthStore((s) => s.setSession);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const onSignIn = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const result = await signInWithSurveyApi(email, password);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setSession(result.session);
      await persistSession(result.session);
      router.replace('/(tabs)');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-surface">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1 justify-center px-6">
        <Text className="mb-2 text-3xl font-bold text-slate-900">StoveTrack</Text>
        <Text className="mb-1 text-lg text-muted">Field survey — cookstove & household</Text>
        <Text className="mb-8 text-sm text-slate-600">
          Sign in to this device. Your session stays active until you sign out from Profile.
        </Text>

        <View className="gap-4">
          <View className="gap-1">
            <Text className="text-base font-medium text-slate-800">Email</Text>
            <TextInput
              className="min-h-[56px] rounded-xl border border-slate-300 bg-white px-4 text-lg text-slate-900"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              autoComplete="email"
              textContentType="emailAddress"
              placeholder="you@example.com"
              value={email}
              onChangeText={setEmail}
            />
          </View>
          <View className="gap-1">
            <Text className="text-base font-medium text-slate-800">Password</Text>
            <TextInput
              className="min-h-[56px] rounded-xl border border-slate-300 bg-white px-4 text-lg text-slate-900"
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
              autoComplete="password"
              textContentType="password"
              placeholder="At least 6 characters"
              value={password}
              onChangeText={setPassword}
            />
          </View>
          {error ? <Text className="text-sm font-semibold text-danger">{error}</Text> : null}
          <Text className="text-sm text-muted">
            Sign in with your StoveTrack / survey server account. Your session is stored on this device until you sign
            out.
          </Text>
          <PrimaryButton label="Sign in" onPress={() => void onSignIn()} loading={submitting} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
