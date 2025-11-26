import { useLocalSearchParams, useRouter } from 'expo-router';
import { addDoc, collection, doc, getDoc, getDocs, query, updateDoc, where } from 'firebase/firestore';
import React, { useEffect, useState } from 'react';
import { Button, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { auth, db } from '../../firebaseConfig';

// 알림 모달 타입
interface AlertConfig {
  title: string;
  message: string;
  onConfirm: () => void;
}

const AdminCreateScreen = () => {
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const user = auth.currentUser;
  const isEditMode = !!id;

  const [title, setTitle] = useState('');       
  const [location, setLocation] = useState(''); 
  const [maxPeople, setMaxPeople] = useState(''); 
  const [loading, setLoading] = useState(true);
  
  const [date, setDate] = useState(new Date());
  const [isLightning, setIsLightning] = useState(false); 

  // 🔥 날짜 모달 상태
  const [dateModalVisible, setDateModalVisible] = useState(false);
  const [tempDateStr, setTempDateStr] = useState('');
  const [tempTimeStr, setTempTimeStr] = useState('');

  // 🔥 [신규] 알림 모달 상태
  const [alertVisible, setAlertVisible] = useState(false);
  const [alertConfig, setAlertConfig] = useState<AlertConfig>({
    title: '',
    message: '',
    onConfirm: () => {},
  });

  // 알림 모달 호출 헬퍼
  const showAlert = (title: string, message: string, onConfirm: () => void = () => {}) => {
    setAlertConfig({ title, message, onConfirm });
    setAlertVisible(true);
  };

  const handleAlertConfirm = () => {
    setAlertVisible(false);
    alertConfig.onConfirm();
  };

  useEffect(() => {
    const initScreen = async () => {
      if (!user) { router.replace('/'); return; }
      const userDoc = await getDoc(doc(db, "users", user.uid));
      if (userDoc.exists()) {
        const role = userDoc.data().role;
        if (!['developer', 'super_admin', 'admin'].includes(role)) {
          router.back(); return;
        }
      } else { router.back(); return; }

      if (isEditMode) {
        const eventDoc = await getDoc(doc(db, 'events', String(id)));
        if (eventDoc.exists()) {
          const data = eventDoc.data();
          setTitle(data.title);
          setLocation(data.location);
          setMaxPeople(String(data.maxPeople));
          const dateStr = data.date.replace(' ', 'T'); 
          setDate(new Date(dateStr));
          setIsLightning(data.isLightning || false);
        }
      }
      setLoading(false);
    };
    initScreen();
  }, [user, id]);

  const formatDate = (d: Date) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day} ${hours}:${minutes}`;
  };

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

  const confirmDate = () => {
    const newDateStr = `${tempDateStr}T${tempTimeStr}`;
    const newDate = new Date(newDateStr);
    if (isNaN(newDate.getTime())) {
      showAlert('오류', '날짜 형식이 올바르지 않습니다. (YYYY-MM-DD HH:mm)');
      return;
    }
    setDate(newDate);
    setDateModalVisible(false);
  };

  const handleSaveEvent = async () => {
    const days = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
    const dayName = days[date.getDay()];
    const defaultTitle = isLightning ? `⚡ ${dayName} 번개` : `${dayName} 정기운동`;

    const finalTitle = title.trim() || defaultTitle;
    const finalLocation = location.trim() || '레스피아';
    const finalMaxPeople = maxPeople.trim() || '25';

    try {
      if (isEditMode) {
        await updateDoc(doc(db, 'events', String(id)), {
          title: finalTitle,
          date: formatDate(date),
          location: finalLocation,
          maxPeople: Number(finalMaxPeople),
          isLightning: isLightning,
        });
        showAlert('수정 완료', '모임 정보가 수정되었습니다.', () => router.back());
      } else {
        const newEventRef = await addDoc(collection(db, 'events'), {
          title: finalTitle,
          date: formatDate(date),
          location: finalLocation,
          maxPeople: Number(finalMaxPeople), 
          isLightning: isLightning,
          createdAt: new Date(), 
          participants: 0 
        });

        if (!isLightning) {
            const q = query(collection(db, "users"), where("isLessonMember", "==", true));
            const querySnapshot = await getDocs(q);
            const autoApplyPromises = querySnapshot.docs.map(async (userDoc) => {
                const userData = userDoc.data();
                return addDoc(collection(db, 'events', newEventRef.id, 'applicants'), {
                    type: 'member',
                    name: userData.name || '레슨회원',
                    level: userData.level || '미정',
                    gender: userData.gender || '미정',
                    uid: userDoc.id,
                    isAutoRegistered: true,
                    createdAt: new Date()
                });
            });
            await Promise.all(autoApplyPromises);
            showAlert('개설 완료', `정기 모임이 개설되었습니다.\n(레슨자 ${querySnapshot.size}명 자동 참여)`, () => router.back());
        } else {
            showAlert('개설 완료', `⚡ 번개 모임이 개설되었습니다.`, () => router.back());
        }
      }
    } catch (error) {
      showAlert('실패', '작업에 실패했습니다.');
    }
  };

  if (loading) return <View style={{flex:1, backgroundColor:'white'}} />;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.headerRow}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
              <Text style={styles.backBtnText}>←</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{isEditMode ? '모임 정보 수정' : '새 모임 개설'}</Text>
      </View>

      <Text style={styles.label}>모임 타입</Text>
      <View style={styles.typeRow}>
        <TouchableOpacity style={[styles.typeButton, !isLightning && styles.typeButtonActive]} onPress={() => setIsLightning(false)}>
            <Text style={{fontSize: 20}}>📅</Text>
            <Text style={[styles.typeText, !isLightning && styles.typeTextActive]}>정기 운동</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.typeButton, isLightning && styles.typeButtonLightning]} onPress={() => setIsLightning(true)}>
            <Text style={{fontSize: 20}}>⚡</Text>
            <Text style={[styles.typeText, isLightning && styles.typeTextActive]}>번개 모임</Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.hint}>{isLightning ? "⚡ 번개 모임은 레슨자가 자동으로 참여하지 않습니다." : "📅 정기 운동은 레슨자가 자동으로 참여합니다."}</Text>

      <Text style={styles.label}>모임 이름</Text>
      <TextInput style={styles.input} value={title} onChangeText={setTitle} placeholder="미입력 시 자동 생성" />

      <Text style={styles.label}>날짜 및 시간</Text>
      <TouchableOpacity style={styles.dateTrigger} onPress={openDateModal}>
        <Text style={{fontSize: 24, marginRight: 10}}>🗓️</Text>
        <Text style={styles.dateText}>{formatDate(date)}</Text>
        <Text style={styles.dateChangeText}>변경</Text>
      </TouchableOpacity>

      <Text style={styles.label}>장소</Text>
      <TextInput style={styles.input} value={location} onChangeText={setLocation} placeholder="기본값: 레스피아" />

      <Text style={styles.label}>정원</Text>
      <TextInput style={styles.input} value={maxPeople} onChangeText={setMaxPeople} keyboardType="number-pad" placeholder="기본값: 25" />

      <View style={{ marginTop: 30 }}>
        <Button title={isEditMode ? "수정 완료" : "모임 개설하기"} onPress={handleSaveEvent} />
      </View>

      {/* 🔥 [날짜 선택 모달] */}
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
            <TextInput style={styles.modalInput} value={tempDateStr} onChangeText={setTempDateStr} placeholder="2025-11-15" />
            <Text style={styles.modalLabel}>시간 (HH:mm)</Text>
            <TextInput style={styles.modalInput} value={tempTimeStr} onChangeText={setTempTimeStr} placeholder="19:00" />
            <View style={styles.modalButtonRow}>
              <TouchableOpacity style={[styles.modalButton, styles.modalButtonCancel]} onPress={() => setDateModalVisible(false)}><Text style={styles.textStyle}>취소</Text></TouchableOpacity>
              <TouchableOpacity style={[styles.modalButton, styles.modalButtonConfirm]} onPress={confirmDate}><Text style={styles.textStyle}>확인</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 🔥 [알림 모달] */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={alertVisible}
        onRequestClose={handleAlertConfirm}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalView}>
            <Text style={styles.modalTitle}>{alertConfig.title}</Text>
            <Text style={styles.modalMessage}>{alertConfig.message}</Text>
            <TouchableOpacity style={[styles.modalButton, styles.modalButtonConfirm, { width: '100%' }]} onPress={handleAlertConfirm}>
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
  hint: { color: '#666', fontSize: 13, marginTop: 5, marginLeft: 2 },
  typeRow: { flexDirection: 'row', gap: 10 },
  typeButton: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 15, borderRadius: 10, borderWidth: 1, borderColor: '#ddd', backgroundColor: '#fff', gap: 8 },
  typeButtonActive: { backgroundColor: '#4A90E2', borderColor: '#4A90E2' },
  typeButtonLightning: { backgroundColor: '#FF9500', borderColor: '#FF9500' },
  typeText: { fontSize: 16, color: '#666', fontWeight: 'bold' },
  typeTextActive: { color: 'white' },
  dateTrigger: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#4A90E2', borderRadius: 8, padding: 15, backgroundColor: '#F0F8FF' },
  dateText: { fontSize: 18, fontWeight: 'bold', color: '#333', marginLeft: 10, flex: 1 },
  dateChangeText: { color: '#4A90E2', fontWeight: 'bold' },
  
  // 모달 공통 스타일
  modalOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0, 0, 0, 0.5)' },
  modalView: { width: '80%', backgroundColor: 'white', borderRadius: 20, padding: 25, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 4, elevation: 5, alignItems: 'center' },
  modalTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 20, textAlign: 'center' },
  modalMessage: { fontSize: 16, marginBottom: 20, textAlign: 'center', color: '#555' },
  modalLabel: { fontSize: 14, color: '#666', marginBottom: 5, marginTop: 10, width: '100%' },
  modalInput: { borderWidth: 1, borderColor: '#ddd', padding: 12, borderRadius: 8, fontSize: 18, textAlign: 'center', backgroundColor: '#f9f9f9', width: '100%' },
  modalButtonRow: { flexDirection: 'row', justifyContent: 'space-between', width: '100%', marginTop: 25 },
  modalButton: { borderRadius: 10, padding: 12, elevation: 2, flex: 1, marginHorizontal: 5 },
  modalButtonCancel: { backgroundColor: '#ccc' },
  modalButtonConfirm: { backgroundColor: '#4A90E2' },
  textStyle: { color: 'white', fontWeight: 'bold', textAlign: 'center', fontSize: 16 },
});

export default AdminCreateScreen;