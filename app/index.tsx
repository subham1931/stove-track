import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { useAuthStore } from '@/store/authStore';

export default function Index() {
  const ready = useAuthStore((s) => s.ready);
  const session = useAuthStore((s) => s.session);

  if (!ready) {
    return (
      <View className="flex-1 items-center justify-center bg-surface">
        <ActivityIndicator size="large" color="#0d9488" />
      </View>
    );
  }

  if (session) {
    return <Redirect href="/(tabs)" />;
  }
  return <Redirect href="/login" />;
}
