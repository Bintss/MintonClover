import { useRouter } from 'expo-router';
import { collection, deleteDoc, doc, getDoc, onSnapshot, orderBy, query, updateDoc } from 'firebase/firestore';
import React, { useEffect, useState } from 'react';
import { FlatList, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { auth, db } from '../../firebaseConfig';

interface UserData {
  id: string;
  email: string;
  role: string;
  name?: string;
  isLessonMember?: boolean;
}

interface ModalConfig {
  title: string;
  message: string;
  onConfirm: () => Promise<void>;
}

const AdminMembersScreen = () => {
  const router = useRouter();
  const [users, setUsers] = useState<UserData[]>([]);
  const [myRole, setMyRole] = useState('');
  const currentUser = auth.currentUser;

  const [modalVisible, setModalVisible] = useState(false);
  const [modalConfig, setModalConfig] = useState<ModalConfig>({
    title: '',
    message: '',
    onConfirm: async () => {},
  });

  useEffect(() => {
    const fetchMyRole = async () => {
      if (currentUser) {
        const userDoc = await getDoc(doc(db, "users", currentUser.uid));
        if (userDoc.exists()) setMyRole(userDoc.data().role);
      }
    };
    fetchMyRole();
  }, []);

  useEffect(() => {
    const q = query(collection(db, "users"), orderBy("role", "asc")); 
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const userList: UserData[] = snapshot.docs.map(doc => ({
        id: doc.id,
        ...(doc.data() as Omit<UserData, 'id'>)
      }));
      userList.sort((a, b) => (a.role === 'pending' ? -1 : 1));
      setUsers(userList);
    });
    return () => unsubscribe();
  }, []);

  const confirmAction = (title: string, message: string, onConfirm: () => Promise<void>) => {
    setModalConfig({ title, message, onConfirm });
    setModalVisible(true);
  };

  const handleModalConfirm = async () => {
    setModalVisible(false);
    await modalConfig.onConfirm();
  };

  // 1. 가입 승인
  const approveUser = (userId: string, email: string) => {
    confirmAction("가입 승인", `${email}님의 가입을 승인하시겠습니까?`, async () => {
      try { await updateDoc(doc(db, "users", userId), { role: 'member' }); } catch (e) { console.error(e); }
    });
  };

  // 2. 일반 등급 변경 (멤버 <-> 운영진)
  const changeRole = (userId: string, currentRole: string, email: string) => {
    if (userId === currentUser?.uid) return;
    
    let newRole = 'member';
    let actionText = '일반 회원으로 강등';

    if (currentRole === 'member') {
        newRole = 'admin';
        actionText = '운영진으로 승격';
    }

    confirmAction("권한 변경", `${email}님을 ${actionText} 하시겠습니까?`, async () => await updateDoc(doc(db, "users", userId), { role: newRole }));
  };

  // 3. 🔥 [신규] 개발자 전용: 운영진 -> 모임장 임명
  const promoteToSuperAdmin = (userId: string, email: string) => {
    confirmAction(
        "모임장 임명", 
        `⚠️ 주의: ${email}님을 모임장(Super Admin)으로 임명하시겠습니까?\n모임장은 모든 관리 권한을 갖습니다.`, 
        async () => await updateDoc(doc(db, "users", userId), { role: 'super_admin' })
    );
  };

  // 4. 레슨 관리
  const toggleLessonMember = (userId: string, isLesson: boolean, name: string) => {
    confirmAction("레슨 관리", `${name || '회원'}님을 ${!isLesson ? '레슨자로 등록' : '레슨자 해제'} 하시겠습니까?`, async () => await updateDoc(doc(db, "users", userId), { isLessonMember: !isLesson }));
  };

  // 5. 삭제
  const deleteUser = (userId: string, email: string) => {
    confirmAction("회원 삭제", `정말 ${email}님을 회원 목록에서 삭제하시겠습니까?`, async () => {
        try { await deleteDoc(doc(db, "users", userId)); } catch (e) { console.error(e); }
    });
  };

  const renderUserItem = ({ item }: { item: UserData }) => {
    const isPending = item.role === 'pending';
    const isMe = item.id === currentUser?.uid;
    
    // 권한 로직
    const canManageRole = (myRole === 'developer' && item.role !== 'developer') || (myRole === 'super_admin' && item.role !== 'developer' && item.role !== 'super_admin');
    const canManageLesson = ['developer', 'super_admin', 'admin'].includes(myRole);

    // 삭제 권한
    let canDelete = false;
    if (isMe) canDelete = false;
    else if (myRole === 'developer') canDelete = true;
    else if (myRole === 'super_admin') canDelete = item.role !== 'developer' && item.role !== 'super_admin';
    else if (myRole === 'admin') canDelete = item.role === 'member' || item.role === 'pending';

    return (
      <View style={[styles.userRow, isPending && styles.pendingRow]}>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={styles.userEmail}>
                  {item.name ? item.name : item.email.split('@')[0]}
                  {isMe && <Text style={{color: '#4A90E2', fontSize: 14}}> (나)</Text>}
              </Text>
              
              {item.isLessonMember && <View style={styles.lessonBadge}><Text style={styles.lessonBadgeText}>레슨</Text></View>}
              {isPending && <View style={styles.pendingBadge}><Text style={styles.pendingBadgeText}>승인대기</Text></View>}
          </View>
          <Text style={styles.userSubText}>{item.email}</Text>
          
          {!isPending && (
            <Text style={[styles.userRole, { color: item.role === 'developer' ? '#9C27B0' : item.role === 'super_admin' ? '#FF9500' : item.role === 'admin' ? '#4A90E2' : '#999' }]}>
                {item.role === 'developer' ? '🛠️ 개발자' : item.role === 'super_admin' ? '👑 모임장' : item.role === 'admin' ? '🛡️ 운영진' : '👤 일반회원'}
            </Text>
          )}
        </View>

        {/* 버튼 영역 */}
        <View style={{ alignItems: 'flex-end', gap: 6 }}>
            <View style={{ flexDirection: 'row', gap: 6 }}>
                {/* 승인 버튼 */}
                {isPending && canManageLesson && (
                    <TouchableOpacity style={styles.actionBtnGreen} onPress={() => approveUser(item.id, item.email)}>
                        <Text style={[styles.actionBtnText, {color:'white'}]}>승인</Text>
                    </TouchableOpacity>
                )}

                {/* 레슨 버튼 */}
                {!isPending && canManageLesson && (
                    <TouchableOpacity 
                        style={item.isLessonMember ? styles.actionBtnActive : styles.actionBtnOutline}
                        onPress={() => toggleLessonMember(item.id, item.isLessonMember || false, item.name || '')}
                    >
                        <Text style={item.isLessonMember ? styles.actionBtnTextWhite : styles.actionBtnTextGray}>
                            {item.isLessonMember ? '레슨해제' : '레슨등록'}
                        </Text>
                    </TouchableOpacity>
                )}
                
                {/* 🔥 [신규] 개발자 전용: 운영진을 모임장으로 임명하는 버튼 */}
                {!isPending && myRole === 'developer' && item.role === 'admin' && (
                     <TouchableOpacity 
                        style={styles.actionBtnGold} 
                        onPress={() => promoteToSuperAdmin(item.id, item.email)}
                    >
                        <Text style={styles.actionBtnTextWhite}>👑 모임장임명</Text>
                    </TouchableOpacity>
                )}

                {/* 승격/강등 버튼 */}
                {!isPending && canManageRole && (
                    <TouchableOpacity 
                        style={styles.actionBtnOutline} 
                        onPress={() => changeRole(item.id, item.role, item.email)}
                    >
                        <Text style={styles.actionBtnTextGray}>
                            {item.role === 'member' ? '승격' : '강등'}
                        </Text>
                    </TouchableOpacity>
                )}
            </View>
            
            {/* 삭제 버튼 */}
            {canDelete && (
                <TouchableOpacity 
                    style={styles.deleteBtn} 
                    onPress={() => deleteUser(item.id, item.email)}
                >
                    <Text style={styles.deleteBtnText}>회원 삭제</Text>
                </TouchableOpacity>
            )}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
        {/* 헤더 */}
        <View style={styles.headerRow}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
              <Text style={styles.backBtnText}>←</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>회원 목록</Text>
        </View>

        <FlatList data={users} renderItem={renderUserItem} keyExtractor={item => item.id} />
      
        <Modal animationType="fade" transparent={true} visible={modalVisible} onRequestClose={() => setModalVisible(false)}>
            <View style={styles.modalOverlay}>
            <View style={styles.modalView}>
                <Text style={styles.modalTitle}>{modalConfig.title}</Text>
                <Text style={styles.modalMessage}>{modalConfig.message}</Text>
                <View style={styles.modalButtonRow}>
                <TouchableOpacity style={[styles.modalButton, styles.modalButtonCancel]} onPress={() => setModalVisible(false)}><Text style={styles.textStyle}>취소</Text></TouchableOpacity>
                <TouchableOpacity style={[styles.modalButton, styles.modalButtonConfirm]} onPress={handleModalConfirm}><Text style={styles.textStyle}>확인</Text></TouchableOpacity>
                </View>
            </View>
            </View>
        </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, backgroundColor: '#fff' },
  headerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 20 },
  backBtn: { marginRight: 15, padding: 5 },
  backBtnText: { fontSize: 24, fontWeight: 'bold', color: '#333' },
  headerTitle: { fontSize: 22, fontWeight: 'bold' },

  userRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 15, borderBottomWidth: 1, borderBottomColor: '#eee' },
  pendingRow: { backgroundColor: '#FFF3E0', marginHorizontal: -20, paddingHorizontal: 20 },
  userEmail: { fontSize: 16, fontWeight: 'bold', color: '#333' },
  userSubText: { fontSize: 12, color: '#888', marginTop: 2 },
  userRole: { fontSize: 12, marginTop: 2 },
  lessonBadge: { backgroundColor: '#D4E157', marginLeft: 6, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  lessonBadgeText: { fontSize: 10, fontWeight: 'bold', color: '#33691E' },
  pendingBadge: { backgroundColor: '#FF9800', marginLeft: 6, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  pendingBadgeText: { fontSize: 10, fontWeight: 'bold', color: 'white' },

  actionBtnGreen: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 6, backgroundColor: '#4CAF50' },
  actionBtnActive: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 6, backgroundColor: '#9E9D24' },
  actionBtnOutline: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 6, borderWidth: 1, borderColor: '#ccc', backgroundColor: 'white' },
  
  // 🔥 [신규] 모임장 임명 버튼 스타일 (황금색)
  actionBtnGold: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 6, backgroundColor: '#FF9500' },

  actionBtnText: { fontSize: 12, fontWeight: 'bold' },
  actionBtnTextWhite: { fontSize: 12, fontWeight: 'bold', color: 'white' },
  actionBtnTextGray: { fontSize: 12, fontWeight: 'bold', color: '#666' },

  deleteBtn: { paddingVertical: 4, paddingHorizontal: 8, marginTop: 4, borderRadius: 4, backgroundColor: '#FFEBEE' },
  deleteBtnText: { fontSize: 11, fontWeight: 'bold', color: '#FF3B30' },

  modalOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0, 0, 0, 0.5)' },
  modalView: { width: '80%', backgroundColor: 'white', borderRadius: 20, padding: 25, alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 4, elevation: 5 },
  modalTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 10 },
  modalMessage: { fontSize: 16, marginBottom: 20, textAlign: 'center', color: '#555' },
  modalButtonRow: { flexDirection: 'row', justifyContent: 'space-between', width: '100%' },
  modalButton: { borderRadius: 10, padding: 12, elevation: 2, flex: 1, marginHorizontal: 5 },
  modalButtonCancel: { backgroundColor: '#ccc' },
  modalButtonConfirm: { backgroundColor: '#4A90E2' },
  textStyle: { color: 'white', fontWeight: 'bold', textAlign: 'center', fontSize: 16 },
});

export default AdminMembersScreen;