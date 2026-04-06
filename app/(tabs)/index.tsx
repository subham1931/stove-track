import { useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ReferenceBeneficiaryPanel } from '@/components/ReferenceBeneficiaryPanel';

export default function DashboardScreen() {
  const router = useRouter();
  return (
    <SafeAreaView className="flex-1 bg-surface" edges={['bottom']}>
      <View className="flex-row items-center justify-end border-b border-slate-100 bg-white px-5 py-2">
        <Pressable
          onPress={() => router.push('/(tabs)/new-survey')}
          className="rounded-full bg-teal-50 px-3 py-1.5 active:opacity-80">
          <Text className="text-xs font-bold text-brand">Full survey</Text>
        </Pressable>
      </View>
      <View className="flex-1">
        <ReferenceBeneficiaryPanel />
      </View>
    </SafeAreaView>
  );
}
