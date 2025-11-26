import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { addDoc, collection } from 'firebase/firestore';
import React, { useState } from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { auth, db } from '../../firebaseConfig';

interface ModalConfig {
  title: string;
  message: string;
  onConfirm: () => void | Promise<void>;
}

const CreateLightningScreen = () => {
  const router = useRouter();
  const user = auth.currentUser;
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(false);
  const [title, setTitle] = useState('');
  // 기본 날짜를 현재 시간으로부터 1시간 뒤로 설정
  const [date, setDate] = useState(new Date(new Date().getTime() + 60 * 60 * 1000));
  const [location, setLocation] = useState('');
  const [maxPeople, setMaxPeople] = useState('');
  const [description, setDescription] = useState('');

  // 🔥 알림 모달 상태
  const [modalVisible, setModalVisible] = useState(false);
  const [modalConfig, setModalConfig] = useState<ModalConfig>({ title: '', message: '', onConfirm: () => {} });

  // 🔥 날짜 선택 모달 상태 (admin-create.tsx와 동일)
  const [dateModalVisible, setDateModalVisible] = useState(false);
  const [tempDateStr, setTempDateStr] = useState('');
  const [tempTimeStr, setTempTimeStr] = useState('');

  const showModal = (title: string, message: string, onConfirm: () => void = () => {}) => {
    setModalConfig({ title, message, onConfirm });
    setModalVisible(true);
  };

  const handleModalConfirm = async () => {
    setModalVisible(false);
    if (modalConfig.onConfirm) await modalConfig.onConfirm();
  };

  // 날짜 포맷팅 함수 (표시용 및 DB 저장용)
  const formatDate = (d: Date) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day} ${hours}:${minutes}`;
  };

  // 🔥 날짜 선택 모달 열기
  const openDateModal = () => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    setTempDateStr(`${year}-${month}-${day}`);
    setTempTimeStr(`${hours}:${minutes}`);
    setDateModalVisible(true);
  };

  // 🔥 날짜 선택 확정
  const confirmDate = () => {
    const newDateStr = `${tempDateStr}T${tempTimeStr}`;
    const newDate = new Date(newDateStr);
    if (isNaN(newDate.getTime())) {
      showModal('오류', '날짜 형식이 올바르지 않습니다. (YYYY-MM-DD HH:mm)');
      return;
    }
    setDate(newDate);
    setDateModalVisible(false);
  };

  const handleCreate = async () => {
    if (!title.trim() || !location.trim() || !maxPeople.trim()) {
      showModal('알림', '모임 이름, 장소, 모집 인원은 필수입니다.');
      return;
    }

    const peopleCount = Number(maxPeople);
    if (isNaN(peopleCount) || peopleCount <= 1) {
      showModal('알림', '모집 인원은 2명 이상의 숫자로 입력해주세요.');
      return;
    }

    if (!user) {
      showModal('오류', '로그인 정보가 없습니다.');
      return;
    }

    setLoading(true);
    try {
      const userName = user.displayName || user.email?.split('@')[0] || '익명';

      await addDoc(collection(db, 'events'), {
        title: title.trim(),
        date: formatDate(date), // 포맷팅된 문자열로 저장
        // dateObject: date, // 필요시 주석 해제
        location: location.trim(),
        maxPeople: peopleCount,
        description: description.trim(),
        hostUid: user.uid,
        hostName: userName,
        type: 'lightning',
        totalCourts: 0,
        createdAt: new Date(),
        participants: 0
      });

      showModal('성공', '⚡ 번개 모임이 생성되었습니다!', () => {
        router.back();
      });

    } catch (error) {
      console.error('번개 모임 생성 실패:', error);
      showModal('오류', '모임 생성에 실패했습니다. 다시 시도해주세요.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
    >
      <View style={[styles.header, { paddingTop: insets.top }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Feather name="arrow-left" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>⚡ 번개 모임 만들기</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.formSection}>
          <Text style={styles.label}>모임 이름 <Text style={styles.required}>*</Text></Text>
          <TextInput
            style={styles.input}
            value={title}
            onChangeText={setTitle}
            placeholder="예: 날짜/시간 번개"
            maxLength={30}
          />

          <Text style={styles.label}>일시 <Text style={styles.required}>*</Text></Text>
          {/* 🔥 커스텀 모달을 여는 버튼으로 변경 */}
          <TouchableOpacity
            style={styles.dateTrigger}
            onPress={openDateModal}
          >
            <Feather name="calendar" size={20} color="#FF9500" style={{ marginRight: 10 }} />
            <Text style={styles.dateText}>{formatDate(date)}</Text>
            <Text style={styles.dateChangeText}>변경</Text>
          </TouchableOpacity>

          <Text style={styles.label}>장소 <Text style={styles.required}>*</Text></Text>
          <TextInput
            style={styles.input}
            value={location}
            onChangeText={setLocation}
            placeholder="어디서 만날까요?"
            maxLength={50}
          />

          <Text style={styles.label}>모집 인원 <Text style={styles.required}>*</Text></Text>
          <TextInput
            style={styles.input}
            value={maxPeople}
            onChangeText={(text) => setMaxPeople(text.replace(/[^0-9]/g, ''))}
            keyboardType="number-pad"
            placeholder="본인 포함 총 인원 (숫자만)"
            maxLength={3}
          />

          <Text style={styles.label}>상세 내용 (선택)</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={description}
            onChangeText={setDescription}
            multiline
            numberOfLines={4}
            placeholder="필요한 내용을 적어주세요."
            textAlignVertical="top"
          />
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom || 20 }]}>
        <TouchableOpacity
          style={[styles.createButton, loading && styles.disabledButton]}
          onPress={handleCreate}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="white" />
          ) : (
            <Text style={styles.createButtonText}>⚡ 번개 등록하기</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* 🔥 [날짜 선택 모달] 추가 (admin-create.tsx와 동일한 스타일 사용) */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={dateModalVisible}
        onRequestClose={() => setDateModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalView}>
            <Text style={styles.modalTitle}>날짜 및 시간 설정</Text>
            <Text style={styles.modalLabel}>날짜 (YYYY-MM-DD)</Text>
            <TextInput style={styles.modalInput} value={tempDateStr} onChangeText={setTempDateStr} placeholder="2025-11-15" keyboardType="numbers-and-punctuation" />
            <Text style={styles.modalLabel}>시간 (HH:mm)</Text>
            <TextInput style={styles.modalInput} value={tempTimeStr} onChangeText={setTempTimeStr} placeholder="19:00" keyboardType="numbers-and-punctuation" />
            <View style={styles.modalButtonRow}>
              <TouchableOpacity style={[styles.modalButton, styles.modalButtonCancel]} onPress={() => setDateModalVisible(false)}><Text style={styles.textStyle}>취소</Text></TouchableOpacity>
              <TouchableOpacity style={[styles.modalButton, styles.modalButtonConfirm]} onPress={confirmDate}><Text style={styles.textStyle}>확인</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 알림 모달 */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={modalVisible}
        onRequestClose={handleModalConfirm}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalView}>
            <Text style={styles.modalTitle}>{modalConfig.title}</Text>
            <Text style={styles.modalMessage}>{modalConfig.message}</Text>
            <TouchableOpacity style={[styles.modalButton, styles.modalButtonConfirm, { width: '100%' }]} onPress={handleModalConfirm}>
              <Text style={styles.modalButtonText}>확인</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  // ... (기존 스타일 유지) ...
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'white',
    paddingHorizontal: 15,
    paddingBottom: 15,
    borderBottomWidth: 1,
    borderColor: '#eee',
  },
  backButton: {
    padding: 5,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  scrollContent: {
    padding: 20,
  },
  formSection: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 2,
  },
  label: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
    marginTop: 15,
  },
  required: {
    color: '#FF3B30',
  },
  input: {
    backgroundColor: '#f9f9f9',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingHorizontal: 15,
    paddingVertical: 12,
    fontSize: 16,
    color: '#333',
  },
  textArea: {
    minHeight: 100,
  },
  // 🔥 날짜 선택 트리거 버튼 스타일 (admin-create.tsx와 유사하게 변경)
  dateTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#FF9500', // 번개 테마색
    borderRadius: 8,
    padding: 15,
    backgroundColor: '#FFF3E0', // 연한 주황색 배경
  },
  dateText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    flex: 1,
  },
  dateChangeText: {
    color: '#FF9500',
    fontWeight: 'bold',
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 10,
    backgroundColor: 'white',
    borderTopWidth: 1,
    borderColor: '#eee',
  },
  createButton: {
    backgroundColor: '#FF9500',
    paddingVertical: 15,
    borderRadius: 10,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
  },
  disabledButton: {
    backgroundColor: '#FFB74D',
  },
  createButtonText: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
    marginLeft: 8,
  },

  // 모달 공통 스타일
  modalOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0, 0, 0, 0.5)' },
  modalView: { width: '80%', backgroundColor: 'white', borderRadius: 20, padding: 25, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 4, elevation: 5, alignItems: 'center' },
  modalTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 20, textAlign: 'center' },
  modalMessage: { fontSize: 16, marginBottom: 20, textAlign: 'center', color: '#555' },
  // 날짜 선택 모달 전용 스타일
  modalLabel: { fontSize: 14, color: '#666', marginBottom: 5, marginTop: 10, width: '100%' },
  modalInput: { borderWidth: 1, borderColor: '#ddd', padding: 12, borderRadius: 8, fontSize: 18, textAlign: 'center', backgroundColor: '#f9f9f9', width: '100%' },
  modalButtonRow: { flexDirection: 'row', justifyContent: 'space-between', width: '100%', marginTop: 25 },
  modalButton: { borderRadius: 10, padding: 12, elevation: 2, flex: 1, marginHorizontal: 5 },
  modalButtonCancel: { backgroundColor: '#ccc' },
  modalButtonConfirm: { backgroundColor: '#FF9500' }, // 번개 테마색 적용
  modalButtonText: { color: 'white', fontWeight: 'bold', textAlign: 'center', fontSize: 16 },
  textStyle: { color: 'white', fontWeight: 'bold', textAlign: 'center', fontSize: 16 },
});

export default CreateLightningScreen;