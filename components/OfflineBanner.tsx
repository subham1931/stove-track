import { View, Text } from 'react-native';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';

export function OfflineBanner() {
  const { isConnected } = useNetworkStatus();
  if (isConnected) return null;
  return (
    <View className="bg-amber-500 px-4 py-2">
      <Text className="text-center text-base font-semibold text-white">Offline — data saves on device</Text>
    </View>
  );
}
