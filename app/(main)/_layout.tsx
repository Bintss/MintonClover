// app/(main)/_layout.tsx

import { Tabs } from 'expo-router';
import React from 'react';
import { Text } from 'react-native';

export default function MainTabLayout() {
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: '#4A90E2', headerShown: false }}>
      <Tabs.Screen
        name="home"
        options={{
          title: '홈',
          // 🔥 Ionicons 대신 텍스트(이모지) 사용
          tabBarIcon: ({ color }) => <Text style={{ fontSize: 24, color }}>🏠</Text>,
        }}
      />
      <Tabs.Screen
        name="notice"
        options={{
          title: '공지사항',
          tabBarIcon: ({ color }) => <Text style={{ fontSize: 24, color }}>📢</Text>,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: '내 프로필',
          tabBarIcon: ({ color }) => <Text style={{ fontSize: 24, color }}>👤</Text>,
        }}
      />

      <Tabs.Screen name="event-detail" options={{ href: null }} />
      <Tabs.Screen name="admin-create" options={{ href: null }} />
      <Tabs.Screen name="admin-members" options={{ href: null }} />
      <Tabs.Screen name="admin-matching" options={{ href: null }} />
      <Tabs.Screen name="admin-notice-write" options={{ href: null }} />
      <Tabs.Screen name="create-lightning" options={{ href: null }} />
    </Tabs>
  );
}