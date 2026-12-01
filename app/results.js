
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ref, onValue } from 'firebase/database';
import { Ionicons } from '@expo/vector-icons';
import { db } from '../services/firebase';
import useAuth from '../hooks/useAuth';
import { processCoinPayout } from '../services/roomService';

const UI = {
  bg: '#F4F6FF',
  card: '#FFFFFF',
  soft: '#F1F5F9',
  primary: '#4F65F6',
  primaryDark: '#3548CE',
  warm: '#F6B93B',
  ink: '#1E293B',
  muted: '#64748B',
  line: '#E7EAF3',
  green: '#16A34A',
  greenBg: '#EAFBF1',
  red: '#DC2626',
};

function getNumericScore(player) {
  const num = Number(player?.score);
  return Number.isFinite(num) ? num : 0;
}

function getMedal(rank) {
  if (rank === 1) return 'trophy';
  if (rank === 2) return 'medal';
  if (rank === 3) return 'ribbon';
  return null;
}

export default function ResultsScreen() {
  const { code } = useLocalSearchParams();
  const router = useRouter();
  const { profile } = useAuth();

  const [players, setPlayers] = useState([]);
  const [room, setRoom] = useState(null);
  const [roomLoaded, setRoomLoaded] = useState(false);
  const [playersLoaded, setPlayersLoaded] = useState(false);

  const payoutTriggeredForRoomRef = useRef(null);
  const entranceAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(entranceAnim, {
      toValue: 1,
      duration: 450,
      useNativeDriver: true,
    }).start();
  }, [entranceAnim]);

  useEffect(() => {
    if (!code) {
      setRoomLoaded(true);
      setPlayersLoaded(true);
      return;
    }

    payoutTriggeredForRoomRef.current = null;
    setRoomLoaded(false);
    setPlayersLoaded(false);

    const roomRef = ref(db, `rooms/${code}`);
    const unsubRoom = onValue(roomRef, (snap) => {
      setRoom(snap.exists() ? snap.val() : null);
      setRoomLoaded(true);
    });

    const playersRef = ref(db, `roomPlayers/${code}`);
    const unsubPlayers = onValue(playersRef, (snap) => {
      if (snap.exists()) {
        const rawVal = snap.val();
        const pArray = Array.isArray(rawVal)
          ? rawVal.filter(Boolean)
          : Object.entries(rawVal || {}).map(([uid, val]) => ({
              uid: val?.uid || uid,
              ...val,
            }));
        setPlayers(pArray);
      } else {
        setPlayers([]);
      }
      setPlayersLoaded(true);
    });

    return () => {
      unsubRoom();
      unsubPlayers();
    };
  }, [code]);

  const sortedPlayers = useMemo(() => {
    return [...players].sort(
      (a, b) => getNumericScore(b) - getNumericScore(a)
    );
  }, [players]);

  const rankedPlayers = useMemo(() => {
    let prevScore = null;
    let prevRank = 1;

    return sortedPlayers.map((player, index) => {
      const score = getNumericScore(player);
      const rank = index > 0 && score === prevScore ? prevRank : index + 1;
      prevScore = score;
      prevRank = rank;

      return {
        ...player,
        score,
        rank,
      };
    });
  }, [sortedPlayers]);

  const { highestScore, topPlayers, winnerIds, isDraw } = useMemo(() => {
    if (rankedPlayers.length === 0) {
      return {
        highestScore: 0,
        topPlayers: [],
        winnerIds: new Set(),
        isDraw: false,
      };
    }

    const maxScore = rankedPlayers[0].score;
    const tiedTop = rankedPlayers.filter((p) => p.score === maxScore);
    const ids = new Set(
      tiedTop.map((p, idx) => p.uid || `${p.name || 'player'}-${idx}`)
    );

    return {
      highestScore: maxScore,
      topPlayers: tiedTop,
      winnerIds: ids,
      isDraw: tiedTop.length > 1,
    };
  }, [rankedPlayers]);

  // Existing coin payout logic preserved
  useEffect(() => {
    if (!code || room?.status !== 'ended' || sortedPlayers.length === 0) return;
    if (payoutTriggeredForRoomRef.current === code) return;

    payoutTriggeredForRoomRef.current = code;

    const primaryWinnerId = topPlayers[0]?.uid || sortedPlayers[0]?.uid || null;

    processCoinPayout(code, sortedPlayers, primaryWinnerId).catch((err) => {
      console.error('Error processing coin payout:', err);
    });
  }, [code, room?.status, sortedPlayers, topPlayers]);

  if (!roomLoaded || !playersLoaded) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centeredState}>
          <View style={styles.loadingIcon}>
            <Ionicons name="trophy" size={30} color={UI.primary} />
          </View>
          <ActivityIndicator size="large" color={UI.primary} />
          <Text style={styles.statusText}>Calculating results...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!room || rankedPlayers.length === 0) {
    return (
      <SafeAreaView style={styles.container}>
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.emptyScroll}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <Ionicons name="game-controller-outline" size={40} color={UI.primary} />
            </View>
            <Text style={styles.emptyTitle}>Game Over</Text>
            <Text style={styles.emptyMessage}>
              No player scores available for this game.
            </Text>

            <TouchableOpacity
              style={styles.homeBtn}
              onPress={() => router.replace('/')}
              activeOpacity={0.85}
            >
              <Ionicons name="home-outline" size={19} color="#FFFFFF" />
              <Text style={styles.homeBtnText}>Back to Home</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const soleWinner = !isDraw ? topPlayers[0] : null;
  const entryCost = Number(room?.settings?.entryCost) || 0;
  const isCoinMode = room?.settings?.mode === 'coin';
  const payoutSummary = room?.payoutSummary || {};
  const currentPlayerSummary = profile?.uid
    ? payoutSummary[profile.uid]
    : null;

  const loserCount = rankedPlayers.filter(
    (p) => p.score < highestScore
  ).length;

  const transferPool = loserCount * entryCost;
  const isAllDraw = isDraw && loserCount === 0;

  const animationStyle = {
    opacity: entranceAnim,
    transform: [
      {
        translateY: entranceAnim.interpolate({
          inputRange: [0, 1],
          outputRange: [20, 0],
        }),
      },
    ],
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={true}
        bounces={true}
      >
        <Animated.View style={[styles.content, animationStyle]}>

          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerBadge}>
              <Ionicons name="checkmark-circle" size={15} color={UI.green} />
              <Text style={styles.headerBadgeText}>GAME COMPLETED</Text>
            </View>

            <Text style={styles.title}>Game Over!</Text>
            <Text style={styles.subtitle}>
              {isDraw
                ? 'What a close match!'
                : 'Here are the final results'}
            </Text>
          </View>

          {/* Winner / Draw Card */}
          {isDraw ? (
            <View style={[styles.heroCard, styles.drawHero]}>
              <View style={styles.heroIconCircle}>
                <Ionicons name="people" size={32} color={UI.primary} />
              </View>

              <Text style={styles.heroLabel}>MATCH RESULT</Text>
              <Text style={styles.drawHeading}>
                {isAllDraw ? "It's a Draw!" : 'Tied for 1st!'}
              </Text>

              <Text style={styles.heroDescription}>
                {isAllDraw
                  ? `Everyone tied at ${highestScore} points!`
                  : `Top players scored ${highestScore} points!`}
              </Text>

              <View style={styles.tiedWinnersList}>
                {topPlayers.map((p, idx) => (
                  <View
                    key={p.uid || `${p.name}-${idx}`}
                    style={styles.tiedWinnerChip}
                  >
                    <View style={styles.tiedPlayerLeft}>
                      <View style={styles.tiedPlayerAvatar}>
                        <Ionicons
                          name="person"
                          size={16}
                          color={UI.primary}
                        />
                      </View>
                      <Text style={styles.tiedWinnerName} numberOfLines={1}>
                        {p.name || 'Player'}
                      </Text>
                    </View>
                    <Text style={styles.tiedWinnerScore}>{p.score} pts</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : (
            <View style={styles.heroCard}>
              <View style={styles.decorCircleOne} />
              <View style={styles.decorCircleTwo} />

              <View style={styles.winnerIconCircle}>
                <Ionicons name="trophy" size={40} color="#F5A623" />
              </View>

              <Text style={styles.heroLabel}>CHAMPION</Text>
              <Text style={styles.winnerHeading}>Congratulations!</Text>
              <Text style={styles.soleWinnerName}>
                {soleWinner?.name || 'Player'}
              </Text>

              <View style={styles.winnerScorePill}>
                <Ionicons name="star" size={16} color="#FFFFFF" />
                <Text style={styles.winnerScoreText}>
                  {soleWinner?.score ?? 0} Points
                </Text>
              </View>

              <View style={styles.winnerBottom}>
                <Ionicons name="sparkles" size={16} color="#B77912" />
                <Text style={styles.winnerBottomText}>
                  Great drawing, great guessing!
                </Text>
                <Ionicons name="sparkles" size={16} color="#B77912" />
              </View>
            </View>
          )}

          {/* Personal coin summary */}
          {isCoinMode && currentPlayerSummary && (
            <View style={styles.coinResultCard}>
              <View style={styles.coinResultIcon}>
                <Ionicons name="wallet" size={22} color="#B77912" />
              </View>

              <View style={styles.coinResultContent}>
                <Text style={styles.coinResultTitle}>YOUR COIN RESULT</Text>

                {currentPlayerSummary.delta < 0 ? (
                  <Text style={styles.coinLossText}>
                    {currentPlayerSummary.delta} coins
                  </Text>
                ) : currentPlayerSummary.delta > 0 ? (
                  <Text style={styles.coinWinText}>
                    +{currentPlayerSummary.delta} coins
                  </Text>
                ) : (
                  <Text style={styles.coinDrawText}>No change</Text>
                )}

                <Text style={styles.coinResultSub}>
                  Balance: {currentPlayerSummary.updatedCoins} coins
                </Text>

                <Text style={styles.coinResultMessage}>
                  {currentPlayerSummary.delta < 0
                    ? 'Better luck next round!'
                    : currentPlayerSummary.delta > 0
                    ? isDraw
                      ? 'You received your equal share!'
                      : 'Nice! You earned coins!'
                    : 'Your coins stayed safe.'}
                </Text>
              </View>
            </View>
          )}

          {/* Coin pool */}
          {isCoinMode && (
            <View style={styles.coinPoolCard}>
              <View style={styles.coinPoolIcon}>
                <Ionicons name="sparkles" size={19} color="#B77912" />
              </View>
              <View style={styles.coinPoolContent}>
                <Text style={styles.coinPoolLabel}>COIN POOL</Text>
                <Text style={styles.coinPoolText}>
                  {isAllDraw
                    ? 'No coin transfer'
                    : `${transferPool} coins from losing players`}
                </Text>
              </View>
              <Ionicons name="wallet-outline" size={22} color="#B77912" />
            </View>
          )}

          {/* Leaderboard */}
          <View style={styles.leaderboard}>
            <View style={styles.leaderboardHeader}>
              <View>
                <Text style={styles.leaderboardTitle}>Final Standings</Text>
                <Text style={styles.leaderboardSubtitle}>
                  {rankedPlayers.length} players · Ranked by score
                </Text>
              </View>
              <View style={styles.leaderboardIcon}>
                <Ionicons name="podium" size={20} color={UI.primary} />
              </View>
            </View>

            {/* Table Header */}
            <View style={styles.tableHeader}>
              <Text style={styles.tableHeaderRank}>RANK</Text>
              <Text style={styles.tableHeaderPlayer}>PLAYER</Text>
              <Text style={styles.tableHeaderScore}>SCORE</Text>
            </View>

            {rankedPlayers.map((p, index) => {
              const rowKey = p.uid || `${p.name || 'player'}-${index}`;
              const isWinnerRow = winnerIds.has(rowKey);
              const summary = payoutSummary[p.uid];

              const playerCoins =
                summary?.updatedCoins !== undefined
                  ? summary.updatedCoins
                  : (p.coins ?? 0);

              const delta = summary?.delta ?? 0;
              const medal = getMedal(p.rank);

              return (
                <View
                  key={rowKey}
                  style={[
                    styles.playerRow,
                    isWinnerRow && styles.winnerRow,
                    index === rankedPlayers.length - 1 && styles.lastPlayerRow,
                  ]}
                >
                  <View
                    style={[
                      styles.rankBadge,
                      isWinnerRow && styles.rankBadgeWinner,
                    ]}
                  >
                    {medal ? (
                      <Ionicons
                        name={medal}
                        size={17}
                        color={p.rank === 1 ? '#D99A12' : p.rank === 2 ? '#94A3B8' : '#B77950'}
                      />
                    ) : (
                      <Text style={styles.rankNumber}>{p.rank}</Text>
                    )}
                  </View>

                  <View style={styles.nameWrapper}>
                    <Text style={styles.name} numberOfLines={1}>
                      {p.name || 'Player'}
                    </Text>

                    {isWinnerRow && (
                      <View style={styles.winnerTagWrap}>
                        <Ionicons
                          name="star"
                          size={10}
                          color="#B77912"
                        />
                        <Text style={styles.winnerTag}>
                          {isDraw ? 'Joint Winner' : 'Winner'}
                        </Text>
                      </View>
                    )}

                    {isCoinMode && (
                      <Text style={styles.playerCoinSub}>
                        {playerCoins} coins
                        {room?.payoutDone
                          ? delta > 0
                            ? ` (+${delta})`
                            : delta < 0
                            ? ` (${delta})`
                            : ' (0)'
                          : ''}
                      </Text>
                    )}
                  </View>

                  <View style={styles.scoreContainer}>
                    <Text
                      style={[
                        styles.score,
                        isWinnerRow && styles.winnerScoreAccent,
                      ]}
                    >
                      {p.score}
                    </Text>
                    <Text style={styles.scoreUnit}>pts</Text>
                  </View>
                </View>
              );
            })}
          </View>

          {/* Bottom message */}
          <View style={styles.footerMessage}>
            <Ionicons name="color-palette-outline" size={19} color="#9AA7C4" />
            <Text style={styles.footerMessageText}>
              Every game is a masterpiece!
            </Text>
          </View>

          {/* Home button */}
          <TouchableOpacity
            style={styles.homeBtn}
            onPress={() => router.replace('/')}
            activeOpacity={0.85}
          >
            <Ionicons name="home-outline" size={19} color="#FFFFFF" />
            <Text style={styles.homeBtnText}>Back to Home</Text>
            <Ionicons name="arrow-forward" size={17} color="#FFFFFF" />
          </TouchableOpacity>

          <View style={styles.bottomSpace} />
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: UI.bg,
  },

  scrollView: {
    flex: 1,
  },

  scrollContent: {
    flexGrow: 1,
    paddingBottom: 24,
  },

  emptyScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
  },

  centeredState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },

  loadingIcon: {
    width: 70,
    height: 70,
    borderRadius: 24,
    backgroundColor: '#E9EDFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },

  statusText: {
    marginTop: 12,
    fontSize: 15,
    color: UI.muted,
    fontWeight: '600',
  },

  content: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 10,
    alignItems: 'center',
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
  },

  header: {
    alignItems: 'center',
    marginBottom: 18,
  },

  headerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: UI.greenBg,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 30,
    marginBottom: 12,
  },

  headerBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: UI.green,
    letterSpacing: 1.1,
  },

  title: {
    fontSize: 32,
    fontWeight: '900',
    color: UI.ink,
    textAlign: 'center',
    letterSpacing: -0.7,
  },

  subtitle: {
    fontSize: 14,
    color: UI.muted,
    marginTop: 5,
    textAlign: 'center',
  },

  heroCard: {
    width: '100%',
    backgroundColor: '#FFF9E9',
    borderRadius: 26,
    padding: 24,
    alignItems: 'center',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#F5DEAA',
    overflow: 'hidden',
    elevation: 3,
    shadowColor: '#A67C25',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.09,
    shadowRadius: 12,
  },

  decorCircleOne: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: '#FFF0BF',
    top: -75,
    left: -45,
  },

  decorCircleTwo: {
    position: 'absolute',
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: '#FFF2CE',
    bottom: -55,
    right: -35,
  },

  winnerIconCircle: {
    width: 78,
    height: 78,
    borderRadius: 26,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#F8E1A6',
    marginBottom: 12,
    elevation: 2,
  },

  heroLabel: {
    fontSize: 11,
    fontWeight: '900',
    color: '#B77912',
    letterSpacing: 2,
    marginBottom: 5,
  },

  winnerHeading: {
    fontSize: 21,
    fontWeight: '800',
    color: '#8D6212',
  },

  soleWinnerName: {
    fontSize: 27,
    fontWeight: '900',
    color: UI.ink,
    marginTop: 7,
    textAlign: 'center',
  },

  winnerScorePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: UI.primary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 30,
    marginTop: 13,
  },

  winnerScoreText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  winnerBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 18,
  },

  winnerBottomText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#956B20',
  },

  drawHero: {
    backgroundColor: '#F0F4FF',
    borderColor: '#D8E2FF',
  },

  heroIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 23,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#DBE4FF',
  },

  drawHeading: {
    fontSize: 25,
    fontWeight: '900',
    color: UI.primary,
    textAlign: 'center',
    marginBottom: 5,
  },

  heroDescription: {
    fontSize: 14,
    color: UI.muted,
    textAlign: 'center',
    marginBottom: 16,
  },

  tiedWinnersList: {
    width: '100%',
    gap: 9,
  },

  tiedWinnerChip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingVertical: 11,
    paddingHorizontal: 13,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: '#E1E8FF',
  },

  tiedPlayerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },

  tiedPlayerAvatar: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: '#EAF0FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 9,
  },

  tiedWinnerName: {
    fontSize: 14,
    fontWeight: '800',
    color: UI.ink,
    flex: 1,
  },

  tiedWinnerScore: {
    fontSize: 14,
    fontWeight: '800',
    color: UI.primary,
  },

  coinResultCard: {
    width: '100%',
    backgroundColor: UI.greenBg,
    borderRadius: 18,
    padding: 15,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#C8EED7',
  },

  coinResultIcon: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },

  coinResultContent: {
    flex: 1,
  },

  coinResultTitle: {
    fontSize: 10,
    fontWeight: '900',
    color: '#557664',
    letterSpacing: 1,
  },

  coinLossText: {
    fontSize: 19,
    fontWeight: '900',
    color: UI.red,
    marginTop: 3,
  },

  coinWinText: {
    fontSize: 19,
    fontWeight: '900',
    color: UI.green,
    marginTop: 3,
  },

  coinDrawText: {
    fontSize: 19,
    fontWeight: '900',
    color: UI.primary,
    marginTop: 3,
  },

  coinResultSub: {
    fontSize: 13,
    fontWeight: '800',
    color: UI.ink,
    marginTop: 2,
  },

  coinResultMessage: {
    fontSize: 12,
    color: '#557664',
    marginTop: 4,
  },

  coinPoolCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF5D9',
    borderWidth: 1,
    borderColor: '#F3E0AA',
    borderRadius: 15,
    padding: 13,
    marginBottom: 15,
  },

  coinPoolIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },

  coinPoolContent: {
    flex: 1,
  },

  coinPoolLabel: {
    fontSize: 10,
    fontWeight: '900',
    color: '#A77A21',
    letterSpacing: 1,
  },

  coinPoolText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#855C15',
    marginTop: 3,
  },

  leaderboard: {
    width: '100%',
    backgroundColor: UI.card,
    borderRadius: 22,
    padding: 15,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: UI.line,
    elevation: 2,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
  },

  leaderboardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
  },

  leaderboardTitle: {
    fontSize: 19,
    fontWeight: '900',
    color: UI.ink,
  },

  leaderboardSubtitle: {
    fontSize: 12,
    color: UI.muted,
    marginTop: 4,
  },

  leaderboardIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#EEF1FF',
    justifyContent: 'center',
    alignItems: 'center',
  },

  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 9,
    backgroundColor: '#F8FAFD',
    borderRadius: 10,
    marginBottom: 5,
  },

  tableHeaderRank: {
    width: 38,
    fontSize: 10,
    fontWeight: '900',
    color: UI.muted,
    letterSpacing: 0.7,
  },

  tableHeaderPlayer: {
    flex: 1,
    fontSize: 10,
    fontWeight: '900',
    color: UI.muted,
    letterSpacing: 0.7,
  },

  tableHeaderScore: {
    fontSize: 10,
    fontWeight: '900',
    color: UI.muted,
    letterSpacing: 0.7,
    textAlign: 'right',
    width: 55,
  },

  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F2F7',
    borderRadius: 12,
  },

  winnerRow: {
    backgroundColor: '#FFF9E9',
    borderWidth: 1,
    borderColor: '#F8E6B7',
    marginVertical: 3,
  },

  lastPlayerRow: {
    borderBottomWidth: 0,
  },

  rankBadge: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: '#F1F4F8',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },

  rankBadgeWinner: {
    backgroundColor: '#FFF0C8',
  },

  rankNumber: {
    fontSize: 13,
    fontWeight: '800',
    color: UI.muted,
  },

  nameWrapper: {
    flex: 1,
    marginRight: 8,
  },

  name: {
    fontSize: 14,
    fontWeight: '800',
    color: UI.ink,
  },

  winnerTagWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 3,
  },

  winnerTag: {
    fontSize: 10,
    fontWeight: '800',
    color: '#B77912',
  },

  playerCoinSub: {
    fontSize: 11,
    fontWeight: '700',
    color: UI.muted,
    marginTop: 3,
  },

  scoreContainer: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'flex-end',
    width: 55,
  },

  score: {
    fontSize: 17,
    fontWeight: '900',
    color: UI.primary,
  },

  scoreUnit: {
    fontSize: 10,
    fontWeight: '700',
    color: UI.muted,
    marginLeft: 3,
  },

  winnerScoreAccent: {
    color: '#B77912',
  },

  footerMessage: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    marginBottom: 15,
    marginTop: 2,
  },

  footerMessageText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#94A3B8',
  },

  homeBtn: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: UI.primary,
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderRadius: 16,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
    shadowColor: UI.primary,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
  },

  homeBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },

  bottomSpace: {
    height: 12,
  },

  emptyCard: {
    backgroundColor: UI.card,
    padding: 25,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: UI.line,
    alignItems: 'center',
  },

  emptyIcon: {
    width: 75,
    height: 75,
    borderRadius: 25,
    backgroundColor: '#EEF1FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },

  emptyTitle: {
    fontSize: 26,
    fontWeight: '900',
    color: UI.ink,
  },

  emptyMessage: {
    fontSize: 14,
    color: UI.muted,
    textAlign: 'center',
    lineHeight: 21,
    marginTop: 8,
    marginBottom: 22,
  },
});
