import { useRouter } from 'expo-router';
import { useState, useCallback } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Text,
  TextInput,
  View,
  TouchableOpacity,
  ActivityIndicator,
  TouchableWithoutFeedback,
  Keyboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import Animated, { FadeInUp, FadeInDown } from 'react-native-reanimated';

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
  const [showPassword, setShowPassword] = useState(false);

  const onSignIn = async () => {
    if (!email || !password) {
      setError('Please fill in all fields');
      return;
    }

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
    } catch (err) {
      setError('An unexpected error occurred. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const dismissKeyboard = useCallback(() => {
    Keyboard.dismiss();
  }, []);

  return (
    <SafeAreaView className="flex-1 bg-surface">
      <TouchableWithoutFeedback onPress={dismissKeyboard}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          className="flex-1 px-8">
          <View className="flex-1 justify-center">
            {/* Logo and Header Section */}
            <Animated.View 
              entering={FadeInDown.delay(200).duration(1000).springify()}
              className="mb-12 items-center">
              <View className="h-20 w-20 items-center justify-center rounded-3xl bg-brand/10 shadow-sm">
                <MaterialCommunityIcons name="fire" size={48} color="#0d9488" />
              </View>
              <Text className="mt-6 text-4xl font-extrabold tracking-tight text-slate-900">
                Stove<Text className="text-brand">Track</Text>
              </Text>
              <Text className="mt-2 text-center text-slate-500 text-lg font-medium leading-6">
                Field Survey Ecosystem
              </Text>
            </Animated.View>

            {/* Login Card */}
            <Animated.View 
              entering={FadeInUp.delay(400).duration(1000).springify()}
              className="rounded-3xl bg-white p-6 shadow-xl shadow-slate-200">
              
              <View className="gap-6">
                {/* Email Input */}
                <View className="gap-2">
                  <Text className="ml-1 text-sm font-semibold text-slate-700 uppercase tracking-wider">Email Address</Text>
                  <View className="relative flex-row items-center">
                    <View className="absolute left-4 z-10">
                      <Ionicons name="mail-outline" size={20} color="#64748b" />
                    </View>
                    <TextInput
                      className="flex-1 min-h-[58px] rounded-2xl border border-slate-200 bg-slate-50 pl-12 pr-4 text-slate-900 text-base"
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="email-address"
                      placeholder="name@organization.com"
                      placeholderTextColor="#94a3b8"
                      value={email}
                      onChangeText={setEmail}
                    />
                  </View>
                </View>

                {/* Password Input */}
                <View className="gap-2">
                  <Text className="ml-1 text-sm font-semibold text-slate-700 uppercase tracking-wider">Password</Text>
                  <View className="relative flex-row items-center">
                    <View className="absolute left-4 z-10">
                      <Ionicons name="lock-closed-outline" size={20} color="#64748b" />
                    </View>
                    <TextInput
                      className="flex-1 min-h-[58px] rounded-2xl border border-slate-200 bg-slate-50 pl-12 pr-12 text-slate-900 text-base"
                      autoCapitalize="none"
                      autoCorrect={false}
                      secureTextEntry={!showPassword}
                      placeholder="••••••••"
                      placeholderTextColor="#94a3b8"
                      value={password}
                      onChangeText={setPassword}
                    />
                    <TouchableOpacity 
                      onPress={() => setShowPassword(!showPassword)}
                      className="absolute right-4 z-10 px-1">
                      <Ionicons 
                        name={showPassword ? "eye-off-outline" : "eye-outline"} 
                        size={20} 
                        color="#64748b" 
                      />
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Error Banner */}
                {error && (
                  <Animated.View 
                    entering={FadeInDown}
                    className="flex-row items-center gap-2 rounded-xl bg-danger/10 p-4 border border-danger/20">
                    <Ionicons name="alert-circle" size={18} color="#dc2626" />
                    <Text className="flex-1 text-sm font-medium text-danger">{error}</Text>
                  </Animated.View>
                )}

                {/* Sign In Button */}
                <TouchableOpacity
                  onPress={onSignIn}
                  disabled={submitting}
                  activeOpacity={0.8}
                  className={`min-h-[58px] w-full items-center justify-center rounded-2xl bg-brand shadow-lg shadow-brand/30 ${submitting ? 'opacity-70' : ''}`}>
                  {submitting ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <View className="flex-row items-center gap-2">
                      <Text className="text-lg font-bold text-white">Sign In</Text>
                      <Ionicons name="arrow-forward" size={18} color="white" />
                    </View>
                  )}
                </TouchableOpacity>

                <TouchableOpacity className="items-center py-2">
                  <Text className="text-brand font-semibold text-sm">Forgot password?</Text>
                </TouchableOpacity>
              </View>
            </Animated.View>

          </View>
        </KeyboardAvoidingView>
      </TouchableWithoutFeedback>
    </SafeAreaView>
  );
}
