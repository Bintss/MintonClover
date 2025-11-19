// app/_layout.tsx (최종: 웹 아이콘 깨짐 해결 - CDN 방식)

import { Ionicons } from '@expo/vector-icons';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import React, { useEffect } from 'react';
import { Platform } from 'react-native';

// 폰트 로드 전에는 스플래시 화면 유지
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  // 1. 앱(Native)을 위한 로컬 폰트 로드
  const [loaded, error] = useFonts({
    ...Ionicons.font,
  });

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  return (
    <>
      {/* 🔥 [웹 전용] 아이콘 폰트 강제 로드 (CDN 사용) */}
      {Platform.OS === 'web' && (
        <style type="text/css">{`
          @font-face {
            font-family: 'Ionicons';
            src: url('https://cdn.jsdelivr.net/npm/react-native-vector-icons@10.0.0/Fonts/Ionicons.ttf') format('truetype');
          }
        `}</style>
      )}

      <Stack>
        <Stack.Screen 
          name="index" 
          options={{ title: '로그인', headerShown: false }} 
        />
        <Stack.Screen 
          name="signup" 
          options={{ title: '회원가입', headerShown: true }} 
        />
        <Stack.Screen 
          name="pending" 
          options={{ headerShown: false }} 
        />
        
        {/* (main) 그룹 */}
        <Stack.Screen 
          name="(main)" 
          options={{ headerShown: false }} 
        />
      </Stack>
    </>
  );
}