
import React, { useEffect, useRef, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import useAuth from '../hooks/useAuth';
import { createRoom } from '../services/roomService';
import { GAME_MODES } from '../utils/constants';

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
  danger: '#EF6262',
};

export default function CreateRoomScreen() {
  const router = useRouter();
  const { profile } = useAuth();

  const [maxPlayers, setMaxPlayers] = useState(4);
  const [rounds, setRounds] = useState(3);
  const [mode, setMode] = useState(GAME_MODES.FREE);
  const [creating, setCreating] = useState(false);

  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 350,
      useNativeDriver: true,
    }).start();
  }, [fadeAnim]);

  const handleCreate = async () => {
    if (!profile) {
      Alert.alert('Please Wait', 'Your player profile is still loading...');
      return;
    }

    if (mode === GAME_MODES.COIN && (Number(profile.coins) || 0) < 1) {
      Alert.alert(
        'Not Enough Coins',
        'You need at least 1 coin to host a Coin Mode room. Switch to Free Mode or earn coins first.'
      );
      return;
    }

    try {
      setCreating(true);
      const roomCode = await createRoom(profile, { maxPlayers, rounds, mode });
      router.push(`/waiting-room?code=${roomCode}`);
    } catch (err) {
      Alert.alert('Failed to Create Room', err?.message || 'Could not create room.');
      setCreating(false);
    }
  };

  const totalTurns = maxPlayers * rounds;

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View
          style={{
            opacity: fadeAnim,
            transform: [
              {
                translateY: fadeAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [16, 0],
                }),
              },
            ],
          }}
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerIcon}>
              <Ionicons name="game-controller" size={30} color={UI.primary} />
            </View>
            <View style={styles.headerTag}>
              <View style={styles.tagDot} />
              <Text style={styles.tagText}>LET'S SET IT UP</Text>
            </View>
            <Text style={styles.title}>Create Your Room</Text>
            <Text style={styles.subtitle}>
              Pick your settings and get your friends ready to draw!
            </Text>
          </View>

          {/* Game summary */}
          <View style={styles.summaryBanner}>
            <View style={styles.summaryItem}>
              <View style={[styles.summaryIcon, { backgroundColor: '#E9E2FF' }]}>
                <Ionicons name="people" size={17} color={UI.primary} />
              </View>
              <View>
                <Text style={styles.summaryValue}>{maxPlayers}</Text>
                <Text style={styles.summaryLabel}>Players</Text>
              </View>
            </View>

            <View style={styles.summaryDivider} />

            <View style={styles.summaryItem}>
              <View style={[styles.summaryIcon, { backgroundColor: '#FFF0C2' }]}>
                <Ionicons name="repeat" size={17} color="#B98213" />
              </View>
              <View>
                <Text style={styles.summaryValue}>{rounds}</Text>
                <Text style={styles.summaryLabel}>Rounds</Text>
              </View>
            </View>

            <View style={styles.summaryDivider} />

            <View style={styles.summaryItem}>
              <View style={[styles.summaryIcon, { backgroundColor: '#DDF1FF' }]}>
                <Ionicons name="time" size={17} color={UI.blue} />
              </View>
              <View>
                <Text style={styles.summaryValue}>{totalTurns}</Text>
                <Text style={styles.summaryLabel}>Total Turns</Text>
              </View>
            </View>
          </View>

          {/* Player selector */}
          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionIconWrap}>
                <Ionicons name="people-outline" size={20} color={UI.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Max Players</Text>
                <Text style={styles.helperText}>How many friends can join?</Text>
              </View>
            </View>

            <View style={styles.selectorRow}>
              {[2, 3, 4, 5, 6, 7, 8].map((num) => {
                const active = maxPlayers === num;

                return (
                  <TouchableOpacity
                    key={num}
                    style={[styles.numBtn, active && styles.numBtnActive]}
                    onPress={() => setMaxPlayers(num)}
                    disabled={creating}
                    activeOpacity={0.8}
                  >
                    <Text style={active ? styles.numTextActive : styles.numText}>
                      {num}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.infoPill}>
              <Ionicons name="information-circle-outline" size={15} color={UI.muted} />
              <Text style={styles.infoText}>Choose between 2 and 8 players</Text>
            </View>
          </View>

          {/* Round selector */}
          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <View style={[styles.sectionIconWrap, { backgroundColor: '#FFF0C2' }]}>
                <Ionicons name="repeat-outline" size={20} color="#B98213" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Number of Rounds</Text>
                <Text style={styles.helperText}>Every player draws once per round</Text>
              </View>
            </View>

            <View style={styles.selectorRow}>
              {[1, 2, 3, 4, 5].map((num) => {
                const active = rounds === num;

                return (
                  <TouchableOpacity
                    key={num}
                    style={[styles.roundBtn, active && styles.roundBtnActive]}
                    onPress={() => setRounds(num)}
                    disabled={creating}
                    activeOpacity={0.8}
                  >
                    <Text style={active ? styles.numTextActive : styles.numText}>
                      {num}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.infoPill}>
              <Ionicons name="sparkles-outline" size={15} color={UI.muted} />
              <Text style={styles.infoText}>Maximum 5 rounds</Text>
            </View>
          </View>

          {/* Game mode */}
          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <View style={[styles.sectionIconWrap, { backgroundColor: '#DDF1FF' }]}>
                <Ionicons name="game-controller-outline" size={20} color={UI.blue} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Game Mode</Text>
                <Text style={styles.helperText}>Choose how you want to play</Text>
              </View>
            </View>

            <View style={styles.modeRow}>
              {/* Free Mode */}
              <TouchableOpacity
                style={[
                  styles.modeBtn,
                  mode === GAME_MODES.FREE && styles.freeModeActive,
                ]}
                onPress={() => setMode(GAME_MODES.FREE)}
                disabled={creating}
                activeOpacity={0.85}
              >
                <View
                  style={[
                    styles.modeIcon,
                    mode === GAME_MODES.FREE && styles.modeIconActive,
                  ]}
                >
                  <Ionicons
                    name="happy-outline"
                    size={23}
                    color={mode === GAME_MODES.FREE ? UI.primary : UI.muted}
                  />
                </View>

                <Text
                  style={[
                    styles.modeTitle,
                    mode === GAME_MODES.FREE && styles.modeTitleActive,
                  ]}
                >
                  Free Mode
                </Text>

                <Text
                  style={[
                    styles.modeDescription,
                    mode === GAME_MODES.FREE && styles.modeDescriptionActive,
                  ]}
                >
                  Just play & have fun!
                </Text>

                {mode === GAME_MODES.FREE && (
                  <View style={styles.selectedBadge}>
                    <Ionicons name="checkmark-circle" size={16} color={UI.primary} />
                    <Text style={styles.selectedText}>Selected</Text>
                  </View>
                )}
              </TouchableOpacity>

              {/* Coin Mode */}
              <TouchableOpacity
                style={[
                  styles.modeBtn,
                  mode === GAME_MODES.COIN && styles.coinModeActive,
                ]}
                onPress={() => setMode(GAME_MODES.COIN)}
                disabled={creating}
                activeOpacity={0.85}
              >
                <View
                  style={[
                    styles.modeIcon,
                    mode === GAME_MODES.COIN && styles.coinIconActive,
                  ]}
                >
                  <Ionicons
                    name="sparkles"
                    size={23}
                    color={mode === GAME_MODES.COIN ? '#B98213' : UI.muted}
                  />
                </View>

                <Text
                  style={[
                    styles.modeTitle,
                    mode === GAME_MODES.COIN && styles.coinTitleActive,
                  ]}
                >
                  Coin Mode
                </Text>

                <Text
                  style={[
                    styles.modeDescription,
                    mode === GAME_MODES.COIN && styles.coinDescriptionActive,
                  ]}
                >
                  Winner takes the coins!
                </Text>

                {mode === GAME_MODES.COIN && (
                  <View style={styles.coinSelectedBadge}>
                    <Ionicons name="checkmark-circle" size={16} color="#B98213" />
                    <Text style={styles.coinSelectedText}>Selected</Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>

            {/* Mode explanation */}
            <View
              style={[
                styles.modeNote,
                mode === GAME_MODES.COIN && styles.coinModeNote,
              ]}
            >
              <Ionicons
                name="information-circle"
                size={18}
                color={mode === GAME_MODES.COIN ? '#B98213' : UI.primary}
              />
              <Text style={styles.modeNoteText}>
                {mode === GAME_MODES.COIN
                  ? 'Coin Mode: 1 coin entry; 1st place wins the losers’ coins.'
                  : 'Free Mode: Play casual rounds with no coin wager.'}
              </Text>
            </View>
          </View>

          {/* Create button */}
          <TouchableOpacity
            style={[styles.createButton, creating && styles.disabled]}
            onPress={handleCreate}
            disabled={creating}
            activeOpacity={0.85}
          >
            {creating ? (
              <>
                <ActivityIndicator color="#FFFFFF" />
                <Text style={styles.createButtonText}>Creating your room...</Text>
              </>
            ) : (
              <>
                <Ionicons name="sparkles" size={21} color="#FFFFFF" />
                <Text style={styles.createButtonText}>Create Room</Text>
                <Ionicons name="arrow-forward" size={19} color="#FFFFFF" />
              </>
            )}
          </TouchableOpacity>

          <View style={styles.footer}>
            <Ionicons name="people-circle-outline" size={18} color={UI.muted} />
            <Text style={styles.footerText}>Invite friends and let the fun begin!</Text>
          </View>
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
  scroll: {
    padding: 18,
    paddingBottom: 36,
  },

  // Header
  header: {
    alignItems: 'center',
    marginBottom: 22,
    paddingTop: 8,
  },
  headerIcon: {
    width: 72,
    height: 72,
    borderRadius: 24,
    backgroundColor: '#E9E2FF',
    borderWidth: 1,
    borderColor: '#D8CEFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    transform: [{ rotate: '-5deg' }],
  },
  headerTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#FFF0C2',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    marginBottom: 10,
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
    fontSize: 27,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  subtitle: {
    color: UI.muted,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 19,
    maxWidth: 300,
  },

  // Summary
  summaryBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: UI.card,
    borderRadius: 20,
    paddingVertical: 15,
    paddingHorizontal: 10,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: UI.line,
    elevation: 1,
  },
  summaryItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  summaryIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryValue: {
    fontSize: 17,
    fontWeight: '900',
    color: UI.ink,
  },
  summaryLabel: {
    fontSize: 11,
    color: UI.muted,
    fontWeight: '700',
    marginTop: 1,
  },
  summaryDivider: {
    width: 1,
    height: 32,
    backgroundColor: UI.line,
  },

  // Cards
  card: {
    backgroundColor: UI.card,
    borderRadius: 20,
    padding: 16,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: UI.line,
    elevation: 1,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    marginBottom: 15,
  },
  sectionIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: UI.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 17,
    color: UI.ink,
    fontWeight: '900',
  },
  helperText: {
    fontSize: 12,
    color: UI.muted,
    marginTop: 3,
  },

  // Selectors
  selectorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  numBtn: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#F4F1FA',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: UI.line,
  },
  numBtnActive: {
    backgroundColor: UI.primary,
    borderColor: UI.primary,
  },
  roundBtn: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#FFF8E6',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#F1E3B7',
  },
  roundBtnActive: {
    backgroundColor: UI.primary,
    borderColor: UI.primary,
  },
  numText: {
    fontSize: 16,
    fontWeight: '900',
    color: UI.ink,
  },
  numTextActive: {
    fontSize: 16,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  infoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: '#F8F6FC',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginTop: 13,
  },
  infoText: {
    fontSize: 11,
    color: UI.muted,
    fontWeight: '600',
  },

  // Game modes
  modeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  modeBtn: {
    flex: 1,
    borderRadius: 18,
    padding: 13,
    borderWidth: 1.5,
    borderColor: UI.line,
    backgroundColor: '#FAF9FD',
    alignItems: 'center',
    minHeight: 145,
  },
  freeModeActive: {
    borderColor: UI.primary,
    backgroundColor: '#F1EDFF',
  },
  coinModeActive: {
    borderColor: '#F0C44D',
    backgroundColor: '#FFF8E5',
  },
  modeIcon: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: '#F0ECF8',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 9,
  },
  modeIconActive: {
    backgroundColor: '#E3D9FF',
  },
  coinIconActive: {
    backgroundColor: '#FFE9A8',
  },
  modeTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: UI.ink,
  },
  modeTitleActive: {
    color: UI.primary,
  },
  coinTitleActive: {
    color: '#A87512',
  },
  modeDescription: {
    fontSize: 11,
    color: UI.muted,
    textAlign: 'center',
    marginTop: 5,
    lineHeight: 15,
  },
  modeDescriptionActive: {
    color: '#6654A9',
  },
  coinDescriptionActive: {
    color: '#A87512',
  },
  selectedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 9,
    backgroundColor: '#E6DDFF',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  selectedText: {
    fontSize: 10,
    fontWeight: '800',
    color: UI.primary,
  },
  coinSelectedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 9,
    backgroundColor: '#FFEFC4',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  coinSelectedText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#A87512',
  },
  modeNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#F1EDFF',
    borderRadius: 14,
    padding: 12,
    marginTop: 14,
    borderWidth: 1,
    borderColor: '#E4DCFF',
  },
  coinModeNote: {
    backgroundColor: '#FFF8E5',
    borderColor: '#F2E3B8',
  },
  modeNoteText: {
    flex: 1,
    color: UI.ink,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
  },

  // Create button
  createButton: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: UI.coral,
    paddingVertical: 17,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    elevation: 2,
    shadowColor: UI.coral,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
  },
  createButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
  },
  disabled: {
    opacity: 0.65,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    marginTop: 18,
    marginBottom: 5,
  },
  footerText: {
    color: UI.muted,
    fontSize: 12,
    fontWeight: '600',
  },
});
