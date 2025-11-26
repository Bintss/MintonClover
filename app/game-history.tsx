import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { collection, getDocs, orderBy, query, where } from 'firebase/firestore';
import React, { useEffect, useState } from 'react';
// 🔥 Share, Alert 임포트 추가
import { ActivityIndicator, Alert, FlatList, Platform, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { db } from '../firebaseConfig';

// 기록용 게임 인터페이스
interface FinishedGame {
  id: string;
  gameNumber: number;
  players: { name: string }[];
}

// 플레이어별 게임 횟수 인터페이스
interface PlayerStats {
  name: string;
  count: number;
}

const GameHistoryScreen = () => {
  const router = useRouter();
  const { eventId } = useLocalSearchParams();
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [history, setHistory] = useState<FinishedGame[]>([]);
  const [playerStats, setPlayerStats] = useState<PlayerStats[]>([]);

  useEffect(() => {
    const fetchHistory = async () => {
      if (!eventId) return;
      setLoading(true);
      try {
        const q = query(
          collection(db, 'events', String(eventId), 'games'),
          where('status', '==', 'finished'),
          orderBy('gameNumber', 'asc')
        );

        const querySnapshot = await getDocs(q);
        const finishedGames: FinishedGame[] = querySnapshot.docs.map(doc => ({
          id: doc.id,
          gameNumber: doc.data().gameNumber,
          players: doc.data().players,
        }));
        setHistory(finishedGames);

        // 플레이어별 게임 횟수 집계 로직
        const statsMap = new Map<string, number>();
        finishedGames.forEach(game => {
          game.players.forEach(player => {
            const currentCount = statsMap.get(player.name) || 0;
            statsMap.set(player.name, currentCount + 1);
          });
        });

        const statsArray: PlayerStats[] = Array.from(statsMap.entries()).map(([name, count]) => ({ name, count }));
        statsArray.sort((a, b) => {
            if (b.count !== a.count) return b.count - a.count;
            return a.name.localeCompare(b.name);
        });
        setPlayerStats(statsArray);

      } catch (error) {
        console.error("게임 기록 불러오기 실패:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchHistory();
  }, [eventId]);

  // 🔥 [신규] 공유할 메시지 텍스트 생성 함수
  const formatDataForShare = () => {
    let message = `[민턴클로버 게임 기록]\n\n`;

    if (playerStats.length > 0) {
      message += `📊 참가자별 게임 횟수\n`;
      playerStats.forEach(stat => {
        message += `- ${stat.name}: ${stat.count}게임\n`;
      });
      message += `\n`;
    }

    if (history.length > 0) {
      message += `📋 상세 기록\n`;
      history.forEach(game => {
        const playerNames = game.players.map(p => p.name).join(' / ');
        message += `Game ${game.gameNumber}: ${playerNames}\n`;
      });
    } else {
      message += `(기록된 게임이 없습니다.)\n`;
    }

    return message;
  };

  // 🔥 [신규] 공유 버튼 핸들러
  const handleShare = async () => {
    const message = formatDataForShare();
    try {
      // 웹 환경 대응 (선택 사항)
      if (Platform.OS === 'web') {
        if (navigator.share) {
            await navigator.share({ title: '게임 기록', text: message });
        } else {
            // 클립보드 복사 등으로 대체 가능
            Alert.alert('알림', '웹 브라우저 공유 기능을 지원하지 않습니다.\n(콘솔 창을 확인해주세요)');
            console.log(message);
        }
        return;
      }

      // 네이티브 공유 시트 호출
      const result = await Share.share({
        message: message,
        title: '게임 기록 공유', // iOS에서 사용됨
      });

      if (result.action === Share.sharedAction) {
        if (result.activityType) {
          // shared with activity type of result.activityType
        } else {
          // shared
        }
      } else if (result.action === Share.dismissedAction) {
        // dismissed
      }
    } catch (error: any) {
      Alert.alert("오류", "공유에 실패했습니다.");
    }
  };

  const renderStatsHeader = () => {
    if (playerStats.length === 0) return null;

    return (
      <View style={styles.statsContainer}>
        <Text style={styles.statsTitle}>📊 참가자별 게임 횟수</Text>
        <View style={styles.statsGrid}>
          {playerStats.map((stat, index) => (
            <View key={index} style={styles.statItem}>
              <Text style={styles.statName}>{stat.name}</Text>
              <Text style={styles.statCount}>{stat.count}게임</Text>
            </View>
          ))}
        </View>
      </View>
    );
  };

  const renderGameItem = ({ item }: { item: FinishedGame }) => {
    const playerNames = item.players.map(p => p.name).join(' / ');
    return (
      <View style={styles.historyCard}>
        <View style={styles.gameHeader}>
          <Text style={styles.gameTitle}>Game {item.gameNumber}</Text>
          <Text style={styles.finishedBadge}>종료됨</Text>
        </View>
        <Text style={styles.playersText}>{playerNames}</Text>
      </View>
    );
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.loadingCenter]}>
        <ActivityIndicator size="large" color="#4A90E2" />
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <Stack.Screen options={{ headerShown: false }} />
      
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backButtonText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>📋 게임 기록</Text>
        
        {/* 🔥 [수정] 기존 더미 뷰 대신 공유 버튼 추가 */}
        <TouchableOpacity onPress={handleShare} style={styles.shareButton}>
            <Text style={styles.shareButtonText}>공유</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={history}
        renderItem={renderGameItem}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={renderStatsHeader}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>아직 종료된 게임 기록이 없습니다.</Text>
          </View>
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  // ... (기존 스타일 유지)
  container: { flex: 1, backgroundColor: '#f8f9fa' },
  loadingCenter: { justifyContent: 'center', alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: 'white', paddingHorizontal: 15, paddingVertical: 15, borderBottomWidth: 1, borderColor: '#eee' },
  backButton: { padding: 5, paddingHorizontal: 10 },
  backButtonText: { fontSize: 24, fontWeight: 'bold', color: '#333' },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#333' },
  listContent: { padding: 20 },
  historyCard: { backgroundColor: 'white', borderRadius: 12, padding: 15, marginBottom: 10, shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3, elevation: 2, borderLeftWidth: 4, borderLeftColor: '#ccc' },
  gameHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  gameTitle: { fontSize: 16, fontWeight: 'bold', color: '#333' },
  finishedBadge: { fontSize: 11, color: '#888', backgroundColor: '#eee', paddingVertical: 2, paddingHorizontal: 6, borderRadius: 4 },
  playersText: { fontSize: 15, color: '#555', lineHeight: 22 },
  emptyContainer: { padding: 30, alignItems: 'center' },
  emptyText: { fontSize: 16, color: '#999' },
  statsContainer: { backgroundColor: 'white', borderRadius: 12, padding: 15, marginBottom: 20, shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3, elevation: 2 },
  statsTitle: { fontSize: 16, fontWeight: 'bold', color: '#333', marginBottom: 10 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  statItem: { width: '48%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  statName: { fontSize: 14, color: '#555' },
  statCount: { fontSize: 14, fontWeight: 'bold', color: '#4A90E2' },

  // 🔥 [신규] 공유 버튼 스타일 추가
  shareButton: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: '#f0f0f0',
    borderRadius: 20,
  },
  shareButtonText: {
    fontSize: 14,
    color: '#4A90E2',
    fontWeight: 'bold',
  },
});

export default GameHistoryScreen;