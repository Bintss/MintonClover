import { useRouter } from 'expo-router';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import React, { useState } from 'react';
import { Image, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { auth, db } from '../firebaseConfig';

const LEVELS = ['S조', 'A조', 'B조', 'C조', 'D조', 'E조'];

interface ModalConfig {
  title: string;
  message: string;
  onConfirm: () => void;
}

const SignUpScreen = () => {
  const router = useRouter();
  
  // 입력 데이터 상태
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [gender, setGender] = useState('');
  const [level, setLevel] = useState('');

  // 모달 상태
  const [modalVisible, setModalVisible] = useState(false);
  const [modalConfig, setModalConfig] = useState<ModalConfig>({
    title: '',
    message: '',
    onConfirm: () => {},
  });

  const showModal = (title: string, message: string, onConfirm: () => void = () => {}) => {
    setModalConfig({ title, message, onConfirm });
    setModalVisible(true);
  };

  const handleModalConfirm = () => {
    setModalVisible(false);
    modalConfig.onConfirm();
  };

  const handleSignUp = () => {
    // 1. 유효성 검사 (빈칸 확인)
    if (!email || !password || !name || !gender || !level) {
      showModal('알림', '모든 정보를 입력해주세요.\n(이름, 성별, 급수 필수)');
      return;
    }
    
    if (password.length < 6) {
      showModal('알림', '비밀번호는 6자리 이상이어야 합니다.');
      return;
    }

    createUserWithEmailAndPassword(auth, email, password)
      .then(async (userCredential) => {
        const user = userCredential.user;
        try {
          // 2. DB에 상세 정보와 함께 저장
          await setDoc(doc(db, "users", user.uid), {
            email: user.email,
            role: "pending", // 승인 대기
            name: name,      // 이름
            gender: gender,  // 성별
            level: level,    // 급수
            createdAt: new Date()
          });
          
          // 가입 성공 모달 -> 확인 누르면 로그인 화면으로 이동
          showModal('가입 신청 완료 🎉', '관리자의 승인이 필요합니다.\n승인 후 로그인해주세요.', () => router.back());
        } catch (e) {
          showModal("오류", "데이터 저장 실패");
        }
      })
      .catch((error) => {
        let message = error.message;
        if (error.code === 'auth/email-already-in-use') message = '이미 사용 중인 아이디(이메일)입니다.';
        else if (error.code === 'auth/invalid-email') message = '이메일 형식이 올바르지 않습니다.';
        
        showModal('회원가입 실패', message);
      });
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.scrollContainer}>
        <View style={styles.header}>
            <Image source={require('../assets/images/logo.png')} style={styles.logo} />
            <Text style={styles.title}>새 계정 만들기</Text>
        </View>

        <Text style={styles.label}>이메일 (아이디)</Text>
        <TextInput style={styles.input} placeholder="user@example.com" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
        
        <Text style={styles.label}>비밀번호</Text>
        <TextInput style={styles.input} placeholder="6자리 이상" value={password} onChangeText={setPassword} secureTextEntry />

        <Text style={styles.label}>이름 (실명)</Text>
        <TextInput style={styles.input} placeholder="홍길동" value={name} onChangeText={setName} />

        <Text style={styles.label}>성별</Text>
        <View style={styles.selectionRow}>
          {['남', '여'].map((gen) => (
            <TouchableOpacity key={gen} style={[styles.selectButton, gender === gen && styles.selectButtonActive, { flex: 1 }]} onPress={() => setGender(gen)}>
              <Text style={[styles.selectText, gender === gen && styles.selectTextActive]}>{gen}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.label}>급수</Text>
        <View style={[styles.selectionRow, { flexWrap: 'wrap' }]}>
          {LEVELS.map((lvl) => (
            <TouchableOpacity key={lvl} style={[styles.selectButton, level === lvl && styles.selectButtonActive, { width: '23%', marginBottom: 8 }]} onPress={() => setLevel(lvl)}>
              <Text style={[styles.selectText, level === lvl && styles.selectTextActive]}>{lvl}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity style={styles.signupButton} onPress={handleSignUp}>
            <Text style={styles.signupButtonText}>가입하기</Text>
        </TouchableOpacity>

      </ScrollView>

      {/* 통합 모달 UI */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalView}>
            <Text style={styles.modalTitle}>{modalConfig.title}</Text>
            <Text style={styles.modalMessage}>{modalConfig.message}</Text>
            <TouchableOpacity style={[styles.modalButton, styles.modalButtonConfirm, { width: '100%' }]} onPress={handleModalConfirm}>
              <Text style={styles.textStyle}>확인</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  scrollContainer: { flexGrow: 1, justifyContent: 'center', padding: 20, backgroundColor: '#fff' },
  header: { alignItems: 'center', marginBottom: 20 },
  logo: { width: 100, height: 100, marginBottom: 10, resizeMode: 'contain' },
  title: { fontSize: 24, fontWeight: 'bold', color: '#333' },
  
  label: { fontSize: 14, fontWeight: 'bold', color: '#555', marginBottom: 5, marginTop: 10 },
  input: { borderWidth: 1, borderColor: '#ddd', padding: 12, borderRadius: 8, fontSize: 16, marginBottom: 5, backgroundColor: '#f9f9f9' },
  
  selectionRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 },
  selectButton: { paddingVertical: 10, paddingHorizontal: 5, borderWidth: 1, borderColor: '#ddd', borderRadius: 8, alignItems: 'center', backgroundColor: 'white', marginHorizontal: 2 },
  selectButtonActive: { backgroundColor: '#4A90E2', borderColor: '#4A90E2' },
  selectText: { color: '#333' },
  selectTextActive: { color: 'white', fontWeight: 'bold' },

  signupButton: { backgroundColor: '#4A90E2', padding: 15, borderRadius: 10, alignItems: 'center', marginTop: 30, marginBottom: 30 },
  signupButtonText: { color: 'white', fontSize: 18, fontWeight: 'bold' },

  // 모달 스타일
  modalOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0, 0, 0, 0.5)' },
  modalView: { width: '80%', backgroundColor: 'white', borderRadius: 20, padding: 25, alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 4, elevation: 5 },
  modalTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 10 },
  modalMessage: { fontSize: 16, marginBottom: 20, textAlign: 'center', color: '#555', lineHeight: 24 },
  modalButton: { borderRadius: 10, padding: 12, elevation: 2, flex: 1 },
  modalButtonConfirm: { backgroundColor: '#4A90E2' },
  textStyle: { color: 'white', fontWeight: 'bold', textAlign: 'center', fontSize: 16 },
});

export default SignUpScreen;