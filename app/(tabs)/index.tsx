import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ReferenceBeneficiaryPanel } from '@/components/ReferenceBeneficiaryPanel';

export default function DashboardScreen() {
  return (
    <SafeAreaView className="flex-1 bg-surface" edges={['bottom']}>
      <View className="flex-1">
        <ReferenceBeneficiaryPanel />
      </View>
    </SafeAreaView>
  );
}
