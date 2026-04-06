import FontAwesome from '@expo/vector-icons/FontAwesome';
import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import 'react-native-reanimated';

import { APP_NAV_TITLE } from '@/constants/appNav';
import { OfflineBanner } from '@/components/OfflineBanner';
import { usePendingSurveyCounts } from '@/hooks/usePendingSurveyCounts';
import { initLocalDatabase } from '@/lib/db';
import { loadPersistedSession, rememberLegacyUserIfNeeded } from '@/lib/localAuth';
import { useAuthStore } from '@/store/authStore';

import { useColorScheme } from '@/components/useColorScheme';

import '../global.css';

export { ErrorBoundary } from 'expo-router';

SplashScreen.preventAutoHideAsync();

function PendingCountsAndBanner() {
  usePendingSurveyCounts();
  return <OfflineBanner />;
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
    ...FontAwesome.font,
  });
  const [dbReady, setDbReady] = useState(false);
  const setReady = useAuthStore((s) => s.setReady);
  const setSession = useAuthStore((s) => s.setSession);
  const colorScheme = useColorScheme();

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) SplashScreen.hideAsync();
  }, [loaded]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await initLocalDatabase();
      } catch (e) {
        console.error('[StoveTrack] SQLite init failed', e);
      }
      let restored = null as Awaited<ReturnType<typeof loadPersistedSession>>;
      try {
        restored = await loadPersistedSession();
      } catch (e) {
        console.warn('[StoveTrack] Session restore failed', e);
      }
      if (cancelled) return;
      if (restored) {
        setSession(restored);
        try {
          await rememberLegacyUserIfNeeded(restored);
        } catch (e) {
          console.warn('[StoveTrack] Legacy user link failed', e);
        }
      }
      setDbReady(true);
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [setReady, setSession]);

  if (!loaded || !dbReady) {
    return null;
  }

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <View className="flex-1">
        <PendingCountsAndBanner />
        <Stack>
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="login" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen
            name="beneficiary/detail"
            options={{
              headerTitle: APP_NAV_TITLE,
              headerBackTitle: 'Back',
              headerTintColor: '#0d9488',
            }}
          />
        </Stack>
      </View>
    </ThemeProvider>
  );
}
