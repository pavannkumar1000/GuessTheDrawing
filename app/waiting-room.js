
import React, { useEffect, useRef, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Share,
  Alert,
  Animated,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ref, onValue, remove } from 'firebase/database';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { db } from '../services/firebase';
import useAuth from '../hooks/useAuth';
import { startGame } from '../services/roomService';

let ExpoClipboard = null;
try {
  ExpoClipboard = require('expo-clipboard');
} catch (e) {
  ExpoClipboard = null;
}

let ExpoHaptics = null;
try {
  ExpoHaptics = require('expo-haptics');
} catch (e) {
  ExpoHaptics = null;
}

const UI = {
  bg: '#F5F2FF',
  card: '#FFFFFF',
  soft: '#F0ECFF',
  primary: '#7557E8',
  coral: '#FF7770',
  yellow: '#FFD95A',
  blue: '#52A9F5',
  ink: '#30264D',
  muted: '#8B82A8',
  line: '#E8E1F6',
  okBg: '#E7F9EF',
  okText: '#218653',
};

const AVATAR_COLORS = [
  '#E9E2FF',
  '#FFE6E3',
  '#DDF1FF',
  '#FFF0C2',
  '#DDF7EA',
  '#FCE4FF',
  '#E6F4FF',
  '#FFE9D6',
];

