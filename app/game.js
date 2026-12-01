
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  PanResponder,
  TouchableOpacity,
  Alert,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Keyboard,
  Animated,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ref, onValue } from 'firebase/database';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { db } from '../services/firebase';
import useAuth from '../hooks/useAuth';
import { saveStroke, subscribeToDrawings, clearCanvasDB } from '../services/drawingService';
import { submitGuess, nextTurn } from '../services/roomService';

const VIRTUAL_CANVAS_SIZE = 1000;

const UI = {
  bg: '#F5F2FF',
  card: '#FFFFFF',
  soft: '#F0ECFF',
  primary: '#7557E8',
  accent: '#FF7770',
  yellow: '#FFD95A',
  blue: '#52A9F5',
  green: '#31B982',
  ink: '#30264D',
  muted: '#8B82A8',
  line: '#E8E1F6',
  danger: '#EF6262',
};

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function normalizePoint(locationX, locationY, width, height) {
  const safeWidth = width > 0 ? width : 1;
  const safeHeight = height > 0 ? height : 1;
  const nx = clamp((locationX / safeWidth) * VIRTUAL_CANVAS_SIZE, 0, VIRTUAL_CANVAS_SIZE);
  const ny = clamp((locationY / safeHeight) * VIRTUAL_CANVAS_SIZE, 0, VIRTUAL_CANVAS_SIZE);
  return {
    x: Math.round(nx * 100) / 100,
    y: Math.round(ny * 100) / 100,
  };
}

function scaleStrokeWidth(width, canvasWidth, canvasHeight) {
  const baseWidth = Number(width) || 5;
  const minDim = Math.min(canvasWidth || 360, canvasHeight || 360);
  const ratio = VIRTUAL_CANVAS_SIZE / Math.max(minDim, 1);
  return Math.max(2, Math.round(baseWidth * ratio * 10) / 10);
}

