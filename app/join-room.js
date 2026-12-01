
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Animated,
  Modal,
  BackHandler,
} from 'react-native';

import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import useAuth from '../hooks/useAuth';
import { joinRoom } from '../services/roomService';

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

function sanitizeRoomCode(raw) {
  if (!raw || typeof raw !== 'string') return '';

  return raw
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()
    .slice(0, 4);
}

function getJoinError(error) {
  const code = error?.code || '';
  const message = error?.message?.toLowerCase() || '';

  if (code === 'EMPTY_CODE') {
    return {
      title: 'Missing Room Code',
      message: 'Please enter a room code to continue.',
      icon: 'keypad-outline',
      color: UI.primary,
    };
  }

  if (code === 'ROOM_NOT_FOUND' || message.includes('not found')) {
    return {
      title: 'Room Not Found',
      message: "We couldn't find this room. Please check the code and try again.",
      icon: 'search-outline',
      color: UI.danger,
    };
  }

  if (code === 'ROOM_EXPIRED' || message.includes('expired')) {
    return {
      title: 'Room Expired',
      message: 'This room is no longer available. Ask your friend to create a new room.',
      icon: 'time-outline',
      color: '#E6A23C',
    };
  }

  if (code === 'ROOM_ENDED' || message.includes('ended')) {
    return {
      title: 'Game Ended',
      message: 'This room has already ended. Join a new room to play again.',
      icon: 'flag-outline',
      color: UI.danger,
    };
  }

  if (code === 'GAME_STARTED' || message.includes('started')) {
    return {
      title: 'Game Already Started',
      message: 'This game is already in progress. Ask your friend to invite you to another room.',
      icon: 'game-controller-outline',
      color: UI.primary,
    };
  }

  if (code === 'ROOM_FULL' || message.includes('full')) {
    return {
      title: 'Room Is Full',
      message: 'All player slots are occupied. Try joining another room.',
      icon: 'people-outline',
      color: UI.blue,
    };
  }

  if (code === 'INSUFFICIENT_COINS') {
    return {
      title: 'Not Enough Coins',
      message: error.message || 'You do not have enough coins to join this room.',
      icon: 'wallet-outline',
      color: '#E6A23C',
    };
  }

  if (
    message.includes('network') ||
    message.includes('offline') ||
    message.includes('unavailable')
  ) {
    return {
      title: 'Connection Problem',
      message: 'Please check your internet connection and try again.',
      icon: 'wifi-outline',
      color: UI.danger,
    };
  }

  return {
    title: 'Unable to Join',
    message: 'Something went wrong while joining this room. Please try again.',
    icon: 'alert-circle-outline',
    color: UI.danger,
  };
}

