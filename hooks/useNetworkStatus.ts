import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { useEffect, useState } from 'react';

export function useNetworkStatus(): { isConnected: boolean; isInternetReachable: boolean | null } {
  const [state, setState] = useState<NetInfoState | null>(null);

  useEffect(() => {
    const unsub = NetInfo.addEventListener(setState);
    return () => unsub();
  }, []);

  const connected = state?.isConnected === true;
  const reachable = state?.isInternetReachable;

  return {
    isConnected: connected && reachable !== false,
    isInternetReachable: reachable ?? null,
  };
}
