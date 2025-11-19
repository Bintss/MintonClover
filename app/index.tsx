import React, { useState } from 'react';
// 🔥 Image 컴포넌트 추가
import { useRouter } from 'expo-router';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { Alert, Button, Image, KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, TouchableOpacity } from 'react-native';
import { auth, db } from '../firebaseConfig';

const LoginScreen = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const router = useRouter();

  const handleLogin = () => {
    signInWithEmailAndPassword(auth, email, password)
      .then(async (userCredential) => {
        const user = userCredential.user;
        
        // 로그인 직후 DB에서 role 확인
        const userDoc = await getDoc(doc(db, "users", user.uid));
        
        if (userDoc.exists()) {
          const userData = userDoc.data();
          
          // 승인 대기 상태라면?
          if (userData.role === 'pending') {
            router.replace('/pending'); // 대기 화면으로 이동
          } else {
            // 승인된 회원이라면 홈으로 이동
            Alert.alert('로그인 성공!', `${user.email} 님 안녕하세요.`);
            router.replace('/home'); 
          }
        } else {
          router.replace('/home');
        }
      })
      .catch((error) => {
        Alert.alert('로그인 실패', '아이디 또는 비밀번호가 일치하지 않습니다.');
      });
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
      
      {/* 🔥 로고 이미지 추가 */}
      <Image 
        source={require('../assets/images/logo.png')}
        style={styles.logo} 
      />

      <Text style={styles.title}>MintonClover</Text>
      
      <TextInput
        style={styles.input}
        placeholder="아이디 (이메일)"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
      />
      
      <TextInput
        style={styles.input}
        placeholder="비밀번호"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
      />

      <Button title="로그인" onPress={handleLogin} />

      <TouchableOpacity onPress={() => router.push('/signup')}>
        <Text style={styles.linkText}>계정이 없으신가요? 회원가입</Text>
      </TouchableOpacity>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20, backgroundColor: '#fff' },
  
  // 🔥 로고 스타일
  logo: { 
    width: 120, 
    height: 120, 
    marginBottom: 20, 
    resizeMode: 'contain' 
  },

  title: { fontSize: 28, fontWeight: 'bold', marginBottom: 30, color: '#333' },
  input: { width: '100%', height: 45, borderColor: '#ddd', borderWidth: 1, borderRadius: 8, marginBottom: 15, paddingHorizontal: 15, fontSize: 16 },
  linkText: { marginTop: 20, color: 'blue', textDecorationLine: 'underline' }
});

export default LoginScreen;