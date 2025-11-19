import { useRouter } from 'expo-router';
import { addDoc, collection, doc, getDoc } from 'firebase/firestore';
import React, { useEffect, useState } from 'react';
import { Button, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { auth, db } from '../../firebaseConfig';

interface ModalConfig {
  title: string;
  message: string;
  onConfirm: () => void;
}

const AdminNoticeWriteScreen = () => {
  const router = useRouter();
  const user = auth.currentUser;

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(true);

  // 🔥 모달 상태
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

  // 1. 권한 체크 (개발자 추가됨)
  useEffect(() => {
    const checkPermission = async () => {
      if (!user) { router.replace('/'); return; }
      const userDoc = await getDoc(doc(db, "users", user.uid));
      if (userDoc.exists()) {
        const role = userDoc.data().role;
        // 🔥 [수정] developer 권한 추가
        if (!['developer', 'super_admin', 'admin'].includes(role)) {
          showModal("권한 없음", "운영진만 작성할 수 있습니다.", () => router.back());
        } else {
          setLoading(false);
        }
      } else {
        router.back();
      }
    };
    checkPermission();
  }, [user]);

  const handleSave = async () => {
    if (!title || !content) {
      showModal('알림', '제목과 내용을 모두 입력해주세요.');
      return;
    }

    try {
      const now = new Date();
      const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

      await addDoc(collection(db, 'notices'), {
        title,
        content,
        date: dateStr,
        createdAt: new Date(),
        author: user?.email?.split('@')[0] 
      });

      // 저장 성공 시 모달 띄우고 -> 확인 누르면 뒤로가기
      showModal('완료', '공지사항이 등록되었습니다.', () => router.back());
    } catch (error) {
      showModal('오류', '저장에 실패했습니다.');
    }
  };

  if (loading) return <View style={{flex:1, backgroundColor:'white'}} />;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.headerRow}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
              <Text style={styles.backBtnText}>←</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>공지사항 작성</Text>
      </View>

      <Text style={styles.label}>제목</Text>
      <TextInput 
        style={styles.input} 
        value={title} 
        onChangeText={setTitle} 
        placeholder="예: 필독 공지사항" 
      />

      <Text style={styles.label}>내용</Text>
      <TextInput 
        style={[styles.input, styles.textArea]} 
        value={content} 
        onChangeText={setContent} 
        placeholder="공지 내용을 입력하세요." 
        multiline={true}
      />

      <View style={{ marginTop: 20 }}>
        <Button title="등록하기" onPress={handleSave} />
      </View>

      {/* 🔥 통합 모달 UI */}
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
            
            <TouchableOpacity 
                style={[styles.modalButton, styles.modalButtonConfirm, { width: '100%' }]} 
                onPress={handleModalConfirm}
            >
              <Text style={styles.textStyle}>확인</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 20, backgroundColor: '#fff', flexGrow: 1 },
  headerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 20 },
  backBtn: { marginRight: 15, padding: 5 },
  backBtnText: { fontSize: 24, fontWeight: 'bold', color: '#333' },
  headerTitle: { fontSize: 22, fontWeight: 'bold' },
  label: { fontSize: 16, fontWeight: 'bold', marginTop: 15, marginBottom: 5, color: '#333' },
  input: { borderWidth: 1, borderColor: '#ddd', padding: 12, borderRadius: 8, fontSize: 16, backgroundColor: '#f9f9f9' },
  textArea: { height: 200, textAlignVertical: 'top' },

  // 모달 스타일
  modalOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0, 0, 0, 0.5)' },
  modalView: { width: '80%', backgroundColor: 'white', borderRadius: 20, padding: 25, alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 4, elevation: 5 },
  modalTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 10 },
  modalMessage: { fontSize: 16, marginBottom: 20, textAlign: 'center', color: '#555' },
  modalButton: { borderRadius: 10, padding: 12, elevation: 2, flex: 1 },
  modalButtonConfirm: { backgroundColor: '#4A90E2' },
  textStyle: { color: 'white', fontWeight: 'bold', textAlign: 'center', fontSize: 16 },
});

export default AdminNoticeWriteScreen;