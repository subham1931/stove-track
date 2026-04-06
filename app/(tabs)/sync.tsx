import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { deleteFailedSurvey, listFailedSync, listPendingSync } from '@/lib/surveyRepository';
import type { LocalSurveyRow } from '@/lib/types';
import { useAuthStore } from '@/store/authStore';
import { useSyncStore } from '@/store/syncStore';

export default function SyncScreen() {
  const userId = useAuthStore((s) => s.session?.user?.id ?? '');
  const userEmail = useAuthStore((s) => s.session?.user?.email ?? '');
  const { isConnected } = useNetworkStatus();
  const pendingCount = useSyncStore((s) => s.pendingCount);
  const failedCount = useSyncStore((s) => s.failedCount);
  const isSyncing = useSyncStore((s) => s.isSyncing);
  const lastSyncAt = useSyncStore((s) => s.lastSyncAt);
  const lastError = useSyncStore((s) => s.lastError);
  const runSync = useSyncStore((s) => s.runSync);
  const refreshCounts = useSyncStore((s) => s.refreshCounts);

  const [pendingRows, setPendingRows] = useState<LocalSurveyRow[]>([]);
  const [failedRows, setFailedRows] = useState<LocalSurveyRow[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadLists = useCallback(async () => {
    const [p, f] = await Promise.all([listPendingSync(), listFailedSync()]);
    setPendingRows(p);
    setFailedRows(f);
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([refreshCounts(), loadLists()]);
    setRefreshing(false);
  }, [refreshCounts, loadLists]);

  useEffect(() => {
    void loadLists();
  }, [loadLists, pendingCount, failedCount]);

  const manualSync = async () => {
    if (!userId || !isConnected || isSyncing) return;
    await runSync(userId, userEmail);
    await loadLists();
  };

  const confirmDeleteFailed = (item: LocalSurveyRow) => {
    Alert.alert(
      'Delete failed survey?',
      `This will permanently delete "${item.household_name || 'this survey'}" from this device. The data cannot be recovered.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteFailedSurvey(item.id);
            await Promise.all([refreshCounts(), loadLists()]);
          },
        },
      ]
    );
  };

  return (
    <View className="flex-1 bg-white">
      <ScrollView
        className="flex-1"
        contentContainerClassName="px-5 pt-4 pb-40"
        showsVerticalScrollIndicator={false}
        refreshControl={
           <RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor="#0d9488" />
        }
      >
        {/* Connection Status Card */}
        <View className="mb-6 flex-row items-center rounded-3xl bg-slate-50 border border-slate-100 p-4">
          <View className={`h-10 w-10 items-center justify-center rounded-2xl ${isConnected ? 'bg-teal-100' : 'bg-red-100'}`}>
             <Ionicons name={isConnected ? "wifi" : "wifi-outline"} size={20} color={isConnected ? "#0d9488" : "#ef4444"} />
          </View>
          <View className="ml-4 flex-1">
            <Text className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Network State</Text>
            <Text className={`text-sm font-bold ${isConnected ? 'text-teal-700' : 'text-red-700'}`}>
              {isConnected ? 'Fully Connected' : 'Offline Mode'}
            </Text>
          </View>
          {!isConnected && (
            <Ionicons name="cloud-offline-outline" size={24} color="#fca5a5" />
          )}
        </View>

        {/* Sync Stats Grid */}
        <View className="mb-8 flex-row gap-4">
          <View className="flex-1 rounded-[32px] bg-slate-900 p-5 shadow-lg shadow-slate-300">
            <View className="mb-4 h-10 w-10 items-center justify-center rounded-2xl bg-white/10">
               <Ionicons name="cloud-upload-outline" size={20} color="white" />
            </View>
            <Text className="text-3xl font-bold text-white tabular-nums">{pendingCount}</Text>
            <Text className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-1">Pending</Text>
          </View>
          
          <View className="flex-1 rounded-[32px] bg-white border border-slate-100 p-5 shadow-sm shadow-slate-100">
            <View className="mb-4 h-10 w-10 items-center justify-center rounded-2xl bg-red-50">
               <Ionicons name="alert-circle-outline" size={20} color="#ef4444" />
            </View>
            <Text className="text-3xl font-bold text-slate-900 tabular-nums">{failedCount}</Text>
            <Text className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-1">Errors</Text>
          </View>
        </View>

        {/* Sync Actions */}
        <View className="mb-8 flex-row gap-3">
          <Pressable
            disabled={!userId || !isConnected || isSyncing}
            onPress={() => void manualSync()}
            className={`flex-[2] flex-row items-center justify-center rounded-3xl py-4 shadow-sm ${
              !isConnected || !userId ? 'bg-slate-100 opacity-60' : 'bg-brand'
            }`}
          >
             {isSyncing ? (
               <Text className="text-base font-bold text-teal-100 mr-2">Uploading...</Text>
             ) : (
               <>
                <Ionicons name="sync" size={20} color="white" className="mr-2" />
                <Text className="text-base font-bold text-white">Sync Records</Text>
               </>
             )}
          </Pressable>

          <Pressable
            onPress={() => void onRefresh()}
            className="flex-1 items-center justify-center rounded-3xl bg-slate-50 border border-slate-100"
          >
             <Ionicons name="refresh" size={20} color="#64748b" />
          </Pressable>
        </View>

        {/* Sync Events History/Detail */}
        <Text className="mb-4 text-[10px] font-bold uppercase tracking-[2px] text-slate-400">Sync Status Information</Text>
        <View className="mb-8 rounded-3xl border border-slate-100 bg-white p-5">
           <View className="flex-row items-start mb-4">
              <Ionicons name="time-outline" size={16} color="#94a3b8" />
              <View className="ml-3">
                 <Text className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Last Sync Attempt</Text>
                 <Text className="text-sm font-medium text-slate-700 mt-0.5">{lastSyncAt || 'No attempts made yet'}</Text>
              </View>
           </View>
           {lastError ? (
             <View className="flex-row items-start pt-4 border-t border-slate-50">
                <Ionicons name="bug-outline" size={16} color="#ef4444" />
                <View className="ml-3">
                   <Text className="text-[10px] font-bold uppercase tracking-widest text-red-400">Last Error Summary</Text>
                   <Text className="text-sm font-medium text-red-600 mt-0.5">{lastError}</Text>
                </View>
             </View>
           ) : null}
        </View>

        {/* Failed Survey List */}
        {failedRows.length > 0 && (
          <>
            <Text className="mb-4 text-[10px] font-bold uppercase tracking-[2px] text-slate-400">Failed Record Details</Text>
            <View className="mb-8">
              {failedRows.map((item) => (
                <View key={item.id} className="mb-3 rounded-2xl bg-red-50/50 border border-red-100 p-4">
                  <View className="flex-row items-center justify-between">
                     <Text className="text-sm font-bold text-slate-900 flex-1" numberOfLines={1}>{item.household_name || 'Anonymous'}</Text>
                     <Pressable
                       onPress={() => confirmDeleteFailed(item)}
                       hitSlop={8}
                       className="ml-2 h-8 w-8 items-center justify-center rounded-full bg-red-100 active:bg-red-200"
                     >
                       <Ionicons name="trash-outline" size={16} color="#dc2626" />
                     </Pressable>
                  </View>
                  <Text className="text-[10px] font-mono font-medium text-slate-400 mt-1">ID: {item.id.slice(0, 8)}</Text>
                  <Text className="mt-1 text-xs text-red-700 leading-4">{item.sync_error}</Text>
                </View>
              ))}
            </View>
          </>
        )}

        {/* Pending Detail Info */}
        {pendingRows.length > 0 && (
          <>
             <Text className="mb-4 text-[10px] font-bold uppercase tracking-[2px] text-slate-400">Pending Upload Queue</Text>
             <View className="rounded-3xl bg-slate-50 p-5">
                {pendingRows.slice(0, 5).map((p, i) => (
                   <View key={p.id} className={`flex-row items-center py-2 ${i > 0 ? 'border-t border-slate-100' : ''}`}>
                      <View className="h-1.5 w-1.5 rounded-full bg-teal-400 mr-3" />
                      <Text className="text-xs font-semibold text-slate-600 flex-1">{p.household_name || 'Unnamed Record'}</Text>
                      <Text className="text-[10px] font-mono text-slate-400">{p.id.slice(0, 8)}</Text>
                   </View>
                ))}
                {pendingRows.length > 5 && (
                  <Text className="mt-2 text-[10px] font-bold text-center text-slate-400 italic">+ {pendingRows.length - 5} more records</Text>
                )}
             </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}
