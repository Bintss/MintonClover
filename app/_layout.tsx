// app/_layout.tsx (최종: 폰트 로딩 제거 버전)

import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import React, { useEffect } from 'react';

// 폰트 로딩 로직이 사라졌으므로 바로 스플래시 숨김
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  
  useEffect(() => {
    // 앱이 켜지자마자 스플래시 화면 숨기기
    SplashScreen.hideAsync();
  }, []);

  return (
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
  );
}