export default function GameScreen() {
  const { code } = useLocalSearchParams();
  const { profile } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [room, setRoom] = useState(null);
  const [players, setPlayers] = useState([]);
  const [paths, setPaths] = useState([]);
  const [currentPath, setCurrentPath] = useState('');
  const [timeLeft, setTimeLeft] = useState(60);
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });
  const [feedback, setFeedback] = useState('');

  const currentUserId = profile?.uid || profile?.id || null;

  const codeRef = useRef(code);
  const isDrawerRef = useRef(false);
  const currentPathRef = useRef('');
  const brushColorRef = useRef('#30264D');
  const brushSizeRef = useRef(5);
  const canvasSizeRef = useRef({ width: 0, height: 0 });
  const timerRef = useRef(null);
  const scrollViewRef = useRef(null);
  const lastClearedDrawerRef = useRef(null);
  const turnAdvanceLockRef = useRef(null);
  const navigatedToResultsRef = useRef(false);

  const urgentPulseAnim = useRef(new Animated.Value(1)).current;
  const feedbackAnim = useRef(new Animated.Value(0)).current;

  const [brushColor, setBrushColor] = useState('#30264D');
  const [brushSize, setBrushSize] = useState(5);
  const [guess, setGuess] = useState('');

  useEffect(() => {
    codeRef.current = code;
  }, [code]);

  useEffect(() => {
    const computedDrawer = Boolean(
      room?.currentDrawerId && currentUserId && room.currentDrawerId === currentUserId
    );
    isDrawerRef.current = computedDrawer;
  }, [room?.currentDrawerId, currentUserId]);

  useEffect(() => {
    turnAdvanceLockRef.current = null;
  }, [room?.currentRound, room?.currentDrawerId]);

  useEffect(() => {
    if (!feedback) {
      feedbackAnim.setValue(0);
      return;
    }
    Animated.timing(feedbackAnim, {
      toValue: 1,
      duration: 200,
      useNativeDriver: true,
    }).start();

    const t = setTimeout(() => setFeedback(''), 2000);
    return () => clearTimeout(t);
  }, [feedback, feedbackAnim]);

  useEffect(() => {
    if (timeLeft > 0 && timeLeft <= 10 && room?.status === 'playing') {
      const pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(urgentPulseAnim, {
            toValue: 1.08,
            duration: 320,
            useNativeDriver: true,
          }),
          Animated.timing(urgentPulseAnim, {
            toValue: 1,
            duration: 320,
            useNativeDriver: true,
          }),
        ])
      );
      pulse.start();
      return () => pulse.stop();
    }
    urgentPulseAnim.setValue(1);
  }, [timeLeft, room?.status, urgentPulseAnim]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, () => {
      requestAnimationFrame(() => {
        scrollViewRef.current?.scrollToEnd({ animated: true });
      });
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      requestAnimationFrame(() => {
        scrollViewRef.current?.scrollTo({ y: 0, animated: true });
      });
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  // 1. Listen to Room Data
  useEffect(() => {
    if (!code) return;
    const roomRef = ref(db, `rooms/${code}`);
    const unsub = onValue(roomRef, (snap) => {
      if (snap.exists()) {
        const data = snap.val();
        setRoom(data);
        if (data.currentDrawerId && currentUserId) {
          isDrawerRef.current = data.currentDrawerId === currentUserId;
        }

        if (data.status === 'ended' && !navigatedToResultsRef.current) {
          navigatedToResultsRef.current = true;
          router.replace(`/results?code=${code}`);
        }
      }
    });
    return () => unsub();
  }, [code, currentUserId, router]);

  // 2. Listen to Players
  useEffect(() => {
    if (!code) return;
    const playersRef = ref(db, `roomPlayers/${code}`);
    const unsub = onValue(playersRef, (snap) => {
      if (snap.exists()) {
        const pArray = Object.values(snap.val());
        setPlayers(pArray);

        if (room && room.status === 'playing' && isDrawerRef.current) {
          const guessers = pArray.filter((p) => p.uid !== room.currentDrawerId);
          const allGuessed = guessers.length > 0 && guessers.every((p) => p.hasGuessedCorrectly);
          const turnKey = `${room.currentRound || 1}_${room.currentDrawerId}`;

          if (allGuessed && turnAdvanceLockRef.current !== turnKey) {
            turnAdvanceLockRef.current = turnKey;
            nextTurn(code);
          }
        }
      }
    });
    return () => unsub();
  }, [code, room]);

  // 3. Listen to Drawings
  useEffect(() => {
    if (!code) return;
    const unsub = subscribeToDrawings(code, (strokes) => {
      setPaths(Array.isArray(strokes) ? strokes : []);
    });
    return () => unsub();
  }, [code]);

  // 4. Timer Logic
  useEffect(() => {
    if (room?.status !== 'playing') return;

    setTimeLeft(room.timeLimit || 60);
    if (timerRef.current) clearInterval(timerRef.current);

    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          const turnKey = `${room?.currentRound || 1}_${room?.currentDrawerId}`;
          if (isDrawerRef.current && turnAdvanceLockRef.current !== turnKey) {
            turnAdvanceLockRef.current = turnKey;
            nextTurn(code);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timerRef.current);
  }, [room?.currentDrawerId, room?.currentRound, room?.status, room?.timeLimit, code]);

  // 5. Clear canvas when drawer changes
  useEffect(() => {
    if (room?.currentDrawerId && code && lastClearedDrawerRef.current !== room.currentDrawerId) {
      lastClearedDrawerRef.current = room.currentDrawerId;
      currentPathRef.current = '';
      setCurrentPath('');
      clearCanvasDB(code);
    }
  }, [room?.currentDrawerId, code]);

  useEffect(() => {
    brushColorRef.current = brushColor;
  }, [brushColor]);

  useEffect(() => {
    brushSizeRef.current = brushSize;
  }, [brushSize]);

  const handleCanvasLayout = useCallback((event) => {
    const { width, height } = event.nativeEvent.layout;
    if (width > 0 && height > 0) {
      const nextSize = { width, height };
      canvasSizeRef.current = nextSize;
      setCanvasSize(nextSize);
    }
  }, []);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => isDrawerRef.current,
      onMoveShouldSetPanResponder: () => isDrawerRef.current,

      onPanResponderGrant: (evt) => {
        if (!isDrawerRef.current) return;
        const { locationX, locationY } = evt.nativeEvent;
        const { width, height } = canvasSizeRef.current;
        const { x, y } = normalizePoint(locationX, locationY, width, height);
        currentPathRef.current = `M ${x} ${y}`;
        setCurrentPath(currentPathRef.current);
      },

      onPanResponderMove: (evt) => {
        if (!isDrawerRef.current) return;
        const { locationX, locationY } = evt.nativeEvent;
        const { width, height } = canvasSizeRef.current;
        const { x, y } = normalizePoint(locationX, locationY, width, height);
        currentPathRef.current += ` L ${x} ${y}`;
        setCurrentPath(currentPathRef.current);
      },

      onPanResponderRelease: () => {
        if (!isDrawerRef.current) return;
        const activeCode = codeRef.current;
        if (currentPathRef.current && activeCode) {
          const { width, height } = canvasSizeRef.current;
          const normalizedWidth = scaleStrokeWidth(brushSizeRef.current, width, height);
          const newStroke = {
            path: currentPathRef.current,
            color: brushColorRef.current,
            width: normalizedWidth,
            coordSpace: VIRTUAL_CANVAS_SIZE,
          };
          saveStroke(activeCode, newStroke);
          currentPathRef.current = '';
          setCurrentPath('');
        }
      },

      onPanResponderTerminate: () => {
        if (!isDrawerRef.current) return;
        const activeCode = codeRef.current;
        if (currentPathRef.current && activeCode) {
          const { width, height } = canvasSizeRef.current;
          const normalizedWidth = scaleStrokeWidth(brushSizeRef.current, width, height);
          const newStroke = {
            path: currentPathRef.current,
            color: brushColorRef.current,
            width: normalizedWidth,
            coordSpace: VIRTUAL_CANVAS_SIZE,
          };
          saveStroke(activeCode, newStroke);
        }
        currentPathRef.current = '';
        setCurrentPath('');
      },
    })
  ).current;

  const handleGuessSubmit = async () => {
    if (!guess.trim()) return;
    const myData = players.find((p) => p.uid === currentUserId);

    const result = await submitGuess(
      code,
      currentUserId,
      room.currentDrawerId,
      guess,
      room.currentWord,
      myData?.hasGuessedCorrectly
    );

    if (result.success) {
      setGuess('');
      setFeedback('Nice guess! +100 pts');
    } else if (result.message !== 'Already guessed!') {
      Alert.alert('Not quite', 'Try another word!');
      setGuess('');
    }
  };

  const handleSkip = () => {
    nextTurn(code);
  };

  if (!room) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <View style={styles.loadingCard}>
            <Text style={styles.loadingEmoji}>🎨</Text>
            <Text style={styles.loadingText}>Joining the drawing room...</Text>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const isDrawer = Boolean(
    room.currentDrawerId && currentUserId && room.currentDrawerId === currentUserId
  );

  const drawWord = room.currentWord || room.word || '...';
  const me = players.find((p) => p.uid === currentUserId);
  const hasGuessed = me?.hasGuessedCorrectly;
  const sortedPlayers = [...players].sort((a, b) => (b.score || 0) - (a.score || 0));
  const activeStrokeWidth = scaleStrokeWidth(brushSize, canvasSize.width, canvasSize.height);
  const keyboardVerticalOffset = Platform.OS === 'ios' ? insets.top : insets.top + insets.bottom;

  return (
    <SafeAreaView style={[styles.container, { paddingBottom: insets.bottom }]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={keyboardVerticalOffset}
      >
        <ScrollView
          ref={scrollViewRef}
          style={{ flex: 1 }}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          bounces={false}
        >
          {/* GAME HEADER */}
          <View style={styles.header}>
            <View style={styles.roundBadge}>
              <Text style={styles.roundEmoji}>🏁</Text>
              <Text style={styles.roundText}>
                Round {room.currentRound}/{room.settings?.rounds ?? 1}
              </Text>
            </View>

            <Animated.View
              style={[
                styles.timerBox,
                timeLeft <= 10 && styles.timerBoxUrgent,
                { transform: [{ scale: urgentPulseAnim }] },
              ]}
            >
              <Ionicons
                name="timer-outline"
                size={19}
                color={timeLeft <= 10 ? UI.danger : UI.primary}
              />
              <Text style={[styles.timerText, timeLeft <= 10 && styles.timerUrgent]}>
                {timeLeft}s
              </Text>
            </Animated.View>

            {isDrawer ? (
              <View style={styles.wordPill}>
                <Text style={styles.wordLabel}>DRAW THIS</Text>
                <Text style={styles.wordText} numberOfLines={1}>{drawWord}</Text>
              </View>
            ) : (
              <View style={styles.wordPill}>
                <Text style={styles.wordLabel}>YOUR MISSION</Text>
                <Text style={styles.guessHint} numberOfLines={1}>Guess it! 👀</Text>
              </View>
            )}
          </View>

          {/* PLAYER SCOREBOARD */}
          <View style={styles.playersSection}>
            <View style={styles.sectionHeading}>
              <Text style={styles.sectionTitle}>🏆 Players</Text>
              <Text style={styles.playerCount}>{players.length} playing</Text>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.scoreboardContent}
            >
              {sortedPlayers.map((p, index) => {
                const isCurrentDrawer = p.uid === room.currentDrawerId;
                const isLeader = index === 0 && (p.score || 0) > 0;

                return (
                  <View
                    key={p.uid}
                    style={[
                      styles.scoreItem,
                      isLeader && styles.scoreItemLeader,
                      isCurrentDrawer && styles.scoreItemDrawer,
                    ]}
                  >
                    <View style={styles.playerTop}>
                      <View style={[
                        styles.playerAvatar,
                        isCurrentDrawer && styles.drawerAvatar,
                        isLeader && !isCurrentDrawer && styles.leaderAvatar,
                      ]}>
                        <Text style={styles.avatarText}>
                          {isCurrentDrawer ? '🎨' : isLeader ? '👑' : '😊'}
                        </Text>
                      </View>
                      {p.hasGuessedCorrectly && (
                        <View style={styles.guessedBadge}>
                          <Ionicons name="checkmark" size={11} color="#FFFFFF" />
                        </View>
                      )}
                    </View>

                    <Text style={styles.scoreName} numberOfLines={1}>
                      {p.name || 'Player'}
                    </Text>
                    <Text style={styles.scorePoints}>{p.score || 0}</Text>
                    <Text style={styles.scoreUnit}>POINTS</Text>

                    {isCurrentDrawer && (
                      <View style={styles.drawerTag}>
                        <Text style={styles.drawerTagText}>DRAWING</Text>
                      </View>
                    )}
                  </View>
                );
              })}
            </ScrollView>
          </View>

          {/* CORRECT GUESS FEEDBACK */}
          {feedback ? (
            <Animated.View style={[styles.feedbackBanner, { opacity: feedbackAnim }]}>
              <Text style={styles.feedbackEmoji}>🎉</Text>
              <Text style={styles.feedbackText}>{feedback}</Text>
            </Animated.View>
          ) : null}

          {/* DRAWING CANVAS */}
          <View style={styles.canvasCard}>
            <View style={styles.canvasHeader}>
              <View style={styles.canvasTitleRow}>
                <View style={styles.canvasIcon}>
                  <Ionicons name="color-palette" size={17} color={UI.primary} />
                </View>
                <Text style={styles.canvasTitle}>Drawing Board</Text>
              </View>
              <View style={styles.liveBadge}>
                <View style={styles.liveDot} />
                <Text style={styles.liveText}>LIVE</Text>
              </View>
            </View>

            <View
              style={styles.canvasContainer}
              onLayout={handleCanvasLayout}
              {...panResponder.panHandlers}
            >
              <Svg
                style={StyleSheet.absoluteFill}
                viewBox={`0 0 ${VIRTUAL_CANVAS_SIZE} ${VIRTUAL_CANVAS_SIZE}`}
                preserveAspectRatio="none"
              >
                {paths.map((p, index) => (
                  <Path
                    key={p.id || index}
                    d={p.path}
                    stroke={p.color}
                    strokeWidth={p.width}
                    fill="none"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ))}
                {currentPath ? (
                  <Path
                    d={currentPath}
                    stroke={brushColor}
                    strokeWidth={activeStrokeWidth}
                    fill="none"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ) : null}
              </Svg>

              {!isDrawer && paths.length === 0 && (
                <View style={styles.canvasEmptyHint}>
                  <Text style={styles.canvasEmptyEmoji}>✏️</Text>
                  <Text style={styles.canvasEmptyText}>Watch the drawing come to life!</Text>
                </View>
              )}
            </View>
          </View>

          {/* DRAWER TOOLBAR */}
          {isDrawer ? (
            <View style={styles.toolsContainer}>
              <View style={styles.toolsHeading}>
                <Text style={styles.sectionTitle}>🖌️ Your tools</Text>
                <Text style={styles.toolsHint}>Let your creativity flow!</Text>
              </View>

              <View style={styles.colorPanel}>
                <Text style={styles.toolLabel}>COLORS</Text>
                <View style={styles.colorsRow}>
                  {['#30264D', '#EF4444', '#2563EB', '#16A34A', '#F59E0B', '#EC4899', '#8B5CF6', '#06B6D4'].map((c) => (
                    <TouchableOpacity
                      key={c}
                      style={[
                        styles.colorBtn,
                        { backgroundColor: c },
                        brushColor === c && styles.colorBtnActive,
                      ]}
                      onPress={() => setBrushColor(c)}
                      activeOpacity={0.8}
                    />
                  ))}
                </View>
              </View>

              <View style={styles.sizesRow}>
                <View style={styles.brushGroup}>
                  <Text style={styles.toolLabel}>BRUSH</Text>
                  <View style={styles.brushOptions}>
                    {[3, 6, 12].map((s) => (
                      <TouchableOpacity
                        key={s}
                        style={[styles.sizeBtn, brushSize === s && styles.sizeBtnActive]}
                        onPress={() => setBrushSize(s)}
                        activeOpacity={0.8}
                      >
                        <View style={[
                          styles.brushPreview,
                          { width: s + 5, height: s + 5 },
                          brushSize === s && styles.brushPreviewActive,
                        ]} />
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.clearBtn}
                  onPress={() => clearCanvasDB(code)}
                  activeOpacity={0.8}
                >
                  <Ionicons name="trash-outline" size={17} color="#FFFFFF" />
                  <Text style={styles.actionBtnText}>Clear</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.skipBtn}
                  onPress={handleSkip}
                  activeOpacity={0.8}
                >
                  <Ionicons name="play-skip-forward" size={17} color="#FFFFFF" />
                  <Text style={styles.actionBtnText}>Skip</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            /* GUESS INPUT */
            <View style={styles.guessContainer}>
              <View style={styles.guessHeading}>
                <Text style={styles.sectionTitle}>💡 Your guess</Text>
                <Text style={styles.guessSubtitle}>
                  {hasGuessed ? 'Awesome job!' : 'What do you think it is?'}
                </Text>
              </View>

              {hasGuessed ? (
                <View style={styles.successCard}>
                  <Text style={styles.successEmoji}>🥳</Text>
                  <View style={styles.successInfo}>
                    <Text style={styles.successTitle}>You got it!</Text>
                    <Text style={styles.successText}>Waiting for the others...</Text>
                  </View>
                </View>
              ) : (
                <View style={styles.guessInputRow}>
                  <TextInput
                    style={styles.guessInput}
                    placeholder="Type your guess here..."
                    placeholderTextColor="#A49AB8"
                    value={guess}
                    onChangeText={setGuess}
                    autoCapitalize="none"
                    onFocus={() => {
                      requestAnimationFrame(() => {
                        scrollViewRef.current?.scrollToEnd({ animated: true });
                      });
                    }}
                    onSubmitEditing={handleGuessSubmit}
                  />
                  <TouchableOpacity
                    style={[styles.guessBtn, !guess.trim() && styles.guessBtnDisabled]}
                    onPress={handleGuessSubmit}
                    activeOpacity={0.85}
                  >
                    <Ionicons name="send" size={17} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}

          <View style={styles.bottomNote}>
            <Text style={styles.bottomNoteText}>✨ Have fun & draw your best!</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: UI.bg,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: 12,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingCard: {
    backgroundColor: UI.card,
    padding: 28,
    borderRadius: 24,
    alignItems: 'center',
    elevation: 3,
  },
  loadingEmoji: {
    fontSize: 40,
    marginBottom: 12,
  },
  loadingText: {
    color: UI.ink,
    fontSize: 16,
    fontWeight: '700',
  },

  /* HEADER */
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 7,
    backgroundColor: UI.card,
    borderBottomWidth: 1,
    borderBottomColor: UI.line,
  },
  roundBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFF4D0',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
  },
  roundEmoji: {
    fontSize: 13,
  },
  roundText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#8D6910',
  },
  timerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#EDE8FF',
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 12,
  },
  timerBoxUrgent: {
    backgroundColor: '#FFE3E3',
  },
  timerText: {
    fontSize: 17,
    fontWeight: '900',
    color: UI.primary,
  },
  timerUrgent: {
    color: UI.danger,
  },
  wordPill: {
    flex: 1,
    alignItems: 'flex-end',
    minWidth: 0,
  },
  wordLabel: {
    fontSize: 9,
    fontWeight: '900',
    color: UI.muted,
    letterSpacing: 1,
    marginBottom: 2,
  },
  wordText: {
    fontSize: 15,
    fontWeight: '900',
    color: UI.primary,
    textAlign: 'right',
    flexShrink: 1,
  },
  guessHint: {
    fontSize: 15,
    fontWeight: '900',
    color: UI.accent,
    textAlign: 'right',
  },

  /* PLAYER SECTION */
  playersSection: {
    paddingTop: 12,
    paddingBottom: 7,
  },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    marginBottom: 9,
  },
  sectionTitle: {
    color: UI.ink,
    fontSize: 15,
    fontWeight: '900',
  },
  playerCount: {
    color: UI.muted,
    fontSize: 11,
    fontWeight: '700',
    backgroundColor: '#EAE4FA',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
  },
  scoreboardContent: {
    paddingHorizontal: 10,
    gap: 9,
    paddingBottom: 5,
  },
  scoreItem: {
    width: 95,
    alignItems: 'center',
    backgroundColor: UI.card,
    borderWidth: 1.5,
    borderColor: UI.line,
    borderRadius: 18,
    paddingHorizontal: 8,
    paddingTop: 10,
    paddingBottom: 9,
  },
  scoreItemLeader: {
    backgroundColor: '#FFF9E4',
    borderColor: UI.yellow,
  },
  scoreItemDrawer: {
    borderColor: UI.primary,
    backgroundColor: '#F2EDFF',
  },
  playerTop: {
    position: 'relative',
    marginBottom: 5,
  },
  playerAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#EEE9FA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerAvatar: {
    backgroundColor: '#FFE2DA',
  },
  leaderAvatar: {
    backgroundColor: '#FFF0BD',
  },
  avatarText: {
    fontSize: 19,
  },
  guessedBadge: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: UI.green,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  scoreName: {
    color: UI.ink,
    fontSize: 11,
    fontWeight: '800',
    maxWidth: '100%',
  },
  scorePoints: {
    color: UI.primary,
    fontSize: 18,
    fontWeight: '900',
    marginTop: 3,
  },
  scoreUnit: {
    fontSize: 8,
    color: UI.muted,
    letterSpacing: 1,
    fontWeight: '800',
  },
  drawerTag: {
    backgroundColor: UI.primary,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 3,
    marginTop: 5,
  },
  drawerTagText: {
    color: '#FFFFFF',
    fontSize: 8,
    fontWeight: '900',
  },

  /* FEEDBACK */
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#DDF8EB',
    marginHorizontal: 12,
    marginBottom: 7,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#B7EBD0',
  },
  feedbackEmoji: {
    fontSize: 16,
  },
  feedbackText: {
    color: '#168451',
    fontSize: 13,
    fontWeight: '900',
  },

  /* CANVAS CARD */
  canvasCard: {
    flex: 1,
    marginHorizontal: 12,
    marginTop: 6,
    marginBottom: 8,
    backgroundColor: UI.card,
    borderRadius: 22,
    padding: 9,
    borderWidth: 1.5,
    borderColor: UI.line,
    shadowColor: '#7864B0',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 2,
  },
  canvasHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 4,
    paddingTop: 3,
    paddingBottom: 9,
  },
  canvasTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  canvasIcon: {
    width: 29,
    height: 29,
    borderRadius: 10,
    backgroundColor: '#EDE8FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  canvasTitle: {
    color: UI.ink,
    fontSize: 14,
    fontWeight: '900',
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E2F8EC',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: UI.green,
  },
  liveText: {
    color: '#16945A',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  canvasContainer: {
    flex: 1,
    minHeight: 270,
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#EEE9F8',
  },
  canvasEmptyHint: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
  },
  canvasEmptyEmoji: {
    fontSize: 35,
    opacity: 0.35,
    marginBottom: 5,
  },
  canvasEmptyText: {
    color: '#B4A9CC',
    fontSize: 12,
    fontWeight: '700',
  },

  /* DRAWER TOOLS */
  toolsContainer: {
    backgroundColor: UI.card,
    marginHorizontal: 12,
    marginTop: 3,
    padding: 13,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: UI.line,
  },
  toolsHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 11,
  },
  toolsHint: {
    color: UI.muted,
    fontSize: 10,
    fontWeight: '600',
  },
  colorPanel: {
    backgroundColor: '#F8F5FF',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 9,
    marginBottom: 10,
  },
  toolLabel: {
    fontSize: 9,
    color: UI.muted,
    fontWeight: '900',
    letterSpacing: 1,
    marginBottom: 7,
  },
  colorsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  colorBtn: {
    width: 27,
    height: 27,
    borderRadius: 14,
    borderWidth: 2.5,
    borderColor: 'transparent',
  },
  colorBtnActive: {
    borderColor: '#30264D',
    transform: [{ scale: 1.13 }],
  },
  sizesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    gap: 6,
  },
  brushGroup: {
    flex: 1,
  },
  brushOptions: {
    flexDirection: 'row',
    gap: 5,
  },
  sizeBtn: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: '#EDE8FA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sizeBtnActive: {
    backgroundColor: UI.primary,
  },
  brushPreview: {
    borderRadius: 10,
    backgroundColor: UI.ink,
  },
  brushPreviewActive: {
    backgroundColor: '#FFFFFF',
  },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: UI.accent,
    paddingHorizontal: 11,
    height: 36,
    borderRadius: 11,
  },
  skipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: UI.primary,
    paddingHorizontal: 11,
    height: 36,
    borderRadius: 11,
  },
  actionBtnText: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 11,
  },

  /* GUESS PANEL */
  guessContainer: {
    backgroundColor: UI.card,
    marginHorizontal: 12,
    marginTop: 3,
    padding: 13,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: UI.line,
  },
  guessHeading: {
    marginBottom: 10,
  },
  guessSubtitle: {
    color: UI.muted,
    fontSize: 11,
    fontWeight: '600',
    marginTop: 3,
  },
  guessInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  guessInput: {
    flex: 1,
    backgroundColor: '#F3EFFF',
    color: UI.ink,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 48,
    fontSize: 14,
    fontWeight: '600',
    borderWidth: 1,
    borderColor: '#E5DDF8',
  },
  guessBtn: {
    width: 48,
    height: 48,
    backgroundColor: UI.primary,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 2,
  },
  guessBtnDisabled: {
    opacity: 0.65,
  },
  successCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E1F8EC',
    padding: 12,
    borderRadius: 14,
    gap: 10,
  },
  successEmoji: {
    fontSize: 29,
  },
  successInfo: {
    flex: 1,
  },
  successTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: '#158451',
  },
  successText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#39966C',
    marginTop: 2,
  },

  /* FOOTER */
  bottomNote: {
    alignItems: 'center',
    paddingTop: 12,
    paddingBottom: 4,
  },
  bottomNoteText: {
    fontSize: 10,
    color: '#A69AC2',
    fontWeight: '700',
  },
});
