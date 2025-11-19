import { useLocalSearchParams } from 'expo-router';
import { addDoc, collection, deleteDoc, doc, getDoc, onSnapshot, orderBy, query, updateDoc } from 'firebase/firestore';
import React, { useEffect, useState } from 'react';
import { Alert, FlatList, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context'; // 🔥 useSafeAreaInsets 임포트
import { db } from '../firebaseConfig';

interface Applicant {
  id: string;
  name: string;
  level: string;
  gender?: string;
  isAttended?: boolean;
  uid?: string;
  status: 'approved' | 'wait';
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

const AdminMatchingScreen = () => {
  const { eventId } = useLocalSearchParams();
  const insets = useSafeAreaInsets(); // 🔥 insets 가져오기

  const [allApplicants, setAllApplicants] = useState<Applicant[]>([]);
  const [notAttendedApplicants, setNotAttendedApplicants] = useState<Applicant[]>([]);
  const [games, setGames] = useState<Game[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [totalCourts, setTotalCourts] = useState(4);
  const [nextGameNum, setNextGameNum] = useState(1);

  const [playingPlayerIds, setPlayingPlayerIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    getDoc(doc(db, 'events', String(eventId))).then(snap => {
      if (snap.exists() && snap.data().totalCourts) {
        setTotalCourts(snap.data().totalCourts);
      }
    });

    const qApp = query(collection(db, 'events', String(eventId), 'applicants'), orderBy('createdAt', 'asc'));
    const unsubApp = onSnapshot(qApp, (snapshot) => {
      const list = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        status: doc.data().status || 'approved',
        isAttended: doc.data().isAttended || false,
      }) as Applicant);

      const attended = list.filter(app => app.isAttended && app.status === 'approved');
      const notAttended = list.filter(app => !app.isAttended && app.status === 'approved');

      setAllApplicants(attended);
      setNotAttendedApplicants(notAttended);
    });

    const qGame = query(collection(db, 'events', String(eventId), 'games'), orderBy('gameNumber', 'asc'));
    const unsubGame = onSnapshot(qGame, (snapshot) => {
      const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Game));
      setGames(list);

      const playingIds = new Set<string>();
      list.filter(g => g.status === 'playing').forEach(g => g.players.forEach(p => p.uid && playingIds.add(p.uid)));
      setPlayingPlayerIds(playingIds);

      if (list.length > 0) {
        const maxNum = Math.max(...list.map(g => g.gameNumber));
        setNextGameNum(maxNum + 1);
      } else {
        setNextGameNum(1);
      }
    });

    return () => { unsubApp(); unsubGame(); };
  }, [eventId]);

  const saveTotalCourts = async (num: number) => {
    if (isNaN(num) || num <= 0) {
      if (Platform.OS === 'web') window.alert("코트 수는 1 이상이어야 합니다.");
      else Alert.alert("경고", "코트 수는 1 이상이어야 합니다.");
      return;
    }
    setTotalCourts(num);
    await updateDoc(doc(db, 'events', String(eventId)), { totalCourts: num });
  };

  const toggleAttendance = async (applicantId: string, currentStatus: boolean) => {
    try {
      await updateDoc(doc(db, 'events', String(eventId), 'applicants', applicantId), { isAttended: !currentStatus });
    } catch (e) {
      console.error("출석 처리에 실패했습니다:", e);
      if (Platform.OS === 'web') window.alert("출석 처리에 실패했습니다.");
      else Alert.alert("오류", "출석 처리에 실패했습니다.");
    }
  };

  const toggleSelection = (player: Applicant) => {
    if (selectedIds.includes(player.id)) {
      setSelectedIds(selectedIds.filter(sid => sid !== player.id));
    } else {
      if (selectedIds.length < 4) {
        setSelectedIds([...selectedIds, player.id]);
      } else {
        if (Platform.OS === 'web') window.alert("한 게임에 4명까지만 선택 가능합니다.");
        else Alert.alert("알림", "한 게임에 4명까지만 선택 가능합니다.");
      }
    }
  };

  const createGame = async () => {
    if (selectedIds.length !== 4) {
      if (Platform.OS === 'web') window.alert("정확히 4명의 플레이어를 선택해야 합니다.");
      else Alert.alert("경고", "정확히 4명의 플레이어를 선택해야 합니다.");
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
      if (Platform.OS === 'web') window.alert("게임 생성 실패");
      else Alert.alert("오류", "게임 생성 실패");
    }
  };

  const finishGame = async (game: Game) => {
    try {
      await deleteDoc(doc(db, 'events', String(eventId), 'games', game.id));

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
    } catch (e) {
      console.error(e);
      if (Platform.OS === 'web') window.alert("게임 종료 실패");
      else Alert.alert("오류", "게임 종료 실패");
    }
  };

  const renderPlayer = ({ item }: { item: Applicant }) => {
    const isPlaying = playingPlayerIds.has(item.uid || '');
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
        <Text style={[styles.playerName, (isSelected || isPlaying) && { color: 'white' }]}>{item.name}</Text>
        <Text style={[styles.playerLevel, (isSelected || isPlaying) && { color: 'white' }]}>{item.level} ({item.gender})</Text>
        {isPlaying && <Text style={styles.playingOverlayText}>게임 중</Text>}
      </TouchableOpacity>
    );
  };

  const renderNotAttendedPlayer = ({ item }: { item: Applicant }) => {
    return (
      <View style={styles.notAttendedPlayerCard}>
        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
          <Text style={styles.notAttendedName}>{item.name}</Text>
          <Text style={styles.notAttendedLevel}>{item.level} ({item.gender})</Text>
        </View>
        <TouchableOpacity
          style={styles.checkInButton}
          onPress={() => toggleAttendance(item.id, item.isAttended || false)}
        >
          <Text style={styles.checkInButtonText}>출석 체크</Text>
        </TouchableOpacity>
      </View>
    );
  };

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
        <Text style={styles.finishBtnText}>{game.status === 'playing' ? '게임 종료 (코트 비우기)' : '대기 취소 (삭제)'}</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.settingRow}>
        <Text style={styles.label}>총 코트 수:</Text>
        <TextInput
          style={styles.input}
          value={String(totalCourts)}
          onChangeText={(t) => saveTotalCourts(Number(t))}
          keyboardType="number-pad"
          returnKeyType="done"
        />
      </View>

      {/* 🔥 ScrollView의 contentContainerStyle에 하단 여백 추가 */}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: selectedIds.length > 0 ? (120 + insets.bottom) : (20 + insets.bottom) }}>

        <Text style={styles.sectionTitle}>🏸 진행 현황 ({games.length}게임)</Text>
        <View style={styles.gamesContainer}>
          {games.length === 0 && <Text style={styles.emptyText}>진행 중인 게임이 없습니다. 😭</Text>}
          {games.map(renderGame)}
        </View>

        <Text style={styles.sectionTitle}>👥 출석 회원 ({allApplicants.length}명)</Text>
        <View style={{ paddingHorizontal: 15 }}>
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
              <FlatList
                data={notAttendedApplicants}
                renderItem={renderNotAttendedPlayer}
                keyExtractor={p => p.id}
                scrollEnabled={false}
              />
            </View>
          </>
        )}

      </ScrollView>

      {selectedIds.length > 0 && (
        // 🔥 bottomBar 스타일에 하단 인셋 적용
        <View style={[styles.bottomBar, { paddingBottom: insets.bottom || 15 }]}>
          <Text style={styles.selectedCount}>{selectedIds.length}명 선택됨</Text>
          <TouchableOpacity
            style={[styles.createBtn, selectedIds.length !== 4 && { backgroundColor: '#ccc' }]}
            disabled={selectedIds.length !== 4}
            onPress={createGame}
          >
            <Text style={styles.createBtnText}>+ 게임 생성 (다음 게임 {nextGameNum}번)</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8f9fa' },
  settingRow: { flexDirection: 'row', alignItems: 'center', padding: 15, backgroundColor: 'white', borderBottomWidth: 1, borderColor: '#eee' },
  label: { fontSize: 16, fontWeight: 'bold', marginRight: 10 },
  input: { borderWidth: 1, borderColor: '#ddd', width: 50, textAlign: 'center', padding: 5, borderRadius: 5, fontSize: 16 },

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
  playingOverlayText: {
    position: 'absolute', top: 5, right: 5,
    backgroundColor: 'rgba(0,0,0,0.5)',
    color: 'white', fontSize: 9, fontWeight: 'bold',
    paddingHorizontal: 4, paddingVertical: 2, borderRadius: 3,
    zIndex: 1,
  },
  emptyText: { textAlign: 'center', color: '#999', marginVertical: 10 },

  notAttendedPlayerCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'white',
    borderRadius: 8,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#FFD700',
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 1,
    elevation: 1,
  },
  notAttendedName: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#333',
    marginRight: 8,
  },
  notAttendedLevel: {
    fontSize: 12,
    color: '#666',
  },
  checkInButton: {
    backgroundColor: '#34C759',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 5,
  },
  checkInButtonText: {
    color: 'white',
    fontWeight: 'bold',
    fontSize: 13,
  },

  bottomBar: {
    position: 'absolute',
    bottom: 0,
    width: '100%',
    backgroundColor: 'white',
    flexDirection: 'row',
    padding: 15, // 기본적인 패딩
    alignItems: 'center',
    borderTopWidth: 1,
    borderColor: '#eee',
    justifyContent: 'space-between',
    // 🔥 여기에 paddingBottom을 동적으로 적용할 것
  },
  selectedCount: { fontSize: 16, fontWeight: 'bold' },
  createBtn: { backgroundColor: '#4A90E2', paddingVertical: 10, paddingHorizontal: 20, borderRadius: 8 },
  createBtnText: { color: 'white', fontWeight: 'bold' },
});

export default AdminMatchingScreen;