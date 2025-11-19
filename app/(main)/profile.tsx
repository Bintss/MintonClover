import React, { useEffect, useState } from 'react';
// 🔥 Modal 추가
import { useRouter } from 'expo-router';
import { signOut } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { Alert, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { auth, db } from '../../firebaseConfig';

const LEVELS = ['S조', 'A조', 'B조', 'C조', 'D조', 'E조'];

const ProfileScreen = () => {
  const router = useRouter();
  const user = auth.currentUser;

  const [loading, setLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false); 
  
  // 🔥 모달 상태
  const [modalVisible, setModalVisible] = useState(false);

  const [name, setName] = useState('');
  const [gender, setGender] = useState('');
  const [level, setLevel] = useState('');

  const fetchProfile = async () => {
    if (user) {
      const docRef = doc(db, "users", user.uid);
      const docSnap = await getDoc(docRef);
      
      if (docSnap.exists()) {
        const data = docSnap.data();
        setName(data.name || '');
        setGender(data.gender || '');
        setLevel(data.level || '');
      }
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, [user]);

  const handleSave = async () => {
    if (!user) return;
    if (!name || !gender || !level) {
      // 여기도 모달로 할 수 있지만, 간단한 알림은 Alert도 괜찮습니다.
      // (중요한 '로그아웃' 같은 결정만 모달로 처리해도 충분합니다)
      if(Platform.OS === 'web') window.alert('이름, 성별, 급수를 모두 입력해주세요.');
      else Alert.alert('알림', '이름, 성별, 급수를 모두 입력해주세요.');
      return;
    }

    try {
      await setDoc(doc(db, "users", user.uid), {
        name,
        gender,
        level,
      }, { merge: true });
      
      if(Platform.OS === 'web') window.alert('프로필이 저장되었습니다.');
      else Alert.alert('성공', '프로필이 저장되었습니다.');
      setIsEditing(false);
    } catch (e) {
      Alert.alert('오류', '저장 실패');
    }
  };

  const handleCancel = () => {
    setIsEditing(false);
    fetchProfile(); 
  };

  // 🔥 로그아웃 버튼 누르면 모달 띄움
  const handleLogoutPress = () => {
    setModalVisible(true);
  };

  // 🔥 진짜 로그아웃 실행
  const confirmLogout = () => {
    setModalVisible(false);
    signOut(auth).then(() => router.replace('/'));
  };

  if (loading) return <View style={styles.loading}><Text>정보를 불러오는 중...</Text></View>;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.container}>
        
        <View style={styles.header}>
          <Text style={styles.headerTitle}>내 프로필</Text>
        </View>

        {!isEditing ? (
          <View style={styles.card}>
            <View style={styles.profileInfo}>
              <View style={styles.avatar}>
                <Text style={{fontSize: 40}}>👤</Text>
              </View>
              <Text style={styles.viewName}>{name || '이름 없음'}</Text>
              <Text style={styles.viewEmail}>{user?.email}</Text>
              <View style={styles.badgeContainer}>
                <View style={styles.badge}>
                    <Text style={styles.badgeLabel}>성별</Text>
                    <Text style={styles.badgeText}>{gender || '미설정'}</Text>
                </View>
                <View style={styles.badge}>
                    <Text style={styles.badgeLabel}>급수</Text>
                    <Text style={styles.badgeText}>{level || '미설정'}</Text>
                </View>
              </View>
            </View>
            <TouchableOpacity style={styles.editButton} onPress={() => setIsEditing(true)}>
              <Text style={styles.editButtonText}>프로필 수정</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.formCard}>
            <Text style={styles.formTitle}>프로필 수정</Text>
            <Text style={styles.label}>이름 (실명)</Text>
            <TextInput style={styles.input} placeholder="홍길동" value={name} onChangeText={setName} />
            <Text style={styles.label}>성별</Text>
            <View style={styles.selectionRow}>
              {['남', '여'].map((gen) => (
                <TouchableOpacity key={gen} style={[styles.selectButton, gender === gen && styles.selectButtonActive]} onPress={() => setGender(gen)}>
                  <Text style={[styles.selectText, gender === gen && styles.selectTextActive]}>{gen}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.label}>급수</Text>
            <View style={styles.levelContainer}>
              {LEVELS.map((lvl) => (
                <TouchableOpacity key={lvl} style={[styles.levelButton, level === lvl && styles.selectButtonActive]} onPress={() => setLevel(lvl)}>
                  <Text style={[styles.selectText, level === lvl && styles.selectTextActive]}>{lvl}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={styles.actionRow}>
                <TouchableOpacity style={styles.cancelButton} onPress={handleCancel}><Text style={styles.cancelButtonText}>취소</Text></TouchableOpacity>
                <TouchableOpacity style={styles.saveButton} onPress={handleSave}><Text style={styles.saveButtonText}>저장완료</Text></TouchableOpacity>
            </View>
          </View>
        )}

        <TouchableOpacity style={styles.logoutButton} onPress={handleLogoutPress}>
          <Text style={styles.logoutText}>로그아웃</Text>
        </TouchableOpacity>

      </ScrollView>

      {/* 🔥 커스텀 로그아웃 모달 */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalView}>
            <Text style={styles.modalTitle}>로그아웃</Text>
            <Text style={styles.modalMessage}>정말 로그아웃 하시겠습니까?</Text>
            <View style={styles.modalButtonRow}>
              <TouchableOpacity style={[styles.modalButton, styles.modalButtonCancel]} onPress={() => setModalVisible(false)}>
                <Text style={styles.textStyle}>취소</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalButton, styles.modalButtonConfirm]} onPress={confirmLogout}>
                <Text style={styles.textStyle}>확인</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flexGrow: 1, backgroundColor: '#f8f9fa', padding: 20 },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { alignItems: 'center', marginBottom: 20, marginTop: 10 },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: '#333' },
  
  card: { backgroundColor: 'white', borderRadius: 15, padding: 30, alignItems: 'center', shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 3 },
  avatar: { width: 80, height: 80, borderRadius: 40, backgroundColor: '#ccc', justifyContent: 'center', alignItems: 'center', marginBottom: 15 },
  profileInfo: { alignItems: 'center', width: '100%' },
  viewName: { fontSize: 24, fontWeight: 'bold', marginBottom: 5, color: '#333' },
  viewEmail: { fontSize: 14, color: '#888', marginBottom: 20 },
  badgeContainer: { flexDirection: 'row', justifyContent: 'space-around', width: '100%', marginTop: 10, marginBottom: 20 },
  badge: { alignItems: 'center', backgroundColor: '#f0f0f0', paddingVertical: 10, paddingHorizontal: 20, borderRadius: 10, minWidth: 80 },
  badgeLabel: { fontSize: 12, color: '#666', marginBottom: 4 },
  badgeText: { fontSize: 16, fontWeight: 'bold', color: '#333' },
  editButton: { backgroundColor: '#333', paddingVertical: 12, paddingHorizontal: 30, borderRadius: 25, marginTop: 10 },
  editButtonText: { color: 'white', fontWeight: 'bold', fontSize: 16 },

  formCard: { backgroundColor: 'white', borderRadius: 15, padding: 20, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 3 },
  formTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 20, textAlign: 'center' },
  label: { fontSize: 14, fontWeight: 'bold', marginBottom: 8, color: '#555' },
  input: { borderWidth: 1, borderColor: '#ddd', padding: 12, borderRadius: 8, fontSize: 16, marginBottom: 20, backgroundColor: '#f9f9f9' },
  selectionRow: { flexDirection: 'row', marginBottom: 20 },
  selectButton: { flex: 1, padding: 12, borderWidth: 1, borderColor: '#ddd', borderRadius: 8, alignItems: 'center', marginHorizontal: 4, backgroundColor: 'white' },
  selectButtonActive: { backgroundColor: '#4A90E2', borderColor: '#4A90E2' },
  selectText: { fontSize: 14, color: '#333' },
  selectTextActive: { color: 'white', fontWeight: 'bold' },
  levelContainer: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 20 },
  levelButton: { width: '23%', padding: 10, borderWidth: 1, borderColor: '#ddd', borderRadius: 8, alignItems: 'center', margin: '1%', backgroundColor: 'white' },
  
  actionRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  cancelButton: { flex: 1, backgroundColor: '#ccc', padding: 15, borderRadius: 10, alignItems: 'center', marginRight: 10 },
  cancelButtonText: { color: '#333', fontWeight: 'bold', fontSize: 16 },
  saveButton: { flex: 2, backgroundColor: '#4A90E2', padding: 15, borderRadius: 10, alignItems: 'center' },
  saveButtonText: { color: 'white', fontWeight: 'bold', fontSize: 16 },

  logoutButton: { alignSelf: 'center', padding: 15, marginTop: 20 },
  logoutText: { color: '#FF3B30', fontSize: 14, textDecorationLine: 'underline' },

  // 모달 스타일
  modalOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0, 0, 0, 0.5)' },
  modalView: { width: '80%', backgroundColor: 'white', borderRadius: 20, padding: 25, alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 4, elevation: 5 },
  modalTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 10 },
  modalMessage: { fontSize: 16, marginBottom: 20, textAlign: 'center', color: '#555' },
  modalButtonRow: { flexDirection: 'row', justifyContent: 'space-between', width: '100%' },
  modalButton: { borderRadius: 10, padding: 12, elevation: 2, flex: 1, marginHorizontal: 5 },
  modalButtonCancel: { backgroundColor: '#ccc' },
  modalButtonConfirm: { backgroundColor: '#FF3B30' }, // 로그아웃은 빨간색
  textStyle: { color: 'white', fontWeight: 'bold', textAlign: 'center', fontSize: 16 },
});

export default ProfileScreen;