export default function JoinRoomScreen() {
  const params = useLocalSearchParams();
  const paramCode = params.code ?? params.roomCode;

  const router = useRouter();
  const { profile } = useAuth();

  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);

  const [errorModal, setErrorModal] = useState(null);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const popAnim = useRef(new Animated.Value(0.92)).current;

  const modalAnim = useRef(new Animated.Value(0)).current;
  const modalScale = useRef(new Animated.Value(0.85)).current;

  const autoJoinedCodeRef = useRef('');
  const joiningRef = useRef(false);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 350,
        useNativeDriver: true,
      }),
      Animated.spring(popAnim, {
        toValue: 1,
        speed: 14,
        bounciness: 5,
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeAnim, popAnim]);

  const showError = useCallback((error) => {
    const details = getJoinError(error);

    setErrorModal(details);

    modalAnim.setValue(0);
    modalScale.setValue(0.85);

    Animated.parallel([
      Animated.timing(modalAnim, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }),
      Animated.spring(modalScale, {
        toValue: 1,
        speed: 16,
        bounciness: 6,
        useNativeDriver: true,
      }),
    ]).start();
  }, [modalAnim, modalScale]);

  const closeError = useCallback(() => {
    Animated.timing(modalAnim, {
      toValue: 0,
      duration: 160,
      useNativeDriver: true,
    }).start(() => {
      setErrorModal(null);
    });
  }, [modalAnim]);

  useEffect(() => {
    if (!errorModal) return;

    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        closeError();
        return true;
      }
    );

    return () => subscription.remove();
  }, [errorModal, closeError]);

  const handleCodeChange = (text) => {
    const cleaned = sanitizeRoomCode(text);

    setCode(cleaned);

    if (errorModal) {
      setErrorModal(null);
    }

    if (cleaned !== autoJoinedCodeRef.current) {
      autoJoinedCodeRef.current = '';
    }
  };

  const executeJoin = useCallback(
    async (targetCode) => {
      const normalizedCode = sanitizeRoomCode(targetCode);

      if (joiningRef.current) return;

      if (normalizedCode.length !== 4) {
        showError({
          code: 'EMPTY_CODE',
          message: 'Please enter a valid 4-character room code.',
        });
        return;
      }

      if (!profile) {
        showError({
          message: 'Your profile is still loading. Please wait.',
        });
        return;
      }

      try {
        joiningRef.current = true;
        setJoining(true);
        setErrorModal(null);

        const validCode = await joinRoom(normalizedCode, profile);

        if (!validCode) {
          throw new Error('Room not found');
        }

        router.replace({
          pathname: '/waiting-room',
          params: { code: validCode },
        });

      } catch (error) {
        showError(error);

      } finally {
        joiningRef.current = false;
        setJoining(false);
      }
    },
    [profile, router, showError]
  );

  // Automatically join when opened through a room invitation link
  useEffect(() => {
    const incomingCode = Array.isArray(paramCode)
      ? paramCode[0]
      : paramCode;

    const prefilled = sanitizeRoomCode(incomingCode);

    if (!prefilled) return;

    setCode(prefilled);

    if (!profile || joiningRef.current) return;

    if (autoJoinedCodeRef.current === prefilled) return;

    autoJoinedCodeRef.current = prefilled;

    executeJoin(prefilled);
  }, [paramCode, profile, executeJoin]);

  const handleJoin = () => {
    executeJoin(code);
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scrollCenter}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View
            style={[
              styles.content,
              {
                opacity: fadeAnim,
                transform: [
                  {
                    translateY: fadeAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [15, 0],
                    }),
                  },
                  { scale: popAnim },
                ],
              },
            ]}
          >
            <View style={styles.decorTop}>
              <Text style={styles.decorText}>✦</Text>
              <View style={styles.decorCircle} />
            </View>

            <TouchableOpacity
              style={styles.backBtn}
              onPress={() => router.back()}
              activeOpacity={0.75}
            >
              <Ionicons name="arrow-back" size={18} color={UI.ink} />
              <Text style={styles.backText}>Back</Text>
            </TouchableOpacity>

            <View style={styles.card}>
              <View style={styles.iconContainer}>
                <View style={styles.iconBlob}>
                  <Ionicons
                    name="game-controller"
                    size={30}
                    color={UI.primary}
                  />
                </View>

                <View style={styles.iconSparkle}>
                  <Text style={styles.sparkleText}>✦</Text>
                </View>
              </View>

              <View style={styles.topTag}>
                <Text style={styles.topTagText}>
                  LET'S PLAY TOGETHER
                </Text>
              </View>

              <Text style={styles.title}>Join a Room</Text>

              <Text style={styles.subtitle}>
                Grab your friend's code and jump into the fun!
              </Text>

              <View style={styles.inputSection}>
                <Text style={styles.inputLabel}>ROOM CODE</Text>

                <View
                  style={[
                    styles.codeInputContainer,
                    errorModal && styles.codeInputError,
                    code.length === 4 &&
                      !errorModal &&
                      styles.codeInputComplete,
                  ]}
                >
                  <TextInput
                    style={styles.codeInput}
                    value={code}
                    onChangeText={handleCodeChange}
                    maxLength={4}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    placeholder="XXXX"
                    placeholderTextColor="#C7BCE0"
                    onSubmitEditing={handleJoin}
                    returnKeyType="go"
                    editable={!joining}
                  />
                </View>

                <View style={styles.metaRow}>
                  <View style={styles.characterIndicator}>
                    {[0, 1, 2, 3].map((i) => (
                      <View
                        key={i}
                        style={[
                          styles.characterDot,
                          i < code.length && styles.characterDotFilled,
                        ]}
                      />
                    ))}
                  </View>

                  <Text style={styles.metaHint}>
                    {code.length}/4 characters
                  </Text>

                  {code.length > 0 && !joining ? (
                    <TouchableOpacity
                      onPress={() => {
                        setCode('');
                        setErrorModal(null);
                        autoJoinedCodeRef.current = '';
                      }}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.clearLink}>Clear</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>

              <TouchableOpacity
                style={[
                  styles.joinButton,
                  joining && styles.disabled,
                ]}
                onPress={handleJoin}
                disabled={joining}
                activeOpacity={0.85}
              >
                {joining ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <>
                    <Text style={styles.joinButtonText}>
                      Join the Fun
                    </Text>
                    <Ionicons
                      name="arrow-forward-circle"
                      size={22}
                      color="#FFFFFF"
                    />
                  </>
                )}
              </TouchableOpacity>

              <View style={styles.bottomDecoration}>
                <View style={styles.miniStar}>
                  <Text style={styles.miniStarText}>★</Text>
                </View>

                <Text style={styles.bottomHint}>
                  Ready, set, draw! 🎨
                </Text>

                <View style={styles.miniStarBlue}>
                  <Text style={styles.miniStarTextBlue}>✦</Text>
                </View>
              </View>
            </View>

            <View style={styles.footer}>
              <View style={styles.footerDot} />
              <Text style={styles.footerText}>
                GUESS THE DRAWING
              </Text>
              <View style={styles.footerDot} />
            </View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* CUSTOM ERROR MODAL */}
      <Modal
        visible={!!errorModal}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={closeError}
      >
        <View style={styles.modalOverlay}>
          <Animated.View
            style={[
              styles.errorModalCard,
              {
                opacity: modalAnim,
                transform: [{ scale: modalScale }],
              },
            ]}
          >
            <TouchableOpacity
              style={styles.modalClose}
              onPress={closeError}
              activeOpacity={0.7}
            >
              <Ionicons name="close" size={21} color={UI.muted} />
            </TouchableOpacity>

            <View
              style={[
                styles.modalIconContainer,
                { backgroundColor: `${errorModal?.color || UI.danger}18` },
              ]}
            >
              <Ionicons
                name={errorModal?.icon || 'alert-circle-outline'}
                size={37}
                color={errorModal?.color || UI.danger}
              />
            </View>

            <Text style={styles.modalTitle}>
              {errorModal?.title}
            </Text>

            <Text style={styles.modalMessage}>
              {errorModal?.message}
            </Text>

            <TouchableOpacity
              style={styles.modalPrimaryButton}
              onPress={closeError}
              activeOpacity={0.85}
            >
              <Text style={styles.modalPrimaryText}>
                Try Again
              </Text>
              <Ionicons
                name="arrow-forward"
                size={18}
                color="#FFFFFF"
              />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.modalSecondaryButton}
              onPress={closeError}
              activeOpacity={0.75}
            >
              <Text style={styles.modalSecondaryText}>
                Close
              </Text>
            </TouchableOpacity>
          </Animated.View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: UI.bg,
  },
  scrollCenter: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  content: {
    justifyContent: 'center',
    paddingHorizontal: 22,
    paddingVertical: 20,
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
  },
  decorTop: {
    position: 'absolute',
    top: 35,
    right: 30,
    flexDirection: 'row',
    alignItems: 'center',
  },
  decorText: {
    fontSize: 27,
    color: UI.yellow,
    marginRight: 10,
  },
  decorCircle: {
    width: 13,
    height: 13,
    borderRadius: 7,
    backgroundColor: '#B7A2FF',
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: UI.card,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor: UI.line,
    marginBottom: 16,
    shadowColor: '#7864B0',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  backText: {
    color: UI.ink,
    fontWeight: '800',
    fontSize: 13,
  },
  card: {
    backgroundColor: UI.card,
    borderRadius: 26,
    paddingHorizontal: 21,
    paddingTop: 24,
    paddingBottom: 17,
    borderWidth: 1.5,
    borderColor: UI.line,
    shadowColor: '#7864B0',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.07,
    shadowRadius: 13,
    elevation: 3,
  },
  iconContainer: {
    alignSelf: 'center',
    position: 'relative',
    marginBottom: 15,
  },
  iconBlob: {
    width: 76,
    height: 76,
    borderRadius: 25,
    backgroundColor: '#EDE7FF',
    justifyContent: 'center',
    alignItems: 'center',
    transform: [{ rotate: '-5deg' }],
    borderWidth: 1.5,
    borderColor: '#DED4FF',
  },
  iconSparkle: {
    position: 'absolute',
    right: -8,
    top: -7,
    width: 25,
    height: 25,
    borderRadius: 13,
    backgroundColor: UI.yellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sparkleText: {
    color: '#997319',
    fontSize: 14,
    fontWeight: '900',
  },
  topTag: {
    backgroundColor: '#FFF4D0',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
    alignSelf: 'center',
    marginBottom: 10,
  },
  topTagText: {
    color: '#98741B',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  title: {
    fontSize: 28,
    fontWeight: '900',
    color: UI.ink,
    marginBottom: 7,
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 13,
    color: UI.muted,
    marginBottom: 25,
    textAlign: 'center',
    lineHeight: 20,
  },
  inputSection: {
    marginBottom: 12,
  },
  inputLabel: {
    fontSize: 10,
    color: UI.muted,
    fontWeight: '900',
    letterSpacing: 1.3,
    marginBottom: 9,
    marginLeft: 3,
  },
  codeInputContainer: {
    backgroundColor: '#F5F1FF',
    borderRadius: 17,
    borderWidth: 1.5,
    borderColor: '#E4DAFF',
  },
  codeInputError: {
    borderColor: '#F6B7B7',
    backgroundColor: '#FFF4F4',
  },
  codeInputComplete: {
    borderColor: '#9B86F4',
    backgroundColor: '#F0EAFF',
  },
  codeInput: {
    fontSize: 38,
    fontWeight: '900',
    color: UI.primary,
    textAlign: 'center',
    paddingVertical: 14,
    letterSpacing: 12,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingHorizontal: 3,
  },
  characterIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  characterDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#DDD5EF',
  },
  characterDotFilled: {
    backgroundColor: UI.primary,
  },
  metaHint: {
    fontSize: 11,
    color: UI.muted,
    fontWeight: '700',
    flex: 1,
    marginLeft: 8,
  },
  clearLink: {
    fontSize: 12,
    color: UI.primary,
    fontWeight: '900',
    paddingHorizontal: 5,
  },
  joinButton: {
    flexDirection: 'row',
    gap: 9,
    backgroundColor: UI.primary,
    paddingVertical: 16,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 5,
    shadowColor: UI.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 7,
    elevation: 3,
  },
  disabled: {
    opacity: 0.65,
  },
  joinButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
  },
  bottomDecoration: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
    gap: 10,
  },
  miniStar: {
    width: 24,
    height: 24,
    borderRadius: 8,
    backgroundColor: '#FFF4D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniStarText: {
    color: '#D4A328',
    fontSize: 13,
  },
  bottomHint: {
    color: '#A49AB8',
    fontSize: 11,
    fontWeight: '800',
  },
  miniStarBlue: {
    width: 24,
    height: 24,
    borderRadius: 8,
    backgroundColor: '#E1F3FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniStarTextBlue: {
    color: '#52A9F5',
    fontSize: 14,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 18,
  },
  footerDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#C5B8EB',
  },
  footerText: {
    color: '#A59BBF',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 2,
  },

  // CUSTOM ERROR MODAL
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(35, 25, 65, 0.58)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 25,
  },
  errorModalCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#FFFFFF',
    borderRadius: 25,
    paddingHorizontal: 25,
    paddingTop: 32,
    paddingBottom: 22,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#EEE8FA',
    shadowColor: '#21163D',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 12,
  },
  modalClose: {
    position: 'absolute',
    right: 14,
    top: 14,
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: '#F5F2FA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalIconContainer: {
    width: 76,
    height: 76,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 19,
  },
  modalTitle: {
    fontSize: 23,
    fontWeight: '900',
    color: UI.ink,
    textAlign: 'center',
    marginBottom: 10,
  },
  modalMessage: {
    fontSize: 14,
    color: UI.muted,
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: 25,
    paddingHorizontal: 3,
  },
  modalPrimaryButton: {
    width: '100%',
    backgroundColor: UI.primary,
    borderRadius: 14,
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    shadowColor: UI.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 3,
  },
  modalPrimaryText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
  },
  modalSecondaryButton: {
    paddingVertical: 13,
    paddingHorizontal: 20,
    marginTop: 5,
  },
  modalSecondaryText: {
    color: UI.muted,
    fontSize: 13,
    fontWeight: '800',
  },
});
