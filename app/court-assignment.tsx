import { Redirect, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { doc, updateDoc } from 'firebase/firestore'; // Firestore doc, updateDoc 임포트
import React from 'react'; // useEffect 임포트
import { Platform, SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { db } from '../firebaseConfig'; // Firestore db 임포트

const CourtAssignmentScreen = () => {
  const router = useRouter();
  // 🔥 gameId, gameNumber 파라미터 추가
  const { courtNumber, eventId, gameId, gameNumber } = useLocalSearchParams();

  // 🔥 필수 파라미터가 없으면 리다이렉트 (eventId도 필수로 추가)
  if (!courtNumber || !eventId || !gameId) {
    if (Platform.OS === 'web' && process.env.NODE_ENV === 'production') {
      return <Redirect href="/home" />;
    } else {
      // 딜레이 없이 즉시 리다이렉트
      router.replace('/home');
      return (
        <View style={styles.container}>
          <Text style={styles.message}>잘못된 접근입니다. 홈으로 이동합니다.</Text>
        </View>
      );
    }
  }

  // 🔥 확인 버튼 클릭 시 Firestore 업데이트 로직 추가
  const handleConfirm = async () => {
    if (eventId && gameId) {
      try {
        const gameRef = doc(db, 'events', String(eventId), 'games', String(gameId));
        await updateDoc(gameRef, {
          acknowledgementNeeded: false, // 알림 확인 완료
          assignedPlayerUids: [] // 알림을 받을 플레이어 UID 목록 초기화
        });
        console.log(`Game ${gameId} acknowledgement updated to false.`);
      } catch (error) {
        console.error("Failed to update game acknowledgement:", error);
        // 에러 발생 시에도 일단 화면 전환은 진행
      }
    }

    // 🔥 확인 후 event-detail 화면으로 돌아가면서 lastAcknowledgedCourt 파라미터 전달
    router.replace({
      pathname: '/event-detail',
      params: {
        id: eventId,
        lastAcknowledgedCourt: courtNumber // 현재 확인한 코트 번호를 전달
      }
    });
  };

  return (
    <SafeAreaView style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />

      <View style={styles.card}>
        <Text style={styles.headerText}>배정 완료!</Text>

        <Text
          style={styles.courtNumberText}
          adjustsFontSizeToFit={true}
          numberOfLines={1}
          minimumFontScale={0.5}
        >
          {courtNumber}번 코트
        </Text>

        <Text style={styles.instructionText}>지금 바로 코트로 입장해주세요!</Text>

        <TouchableOpacity style={styles.confirmButton} onPress={handleConfirm}>
          <Text style={styles.confirmButtonText}>확인</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#4A90E2', padding: 20 },
  card: { backgroundColor: 'white', borderRadius: 20, padding: 30, alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 10, width: '90%', maxWidth: 400 },
  headerText: { fontSize: 28, fontWeight: 'bold', color: '#333', marginBottom: 20 },
  courtNumberText: {
    fontSize: 60,
    fontWeight: 'bold',
    color: '#FF9500',
    marginBottom: 20,
    borderWidth: 5,
    borderColor: '#FF9500',
    borderRadius: 15,
    paddingHorizontal: 10,
    paddingVertical: 10,
    alignSelf: 'stretch',
    textAlign: 'center',
  },
  instructionText: { fontSize: 20, color: '#555', textAlign: 'center', marginBottom: 30, lineHeight: 28 },
  confirmButton: { backgroundColor: '#4A90E2', paddingVertical: 15, paddingHorizontal: 40, borderRadius: 10, width: '80%' },
  confirmButtonText: { color: 'white', fontSize: 20, fontWeight: 'bold', textAlign: 'center' },
  message: { color: 'white', fontSize: 18, textAlign: 'center' },
});

export default CourtAssignmentScreen;