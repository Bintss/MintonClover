// app/_layout.tsx (최종: event-detail 공개 접근 허용 버전)

import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import React, { useEffect } from 'react';

// 스플래시 자동 숨김 방지
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  
  useEffect(() => {
    // 앱이 준비되면 스플래시 화면 숨기기
    SplashScreen.hideAsync();
  }, []);

  return (
    <Stack>
      {/* === 공개 접근 가능 페이지 (로그인/가입 등) === */}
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
      
      {/* 🔥 [핵심 수정] (main) 그룹 내의 특정 페이지를 공개적으로 접근 허용하기 
        이 설정을 추가하면, '(main)/_layout.tsx'의 인증 가드를 우회하여 
        이 페이지에 직접 접근할 수 있게 됩니다.
      */}
      <Stack.Screen 
        name="(main)/event-detail" 
        options={{ 
          headerShown: false,
        }} 
      />

      {/* === 보호된 페이지 그룹 (로그인 필요) === 
        이 그룹 내의 다른 페이지들은 (main)/_layout.tsx의 인증 로직을 따릅니다.
      */}
      <Stack.Screen 
        name="(main)" 
        options={{ headerShown: false }} 
      />
    </Stack>
  );
}