export default function WaitingRoomScreen() {
  const { code } = useLocalSearchParams();
  const { profile } = useAuth();
  const router = useRouter();

  const [room, setRoom] = useState(null);
  const [players, setPlayers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [copiedMessage, setCopiedMessage] = useState('');
  const [sharing, setSharing] = useState(false);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const pillAnim = useRef(new Animated.Value(0)).current;
  const navigatedToGameRef = useRef(false);

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 350,
      useNativeDriver: true,
    }).start();
  }, [fadeAnim]);

  const normalizedCode = String(room?.roomCode || code || '')
    .trim()
    .toUpperCase();

  useEffect(() => {
    navigatedToGameRef.current = false;

    if (!code) {
      setLoading(false);
      return;
    }

    const upperParam = String(code).trim().toUpperCase();
    const roomRef = ref(db, `rooms/${upperParam}`);

    const unsubRoom = onValue(roomRef, (snap) => {
      if (snap.exists()) {
        const roomData = snap.val();
        setRoom(roomData);

        if (
          roomData.status === 'playing' &&
          !navigatedToGameRef.current
        ) {
          navigatedToGameRef.current = true;
          router.replace(`/game?code=${upperParam}`);
        }
      } else {
        setRoom(null);
      }

      setLoading(false);
    });

    const playersRef = ref(db, `roomPlayers/${upperParam}`);

    const unsubPlayers = onValue(playersRef, (snap) => {
      if (snap.exists()) {
        const data = snap.val();
        const playerArray = Object.values(data);

        playerArray.sort((a, b) => {
          if (a.isHost) return -1;
          if (b.isHost) return 1;
          return (a.joinedAt || 0) - (b.joinedAt || 0);
        });

        setPlayers(playerArray);
      } else {
        setPlayers([]);
      }

      setLoading(false);
    });

    return () => {
      unsubRoom();
      unsubPlayers();
    };
  }, [code, router]);

  useEffect(() => {
    if (!copiedMessage) {
      pillAnim.setValue(0);
      return;
    }

    Animated.spring(pillAnim, {
      toValue: 1,
      useNativeDriver: true,
      tension: 160,
      friction: 12,
    }).start();

    const timeout = setTimeout(() => setCopiedMessage(''), 2200);
    return () => clearTimeout(timeout);
  }, [copiedMessage, pillAnim]);

  const handleLeaveHome = async () => {
    if (leaving) return;

    try {
      setLeaving(true);

      if (normalizedCode && profile?.uid) {
        await remove(
          ref(db, `roomPlayers/${normalizedCode}/${profile.uid}`)
        );
      }
    } catch (err) {
      // Proceed home even if cleanup fails
    } finally {
      setLeaving(false);
      router.replace('/');
    }
  };

  const handleCopyCode = async () => {
    if (!normalizedCode) {
      Alert.alert('Copy Unavailable', 'Room code is not ready yet.');
      return;
    }

    try {
      if (
        ExpoClipboard &&
        typeof ExpoClipboard.setStringAsync === 'function'
      ) {
        await ExpoClipboard.setStringAsync(normalizedCode);
      } else {
        const { Clipboard } = require('react-native');

        if (Clipboard && typeof Clipboard.setString === 'function') {
          Clipboard.setString(normalizedCode);
        } else {
          throw new Error('Clipboard API is unavailable on this device.');
        }
      }

      ExpoHaptics?.notificationAsync?.(
        ExpoHaptics.NotificationFeedbackType.Success
      );

      setCopiedMessage('Room code copied!');
    } catch (err) {
      Alert.alert('Copy Failed', err?.message || 'Could not copy room code.');
    }
  };

  // Share HTTPS App Link
  const handleShareCode = async () => {
    if (!normalizedCode) {
      Alert.alert('Share Unavailable', 'Room code is not ready yet.');
      return;
    }

    const joinLink = `https://guessthedrawing-a1942.web.app/join-room?code=${encodeURIComponent(normalizedCode)}`;

    const message = [
      '🎨 Join my GuessTheDrawing game!',
      '',
      `Room Code: ${normalizedCode}`,
      '',
      'Tap this link to join my game:',
      joinLink,
      '',
      'If the app does not open, open GuessTheDrawing and enter the room code manually.',
    ].join('\n');

    try {
      setSharing(true);

      await Share.share({
        title: 'Join GuessTheDrawing',
        message,
      });
    } catch (err) {
      if (err?.message && !err.message.toLowerCase().includes('dismiss')) {
        Alert.alert('Share Failed', err.message);
      }
    } finally {
      setSharing(false);
    }
  };

  // Start game
  const handleStartGame = async () => {
    if (players.length < 2) {
      Alert.alert('Not Enough Players', 'Need at least 2 players to start.');
      return;
    }

    try {
      setStarting(true);
      await startGame(normalizedCode, players);
    } catch (err) {
      Alert.alert(
        'Error Starting Game',
        err?.message || 'Could not start game.'
      );
    } finally {
      setStarting(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centered}>
          <View style={styles.loadingIcon}>
            <Ionicons name="game-controller" size={30} color={UI.primary} />
          </View>
          <ActivityIndicator size="large" color={UI.primary} />
          <Text style={styles.helperText}>Getting the room ready...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!room) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centered}>
          <View style={styles.errorIcon}>
            <Ionicons name="sad-outline" size={38} color={UI.coral} />
          </View>

          <Text style={styles.emptyTitle}>Oops! Room not found</Text>
          <Text style={styles.subtext}>
            This room may have closed or the code is invalid.
          </Text>

          <TouchableOpacity
            style={styles.startButton}
            onPress={handleLeaveHome}
            disabled={leaving}
            activeOpacity={0.85}
          >
            <Ionicons name="home-outline" size={19} color="#FFFFFF" />
            <Text style={styles.startButtonText}>
              {leaving ? 'Leaving...' : 'Back Home'}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const isHost = profile?.uid === room.hostId;
  const maxPlayers = room.settings?.maxPlayers ?? 8;
  const rounds = room.settings?.rounds ?? 3;
  const mode = String(room.settings?.mode || 'classic').toUpperCase();

  return (
    <SafeAreaView style={styles.container}>
      <Animated.View style={[styles.animatedContainer, { opacity: fadeAnim }]}>
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.inner}
          showsVerticalScrollIndicator={true}
          indicatorStyle="purple"
          bounces={true}
          alwaysBounceVertical={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Top navigation */}
          <View style={styles.topBar}>
            <TouchableOpacity
              style={styles.backBtn}
              onPress={handleLeaveHome}
              disabled={leaving}
              activeOpacity={0.8}
            >
              <Ionicons name="home-outline" size={17} color={UI.ink} />
              <Text style={styles.backBtnText}>
                {leaving ? 'Leaving...' : 'Home'}
              </Text>
            </TouchableOpacity>

            <View style={[styles.roleTag, isHost && styles.hostRoleTag]}>
              <Ionicons
                name={isHost ? 'ribbon' : 'people'}
                size={14}
                color={isHost ? '#B98213' : UI.primary}
              />
              <Text style={[styles.roleTagText, isHost && styles.hostRoleText]}>
                {isHost ? 'Room Host' : 'Player'}
              </Text>
            </View>
          </View>

          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerTag}>
              <View style={styles.tagDot} />
              <Text style={styles.tagText}>PARTY LOBBY</Text>
            </View>

            <Text style={styles.title}>Waiting Room</Text>
            <Text style={styles.headerSubtext}>
              Invite your friends and get ready to draw!
            </Text>
          </View>

          {/* Room Code */}
          <View style={styles.codeCard}>
            <View style={styles.codeDecorTop}>
              <Ionicons name="sparkles" size={18} color={UI.yellow} />
              <Ionicons name="game-controller" size={18} color="#D9CEFF" />
              <Ionicons name="sparkles" size={18} color={UI.yellow} />
            </View>

            <Text style={styles.label}>YOUR ROOM CODE</Text>
            <Text style={styles.code} selectable>
              {normalizedCode || '----'}
            </Text>

            <Text style={styles.subtext}>
              Share this code with friends to join!
            </Text>

            {copiedMessage ? (
              <Animated.View
                style={[
                  styles.copiedPill,
                  {
                    transform: [
                      {
                        scale: pillAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0.9, 1],
                        }),
                      },
                    ],
                  },
                ]}
              >
                <Ionicons
                  name="checkmark-circle"
                  size={15}
                  color={UI.okText}
                />
                <Text style={styles.copiedText}>{copiedMessage}</Text>
              </Animated.View>
            ) : null}

            <View style={styles.actionRow}>
              <TouchableOpacity
                style={styles.copyBtn}
                onPress={handleCopyCode}
                activeOpacity={0.8}
              >
                <Ionicons name="copy-outline" size={17} color={UI.ink} />
                <Text style={styles.copyBtnText}>Copy Code</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.shareBtn}
                onPress={handleShareCode}
                disabled={sharing}
                activeOpacity={0.8}
              >
                {sharing ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Ionicons
                    name="share-social-outline"
                    size={17}
                    color="#FFFFFF"
                  />
                )}
                <Text style={styles.shareBtnText}>
                  {sharing ? 'Sharing...' : 'Invite Friends'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Room Settings */}
          <View style={styles.settingsRow}>
            <View style={styles.settingCell}>
              <View style={styles.settingIcon}>
                <Ionicons
                  name="game-controller-outline"
                  size={15}
                  color={UI.primary}
                />
              </View>
              <Text style={styles.settingLabel}>Mode</Text>
              <Text style={styles.settingValue} numberOfLines={1}>
                {mode}
              </Text>
            </View>

            <View style={styles.vRule} />

            <View style={styles.settingCell}>
              <View style={[styles.settingIcon, { backgroundColor: '#FFF0C2' }]}>
                <Ionicons name="repeat-outline" size={15} color="#B98213" />
              </View>
              <Text style={styles.settingLabel}>Rounds</Text>
              <Text style={styles.settingValue}>{rounds}</Text>
            </View>

            <View style={styles.vRule} />

            <View style={styles.settingCell}>
              <View style={[styles.settingIcon, { backgroundColor: '#DDF1FF' }]}>
                <Ionicons name="people-outline" size={15} color={UI.blue} />
              </View>
              <Text style={styles.settingLabel}>Players</Text>
              <Text style={styles.settingValue}>
                {players.length}/{maxPlayers}
              </Text>
            </View>
          </View>

          {/* Players Header */}
          <View style={styles.playersHeader}>
            <View>
              <Text style={styles.sectionTitle}>Players in Room</Text>
              <Text style={styles.playersSubtitle}>
                {players.length === 1
                  ? 'Waiting for a friend...'
                  : 'Everyone is ready?'}
              </Text>
            </View>

            <View style={styles.playerCountBadge}>
              <Ionicons name="people" size={15} color={UI.primary} />
              <Text style={styles.playerCountText}>
                {players.length}/{maxPlayers}
              </Text>
            </View>
          </View>

          {/* Players list */}
          <View style={styles.playersContainer}>
            {players.length === 0 ? (
              <View style={styles.noPlayers}>
                <Ionicons name="people-outline" size={24} color={UI.muted} />
                <Text style={styles.noPlayersText}>Waiting for players...</Text>
              </View>
            ) : (
              players.map((item, index) => {
                const isMe = item.uid === profile?.uid;
                const avatarColor = AVATAR_COLORS[index % AVATAR_COLORS.length];

                return (
                  <View style={styles.playerRow} key={item.uid || index}>
                    <View style={styles.playerLeft}>
                      <View style={[styles.avatar, { backgroundColor: avatarColor }]}>
                        <Text style={styles.avatarLetter}>
                          {(item.name || 'P').charAt(0).toUpperCase()}
                        </Text>
                      </View>

                      <View style={styles.playerInfo}>
                        <Text style={styles.playerName} numberOfLines={1}>
                          {item.name}
                        </Text>
                        {isMe && (
                          <Text style={styles.playerSubLabel}>That's you!</Text>
                        )}
                      </View>

                      {item.isHost ? (
                        <View style={styles.hostBadge}>
                          <Ionicons name="star" size={11} color="#B98213" />
                          <Text style={styles.hostBadgeText}>Host</Text>
                        </View>
                      ) : null}
                    </View>

                    {isMe ? (
                      <View style={styles.youTag}>
                        <Ionicons
                          name="checkmark-circle"
                          size={14}
                          color={UI.primary}
                        />
                        <Text style={styles.youTagText}>You</Text>
                      </View>
                    ) : (
                      <View style={styles.joinedTag}>
                        <Ionicons name="happy-outline" size={14} color="#25945D" />
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </View>

          {/* Bottom Action */}
          {isHost ? (
            <TouchableOpacity
              style={[styles.startButton, starting && styles.disabled]}
              onPress={handleStartGame}
              disabled={starting}
              activeOpacity={0.85}
            >
              {starting ? (
                <>
                  <ActivityIndicator color="#FFFFFF" />
                  <Text style={styles.startButtonText}>Starting Game...</Text>
                </>
              ) : (
                <>
                  <Ionicons name="play-circle" size={22} color="#FFFFFF" />
                  <Text style={styles.startButtonText}>Start Game</Text>
                </>
              )}
            </TouchableOpacity>
          ) : (
            <View style={styles.waitingBox}>
              <View style={styles.waitingIcon}>
                <ActivityIndicator size="small" color={UI.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.waitingTitle}>You're all set!</Text>
                <Text style={styles.waitingText}>
                  Waiting for host to start...
                </Text>
              </View>
            </View>
          )}

          <View style={styles.footer}>
            <Ionicons
              name="color-palette-outline"
              size={15}
              color={UI.muted}
            />
            <Text style={styles.footerText}>
              Get ready to draw something crazy!
            </Text>
          </View>
        </ScrollView>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: UI.bg,
  },

  animatedContainer: {
    flex: 1,
    minHeight: 0,
  },

  scrollView: {
    flex: 1,
  },

  inner: {
    flexGrow: 1,
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 30,
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
  },

  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },

  helperText: {
    marginTop: 10,
    color: UI.muted,
    fontSize: 14,
  },

  loadingIcon: {
    width: 68,
    height: 68,
    borderRadius: 22,
    backgroundColor: '#E9E2FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },

  errorIcon: {
    width: 76,
    height: 76,
    borderRadius: 24,
    backgroundColor: '#FFE6E3',
    alignItems: 'center',
    justifyContent: 'center',
  },

  emptyTitle: {
    marginTop: 14,
    fontSize: 21,
    fontWeight: '900',
    color: UI.ink,
    textAlign: 'center',
  },

  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },

  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 13,
    backgroundColor: UI.card,
    borderWidth: 1,
    borderColor: UI.line,
  },

  backBtnText: {
    color: UI.ink,
    fontSize: 13,
    fontWeight: '800',
  },

  roleTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#E9E2FF',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D8CEFF',
  },

  hostRoleTag: {
    backgroundColor: '#FFF0C2',
    borderColor: '#F1E1AA',
  },

  roleTagText: {
    fontSize: 11,
    fontWeight: '900',
    color: UI.primary,
  },

  hostRoleText: {
    color: '#A87512',
  },

  header: {
    alignItems: 'center',
    marginBottom: 15,
  },

  headerTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#FFF0C2',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 20,
    marginBottom: 8,
  },

  tagDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: UI.coral,
  },

  tagText: {
    color: UI.ink,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.1,
  },

  title: {
    color: UI.ink,
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: -0.5,
  },

  headerSubtext: {
    color: UI.muted,
    fontSize: 12,
    textAlign: 'center',
    marginTop: 5,
  },

  codeCard: {
    backgroundColor: UI.card,
    borderRadius: 22,
    paddingVertical: 17,
    paddingHorizontal: 16,
    alignItems: 'center',
    marginBottom: 13,
    borderWidth: 1,
    borderColor: UI.line,
    elevation: 1,
  },

  codeDecorTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    marginBottom: 8,
  },

  label: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.6,
    color: UI.muted,
  },

  code: {
    fontSize: 39,
    fontWeight: '900',
    color: UI.primary,
    letterSpacing: 7,
    marginVertical: 5,
  },

  subtext: {
    fontSize: 12,
    color: UI.muted,
    textAlign: 'center',
  },

  copiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 10,
    backgroundColor: UI.okBg,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },

  copiedText: {
    color: UI.okText,
    fontSize: 12,
    fontWeight: '800',
  },

  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
    width: '100%',
  },

  copyBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: UI.soft,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: UI.line,
  },

  copyBtnText: {
    color: UI.ink,
    fontSize: 13,
    fontWeight: '900',
  },

  shareBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: UI.primary,
    paddingVertical: 12,
    borderRadius: 14,
  },

  shareBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
  },

  settingsRow: {
    flexDirection: 'row',
    backgroundColor: UI.card,
    borderRadius: 18,
    paddingVertical: 11,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: UI.line,
  },

  settingCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  settingIcon: {
    width: 28,
    height: 28,
    borderRadius: 10,
    backgroundColor: '#E9E2FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },

  settingLabel: {
    fontSize: 10,
    color: UI.muted,
    fontWeight: '700',
    marginBottom: 2,
  },

  settingValue: {
    fontSize: 13,
    fontWeight: '900',
    color: UI.ink,
  },

  vRule: {
    width: 1,
    backgroundColor: UI.line,
  },

  playersHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 9,
  },

  sectionTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: UI.ink,
  },

  playersSubtitle: {
    fontSize: 11,
    color: UI.muted,
    marginTop: 3,
  },

  playerCountBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#E9E2FF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },

  playerCountText: {
    color: UI.primary,
    fontSize: 12,
    fontWeight: '900',
  },

  playersContainer: {
    width: '100%',
    marginBottom: 14,
  },

  noPlayers: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: UI.card,
    borderWidth: 1,
    borderColor: UI.line,
    borderRadius: 16,
    paddingVertical: 22,
    gap: 8,
  },

  noPlayersText: {
    color: UI.muted,
    fontSize: 12,
  },

  playerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: UI.card,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 16,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: UI.line,
  },

  playerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    flex: 1,
    minWidth: 0,
  },

  avatar: {
    width: 39,
    height: 39,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },

  avatarLetter: {
    color: UI.ink,
    fontWeight: '900',
    fontSize: 16,
  },

  playerInfo: {
    flexShrink: 1,
    minWidth: 0,
  },

  playerName: {
    fontSize: 14,
    fontWeight: '800',
    color: UI.ink,
    flexShrink: 1,
  },

  playerSubLabel: {
    color: UI.muted,
    fontSize: 10,
    marginTop: 2,
  },

  hostBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFF0C2',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 9,
  },

  hostBadgeText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#B98213',
  },

  youTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E9E2FF',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 10,
  },

  youTagText: {
    color: UI.primary,
    fontSize: 11,
    fontWeight: '900',
  },

  joinedTag: {
    width: 28,
    height: 28,
    borderRadius: 10,
    backgroundColor: '#E7F9EF',
    alignItems: 'center',
    justifyContent: 'center',
  },

  startButton: {
    flexDirection: 'row',
    gap: 9,
    backgroundColor: UI.coral,
    paddingVertical: 16,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
    shadowColor: UI.coral,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
  },

  disabled: {
    opacity: 0.65,
  },

  startButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
  },

  waitingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: UI.card,
    paddingVertical: 14,
    paddingHorizontal: 15,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: UI.line,
  },

  waitingIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#E9E2FF',
    alignItems: 'center',
    justifyContent: 'center',
  },

  waitingTitle: {
    color: UI.ink,
    fontSize: 13,
    fontWeight: '900',
  },

  waitingText: {
    color: UI.muted,
    fontSize: 12,
    marginTop: 2,
  },

  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 10,
    paddingBottom: 5,
  },

  footerText: {
    color: UI.muted,
    fontSize: 11,
    fontWeight: '600',
  },
});
