import { useRouter } from 'expo-router';
import { collection, deleteDoc, doc, getDoc, onSnapshot, orderBy, query } from 'firebase/firestore';
import React, { useEffect, useState } from 'react';
import { FlatList, LayoutAnimation, Modal, Platform, StyleSheet, Text, TouchableOpacity, UIManager, View } from 'react-native';
import { auth, db } from '../../firebaseConfig';

// 안드로이드 애니메이션 설정
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

interface Notice { id: string; title: string; content: string; date: string; author: string; }
interface ModalConfig { title: string; message: string; showCancel: boolean; onConfirm: () => void | Promise<void>; }

const NoticeScreen = () => {
  const router = useRouter();
  const user = auth.currentUser;
  const [notices, setNotices] = useState<Notice[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null); 
  const [isAdmin, setIsAdmin] = useState(false);

  const [modalVisible, setModalVisible] = useState(false);
  const [modalConfig, setModalConfig] = useState<ModalConfig>({ title: '', message: '', showCancel: false, onConfirm: () => {}, });

  const showModal = (title: string, message: string, showCancel: boolean = false, onConfirm: () => void | Promise<void> = () => {}) => {
    setModalConfig({ title, message, showCancel, onConfirm });
    setModalVisible(true);
  };
  const handleModalConfirm = async () => { setModalVisible(false); if (modalConfig.onConfirm) await modalConfig.onConfirm(); };

  useEffect(() => {
    const checkAdmin = async () => {
      if (user) {
        const userDoc = await getDoc(doc(db, "users", user.uid));
        if (userDoc.exists()) {
          const role = userDoc.data().role;
          setIsAdmin(['developer', 'super_admin', 'admin'].includes(role));
        }
      }
    };
    checkAdmin();
  }, [user]);

  useEffect(() => {
    const q = query(collection(db, 'notices'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list: Notice[] = snapshot.docs.map(doc => ({ id: doc.id, ...(doc.data() as Omit<Notice, 'id'>) }));
      setNotices(list);
    });
    return () => unsubscribe();
  }, []);

  const handleDelete = (id: string) => {
    showModal('삭제', '이 공지사항을 삭제하시겠습니까?', true, async () => { await deleteDoc(doc(db, 'notices', id)); });
  };

  const toggleExpand = (id: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedId(expandedId === id ? null : id);
  };

  const renderItem = ({ item }: { item: Notice }) => {
    const isExpanded = expandedId === item.id;
    return (
      <View style={styles.card}>
        <TouchableOpacity onPress={() => toggleExpand(item.id)} style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
                <Text style={styles.date}>{item.date}</Text>
                {isAdmin && (
                    <TouchableOpacity onPress={() => handleDelete(item.id)} style={styles.deleteBtn}>
                        <Text style={styles.deleteBtnText}>삭제</Text>
                    </TouchableOpacity>
                )}
            </View>
            <Text style={styles.title}>{item.title}</Text>
          </View>
          
          {/* 🔥 [수정됨] Ionicons 제거 -> 텍스트 화살표 사용 */}
          <Text style={{ fontSize: 18, color: '#666', marginLeft: 10 }}>
            {isExpanded ? "▲" : "▼"}
          </Text>
        </TouchableOpacity>

        {isExpanded && (
          <View style={styles.contentBox}>
            <Text style={styles.contentText}>{item.content}</Text>
            <Text style={styles.author}>작성자: {item.author}</Text>
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>📢 공지사항</Text>
      </View>

      <FlatList
        data={notices}
        renderItem={renderItem}
        keyExtractor={item => item.id}
        ListEmptyComponent={<Text style={styles.emptyText}>등록된 공지사항이 없습니다.</Text>}
        contentContainerStyle={{ paddingBottom: 80 }}
      />

      {isAdmin && (
        <TouchableOpacity style={styles.extendedFab} onPress={() => router.push('/admin-notice-write')}>
            {/* 🔥 [수정됨] Ionicons 제거 -> 이모지 사용 */}
            <Text style={{ fontSize: 20 }}>✏️</Text>
            <Text style={styles.fabText}>글쓰기</Text>
        </TouchableOpacity>
      )}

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
  container: { flex: 1, backgroundColor: '#f8f9fa', padding: 20, paddingTop: 50 },
  header: { marginBottom: 20, alignItems: 'center' },
  headerTitle: { fontSize: 22, fontWeight: 'bold', color: '#333' },
  card: { backgroundColor: 'white', borderRadius: 12, marginBottom: 12, padding: 15, shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3, elevation: 2 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  date: { fontSize: 12, color: '#888' },
  title: { fontSize: 16, fontWeight: 'bold', color: '#333' },
  contentBox: { marginTop: 15, paddingTop: 15, borderTopWidth: 1, borderTopColor: '#eee' },
  contentText: { fontSize: 15, color: '#444', lineHeight: 22 },
  author: { fontSize: 12, color: '#999', marginTop: 10, textAlign: 'right' },
  emptyText: { textAlign: 'center', color: '#999', marginTop: 50 },

  deleteBtn: { paddingVertical: 4, paddingHorizontal: 8, borderRadius: 6, borderWidth: 1, borderColor: '#FF3B30' },
  deleteBtnText: { color: '#FF3B30', fontSize: 11, fontWeight: 'bold' },

  extendedFab: {
    position: 'absolute', right: 20, bottom: 20,
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#4A90E2', paddingVertical: 12, paddingHorizontal: 20, borderRadius: 30,
    shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 4.65, elevation: 8
  },
  fabText: { color: 'white', fontWeight: 'bold', fontSize: 16, marginLeft: 5 },

  modalOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0, 0, 0, 0.5)' },
  modalView: { width: '80%', backgroundColor: 'white', borderRadius: 20, padding: 25, alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 4, elevation: 5 },
  modalTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 10 },
  modalMessage: { fontSize: 16, marginBottom: 20, textAlign: 'center', color: '#555' },
  modalButtonRow: { flexDirection: 'row', justifyContent: 'space-between', width: '100%' },
  modalButton: { borderRadius: 10, padding: 12, elevation: 2, flex: 1, marginHorizontal: 5 },
  modalButtonCancel: { backgroundColor: '#ccc' },
  modalButtonConfirm: { backgroundColor: '#FF3B30' }, // 삭제니까 빨간색
  textStyle: { color: 'white', fontWeight: 'bold', textAlign: 'center', fontSize: 16 },
});

export default NoticeScreen;