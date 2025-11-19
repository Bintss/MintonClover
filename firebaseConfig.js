import ReactNativeAsyncStorage from "@react-native-async-storage/async-storage";
import { initializeApp } from "firebase/app";
import { getAuth, getReactNativePersistence, initializeAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { Platform } from "react-native";

const firebaseConfig = {
  apiKey: "AIzaSyA4Yn5XkuNQQYgSHY7DKaG1CBMIXPXwNEM",
  authDomain: "mintonclover.firebaseapp.com",
  projectId: "mintonclover",
  storageBucket: "mintonclover.firebasestorage.app",
  messagingSenderId: "374627384777",
  appId: "1:374627384777:web:60d9ea18923d239f0bfc18",
  measurementId: "G-N6EN1R0T76"
};

// 1. 앱 초기화
const app = initializeApp(firebaseConfig);

// 2. Firestore(DB) 초기화
export const db = getFirestore(app);

// 3. Auth(인증) 초기화 (가장 안정적인 방식)
// 웹이면 getAuth()를, 앱이면 initializeAuth()를 실행해서 그 결과를 auth에 담습니다.
export const auth = Platform.OS === 'web' 
  ? getAuth(app) 
  : initializeAuth(app, {
      persistence: getReactNativePersistence(ReactNativeAsyncStorage)
    });