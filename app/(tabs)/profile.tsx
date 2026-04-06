import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { clearPersistedSession } from '@/lib/localAuth';
import { useAuthStore } from '@/store/authStore';

export default function ProfileScreen() {
  const router = useRouter();
  const session = useAuthStore((s) => s.session);
  const setSession = useAuthStore((s) => s.setSession);

  const email = session?.user.email?.trim() ?? '';
  const displayName = session?.user.displayName?.trim() || email || 'Field agent';
  const userId = session?.user.id ?? '';
  const signedInViaApi = session?.authSource === 'api';
  const initials = displayName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);

  const signOut = async () => {
    await clearPersistedSession();
    setSession(null);
    router.replace('/login');
  };

  return (
    <View className="flex-1 bg-white">
      <ScrollView 
        className="flex-1" 
        contentContainerClassName="px-5 pt-8 pb-40"
        showsVerticalScrollIndicator={false}
      >
        <View className="items-center mb-8">
          <View className="h-24 w-24 items-center justify-center rounded-[40px] bg-brand border-4 border-teal-50 shadow-xl shadow-brand/20">
            <Text className="text-3xl font-bold text-white">{initials}</Text>
          </View>
          <Text className="mt-4 text-2xl font-bold text-slate-900">{displayName}</Text>
          <View className="mt-2 flex-row items-center rounded-full bg-slate-50 px-3 py-1 border border-slate-100">
             <View className="h-2 w-2 rounded-full bg-teal-500 mr-2" />
             <Text className="text-xs font-bold text-slate-500 uppercase tracking-widest">Active Session</Text>
          </View>
        </View>

        <Text className="mb-3 text-[10px] font-bold uppercase tracking-[2px] text-slate-400">Account Details</Text>
        <View className="mb-8 rounded-[32px] border border-slate-100 bg-white p-6 shadow-sm shadow-slate-100">
          
          <View className="mb-6 flex-row items-center">
            <View className="mr-4 h-10 w-10 items-center justify-center rounded-2xl bg-slate-50">
               <Ionicons name="mail-outline" size={20} color="#64748b" />
            </View>
            <View className="flex-1">
              <Text className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Email Address</Text>
              <Text className="mt-0.5 text-base font-semibold text-slate-800" selectable>
                {email || 'Not specified'}
              </Text>
            </View>
          </View>

          <View className="mb-6 flex-row items-center">
            <View className="mr-4 h-10 w-10 items-center justify-center rounded-2xl bg-slate-50">
               <Ionicons name="finger-print-outline" size={20} color="#64748b" />
            </View>
            <View className="flex-1">
              <Text className="text-[10px] font-bold uppercase tracking-widest text-slate-400">User Sequence ID</Text>
              <Text className="mt-0.5 font-mono text-xs font-medium text-slate-500" selectable>
                {userId || '—'}
              </Text>
            </View>
          </View>

          <View className="flex-row items-start">
            <View className="mr-4 h-10 w-10 items-center justify-center rounded-2xl bg-slate-50">
               <Ionicons name="shield-checkmark-outline" size={20} color="#64748b" />
            </View>
            <View className="flex-1">
              <Text className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Privacy Mode</Text>
              <Text className="mt-1 text-xs leading-5 font-medium text-slate-500">
                {signedInViaApi
                  ? 'You signed in with your survey server account. Sign-out clears the session on this device only.'
                  : 'Your password and sensitive data are processed locally on this device. Sign-out will securely clear the session cache.'}
              </Text>
            </View>
          </View>
        </View>

        <Pressable 
          onPress={() => void signOut()}
          className="flex-row items-center justify-center rounded-3xl bg-red-50 border border-red-100 py-4 active:bg-red-100"
        >
          <Ionicons name="log-out-outline" size={20} color="#ef4444" className="mr-2" />
          <Text className="text-base font-bold text-red-600">Sign Out</Text>
        </Pressable>
        
        <View className="mt-12 items-center">
           <Text className="text-[10px] font-bold text-slate-300 uppercase tracking-[4px]">StoveTrack v1.0.4</Text>
        </View>
      </ScrollView>
    </View>
  );
}
