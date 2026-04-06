import { Ionicons } from '@expo/vector-icons';
import { Redirect, Tabs } from 'expo-router';
import React from 'react';
import { Platform } from 'react-native';

import { APP_NAV_TITLE } from '@/constants/appNav';
import { useAuthStore } from '@/store/authStore';
import { useClientOnlyValue } from '@/components/useClientOnlyValue';
import { useColorScheme } from '@/components/useColorScheme';

function TabIcon(props: { name: React.ComponentProps<typeof Ionicons>['name']; color: string }) {
  return <Ionicons size={24} style={{ marginBottom: -2 }} {...props} />;
}

export default function TabLayout() {
  const colorScheme = useColorScheme();
  const session = useAuthStore((s) => s.session);
  const ready = useAuthStore((s) => s.ready);

  if (!ready) return null;
  if (!session) {
    return <Redirect href="/login" />;
  }

  const isDark = colorScheme === 'dark';
  const tint = isDark ? '#fff' : '#0d9488';

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: tint,
        tabBarInactiveTintColor: isDark ? '#888' : '#94a3b8',
        headerShown: useClientOnlyValue(false, true),
        tabBarLabelStyle: { fontSize: 10, fontWeight: '700', marginBottom: 6 },
        tabBarStyle: { 
          position: 'absolute',
          marginHorizontal:20,
          bottom: 24,
          left: 20,
          right: 20,
          height: 68,
          borderRadius: 24,
          backgroundColor: isDark ? '#1e293b' : '#ffffff',
          borderTopWidth: 0,
          paddingTop: 8,
          paddingBottom: Platform.OS === 'ios' ? 0 : 4,
          elevation: 10,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 8 },
          shadowOpacity: 0.12,
          shadowRadius: 15,
        },
        headerTitle: APP_NAV_TITLE,
        headerStyle: {
          backgroundColor: isDark ? '#1e293b' : '#fff',
          elevation: 0,
          shadowOpacity: 0,
          borderBottomWidth: 1,
          borderBottomColor: isDark ? '#334155' : '#f1f5f9',
        },
        headerTitleStyle: {
          fontSize: 18,
          fontWeight: '800',
          color: isDark ? '#f8fafc' : '#0f172a',
        },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          tabBarLabel: 'Dashboard',
          tabBarIcon: ({ color, focused }) => <TabIcon name={focused ? "grid" : "grid-outline"} color={color} />,
        }}
      />
      <Tabs.Screen
        name="surveys"
        options={{
          tabBarLabel: 'Surveys',
          tabBarIcon: ({ color, focused }) => <TabIcon name={focused ? "list" : "list-outline"} color={color} />,
        }}
      />
      <Tabs.Screen
        name="new-survey"
        options={{
          tabBarLabel: 'New survey',
          href: null,
        }}
      />
      <Tabs.Screen
        name="sync"
        options={{
          tabBarLabel: 'Sync',
          tabBarIcon: ({ color, focused }) => <TabIcon name={focused ? "sync" : "sync-outline"} color={color} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          tabBarLabel: 'Profile',
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name={focused ? 'person' : 'person-outline'} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
