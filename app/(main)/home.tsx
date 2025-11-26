import { useFocusEffect, useRouter } from 'expo-router';
import { collection, deleteDoc, doc, getDoc, onSnapshot, orderBy, query } from 'firebase/firestore';
import React, { useEffect, useState } from 'react';
import { FlatList, Image, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { auth, db } from '../../firebaseConfig';

// ... (인터페이스 생략, 기존과 동일) ...
interface Event { id: string; title: string; date: string; location: string; maxPeople: number; }
interface ModalConfig { title: string; message: string; showCancel: boolean; onConfirm: () => void | Promise<void>; }

const HomeScreen = () => {
  const user = auth.currentUser;
  const router = useRouter();
  const [events, setEvents] = useState<Event[]>([]);
  const [userRole, setUserRole] = useState<string>('member');
  const [userName, setUserName] = useState<string>('');
  const [modalVisible, setModalVisible] = useState(false);
  const [modalConfig, setModalConfig] = useState<ModalConfig>({ title: '', message: '', showCancel: false, onConfirm: () => { }, });

  // ... (로직 부분은 기존과 완전히 동일하므로 생략 가능, 렌더링 부분만 바뀝니다) ...
  const showModal = (title: string, message: string, showCancel: boolean = false, onConfirm: () => void | Promise<void> = () => { }) => {
    setModalConfig({ title, message, showCancel, onConfirm });
    setModalVisible(true);
  };
  const handleModalConfirm = async () => { setModalVisible(false); if (modalConfig.onConfirm) await modalConfig.onConfirm(); };

  useFocusEffect(
    React.useCallback(() => {
      if (user) {
        const fetchUserData = async () => {
          const userDoc = await getDoc(doc(db, "users", user.uid));
          if (userDoc.exists()) {
            const data = userDoc.data();
            setUserRole(data.role);
            setUserName(data.name || user.email?.split('@')[0] || '회원');
          }
        };
        fetchUserData();
      }
    }, [user])
  );

  const isAdmin = ['developer', 'super_admin', 'admin'].includes(userRole);
  const isSuperAdmin = ['developer', 'super_admin'].includes(userRole);

  useEffect(() => {
    const q = query(collection(db, 'events'), orderBy('date', 'asc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const eventList: Event[] = snapshot.docs.map((doc) => ({ id: doc.id, ...(doc.data() as Omit<Event, 'id'>) }));
      setEvents(eventList);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!isAdmin || events.length === 0) return;
    const autoDeleteExpiredEvents = async () => {
      const now = new Date();
      events.forEach(async (event) => {
        const eventDateStr = event.date.replace(' ', 'T');
        const eventDate = new Date(eventDateStr);
        if (isNaN(eventDate.getTime())) return;
        const expirationTime = new Date(eventDate.getTime() + (12 * 60 * 60 * 1000));
        if (now > expirationTime) try { await deleteDoc(doc(db, 'events', event.id)); } catch (e) { console.error(e); }
      });
    };
    autoDeleteExpiredEvents();
  }, [events, isAdmin]);

  const handleDelete = (id: string) => {
    showModal('삭제 확인', '정말 이 모임을 삭제하시겠습니까?', true, async () => { try { await deleteDoc(doc(db, 'events', id)); } catch (e) { console.error(e); } });
  };

  const renderEventItem = ({ item }: { item: Event }) => (
    <TouchableOpacity style={styles.card} onPress={() => router.push({ pathname: '/event-detail', params: { id: item.id } })}>
      <View style={styles.cardContent}>
        <Text style={styles.cardTitle}>{item.title}</Text>
        {/* 🔥 이모지로 교체 */}
        <View style={styles.infoRow}><Text style={styles.emoji}>📅</Text><Text style={styles.cardText}>{item.date}</Text></View>
        <View style={styles.infoRow}><Text style={styles.emoji}>📍</Text><Text style={styles.cardText}>{item.location}</Text></View>
        <View style={styles.infoRow}><Text style={styles.emoji}>👥</Text><Text style={styles.cardText}>정원 {item.maxPeople}명</Text></View>
      </View>

      {isAdmin && (
        <TouchableOpacity onPress={() => handleDelete(item.id)} style={styles.deleteBtn}>
          <Text style={styles.deleteBtnText}>삭제</Text>
        </TouchableOpacity>
      )}
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <View style={styles.titleContainer}>
          <Image source={require('../../assets/images/logo.png')} style={styles.headerLogo} />
          <View>
            <Text style={styles.welcomeTitle}>MintonClover</Text>
            <Text style={styles.welcomeSubtitle}>안녕하세요, <Text style={{ fontWeight: 'bold', color: '#4A90E2' }}>{userName}</Text>님</Text>
          </View>
        </View>
        <TouchableOpacity style={styles.memberButton} onPress={() => router.push('/admin-members')}>
          <Text style={styles.memberButtonText}>회원</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.sectionTitle}>다가오는 모임</Text>

      <FlatList data={events} renderItem={renderEventItem} keyExtractor={item => item.id} ListEmptyComponent={<Text style={styles.emptyText}>등록된 모임이 없습니다.</Text>} contentContainerStyle={{ paddingBottom: 80 }} />

      {/* 🔥 관리자 여부에 따라 버튼 렌더링 */}
      {isAdmin ? (
        // 관리자일 경우: 기존 "새 모임" 버튼
        <TouchableOpacity style={styles.extendedFab} onPress={() => router.push('/admin-create')}>
          <Text style={{ fontSize: 20, color: 'white' }}>➕</Text>
          <Text style={styles.fabText}>새 모임</Text>
        </TouchableOpacity>
      ) : (
        // 일반 회원일 경우: "번개 모임 만들기" 버튼
        <TouchableOpacity style={[styles.extendedFab, { backgroundColor: '#FF9500' }]} onPress={() => router.push('./create-lightning')}>
          <Text style={{ fontSize: 20, color: 'white' }}>⚡</Text>
          <Text style={styles.fabText}>모임 생성</Text>
        </TouchableOpacity>
      )}


      {/* 모달 부분은 그대로 유지 */}
      <Modal animationType="fade" transparent={true} visible={modalVisible} onRequestClose={() => setModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalView}>
            <Text style={styles.modalTitle}>{modalConfig.title}</Text>
            <Text style={styles.modalMessage}>{modalConfig.message}</Text>
            <View style={styles.modalButtonRow}>
              {modalConfig.showCancel && <TouchableOpacity style={[styles.modalButton, styles.modalButtonCancel]} onPress={() => setModalVisible(false)}><Text style={styles.textStyle}>취소</Text></TouchableOpacity>}
              <TouchableOpacity style={[styles.modalButton, styles.modalButtonConfirm]} onPress={handleModalConfirm}><Text style={styles.textStyle}>확인</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  // ... (기존 스타일 유지) ...
  container: { flex: 1, backgroundColor: '#f8f9fa', padding: 20, paddingTop: 50 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  titleContainer: { flexDirection: 'row', alignItems: 'center' },
  headerLogo: { width: 40, height: 40, marginRight: 10, borderRadius: 10 },
  welcomeTitle: { fontSize: 20, fontWeight: 'bold', color: '#333' },
  welcomeSubtitle: { fontSize: 14, color: '#555', marginTop: 2 },
  memberButton: { backgroundColor: '#333', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 20 },
  memberButtonText: { color: 'white', fontWeight: 'bold', fontSize: 12 },
  sectionTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 15, color: '#333' },
  card: { backgroundColor: 'white', borderRadius: 15, padding: 18, marginBottom: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 5, elevation: 2 },
  cardContent: { flex: 1 },
  cardTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 8, color: '#333' },
  infoRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  cardText: { marginLeft: 6, color: '#666', fontSize: 14 },
  emptyText: { textAlign: 'center', color: '#999', marginTop: 30 },
  deleteBtn: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: '#FF3B30', marginLeft: 10 },
  deleteBtnText: { color: '#FF3B30', fontSize: 12, fontWeight: 'bold' },
  extendedFab: { position: 'absolute', right: 20, bottom: 20, flexDirection: 'row', alignItems: 'center', backgroundColor: '#4A90E2', paddingVertical: 12, paddingHorizontal: 20, borderRadius: 30, shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 4.65, elevation: 8 },
  fabText: { color: 'white', fontWeight: 'bold', fontSize: 16, marginLeft: 5 },
  modalOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0, 0, 0, 0.5)' },
  modalView: { width: '80%', backgroundColor: 'white', borderRadius: 20, padding: 25, alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 4, elevation: 5 },
  modalTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 10 },
  modalMessage: { fontSize: 16, marginBottom: 20, textAlign: 'center', color: '#555' },
  modalButtonRow: { flexDirection: 'row', justifyContent: 'space-between', width: '100%' },
  modalButton: { borderRadius: 10, padding: 12, elevation: 2, flex: 1, marginHorizontal: 5 },
  modalButtonCancel: { backgroundColor: '#ccc' },
  modalButtonConfirm: { backgroundColor: '#FF3B30' },
  textStyle: { color: 'white', fontWeight: 'bold', textAlign: 'center', fontSize: 16 },

  // 🔥 이모지 스타일 추가
  emoji: { fontSize: 16, width: 20, textAlign: 'center' },
});

export default HomeScreen;