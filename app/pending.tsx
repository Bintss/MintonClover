
import { useRouter } from 'expo-router';
import { signOut } from 'firebase/auth';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { auth } from '../firebaseConfig';

const PendingScreen = () => {
  const router = useRouter();

  const handleLogout = () => {
    signOut(auth).then(() => {
      router.replace('/'); // 로그인 화면으로 이동
    });
  };

  return (
    <View style={styles.container}>
      <Text style={{fontSize: 80}}>⏳</Text>
      <Text style={styles.title}>가입 승인 대기 중</Text>
      <Text style={styles.desc}>
        아직 관리자의 승인을 받지 못했습니다.{'\n'}
        운영진에게 문의하거나 잠시만 기다려 주세요.
      </Text>

      <TouchableOpacity style={styles.button} onPress={handleLogout}>
        <Text style={styles.buttonText}>로그아웃 및 돌아가기</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20, backgroundColor: 'white' },
  title: { fontSize: 24, fontWeight: 'bold', marginTop: 20, marginBottom: 10 },
  desc: { fontSize: 16, color: '#666', textAlign: 'center', marginBottom: 30, lineHeight: 24 },
  button: { backgroundColor: '#333', paddingVertical: 12, paddingHorizontal: 30, borderRadius: 8 },
  buttonText: { color: 'white', fontSize: 16, fontWeight: 'bold' }
});

export default PendingScreen;