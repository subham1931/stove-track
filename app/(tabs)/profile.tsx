import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, Text, View, TouchableOpacity, Share } from 'react-native';
import Animated, { FadeInDown, FadeInRight } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { clearPersistedSession } from '@/lib/localAuth';
import { useAuthStore } from '@/store/authStore';

export default function ProfileScreen() {
  const router = useRouter();
  const session = useAuthStore((s) => s.session);
  const setSession = useAuthStore((s) => s.setSession);

  const email = session?.user.email?.trim() ?? '';
  const displayName = session?.user.displayName?.trim() || email.split('@')[0] || 'Field Agent';
  const initials = displayName
    .split(/[\s.@]/)
    .filter(Boolean)
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const signOut = async () => {
    await clearPersistedSession();
    setSession(null);
    router.replace('/login');
  };

  const onShare = async () => {
    try {
      await Share.share({
        message: 'Download StoveTrack for digital cookstove field surveys.',
      });
    } catch (error) {
      console.log(error);
    }
  };

  const MenuItem = ({ icon, label, onPress, color = '#64748b', isLast = false, rightElement }: any) => (
    <Pressable
      onPress={onPress}
      className={`flex-row items-center justify-between py-4 ${!isLast ? 'border-b border-slate-50' : ''}`}>
      <View className="flex-row items-center flex-1">
        <View className="mr-4 h-10 w-10 items-center justify-center rounded-xl bg-slate-50">
          <Ionicons name={icon} size={20} color={color} />
        </View>
        <Text className="text-base font-semibold text-slate-700">{label}</Text>
      </View>
      {rightElement || <Ionicons name="chevron-forward" size={18} color="#cbd5e1" />}
    </Pressable>
  );

  return (
    <SafeAreaView className="flex-1 bg-surface" edges={['top']}>
      <ScrollView 
        className="flex-1" 
        contentContainerClassName="px-6 pt-4 pb-12"
        showsVerticalScrollIndicator={false}
      >
        {/* Profile Header */}
        <Animated.View 
          entering={FadeInDown.delay(200).duration(800).springify()}
          className="items-center mb-10">
          <View className="relative">
            <View className="h-28 w-28 items-center justify-center rounded-[40px] bg-brand shadow-2xl shadow-brand/40">
              <Text className="text-4xl font-extrabold text-white tracking-widest">{initials}</Text>
            </View>
            <View className="absolute bottom-1 right-1 h-8 w-8 items-center justify-center rounded-full bg-white border-4 border-surface">
              <View className="h-3 w-3 rounded-full bg-teal-500 animate-pulse" />
            </View>
          </View>
          
          <Text className="mt-6 text-3xl font-extrabold text-slate-900 tracking-tight">{displayName}</Text>
          <View className="mt-2 flex-row items-center rounded-full bg-white px-4 py-1.5 border border-slate-100 shadow-sm">
             <MaterialCommunityIcons name="shield-check" size={16} color="#0d9488" />
             <Text className="ml-2 text-xs font-bold text-slate-500 uppercase tracking-widest">Active Session</Text>
          </View>
        </Animated.View>

        {/* Account Section */}
        <Animated.View 
          entering={FadeInDown.delay(400).duration(800).springify()}
          className="mb-8">
          <Text className="mb-4 ml-1 text-xs font-bold uppercase tracking-[2px] text-slate-400">Account Access</Text>
          <View className="rounded-3xl bg-white p-5 shadow-sm shadow-slate-200 border border-slate-50">
            <MenuItem 
              icon="mail-outline" 
              label="Email" 
              color="#0d9488"
              rightElement={<Text className="text-sm font-medium text-slate-400">{email}</Text>}
              isLast
            />
          </View>
        </Animated.View>

        {/* Settings & Support */}
        <Animated.View 
          entering={FadeInDown.delay(600).duration(800).springify()}
          className="mb-8">
          <Text className="mb-4 ml-1 text-xs font-bold uppercase tracking-[2px] text-slate-400">Preference & Support</Text>
          <View className="rounded-3xl bg-white p-5 shadow-sm shadow-slate-200 border border-slate-50">
            <MenuItem icon="notifications-outline" label="Notifications" />
            <MenuItem icon="share-outline" label="Share App" onPress={onShare} />
            <MenuItem icon="help-circle-outline" label="Help & Feedback" />
            <MenuItem icon="information-circle-outline" label="About StoveTrack" isLast />
          </View>
        </Animated.View>

        {/* Danger Zone */}
        <Animated.View 
           entering={FadeInDown.delay(800).duration(800).springify()}
           className="mt-4">
          <TouchableOpacity 
            onPress={() => void signOut()}
            activeOpacity={0.7}
            className="flex-row items-center justify-center rounded-[24px] bg-red-50 border border-red-100 py-4 shadow-sm"
          >
            <Ionicons name="log-out-outline" size={22} color="#ef4444" />
            <Text className="ml-3 text-lg font-bold text-red-600">Sign Out</Text>
          </TouchableOpacity>
          
          <View className="mt-10 items-center opacity-30">
             <MaterialCommunityIcons name="fire" size={24} color="#64748b" />
             <Text className="mt-2 text-[10px] font-bold text-slate-500 uppercase tracking-[4px]">StoveTrack v1.0.4</Text>
          </View>
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}
