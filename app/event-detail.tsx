import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { addDoc, collection, deleteDoc, doc, getDoc, onSnapshot, orderBy, query, updateDoc } from 'firebase/firestore';
import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, Share, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { auth, db } from '../firebaseConfig';

interface Applicant {
  id: string;
  type: 'member' | 'guest';
  name: string;
  level: string;
  gender?: string;
  uid?: string;
  hostUid?: string;
  assignedCourt?: string;
  status: 'approved' | 'wait'; // 'approved' 또는 'wait'
  isAttended?: boolean; // 출석 여부 (신청 완료된 사람만 해당)
  createdAt: any;
}

interface Game {
  id: string;
  gameNumber: number;
  players: Applicant[];
  status: 'playing' | 'waiting';
  courtNumber?: number;
  createdAt: any;
  acknowledgementNeeded?: boolean;
  assignedPlayerUids?: string[];
}

interface ModalConfig { title: string; message: string; showCancel: boolean; onConfirm: () => void | Promise<void>; }
const LEVELS = ['S조', 'A조', 'B조', 'C조', 'D조', 'E조'];

const EventDetailScreen = () => {
  const { id, lastAcknowledgedCourt } = useLocalSearchParams();
  const router = useRouter();
  const user = auth.currentUser;
  const insets = useSafeAreaInsets();

  const [eventData, setEventData] = useState<any>(null);
  const [applicants, setApplicants] = useState<Applicant[]>([]);
  const [games, setGames] = useState<Game[]>([]);
  const [totalCourts, setTotalCourts] = useState(0);

  const [showGuestForm, setShowGuestForm] = useState(false);
  const [guestName, setGuestName] = useState('');
  const [guestGender, setGuestGender] = useState('');
  const [guestLevel, setGuestLevel] = useState('');

  const eventId = Array.isArray(id) ? id[0] : id;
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

  // 🔥 신청자 필터링 로직 수정
  const approvedApplicants = applicants.filter(app => app.isAttended); // 출석 완료한 회원
  const notAttendedApplicants = applicants.filter(app => !app.isAttended && app.status === 'approved'); // 신청은 했지만 미출석인 회원
  const waitingListApplicants = applicants.filter(app => app.status === 'wait'); // 대기 중인 회원
  
  const isFull = eventData && approvedApplicants.length + notAttendedApplicants.length >= eventData.maxPeople; // 정원 계산은 출석+미출석(승인된)으로

  useEffect(() => {
    if (!eventId) return;
    const fetchEvent = async () => {
      const docRef = doc(db, 'events', eventId);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        setEventData(docSnap.data());
        setTotalCourts(docSnap.data().totalCourts || 4);
      }
    };
    fetchEvent();

    const q = query(collection(db, 'events', eventId, 'applicants'), orderBy('createdAt', 'asc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list: Applicant[] = snapshot.docs.map(doc => {
        const data = doc.data();
        // 🔥 status 기본값 'approved'로 설정 (기존 신청자는 승인 상태로 간주)
        return { id: doc.id, ...data, status: data.status || 'approved', isAttended: data.isAttended || false } as Applicant;
      });
      setApplicants(list);
    });
    
    const qGames = query(collection(db, 'events', eventId, 'games'), orderBy('gameNumber', 'asc'));
    const unsubscribeGames = onSnapshot(qGames, (snapshot) => {
      const gameList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Game));
      setGames(gameList);

      if (user && user.uid) {
        const myCurrentGame = gameList.find(game =>
          game.status === 'playing' &&
          game.acknowledgementNeeded === true && // 알림이 필요한 게임
          game.assignedPlayerUids?.includes(user.uid) // 나에게 배정된 게임
        );

        // 🔥 알림 로직 개선:
        if (myCurrentGame) {
          // 나의 현재 게임이 있고, 아직 확인하지 않았다면 알림 화면으로 이동
          // lastAcknowledgedCourt는 이전에 확인했던 코트 번호를 기억하는 파라미터.
          // 현재 배정된 코트와 다르면 새 알림으로 간주하고 이동.
          if (String(myCurrentGame.courtNumber) !== lastAcknowledgedCourt) {
            router.replace({
              pathname: '/court-assignment',
              params: {
                courtNumber: String(myCurrentGame.courtNumber),
                eventId: eventId,
                gameId: myCurrentGame.id,
                gameNumber: String(myCurrentGame.gameNumber),
              }
            });
          }
        } else {
          // 내가 현재 어떤 게임에도 배정되어 있지 않거나,
          // 배정되었지만 acknowledgementNeeded가 false (이미 확인했거나, 알림 필요 없는 게임)인 경우

          // 만약 이전에 알림 화면에 있었다면 (lastAcknowledgedCourt 값이 있다면),
          // 게임이 종료되었거나 다른 이유로 더 이상 그 코트에 배정되어 있지 않으므로
          // 즉시 일반 이벤트 상세 화면으로 돌아옴.
          if (lastAcknowledgedCourt) {
            router.replace({
                pathname: `/event-detail`, // 다시 event-detail로 이동
                params: { id: eventId } // 현재 이벤트 ID 유지
            });
            // router.setParams({ lastAcknowledgedCourt: '' }); // 파라미터 초기화 (replace 사용 시 불필요)
          }
        }
      }
    });

    return () => { unsubscribe(); unsubscribeGames(); };
  }, [eventId, user, router, lastAcknowledgedCourt]);

  const handleShare = async () => {
    try {
      const appUrl = "https://mintonclover.web.app"; 
      const message = `[민턴클로버] 🏸\n\n${eventData.title}\n📅 ${eventData.date}\n📍 ${eventData.location}\n\n지금 바로 신청하세요!\n👇👇\n${appUrl}`;
      if (Platform.OS === 'web') {
        if (navigator.share) await navigator.share({ title: '민턴클로버 모임 공유', text: message, url: appUrl });
        else window.alert("링크가 복사되었습니다! (카톡에 붙여넣기 하세요)\n\n" + message);
      } else {
        await Share.share({ message: message });
      }
    } catch (error) { console.log('공유 실패', error); }
  };

  const toggleAttendance = async (applicantId: string, currentStatus: boolean) => {
    try { 
        await updateDoc(doc(db, 'events', eventId, 'applicants', applicantId), { isAttended: !currentStatus }); 
    } catch (e) { 
        console.error("출석 처리 실패: ", e);
        showModal("오류", "출석 처리에 실패했습니다."); 
    }
  };
  
  const handleApplySelf = async () => {
      if (!user) { showModal('로그인 필요', '로그인이 필요합니다.'); return; }
      const alreadyApplied = applicants.find(app => app.uid === user?.uid && (app.status === 'approved' || app.status === 'wait'));
      if (alreadyApplied) { showModal('알림', '이미 신청하셨거나 대기 중입니다.'); return; }
      
      let myName = user?.email?.split('@')[0] || '익명';
      let myLevel = 'C조'; 
      let myGender = '남';

      try {
        const userDoc = await getDoc(doc(db, "users", user?.uid!));
        if (userDoc.exists()) { 
            const d = userDoc.data(); 
            if(d.name) myName=d.name; 
            if(d.level) myLevel=d.level; 
            if(d.gender) myGender=d.gender; 
        }
        
        // 🔥 신청 시 정원 초과 여부에 따라 status 결정
        const currentApprovedCount = applicants.filter(app => app.status === 'approved').length;
        const newStatus = (currentApprovedCount < eventData.maxPeople) ? 'approved' : 'wait';

        await addDoc(collection(db, 'events', eventId, 'applicants'), {
            type: 'member', name: myName, level: myLevel, gender: myGender, uid: user?.uid, status: newStatus, isAttended: false, createdAt: new Date()
        });
        showModal('완료', newStatus === 'approved' ? '참석 신청이 완료되었습니다! (체육관 도착 시 출석체크 눌러주세요!)' : '정원이 마감되어 대기 목록에 추가되었습니다.');
      } catch (e) { 
          console.error("신청 실패: ", e);
          showModal('오류', '신청 실패'); 
      }
  };

  const handleApplyGuest = async () => {
      if (!guestName || !guestGender || !guestLevel) { showModal('알림', '정보를 모두 입력해주세요.'); return; }
      
      try {
        // 🔥 게스트 신청 시 정원 초과 여부에 따라 status 결정
        const currentApprovedCount = applicants.filter(app => app.status === 'approved').length;
        const newStatus = (currentApprovedCount < eventData.maxPeople) ? 'approved' : 'wait';

          await addDoc(collection(db, 'events', eventId, 'applicants'), {
            type: 'guest', name: `${guestName} (G)`, gender: guestGender, level: guestLevel, hostUid: user?.uid, status: newStatus, isAttended: false, createdAt: new Date()
          });
          showModal('완료', newStatus === 'approved' ? '게스트 등록 완료! (출석체크 필요)' : '정원이 마감되어 대기 목록에 추가되었습니다.');
          setGuestName(''); setGuestGender(''); setGuestLevel(''); setShowGuestForm(false);
      } catch(e) { 
          console.error("게스트 신청 실패: ", e);
          showModal('오류', '게스트 신청 실패'); 
      }
  };

  const handleCancel = (targetApp: Applicant) => {
      const isMy = targetApp.uid === user?.uid || targetApp.hostUid === user?.uid;
      if (!isMy && !isAdmin) { showModal('권한 없음', '본인 신청만 취소 가능합니다.'); return; }
      
      showModal('취소 확인', '정말 취소하시겠습니까?', true, async () => {
          try {
            await deleteDoc(doc(db, 'events', eventId, 'applicants', targetApp.id));
            // 🔥 취소 후 대기자 목록에 있던 사람이 있다면 승격 (선착순)
            if (targetApp.status === 'approved') { // 취소된 사람이 정식 신청자였을 경우
                const firstWaiting = waitingListApplicants.sort((a, b) => a.createdAt.toDate().getTime() - b.createdAt.toDate().getTime())[0];
                if (firstWaiting) {
                    await updateDoc(doc(db, 'events', eventId, 'applicants', firstWaiting.id), { status: 'approved' });
                }
            }
          } catch(e) { 
              console.error("취소 실패: ", e);
              showModal("오류", "취소에 실패했습니다.");
          }
      });
  };

  if (!eventData) return <View style={styles.loading}><Text>로딩 중...</Text></View>;

  const playingGames = games.filter(g => g.status === 'playing').sort((a, b) => (a.courtNumber || 0) - (b.courtNumber || 0));
  const waitingGamesList = games.filter(g => g.status === 'waiting').sort((a, b) => a.createdAt.toDate().getTime() - b.createdAt.toDate().getTime());

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView 
        style={styles.container}
        contentContainerStyle={{ paddingBottom: 120 + insets.bottom }}
      >
        <View style={styles.headerNav}>
            <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                <Text style={styles.backButtonText}>← 목록으로</Text>
            </TouchableOpacity>
        </View>

        <View style={styles.eventCard}>
          <View style={styles.titleRow}>
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
                <Text style={styles.title}>{eventData.title}</Text>
                <TouchableOpacity onPress={handleShare} style={styles.shareButton}><Text style={styles.shareBtnText}>공유하기</Text></TouchableOpacity>
                {isAdmin && <TouchableOpacity onPress={() => router.push({ pathname: '/admin-create', params: { id: eventId } })} style={styles.editButton}><Text style={styles.editBtnText}>수정하기</Text></TouchableOpacity>}
            </View>
            <View style={[styles.badge, isFull ? styles.badgeClosed : styles.badgeOpen]}><Text style={styles.badgeText}>{isFull ? '정원 마감' : '모집중'}</Text></View>
          </View>
          <Text style={styles.infoText}>📅 {eventData.date}</Text>
          <Text style={styles.infoText}>📍 {eventData.location}</Text>
          <Text style={[styles.infoText, isFull && { color: '#FF3B30', fontWeight: 'bold' }]}>
            👥 참석 {approvedApplicants.length + notAttendedApplicants.length}명 / 총원 {eventData.maxPeople}명 / 대기 {waitingListApplicants.length}명
          </Text>
        </View>

        {/* 코트 현황판 */}
        {totalCourts > 0 ? ( 
            <View style={styles.gameSection}>
                <Text style={styles.sectionTitle}>🏸 실시간 코트 현황</Text>
                <View style={styles.courtStatusGrid}>
                    {Array.from({ length: totalCourts }).map((_, idx) => {
                        const courtNum = idx + 1;
                        const gameOnCourt = playingGames.find(g => g.courtNumber === courtNum);
                        return (
                            <View key={courtNum} style={[styles.courtStatusCard, !gameOnCourt && styles.emptyCourtCard]}>
                                <Text style={styles.courtStatusNumber}>{courtNum}번 코트</Text>
                                {gameOnCourt ? (
                                    <>
                                        <Text style={styles.courtStatusGameNum}>Game {gameOnCourt.gameNumber}</Text>
                                        <View style={styles.courtStatusPlayers}>
                                            {gameOnCourt.players.map((p, i) => (<Text key={i} style={styles.courtStatusPlayerName}>{p.name}</Text>))}
                                        </View>
                                    </>
                                ) : ( <Text style={styles.emptyCourtText}>비어있음</Text> )}
                            </View>
                        );
                    })}
                </View>

                {waitingGamesList.length > 0 && (
                    <View style={styles.waitingGamesContainer}>
                        <Text style={styles.waitingGamesTitle}>대기 게임 ({waitingGamesList.length})</Text>
                        {waitingGamesList.map((game, index) => (
                            <View key={game.id} style={styles.waitingGameItem}>
                                <Text style={styles.waitingGameRank}>{index + 1}순위</Text>
                                <Text style={styles.waitingGameNum}>Game {game.gameNumber}</Text>
                                <Text style={styles.waitingGamePlayers}>{game.players.map(p => p.name).join(', ')}</Text>
                            </View>
                        ))}
                    </View>
                )}
            </View>
        ) : ( <Text style={styles.emptyGameText}>현재 코트 설정이 없거나 게임이 진행되지 않고 있습니다.</Text> )}

        {/* 🔥 출석 회원 */}
        <Text style={styles.sectionTitle}>✅ 출석 회원 ({approvedApplicants.length}명)</Text>
        <View style={styles.listContainer}>
          {approvedApplicants.length === 0 && <Text style={styles.emptyText}>출석한 회원이 없습니다.</Text>}
          {approvedApplicants.map((item, index) => (
            <View key={item.id} style={styles.listItem}>
              <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                <Text style={styles.rankBadge}>{index + 1}</Text>
                <View style={{ flex: 1 }}>
                    <View style={{flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap'}}>
                        <Text style={styles.listName}>{item.name} <Text style={{ fontSize: 12, color: '#666', fontWeight: 'normal' }}>({item.gender})</Text></Text>
                    </View>
                    <Text style={styles.listLevel}>급수: {item.level}</Text>
                </View>
                {(item.uid === user?.uid || isAdmin) && (
                  <TouchableOpacity style={[styles.checkInBtn, item.isAttended ? styles.checkInBtnActive : styles.checkInBtnInactive]} onPress={() => toggleAttendance(item.id, item.isAttended || false)}>
                    <Text style={[styles.checkInText, item.isAttended && {color: 'white'}]}>{item.isAttended ? '출석완료' : '출석체크'}</Text>
                  </TouchableOpacity>
                )}
              </View>
              {(item.uid === user?.uid || item.hostUid === user?.uid || isAdmin) && (
                <TouchableOpacity style={styles.cancelBtn} onPress={() => handleCancel(item)}><Text style={styles.cancelBtnText}>참석취소</Text></TouchableOpacity>
              )}
            </View>
          ))}
        </View>

        {/* 🔥 미출석 회원 (신청 완료했지만 아직 출석 체크 안 한 경우) */}
        {notAttendedApplicants.length > 0 && (
            <>
                <Text style={[styles.sectionTitle, { marginTop: 20, color: '#FF9500' }]}>⚠️ 미출석 회원 ({notAttendedApplicants.length}명)</Text>
                <View style={[styles.listContainer, { borderColor: '#FF9500', borderWidth: 1 }]}>
                {notAttendedApplicants.map((item, index) => (
                    <View key={item.id} style={styles.listItem}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                            <Text style={[styles.rankBadge, { backgroundColor: '#FFF3E0', color: '#FF9800' }]}>미출석</Text>
                            <View>
                                <Text style={styles.listName}>{item.name} ({item.gender})</Text>
                                <Text style={styles.listLevel}>급수: {item.level}</Text>
                            </View>
                        </View>
                        {(item.uid === user?.uid || item.hostUid === user?.uid || isAdmin) && (
                            <TouchableOpacity style={[styles.checkInBtn, item.isAttended ? styles.checkInBtnActive : styles.checkInBtnInactive]} onPress={() => toggleAttendance(item.id, item.isAttended || false)}>
                                <Text style={[styles.checkInText, item.isAttended && {color: 'white'}]}>{item.isAttended ? '출석완료' : '출석체크'}</Text>
                            </TouchableOpacity>
                        )}
                        {(item.uid === user?.uid || item.hostUid === user?.uid || isAdmin) && (
                            <TouchableOpacity style={styles.cancelBtn} onPress={() => handleCancel(item)}><Text style={styles.cancelBtnText}>취소</Text></TouchableOpacity>
                        )}
                    </View>
                ))}
                </View>
            </>
        )}

        {/* 🔥 대기 회원 (정원 초과로 대기열에 있는 경우) */}
        {waitingListApplicants.length > 0 && (
            <>
                <Text style={[styles.sectionTitle, { marginTop: 20, color: '#FF9500' }]}>⏳ 대기 회원 ({waitingListApplicants.length}명)</Text>
                <View style={[styles.listContainer, { borderColor: '#FF9500', borderWidth: 1 }]}>
                {waitingListApplicants.map((item, index) => (
                    <View key={item.id} style={styles.listItem}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                            <Text style={[styles.rankBadge, { backgroundColor: '#FFF3E0', color: '#FF9800' }]}>대기 {index + 1}</Text>
                            <View>
                                <Text style={styles.listName}>{item.name} ({item.gender})</Text>
                                <Text style={styles.listLevel}>급수: {item.level}</Text>
                            </View>
                        </View>
                        {(item.uid === user?.uid || item.hostUid === user?.uid || isAdmin) && (
                            <TouchableOpacity style={styles.cancelBtn} onPress={() => handleCancel(item)}><Text style={styles.cancelBtnText}>취소</Text></TouchableOpacity>
                        )}
                    </View>
                ))}
                </View>
            </>
        )}
      </ScrollView>

      {isAdmin && (
        <TouchableOpacity style={[styles.adminMatchButton, { bottom: insets.bottom + 80 }]} onPress={() => router.push({ pathname: '/admin-matching', params: { eventId: eventId } })}>
            <Text style={{ fontSize: 20 }}>🎾</Text>
            <Text style={{ color: 'white', fontWeight: 'bold', marginLeft: 5 }}>게임 배정</Text>
        </TouchableOpacity>
      )}
    
      <View style={[styles.footer, { paddingBottom: insets.bottom || 20 }]}>
        <TouchableOpacity style={[styles.applyButton, isFull && { backgroundColor: '#FF9500' }]} onPress={handleApplySelf}>
            <Text style={styles.buttonText}>🙋 신청하기</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.guestButton, isFull && { backgroundColor: '#FFF3E0' }]} onPress={() => setShowGuestForm(!showGuestForm)}>
            <Text style={[styles.guestButtonText, isFull && { color: '#FF9500' }]}>+ 게스트</Text>
        </TouchableOpacity>
      </View>
      
      {showGuestForm && (
         <View style={[styles.guestForm, { bottom: insets.bottom + 80 }]}>
             <Text style={styles.formTitle}>게스트 정보 입력</Text>
             <Text style={styles.label}>이름</Text>
             <TextInput style={styles.input} placeholder="게스트 이름" value={guestName} onChangeText={setGuestName} />
              <Text style={styles.label}>성별</Text>
              <View style={styles.selectionRow}>
                {['남', '여'].map((gen) => (
                  <TouchableOpacity key={gen} style={[styles.selectButton, guestGender === gen && styles.selectButtonActive, { flex: 1 }]} onPress={() => setGuestGender(gen)}>
                    <Text style={[styles.selectText, guestGender === gen && styles.selectTextActive]}>{gen}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={styles.label}>급수</Text>
              <View style={[styles.selectionRow, { flexWrap: 'wrap' }]}>
                {LEVELS.map((lvl) => (
                  <TouchableOpacity key={lvl} style={[styles.selectButton, guestLevel === lvl && styles.selectButtonActive, { width: '30%', marginBottom: 8 }]} onPress={() => setGuestLevel(lvl)}>
                    <Text style={[styles.selectText, guestLevel === lvl && styles.selectTextActive]}>{lvl}</Text>
                  </TouchableOpacity>
                ))}
              </View>
             <TouchableOpacity style={styles.confirmButton} onPress={handleApplyGuest}>
                <Text style={styles.confirmButtonText}>등록하기</Text>
             </TouchableOpacity>
         </View>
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
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8f9fa' },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  eventCard: { backgroundColor: 'white', padding: 20, margin: 20, borderRadius: 12, elevation: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  title: { fontSize: 22, fontWeight: 'bold', marginRight: 10, flexShrink: 1 },
  badge: { paddingVertical: 4, paddingHorizontal: 8, borderRadius: 6 },
  badgeOpen: { backgroundColor: '#E3F2FD', borderColor: '#4A90E2', borderWidth: 1 },
  badgeClosed: { backgroundColor: '#FFF3E0', borderColor: '#FF9500', borderWidth: 1 },
  badgeText: { fontSize: 12, fontWeight: 'bold', color: '#333' },
  infoText: { fontSize: 16, color: '#555', marginBottom: 5 },
  sectionTitle: { fontSize: 18, fontWeight: 'bold', marginLeft: 20, marginBottom: 10, marginTop: 10 },
  listContainer: { backgroundColor: 'white', marginHorizontal: 20, borderRadius: 12, padding: 10, marginBottom: 20 },
  listItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#eee' },
  rankBadge: { backgroundColor: '#eee', width: 60, height: 24, borderRadius: 12, textAlign: 'center', lineHeight: 24, marginRight: 10, fontWeight: 'bold', color: '#555', fontSize: 12 },
  listName: { fontSize: 16, fontWeight: '600' },
  listLevel: { fontSize: 12, color: '#888' },
  emptyText: { textAlign: 'center', color: '#999', padding: 20 },
  
  footer: { 
    position: 'absolute', bottom: 0, width: '100%', 
    flexDirection: 'row', padding: 10, backgroundColor: 'white', 
    borderTopWidth: 1, borderTopColor: '#eee', zIndex: 100 
  },
  applyButton: { flex: 2, backgroundColor: '#4A90E2', padding: 15, borderRadius: 10, marginRight: 10, alignItems: 'center' },
  buttonText: { color: 'white', fontWeight: 'bold', fontSize: 16 },
  guestButton: { flex: 1, backgroundColor: '#E0E0E0', padding: 15, borderRadius: 10, alignItems: 'center' },
  guestButtonText: { color: '#333', fontWeight: 'bold' },

  guestForm: { 
    position: 'absolute', left: 10, right: 10, 
    backgroundColor: 'white', padding: 20, borderRadius: 15, 
    shadowColor: "#000", shadowOpacity: 0.25, shadowRadius: 3.84, elevation: 5, zIndex: 101 
  },
  formTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 15, textAlign: 'center' },
  label: { fontSize: 14, fontWeight: 'bold', color: '#555', marginBottom: 5, marginTop: 5 },
  input: { borderWidth: 1, borderColor: '#ddd', padding: 10, borderRadius: 8, fontSize: 16, marginBottom: 10, backgroundColor: '#f9f9f9' },
  selectionRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  selectButton: { paddingVertical: 10, paddingHorizontal: 5, borderWidth: 1, borderColor: '#ddd', borderRadius: 8, alignItems: 'center', backgroundColor: 'white', marginHorizontal: 2 },
  selectButtonActive: { backgroundColor: '#4A90E2', borderColor: '#4A90E2' },
  selectText: { color: '#333' },
  selectTextActive: { color: 'white', fontWeight: 'bold' },
  confirmButton: { backgroundColor: '#333', padding: 15, borderRadius: 8, alignItems: 'center', marginTop: 15 },
  confirmButtonText: { color: 'white', fontWeight: 'bold', fontSize: 16 },

  adminMatchButton: { 
    position: 'absolute', right: 20, 
    backgroundColor: '#FF9500', flexDirection: 'row', alignItems: 'center', 
    paddingVertical: 12, paddingHorizontal: 20, borderRadius: 30, 
    shadowColor: "#000", shadowOpacity: 0.3, shadowRadius: 4, elevation: 6, zIndex: 99 
  },
  checkInBtn: { marginLeft: 8, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 20, borderWidth: 1 },
  checkInBtnActive: { backgroundColor: '#34C759', borderColor: '#34C759' },
  checkInBtnInactive: { backgroundColor: 'white', borderColor: '#bbb' },
  checkInText: { fontSize: 11, fontWeight: 'bold', color: '#888' },
  cancelBtn: { marginLeft: 8, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 20, borderWidth: 1, backgroundColor: 'white', borderColor: '#FF3B30' },
  cancelBtnText: { fontSize: 11, fontWeight: 'bold', color: '#FF3B30' },
  shareButton: { marginLeft: 5, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 20, borderWidth: 1, borderColor: '#4A90E2', backgroundColor: 'white' },
  shareBtnText: { fontSize: 11, fontWeight: 'bold', color: '#4A90E2' },
  editButton: { marginLeft: 5, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 20, borderWidth: 1, borderColor: '#999', backgroundColor: 'white' },
  editBtnText: { fontSize: 11, fontWeight: 'bold', color: '#999' },
  headerNav: { marginBottom: 10, paddingHorizontal: 20, paddingTop: 10 },
  backButton: { paddingVertical: 10, paddingRight: 20, alignSelf: 'flex-start' },
  backButtonText: { fontSize: 16, color: '#666', fontWeight: 'bold' },
  modalOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0, 0, 0, 0.5)' },
  modalView: { width: '80%', backgroundColor: 'white', borderRadius: 20, padding: 25, alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 4, elevation: 5 },
  modalTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 10 },
  modalMessage: { fontSize: 16, marginBottom: 20, textAlign: 'center', color: '#555' },
  modalButtonRow: { flexDirection: 'row', justifyContent: 'space-between', width: '100%' },
  modalButton: { borderRadius: 10, padding: 12, elevation: 2, flex: 1, marginHorizontal: 5 },
  modalButtonCancel: { backgroundColor: '#ccc' },
  modalButtonConfirm: { backgroundColor: '#4A90E2' },
  textStyle: { color: 'white', fontWeight: 'bold', textAlign: 'center', fontSize: 16 },
  
  gameSection: { marginBottom: 20, paddingHorizontal: 20 },
  courtStatusGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 10, gap: 10 },
  courtStatusCard: { width: '48%', backgroundColor: 'white', borderRadius: 8, padding: 10, borderWidth: 1, borderColor: '#FF9500', minHeight: 120, justifyContent: 'center', alignItems: 'center' },
  emptyCourtCard: { borderColor: '#ddd', backgroundColor: '#f0f0f0' },
  courtStatusNumber: { fontSize: 18, fontWeight: 'bold', color: '#FF9500', marginBottom: 5 },
  courtStatusGameNum: { fontSize: 14, fontWeight: 'bold', color: '#333', marginBottom: 5 },
  courtStatusPlayers: { alignItems: 'center' },
  courtStatusPlayerName: { fontSize: 12, color: '#555' },
  emptyCourtText: { fontSize: 16, color: '#888', fontWeight: 'bold' },
  waitingGamesContainer: { marginTop: 20, backgroundColor: 'white', borderRadius: 8, padding: 15, borderWidth: 1, borderColor: '#ddd' },
  waitingGamesTitle: { fontSize: 16, fontWeight: 'bold', color: '#333', marginBottom: 10 },
  waitingGameItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#eee' },
  waitingGameRank: { fontSize: 12, fontWeight: 'bold', color: '#4A90E2', marginRight: 10, width: 60, textAlign: 'center' },
  waitingGameNum: { fontSize: 14, fontWeight: 'bold', color: '#555', marginRight: 10 },
  waitingGamePlayers: { fontSize: 13, color: '#777', flexShrink: 1 },
  emptyGameText: { textAlign: 'center', color: '#999', marginVertical: 20, fontSize: 16 }
});

export default EventDetailScreen;