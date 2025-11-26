import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { addDoc, collection, doc, getDoc, onSnapshot, orderBy, query, updateDoc, writeBatch } from 'firebase/firestore';
import React, { useEffect, useState } from 'react';
import { FlatList, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { db } from '../firebaseConfig';

// --- 인터페이스 정의 ---
interface Applicant {
  id: string;
  name: string;
  level: string;
  gender?: string;
  isAttended?: boolean;
  uid?: string;
  status: 'approved' | 'wait';
  gameCount?: number;
}

interface Game {
  id: string;
  gameNumber: number;
  players: Applicant[];
  status: 'playing' | 'waiting' | 'finished'; // 'finished' 상태 포함
  courtNumber?: number;
  createdAt: any;
  acknowledgementNeeded?: boolean;
  assignedPlayerUids?: string[];
  endedAt?: any;
}

// 모달 설정 인터페이스
interface ModalConfig {
  title: string;
  message: string;
  showCancel: boolean;
  onConfirm: () => void | Promise<void>;
}

const AdminMatchingScreen = () => {
  const { eventId } = useLocalSearchParams();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [allApplicants, setAllApplicants] = useState<Applicant[]>([]);
  const [notAttendedApplicants, setNotAttendedApplicants] = useState<Applicant[]>([]);
  const [games, setGames] = useState<Game[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [totalCourts, setTotalCourts] = useState(4);
  const [editingTotalCourts, setEditingTotalCourts] = useState<string>('4');
  const [nextGameNum, setNextGameNum] = useState(1);
  const [playingPlayerIds, setPlayingPlayerIds] = useState<Set<string>>(new Set());

  // 모달 상태 및 헬퍼 함수
  const [modalVisible, setModalVisible] = useState(false);
  const [modalConfig, setModalConfig] = useState<ModalConfig>({ title: '', message: '', showCancel: false, onConfirm: () => { } });

  const showModal = (title: string, message: string, showCancel: boolean = false, onConfirm: () => void | Promise<void> = () => { }) => {
    setModalConfig({ title, message, showCancel, onConfirm });
    setModalVisible(true);
  };

  const handleModalConfirm = async () => {
    setModalVisible(false);
    if (modalConfig.onConfirm) await modalConfig.onConfirm();
  };

  // 데이터 리스너 설정
  useEffect(() => {
    // 총 코트 수 가져오기
    getDoc(doc(db, 'events', String(eventId))).then(snap => {
        if(snap.exists() && snap.data().totalCourts) {
            const currentTotalCourts = snap.data().totalCourts;
            setTotalCourts(currentTotalCourts);
            setEditingTotalCourts(String(currentTotalCourts));
        }
    });

    // 신청자 목록 리스너
    const qApp = query(collection(db, 'events', String(eventId), 'applicants'), orderBy('createdAt', 'asc'));
    const unsubApp = onSnapshot(qApp, (snapshot) => {
      const list = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        status: doc.data().status || 'approved',
        isAttended: doc.data().isAttended || false,
        gameCount: doc.data().gameCount || 0, 
      }) as Applicant);

      const attended = list.filter(app => app.isAttended && app.status === 'approved');
      const notAttended = list.filter(app => !app.isAttended && app.status === 'approved');
      
      setAllApplicants(attended);
      setNotAttendedApplicants(notAttended);
    });

    // 게임 목록 리스너
    const qGame = query(collection(db, 'events', String(eventId), 'games'), orderBy('gameNumber', 'asc'));
    const unsubGame = onSnapshot(qGame, (snapshot) => {
      // 🔥 'finished' 상태가 아닌 게임만 필터링하여 가져옵니다.
      const activeGamesList = snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() } as Game))
        .filter(game => game.status !== 'finished');

      setGames(activeGamesList);

      // 현재 게임 중인 플레이어 ID 추출 (activeGamesList에서 playing인 것만)
      const playingIds = new Set<string>();
      activeGamesList.filter(g => g.status === 'playing').forEach(g => g.players.forEach(p => playingIds.add(p.id)));
      setPlayingPlayerIds(playingIds);

      // 다음 게임 번호 계산 (전체 데이터 기준)
      const allGamesRaw = snapshot.docs.map(doc => doc.data().gameNumber as number);
      if(allGamesRaw.length > 0) {
          const maxNum = Math.max(...allGamesRaw);
          setNextGameNum(maxNum + 1);
      } else {
          setNextGameNum(1);
      }
    });

    return () => { unsubApp(); unsubGame(); };
  }, [eventId]);

  // 코트 수 저장 핸들러
  const handleSaveTotalCourts = async () => {
    const num = Number(editingTotalCourts);
    if (isNaN(num) || num <= 0 || !Number.isInteger(num)) {
      showModal("경고", "코트 수는 1 이상의 정수여야 합니다.");
      setEditingTotalCourts(String(totalCourts));
      return;
    }
    setTotalCourts(num);
    await updateDoc(doc(db, 'events', String(eventId)), { totalCourts: num });
    if (Platform.OS === 'web') console.log(`총 코트 수 ${num}으로 저장 완료`);
    showModal("저장 완료", `총 코트 수가 ${num}으로 설정되었습니다.`);
  };

  // 출석 체크 핸들러
  const toggleAttendance = async (applicantId: string, currentStatus: boolean) => {
    try {
      await updateDoc(doc(db, 'events', String(eventId), 'applicants', applicantId), { isAttended: !currentStatus });
    } catch (e) {
      console.error(e);
      showModal("오류", "출석 처리 실패");
    }
  };

  // 플레이어 선택 토글 핸들러
  const toggleSelection = (player: Applicant) => {
    if (selectedIds.includes(player.id)) {
      setSelectedIds(selectedIds.filter(sid => sid !== player.id));
    } else {
      if (selectedIds.length < 4) setSelectedIds([...selectedIds, player.id]);
      else {
        showModal("알림", "4명까지만 선택 가능합니다.");
      }
    }
  };

  // 게임 생성 핸들러
  const createGame = async () => {
    if (selectedIds.length !== 4) {
      showModal("경고", "4명을 선택해주세요.");
      return;
    }

    const allAvailableApplicants = [...allApplicants, ...notAttendedApplicants];
    const selectedPlayers = allAvailableApplicants.filter(p => selectedIds.includes(p.id));

    const usedCourts = games.filter(g => g.status === 'playing').map(g => g.courtNumber);
    let assignCourt = null;
    let status: 'playing' | 'waiting' = 'waiting';
    let assignedPlayerUids: string[] = [];

    for (let i = 1; i <= totalCourts; i++) {
      if (!usedCourts.includes(i)) {
        assignCourt = i;
        status = 'playing';
        assignedPlayerUids = selectedPlayers.map(p => p.uid!).filter(Boolean) as string[];
        break;
      }
    }

    try {
      await addDoc(collection(db, 'events', String(eventId), 'games'), {
        gameNumber: nextGameNum,
        players: selectedPlayers,
        status: status,
        courtNumber: assignCourt,
        createdAt: new Date(),
        acknowledgementNeeded: status === 'playing' ? true : false,
        assignedPlayerUids: assignedPlayerUids,
      });
      setSelectedIds([]);
    } catch (e) {
      console.error(e);
      showModal("오류", "게임 생성 실패");
    }
  };

  // 게임 종료/취소 핸들러
  const finishGame = (game: Game) => {
    const title = game.status === 'playing' ? "게임 종료" : "대기 취소";
    const message = game.status === 'playing'
      ? `${game.gameNumber}번 게임을 종료하시겠습니까?\n(참여자 4명의 게임 횟수가 +1 됩니다)`
      : "대기 중인 게임을 취소하시겠습니까?";

    const runFinishLogic = async () => {
      try {
        const batch = writeBatch(db);

        // 1. 진행 중인 게임일 경우 플레이어 카운트 증가
        if (game.status === 'playing') {
          game.players.forEach(player => {
            const latestPlayer = allApplicants.find(p => p.id === player.id) || notAttendedApplicants.find(p => p.id === player.id);
            const currentCount = latestPlayer ? (latestPlayer.gameCount || 0) : 0;
            
            const playerRef = doc(db, 'events', String(eventId), 'applicants', player.id);
            batch.update(playerRef, { gameCount: currentCount + 1 });
          });
        }

        const gameRef = doc(db, 'events', String(eventId), 'games', game.id);
        if (game.status === 'playing') {
            // 🔥 진행 중이던 게임은 'finished'로 상태 변경 및 종료 시간 기록 (삭제 X)
            batch.update(gameRef, {
                status: 'finished',
                endedAt: new Date(),
                courtNumber: null, 
                acknowledgementNeeded: false
            });
        } else {
            // 대기 중이던 게임은 삭제
            batch.delete(gameRef);
        }
        
        await batch.commit();

        // 2. 다음 대기 게임 진행 (빈 코트 발생 시)
        if (game.status === 'playing') {
          const releasedCourt = game.courtNumber;
          const waitingGames = games
            .filter(g => g.status === 'waiting')
            .sort((a, b) => a.createdAt.toDate().getTime() - b.createdAt.toDate().getTime());

          if (waitingGames.length > 0 && releasedCourt) {
            const nextGame = waitingGames[0];
            const nextGamePlayerUids = nextGame.players.map(p => p.uid!).filter(Boolean) as string[];
            await updateDoc(doc(db, 'events', String(eventId), 'games', nextGame.id), {
              status: 'playing',
              courtNumber: releasedCourt,
              acknowledgementNeeded: true,
              assignedPlayerUids: nextGamePlayerUids,
            });
          }
        }
      } catch (e) {
        console.error(e);
        showModal("오류", "처리 실패");
      }
    };

    showModal(title, message, true, runFinishLogic);
  };

  // 플레이어 아이템 렌더링
  const renderPlayer = ({ item }: { item: Applicant }) => {
    const isPlaying = playingPlayerIds.has(item.id);
    const isSelected = selectedIds.includes(item.id);

    return (
      <TouchableOpacity 
        style={[
            styles.playerCard, 
            isSelected && styles.playerSelected,
            isPlaying && styles.playerPlaying 
        ]}
        onPress={() => toggleSelection(item)}
      >
        <Text style={[styles.playerName, (isSelected || isPlaying) && {color:'white'}]}>
            {item.name}
            <Text style={{fontSize: 11, fontWeight: 'normal'}}> ({item.gameCount || 0}게임)</Text>
        </Text>
        <Text style={[styles.playerLevel, (isSelected || isPlaying) && {color:'white'}]}>{item.level} ({item.gender})</Text>
        {isPlaying && <Text style={styles.playingOverlayText}>게임 중</Text>} 
      </TouchableOpacity>
    );
  };

  // 미출석 플레이어 아이템 렌더링
  const renderNotAttendedPlayer = ({ item }: { item: Applicant }) => {
    return (
      <View style={styles.notAttendedPlayerCard}>
        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
          <Text style={styles.notAttendedName}>{item.name}</Text>
          <Text style={styles.notAttendedLevel}>{item.level} ({item.gender})</Text>
        </View>
        <TouchableOpacity style={styles.checkInButton} onPress={() => toggleAttendance(item.id, item.isAttended || false)}>
          <Text style={styles.checkInButtonText}>출석 체크</Text>
        </TouchableOpacity>
      </View>
    );
  };

  // 게임 아이템 렌더링
  const renderGame = (game: Game) => (
    <View key={game.id} style={styles.gameCard}>
        <View style={styles.gameHeader}>
            <Text style={styles.gameTitle}>Game {game.gameNumber}</Text>
            {game.status === 'playing' ? (
                <View style={styles.badgePlaying}><Text style={styles.badgeText}>{game.courtNumber}번 코트</Text></View>
            ) : (
                <View style={styles.badgeWaiting}><Text style={styles.badgeText}>대기중</Text></View>
            )}
        </View>
        <View style={styles.playersGrid}>
            {game.players.map((p, i) => (
                <Text key={i} style={styles.gamePlayerName}>{p.name}</Text>
            ))}
        </View>
        <TouchableOpacity style={styles.finishBtn} onPress={() => finishGame(game)}>
            <Text style={styles.finishBtnText}>{game.status === 'playing' ? '게임 종료 (카운트+1)' : '대기 취소'}</Text>
        </TouchableOpacity>
    </View>
  );


  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* 🔥 [수정] 커스텀 헤더: 텍스트 버튼 적용 */}
      <View style={[styles.customHeader, { paddingTop: insets.top || 15 }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.headerBackButton}>
          <Text style={styles.headerBackButtonText}>← 목록으로</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>게임 배정 관리</Text>
        <View style={styles.headerRightPlaceholder} /> 
      </View>

      <View style={styles.settingRow}>
        <Text style={styles.label}>총 코트 수:</Text>
        <TextInput 
            style={styles.input} 
            value={editingTotalCourts} 
            onChangeText={setEditingTotalCourts} 
            keyboardType="number-pad"
            returnKeyType="done"
        />
        <TouchableOpacity
          style={[styles.saveButton, Number(editingTotalCourts) === totalCourts && styles.saveButtonDisabled]}
          onPress={handleSaveTotalCourts}
          disabled={Number(editingTotalCourts) === totalCourts}
        >
          <Text style={styles.saveButtonText}>완료</Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={{flex: 1}} contentContainerStyle={{ paddingBottom: selectedIds.length > 0 ? (120 + insets.bottom) : (20 + insets.bottom) }}>
        
        <Text style={styles.sectionTitle}>🏸 진행 현황 ({games.length}게임)</Text>
        <View style={styles.gamesContainer}>
            {games.length === 0 && <Text style={styles.emptyText}>진행 중인 게임이 없습니다.</Text>}
            {games.map(renderGame)}
        </View>

        <Text style={styles.sectionTitle}>👥 출석 회원 ({allApplicants.length}명)</Text>
        <View style={{paddingHorizontal: 15}}>
            <FlatList 
                data={allApplicants}
                renderItem={renderPlayer} 
                keyExtractor={p => p.id} 
                numColumns={3}
                scrollEnabled={false}
            />
        </View>

        {notAttendedApplicants.length > 0 && (
          <>
            <Text style={[styles.sectionTitle, { marginTop: 20, color: '#FF9500' }]}>⚠️ 미출석 회원 ({notAttendedApplicants.length}명)</Text>
            <View style={{ paddingHorizontal: 15, marginBottom: 20 }}>
              <FlatList data={notAttendedApplicants} renderItem={renderNotAttendedPlayer} keyExtractor={p => p.id} scrollEnabled={false} />
            </View>
          </>
        )}

      </ScrollView>

      {selectedIds.length > 0 && (
          <View style={[styles.bottomBar, { paddingBottom: insets.bottom || 15 }]}>
              <Text style={styles.selectedCount}>{selectedIds.length}명 선택됨</Text>
              <TouchableOpacity 
                style={[styles.createBtn, selectedIds.length !== 4 && {backgroundColor: '#ccc'}]}
                disabled={selectedIds.length !== 4}
                onPress={createGame}
              >
                  <Text style={styles.createBtnText}>+ 게임 생성 (다음 게임 {nextGameNum}번)</Text>
              </TouchableOpacity>
          </View>
      )}

      {/* 공통 모달 컴포넌트 */}
      <Modal animationType="fade" transparent={true} visible={modalVisible} onRequestClose={() => setModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalView}>
            <Text style={styles.modalTitle}>{modalConfig.title}</Text>
            <Text style={styles.modalMessage}>{modalConfig.message}</Text>
            <View style={styles.modalButtonRow}>
              {modalConfig.showCancel && (
                <TouchableOpacity style={[styles.modalButton, styles.modalButtonCancel]} onPress={() => setModalVisible(false)}>
                  <Text style={styles.textStyle}>취소</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity style={[styles.modalButton, styles.modalButtonConfirm]} onPress={handleModalConfirm}>
                <Text style={styles.textStyle}>확인</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8f9fa' },
  // 🔥 [수정] 커스텀 헤더 스타일
  customHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'white',
    paddingHorizontal: 15,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderColor: '#eee',
  },
  headerBackButton: {
    padding: 5,
    paddingRight: 10,
  },
  // 🔥 [신규] 뒤로가기 텍스트 스타일
  headerBackButtonText: {
    fontSize: 16,
    color: '#666',
    fontWeight: 'bold',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    flex: 1,
    textAlign: 'center',
  },
  headerRightPlaceholder: {
    width: 0, // 왼쪽 버튼 길이에 따라 조정 필요할 수 있음
  },
  settingRow: { flexDirection: 'row', alignItems: 'center', padding: 15, backgroundColor: 'white', borderBottomWidth: 1, borderColor: '#eee' },
  label: { fontSize: 16, fontWeight: 'bold', marginRight: 10 },
  input: { borderWidth: 1, borderColor: '#ddd', width: 50, textAlign: 'center', padding: 5, borderRadius: 5, fontSize: 16 },
  saveButton: {
    backgroundColor: '#4CAF50', 
    paddingVertical: 8,
    paddingHorizontal: 15,
    borderRadius: 5,
    marginLeft: 10,
  },
  saveButtonText: {
    color: 'white',
    fontWeight: 'bold',
    fontSize: 14,
  },
  saveButtonDisabled: {
    backgroundColor: '#cccccc', 
  },
  sectionTitle: { fontSize: 18, fontWeight: 'bold', margin: 15, marginBottom: 10, color: '#333' },
  gamesContainer: { paddingHorizontal: 15, marginBottom: 20 },
  gameCard: { backgroundColor: 'white', borderRadius: 10, padding: 15, marginBottom: 10, shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.1, shadowRadius: 2, elevation: 2 },
  gameHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  gameTitle: { fontSize: 16, fontWeight: 'bold' },
  badgePlaying: { backgroundColor: '#FF9500', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4 },
  badgeWaiting: { backgroundColor: '#ddd', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4 },
  badgeText: { color: 'white', fontSize: 12, fontWeight: 'bold' },
  playersGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 10 },
  gamePlayerName: { fontSize: 14, color: '#333' },
  finishBtn: { backgroundColor: '#f0f0f0', padding: 8, borderRadius: 5, alignItems: 'center' },
  finishBtnText: { color: '#555', fontSize: 12 },
  playerCard: { flex: 1, margin: 4, backgroundColor: 'white', padding: 10, borderRadius: 8, borderWidth: 1, borderColor: '#eee', alignItems: 'center', position: 'relative' },
  playerSelected: { backgroundColor: '#4A90E2', borderColor: '#4A90E2' },
  playerPlaying: { backgroundColor: '#FFC107', borderColor: '#FFC107' },
  playerName: { fontWeight: 'bold', marginBottom: 2 },
  playerLevel: { fontSize: 10, color: '#888' },
  playingOverlayText: { position: 'absolute', top: 5, right: 5, backgroundColor: 'rgba(0,0,0,0.5)', color: 'white', fontSize: 9, fontWeight: 'bold', paddingHorizontal: 4, paddingVertical: 2, borderRadius: 3 },
  emptyText: { textAlign: 'center', color: '#999', marginVertical: 10 },
  notAttendedPlayerCard: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'white', borderRadius: 8, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: '#FFD700', shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 1, elevation: 1 },
  notAttendedName: { fontSize: 15, fontWeight: 'bold', color: '#333', marginRight: 8 },
  notAttendedLevel: { fontSize: 12, color: '#666' },
  checkInButton: { backgroundColor: '#34C759', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 5 },
  checkInButtonText: { color: 'white', fontWeight: 'bold', fontSize: 13 },
  bottomBar: { position: 'absolute', bottom: 0, width: '100%', backgroundColor: 'white', flexDirection: 'row', padding: 15, alignItems: 'center', borderTopWidth: 1, borderColor: '#eee', justifyContent: 'space-between' },
  selectedCount: { fontSize: 16, fontWeight: 'bold' },
  createBtn: { backgroundColor: '#4A90E2', paddingVertical: 10, paddingHorizontal: 20, borderRadius: 8 },
  createBtnText: { color: 'white', fontWeight: 'bold' },

  // 모달 관련 스타일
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

export default AdminMatchingScreen;