import React, { useEffect, useRef, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ActivityIndicator,
  TextInput,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Modal,
  Image,
  Animated,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import useAuth from '../hooks/useAuth';
import {
  registerWithUsername,
  loginWithUsername,
  signOutUser,
  updateUsername,
} from '../services/authService';

const mickey = require('../assets/mickey_mouse.png');
const gameLogo = require('../assets/gtd_logo.png');
const authLogo = require('../assets/gtd_1.png');

/* ============ ERROR HANDLING ============ */

function getFriendlyError(error, action = 'general') {
  const code = error?.code?.toLowerCase() || '';
  const originalMessage = error?.message?.toLowerCase() || '';

  // Network errors
  if (
    code.includes('network-request-failed') ||
    originalMessage.includes('network request failed') ||
    originalMessage.includes('network error')
  ) {
    return 'Unable to connect. Please check your internet connection and try again.';
  }

  // Authentication errors
  if (
    code.includes('invalid-credential') ||
    code.includes('wrong-password') ||
    code.includes('user-not-found') ||
    code.includes('invalid-login-credentials')
  ) {
    return 'Incorrect username or password. Please check your details and try again.';
  }

  if (code.includes('email-already-in-use')) {
    return 'This username is already registered. Please choose another username.';
  }

  if (
    code.includes('username-already-exists') ||
    code.includes('username-exists') ||
    originalMessage.includes('username already exists')
  ) {
    return 'This username is already taken. Please choose another one.';
  }

  if (code.includes('weak-password')) {
    return 'Your password is too weak. Please use at least 6 characters.';
  }

  if (
    code.includes('invalid-email') ||
    code.includes('invalid-username')
  ) {
    return 'Please enter a valid username.';
  }

  if (code.includes('too-many-requests')) {
    return 'Too many attempts. Please wait a while before trying again.';
  }

  if (code.includes('user-disabled')) {
    return 'This account has been disabled. Please contact support.';
  }

  if (code.includes('operation-not-allowed')) {
    return 'This sign-in method is currently unavailable. Please contact support.';
  }

  // Profile errors
  if (
    action === 'profile' &&
    (code.includes('permission-denied') ||
      originalMessage.includes('permission denied'))
  ) {
    return 'You do not have permission to update your profile. Please try again.';
  }

  if (
    action === 'profile' &&
    (code.includes('unavailable') ||
      code.includes('deadline-exceeded'))
  ) {
    return 'The server is temporarily unavailable. Please try again.';
  }

  // Sign-out errors
  if (action === 'signout') {
    return 'Unable to sign out right now. Please check your connection and try again.';
  }

  // Avoid exposing raw technical Firebase messages
  if (action === 'register') {
    return 'Unable to create your account right now. Please try again.';
  }

  if (action === 'login') {
    return 'Unable to log in right now. Please check your details and try again.';
  }

  if (action === 'profile') {
    return 'Unable to save your display name. Please try again.';
  }

  return 'Something went wrong. Please try again.';
}

/* ============ THEME ============ */

const UI = {
  bg: '#F4F0FF',
  bgBlue: '#EAF5FF',
  white: '#FFFFFF',
  ink: '#252044',
  inkSoft: '#5E587B',
  muted: '#8D88A8',
  purple: '#7057E8',
  purpleDark: '#5940CB',
  purpleSoft: '#EAE4FF',
  blue: '#42A5F5',
  blueSoft: '#DDF1FF',
  yellow: '#FFD84D',
  yellowDark: '#8A6400',
  yellowSoft: '#FFF5C7',
  coral: '#FF786E',
  coralSoft: '#FFE3DF',
  green: '#37BE89',
  greenSoft: '#DDF8EC',
  line: '#E9E4F4',
  danger: '#E05252',
  dangerSoft: '#FFE8E8',
};

/* ============ BUTTON ANIMATION ============ */

function PressButton({ children, style, onPress, disabled }) {
  const scale = useRef(new Animated.Value(1)).current;

  const animate = (value) => {
    Animated.spring(scale, {
      toValue: value,
      useNativeDriver: true,
      speed: 35,
      bounciness: 5,
    }).start();
  };

  return (
    <Animated.View style={[{ transform: [{ scale }] }, style]}>
      <TouchableOpacity
        onPress={onPress}
        disabled={disabled}
        onPressIn={() => animate(0.96)}
        onPressOut={() => animate(1)}
        activeOpacity={0.95}
      >
        {children}
      </TouchableOpacity>
    </Animated.View>
  );
}

/* ============ DECORATIVE DOODLES ============ */

function Doodle({ emoji, style }) {
  return (
    <View style={[styles.doodle, style]}>
      <Text style={styles.doodleText}>{emoji}</Text>
    </View>
  );
}

/* ============ RULE ITEM ============ */

function Rule({ emoji, title, text }) {
  return (
    <View style={styles.ruleRow}>
      <View style={styles.ruleEmoji}>
        <Text style={{ fontSize: 20 }}>{emoji}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.ruleTitle}>{title}</Text>
        <Text style={styles.ruleBody}>{text}</Text>
      </View>
    </View>
  );
}

/* ============ LOADING SCREEN ============ */

function LoadingScreen({ subtitle }) {
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1.08,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
        }),
      ])
    );

    animation.start();

    return () => animation.stop();
  }, [pulse]);

  return (
    <SafeAreaView style={styles.loadingScreen}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor={UI.bg}
        translucent={false}
      />

      <View style={styles.loadingContent}>
        <Animated.View
          style={[
            styles.loadingLogoContainer,
            { transform: [{ scale: pulse }] },
          ]}
        >
          <Image
            source={gameLogo}
            style={styles.loadingLogo}
            resizeMode="contain"
          />
        </Animated.View>

        <Text style={styles.loadingTitle}>GuessTheDrawing</Text>

        <Text style={styles.loadingSubtitle}>{subtitle}</Text>

        <ActivityIndicator
          size="large"
          color={UI.purple}
          style={{ marginTop: 26 }}
        />

        <Text style={styles.loadingFooter}>
          DRAW • GUESS • HAVE FUN
        </Text>
      </View>
    </SafeAreaView>
  );
}

/* ============ MAIN SCREEN ============ */

export default function HomeScreen() {
  const { user, profile, loading } = useAuth();
  const router = useRouter();

  const [authMode, setAuthMode] = useState('login');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [inputName, setInputName] = useState('');
  const [nameError, setNameError] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [rulesVisible, setRulesVisible] = useState(false);

  // Prevent multiple submissions before React updates the state
  const authLock = useRef(false);
  const nameLock = useRef(false);
  const signOutLock = useRef(false);

  const entrance = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    entrance.setValue(0);

    Animated.timing(entrance, {
      toValue: 1,
      duration: 500,
      useNativeDriver: true,
    }).start();
  }, [entrance, user, profile]);

  const fadeUp = {
    opacity: entrance,
    transform: [
      {
        translateY: entrance.interpolate({
          inputRange: [0, 1],
          outputRange: [22, 0],
        }),
      },
    ],
  };

  /* ============ VALIDATION ============ */

  const validateAuth = () => {
    const cleanUser = username.trim().toLowerCase();

    if (authMode === 'register' && name.trim().length < 2) {
      return 'Please enter a display name (at least 2 characters).';
    }

    if (!/^[a-z0-9_]{3,20}$/.test(cleanUser)) {
      return 'Username must be 3–20 characters (letters, numbers, or _).';
    }

    if (password.length < 6) {
      return 'Password must be at least 6 characters.';
    }

    return '';
  };

  /* ============ AUTH SUBMIT ============ */

  const handleAuthSubmit = async () => {
    if (authLock.current) return;

    setFormError('');

    const validationError = validateAuth();

    if (validationError) {
      setFormError(validationError);
      return;
    }

    authLock.current = true;
    setSubmitting(true);

    try {
      const cleanUsername = username.trim().toLowerCase();

      if (authMode === 'register') {
        await registerWithUsername({
          name: name.trim(),
          username: cleanUsername,
          password,
        });
      } else {
        await loginWithUsername({
          username: cleanUsername,
          password,
        });
      }

      setPassword('');
      setFormError('');
    } catch (error) {
      console.error('Authentication error:', error);

      const friendlyMessage = getFriendlyError(
        error,
        authMode === 'register' ? 'register' : 'login'
      );

      setFormError(friendlyMessage);
    } finally {
      authLock.current = false;
      setSubmitting(false);
    }
  };

  /* ============ AUTH MODE SWITCH ============ */

  const toggleMode = () => {
    if (submitting) return;

    setAuthMode((previous) =>
      previous === 'login' ? 'register' : 'login'
    );

    setPassword('');
    setShowPassword(false);
    setFormError('');
  };

  /* ============ LOADING ============ */

  if (loading) {
    return <LoadingScreen subtitle="Getting your game ready..." />;
  }

  /* ============ AUTH SCREEN ============ */

  if (!user) {
    return (
      <SafeAreaView style={styles.authScreen}>
        <StatusBar barStyle="dark-content" backgroundColor={UI.bg} />

        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.authScroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Animated.View style={[styles.authContent, fadeUp]}>
              <Doodle emoji="✦" style={styles.authDoodle1} />
              <Doodle emoji="🎨" style={styles.authDoodle2} />
              <Doodle emoji="✏️" style={styles.authDoodle3} />

              <View style={styles.authBrand}>
                <View style={styles.logoContainer}>
                  <Image
                    source={authLogo}
                    style={styles.brandLogo}
                    resizeMode="contain"
                  />
                </View>

                <Text style={styles.brandTitle}>
                  Guess<Text style={{ color: UI.coral }}>The</Text>Drawing
                </Text>
              </View>

              <View style={styles.authWelcome}>
                <Text style={styles.authHeading}>
                  {authMode === 'register'
                    ? 'Let’s get started!'
                    : 'Ready to doodle?'}
                </Text>

                <Text style={styles.authSub}>
                  {authMode === 'register'
                    ? 'Create your player account and join the fun!'
                    : 'Draw something silly. Guess something clever!'}
                </Text>
              </View>

              <View style={styles.formCard}>
                {authMode === 'register' && (
                  <View style={styles.inputWrap}>
                    <Ionicons
                      name="person-outline"
                      size={20}
                      color={UI.purple}
                      style={styles.inputIcon}
                    />

                    <TextInput
                      style={styles.fieldInput}
                      placeholder="Display name"
                      placeholderTextColor={UI.muted}
                      value={name}
                      onChangeText={(value) => {
                        setName(value);
                        if (formError) setFormError('');
                      }}
                      maxLength={30}
                      autoCapitalize="words"
                      editable={!submitting}
                    />
                  </View>
                )}

                <View style={styles.inputWrap}>
                  <Ionicons
                    name="at-outline"
                    size={20}
                    color={UI.purple}
                    style={styles.inputIcon}
                  />

                  <TextInput
                    style={styles.fieldInput}
                    placeholder="Username"
                    placeholderTextColor={UI.muted}
                    value={username}
                    onChangeText={(value) => {
                      setUsername(value.toLowerCase());
                      if (formError) setFormError('');
                    }}
                    maxLength={20}
                    autoCapitalize="none"
                    autoCorrect={false}
                    editable={!submitting}
                  />
                </View>

                <View style={styles.inputWrap}>
                  <Ionicons
                    name="lock-closed-outline"
                    size={20}
                    color={UI.purple}
                    style={styles.inputIcon}
                  />

                  <TextInput
                    style={styles.fieldInput}
                    placeholder="Password"
                    placeholderTextColor={UI.muted}
                    value={password}
                    onChangeText={(value) => {
                      setPassword(value);
                      if (formError) setFormError('');
                    }}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    editable={!submitting}
                    onSubmitEditing={handleAuthSubmit}
                    returnKeyType="go"
                  />

                  <TouchableOpacity
                    style={styles.eyeBtn}
                    onPress={() => setShowPassword((previous) => !previous)}
                    disabled={submitting}
                  >
                    <Ionicons
                      name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={20}
                      color={UI.muted}
                    />
                  </TouchableOpacity>
                </View>

                {formError ? (
                  <View style={styles.errorChip}>
                    <Ionicons
                      name="alert-circle"
                      size={16}
                      color={UI.danger}
                    />
                    <Text style={styles.errorText}>{formError}</Text>
                  </View>
                ) : null}

                <PressButton
                  style={[styles.submitBtn, submitting && styles.disabled]}
                  onPress={handleAuthSubmit}
                  disabled={submitting}
                >
                  <View style={styles.submitBtnContent}>
                    {submitting ? (
                      <ActivityIndicator color={UI.white} />
                    ) : (
                      <>
                        <Text style={styles.submitText}>
                          {authMode === 'register'
                            ? 'Create Account'
                            : 'Let’s Play'}
                        </Text>
                        <Ionicons
                          name="arrow-forward"
                          size={20}
                          color={UI.white}
                        />
                      </>
                    )}
                  </View>
                </PressButton>

                <TouchableOpacity
                  style={styles.switchBtn}
                  onPress={toggleMode}
                  disabled={submitting}
                  activeOpacity={0.7}
                >
                  <Text style={styles.switchText}>
                    {authMode === 'register'
                      ? 'Already playing with us? '
                      : 'New to GuessTheDrawing? '}
                    <Text style={styles.switchTextBold}>
                      {authMode === 'register' ? 'Sign in' : 'Join the fun'}
                    </Text>
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.authFooter}>
                <Text style={styles.footerEmoji}>🎮  ✨  🖍️</Text>
                <Text style={styles.legalText}>
                  Draw • Guess • Compete • Win
                </Text>
              </View>
            </Animated.View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  /* ============ PROFILE LOADING ============ */

  if (!profile) {
    return <LoadingScreen subtitle="Preparing your profile..." />;
  }

  /* ============ SET NAME ============ */

  if (!profile.isNameSet) {
    const handleSaveName = async () => {
      if (nameLock.current) return;

      const cleanName = inputName.trim();

      if (cleanName.length < 3) {
        setNameError('Please enter at least 3 characters.');
        return;
      }

      nameLock.current = true;
      setSavingName(true);
      setNameError('');

      try {
        await updateUsername(user.uid, cleanName);
        setNameError('');
      } catch (error) {
        console.error('Profile name update error:', error);

        setNameError(getFriendlyError(error, 'profile'));
      } finally {
        nameLock.current = false;
        setSavingName(false);
      }
    };

    return (
      <SafeAreaView style={styles.authScreen}>
        <StatusBar barStyle="dark-content" backgroundColor={UI.bg} />

        <Animated.View style={[styles.nameSetupContent, fadeUp]}>
          <Doodle emoji="🎉" style={styles.nameDoodle} />

          <View style={styles.logoContainer}>
            <Image
              source={authLogo}
              style={styles.brandLogo}
              resizeMode="contain"
            />
          </View>

          <Text style={styles.authHeading}>Welcome aboard!</Text>
          <Text style={styles.authSub}>
            What should your friends call you?
          </Text>

          <View style={styles.formCard}>
            <View style={styles.inputWrap}>
              <Ionicons
                name="happy-outline"
                size={20}
                color={UI.purple}
                style={styles.inputIcon}
              />

              <TextInput
                style={styles.fieldInput}
                placeholder="Enter your display name"
                placeholderTextColor={UI.muted}
                value={inputName}
                onChangeText={(value) => {
                  setInputName(value);
                  if (nameError) setNameError('');
                }}
                maxLength={15}
                autoCapitalize="words"
                editable={!savingName}
              />
            </View>

            {nameError ? (
              <View style={styles.errorChip}>
                <Ionicons
                  name="alert-circle"
                  size={16}
                  color={UI.danger}
                />
                <Text style={styles.errorText}>{nameError}</Text>
              </View>
            ) : null}

            <PressButton
              style={[styles.submitBtn, savingName && styles.disabled]}
              onPress={handleSaveName}
              disabled={savingName}
            >
              <View style={styles.submitBtnContent}>
                {savingName ? (
                  <ActivityIndicator color={UI.white} />
                ) : (
                  <>
                    <Text style={styles.submitText}>Save & Play</Text>
                    <Ionicons
                      name="arrow-forward"
                      size={20}
                      color={UI.white}
                    />
                  </>
                )}
              </View>
            </PressButton>
          </View>
        </Animated.View>
      </SafeAreaView>
    );
  }

  /* ============ SIGN OUT ============ */

  const handleSignOut = async () => {
    if (signOutLock.current) return;

    signOutLock.current = true;
    setSigningOut(true);

    try {
      await signOutUser();
    } catch (error) {
      console.error('Sign out error:', error);

      Alert.alert(
        'Sign Out Failed',
        getFriendlyError(error, 'signout'),
        [{ text: 'OK' }]
      );
    } finally {
      signOutLock.current = false;
      setSigningOut(false);
    }
  };

  /* ============ HOME ============ */

  return (
    <SafeAreaView style={styles.homeScreen}>
      <StatusBar barStyle="dark-content" backgroundColor={UI.bg} />

      <ScrollView
        contentContainerStyle={styles.homeScroll}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View style={[styles.homeContent, fadeUp]}>
          {/* Header */}

          <View style={styles.topBar}>
            <View style={styles.profileArea}>
              <View style={styles.avatarBadge}>
                <Text style={styles.avatarEmoji}>🎨</Text>
              </View>

              <View style={{ flex: 1 }}>
                <Text style={styles.hello}>HEY THERE!</Text>
                <Text style={styles.name} numberOfLines={1}>
                  {profile.name} 👋
                </Text>
              </View>
            </View>

            <View style={styles.topBarRight}>
              <View style={styles.coinPill}>
                <Text style={{ fontSize: 17 }}>🪙</Text>
                <Text style={styles.coinText}>
                  {profile.coins ?? 0}
                </Text>
              </View>

              <TouchableOpacity
                style={[styles.iconBtn, signingOut && styles.disabled]}
                onPress={handleSignOut}
                disabled={signingOut}
                activeOpacity={0.7}
              >
                {signingOut ? (
                  <ActivityIndicator size="small" color={UI.purple} />
                ) : (
                  <Ionicons
                    name="log-out-outline"
                    size={20}
                    color={UI.ink}
                  />
                )}
              </TouchableOpacity>
            </View>
          </View>

          {/* Main Hero */}

          <View style={styles.hero}>
            <View style={styles.heroDecorCircle} />

            <Doodle emoji="✦" style={styles.heroSparkle1} />
            <Doodle emoji="✧" style={styles.heroSparkle2} />
            <Doodle emoji="🖍️" style={styles.heroPencil} />

            <View style={styles.heroTop}>
              <View style={styles.heroBadge}>
                <Text style={styles.heroBadgeText}>🎮 PARTY TIME</Text>
              </View>

              <Image
                source={mickey}
                style={styles.heroLogo}
                resizeMode="contain"
              />
            </View>

            <Text style={styles.heroTitle}>
              Guess The{'\n'}
              <Text style={styles.heroTitleAccent}>Drawing!</Text>
            </Text>

            <Text style={styles.heroSub}>
              Draw it, guess it, laugh{'\n'}
              with your friends!
            </Text>

            <View style={styles.heroBottom}>
              <View style={styles.heroStatChip}>
                <Ionicons name="people" size={15} color={UI.white} />
                <Text style={styles.heroStatText}>2–8 Players</Text>
              </View>

              <View style={styles.heroStatChip}>
                <Ionicons name="time" size={15} color={UI.white} />
                <Text style={styles.heroStatText}>60 Sec</Text>
              </View>
            </View>
          </View>

          {/* Quick intro */}

          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>Let’s Play! 🚀</Text>
            <Text style={styles.sectionSubtitle}>
              Pick how you want to play
            </Text>
          </View>

          {/* Create Room */}

          <PressButton
            style={styles.createCard}
            onPress={() => router.push('/create-room')}
          >
            <View style={styles.createCardContent}>
              <View style={styles.createIconBox}>
                <Ionicons
                  name="add-circle"
                  size={36}
                  color={UI.white}
                />
              </View>

              <View style={{ flex: 1 }}>
                <Text style={styles.createTitle}>Create a Room</Text>
                <Text style={styles.createSub}>
                  Be the host & invite your buddies
                </Text>
              </View>

              <View style={styles.actionArrow}>
                <Ionicons
                  name="arrow-forward"
                  size={20}
                  color={UI.purpleDark}
                />
              </View>
            </View>
          </PressButton>

          {/* Join Room */}

          <PressButton
            style={styles.joinCard}
            onPress={() => router.push('/join-room')}
          >
            <View style={styles.joinCardContent}>
              <View style={styles.joinIconBox}>
                <Ionicons
                  name="enter-outline"
                  size={30}
                  color={UI.purple}
                />
              </View>

              <View style={{ flex: 1 }}>
                <Text style={styles.joinTitle}>Join a Room</Text>
                <Text style={styles.joinSub}>
                  Got a code? Jump right in!
                </Text>
              </View>

              <Ionicons
                name="chevron-forward"
                size={22}
                color={UI.muted}
              />
            </View>
          </PressButton>

          {/* Game rules */}

          <TouchableOpacity
            style={styles.rulesCard}
            activeOpacity={0.8}
            onPress={() => setRulesVisible(true)}
          >
            <View style={styles.rulesIconBox}>
              <Ionicons
                name="book-outline"
                size={21}
                color={UI.yellowDark}
              />
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.rulesText}>How to Play</Text>
              <Text style={styles.rulesSub}>
                Learn the rules in 30 seconds
              </Text>
            </View>

            <Ionicons
              name="chevron-forward"
              size={20}
              color={UI.muted}
            />
          </TouchableOpacity>

          {/* Profile footer */}

          <View style={styles.homeFooter}>
            <View style={styles.footerDot} />
            <Text style={styles.footerHandle}>
              Playing as @{profile.username || profile.name}
            </Text>
          </View>
        </Animated.View>
      </ScrollView>

      {/* RULES MODAL */}

      <Modal
        visible={rulesVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setRulesVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <Animated.View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalEyebrow}>QUICK GUIDE</Text>
                <Text style={styles.modalTitle}>How to Play 🎨</Text>
              </View>

              <TouchableOpacity
                style={styles.modalClose}
                onPress={() => setRulesVisible(false)}
              >
                <Ionicons name="close" size={21} color={UI.ink} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              style={{ marginBottom: 12 }}
            >
              <Rule
                emoji="👥"
                title="Players (2 to 8)"
                text="From 2 up to 8 players can play together in one room."
              />

              <Rule
                emoji="✏️"
                title="Drawing & Guessing"
                text="Each player draws the secret word in 60 seconds while others type guesses."
              />

              <Rule
                emoji="⭐"
                title="Points"
                text="+100 for a correct guess. The drawer gets +50 when someone guesses right."
              />

              <Rule
                emoji="🔄"
                title="Rounds"
                text="Everyone takes turns across the selected number of rounds."
              />

              <Rule
                emoji="🪙"
                title="Coins (Coin Mode)"
                text="Players who don't finish 1st lose their entry coin. Winners share losing coins according to game rules. Full draws do not transfer coins."
              />
            </ScrollView>

            <PressButton
              style={styles.modalButton}
              onPress={() => setRulesVisible(false)}
            >
              <Text style={styles.modalButtonText}>
                Got It! Let’s Play
              </Text>
            </PressButton>
          </Animated.View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

/* ============ STYLES ============ */

/* Keep your existing StyleSheet.create({...}) block below this line.
   No style changes are required for the error-handling updates. */
/* ============ STYLES ============ */

const styles = StyleSheet.create({
  /* Base */

  authScreen: {
    flex: 1,
    backgroundColor: UI.bg,
  },

  homeScreen: {
    flex: 1,
    backgroundColor: UI.bg,
  },

  /* Loading */

  loadingScreen: {
    flex: 1,
    backgroundColor: UI.bg,
    justifyContent: 'center',
    alignItems: 'center',
  },

  loadingContent: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 25,
  },

  loadingLogoContainer: {
    width: 145,
    height: 145,
    borderRadius: 38,
    backgroundColor: UI.white,
    borderWidth: 3,
    borderColor: UI.white,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: UI.purple,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 18,
    elevation: 7,
  },

  loadingLogo: {
    width: 118,
    height: 118,
  },

  loadingTitle: {
    fontSize: 25,
    fontWeight: '900',
    color: UI.ink,
    letterSpacing: -0.6,
    marginTop: 25,
  },

  loadingSubtitle: {
    fontSize: 14,
    color: UI.inkSoft,
    marginTop: 8,
    fontWeight: '600',
  },

  loadingFooter: {
    color: UI.muted,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 2,
    marginTop: 28,
  },

  /* Doodles */

  doodle: {
    position: 'absolute',
    zIndex: 2,
  },

  doodleText: {
    fontSize: 24,
  },

  /* Auth */

  authScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: 30,
  },

  authContent: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    paddingHorizontal: 24,
    alignItems: 'center',
    position: 'relative',
  },

  authDoodle1: {
    top: 12,
    right: 34,
    transform: [{ rotate: '20deg' }],
  },

  authDoodle2: {
    left: 12,
    top: 155,
    transform: [{ rotate: '-15deg' }],
  },

  authDoodle3: {
    right: 15,
    bottom: 115,
    transform: [{ rotate: '15deg' }],
  },

  authBrand: {
    alignItems: 'center',
    marginBottom: 24,
  },

  logoContainer: {
    width: 100,
    height: 100,
    borderRadius: 30,
    backgroundColor: UI.yellowSoft,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: UI.white,
    shadowColor: UI.purple,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },

  brandLogo: {
    width: 82,
    height: 82,
  },

  brandTitle: {
    color: UI.ink,
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.4,
    marginTop: 12,
  },

  authWelcome: {
    alignItems: 'center',
    marginBottom: 22,
  },

  authHeading: {
    color: UI.ink,
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: -0.8,
    textAlign: 'center',
    marginBottom: 7,
  },

  authSub: {
    color: UI.inkSoft,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 21,
    paddingHorizontal: 12,
  },

  /* Form */

  formCard: {
    width: '100%',
    backgroundColor: UI.white,
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: UI.line,
    shadowColor: '#5B47A5',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.07,
    shadowRadius: 18,
    elevation: 4,
  },

  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8F6FC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: UI.line,
    marginBottom: 12,
    paddingHorizontal: 12,
  },

  inputIcon: {
    marginRight: 9,
  },

  fieldInput: {
    flex: 1,
    color: UI.ink,
    paddingVertical: 15,
    fontSize: 15,
    fontWeight: '600',
  },

  eyeBtn: {
    padding: 8,
  },

  errorChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: UI.dangerSoft,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginBottom: 12,
  },

  errorText: {
    color: UI.danger,
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
  },

  submitBtn: {
    width: '100%',
    backgroundColor: UI.purple,
    borderRadius: 16,
    marginTop: 4,
    shadowColor: UI.purple,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.25,
    shadowRadius: 9,
    elevation: 4,
  },

  submitBtnContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingVertical: 16,
  },

  submitText: {
    color: UI.white,
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.2,
  },

  switchBtn: {
    marginTop: 15,
    paddingVertical: 6,
  },

  switchText: {
    color: UI.inkSoft,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },

  switchTextBold: {
    color: UI.purple,
    fontWeight: '900',
  },

  authFooter: {
    alignItems: 'center',
    marginTop: 22,
  },

  footerEmoji: {
    fontSize: 18,
    marginBottom: 7,
  },

  legalText: {
    color: UI.muted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
  },

  /* Name setup */

  nameSetupContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },

  nameDoodle: {
    top: 70,
    right: 48,
  },

  /* Home */

  homeScroll: {
    flexGrow: 1,
    paddingTop: 8,
    paddingBottom: 20,
  },

  homeContent: {
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 28,
  },

  /* Top bar */

  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },

  profileArea: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    flexShrink: 1,
  },

  avatarBadge: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: UI.yellowSoft,
    borderWidth: 2,
    borderColor: UI.white,
    alignItems: 'center',
    justifyContent: 'center',
  },

  avatarEmoji: {
    fontSize: 22,
  },

  hello: {
    fontSize: 10,
    color: UI.muted,
    fontWeight: '900',
    letterSpacing: 1,
  },

  name: {
    fontSize: 19,
    fontWeight: '900',
    color: UI.ink,
    letterSpacing: -0.4,
    marginTop: 2,
  },

  topBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },

  coinPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: UI.yellowSoft,
    borderRadius: 999,
    paddingVertical: 9,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: '#FFE68B',
  },

  coinText: {
    fontSize: 14,
    fontWeight: '900',
    color: UI.yellowDark,
  },

  iconBtn: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: UI.white,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: UI.line,
  },

  /* Hero */

  hero: {
    backgroundColor: UI.purple,
    borderRadius: 28,
    padding: 22,
    paddingBottom: 18,
    marginBottom: 24,
    overflow: 'hidden',
    position: 'relative',
    minHeight: 260,
  },

  heroDecorCircle: {
    position: 'absolute',
    width: 210,
    height: 210,
    borderRadius: 105,
    backgroundColor: '#8D79FF',
    right: -80,
    top: 30,
  },

  heroSparkle1: {
    right: 24,
    top: 84,
  },

  heroSparkle2: {
    right: 90,
    top: 18,
  },

  heroPencil: {
    right: 22,
    bottom: 72,
    transform: [{ rotate: '18deg' }],
  },

  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },

  heroBadge: {
    backgroundColor: UI.yellow,
    borderRadius: 9,
    paddingVertical: 7,
    paddingHorizontal: 10,
    transform: [{ rotate: '-2deg' }],
  },

  heroBadgeText: {
    color: UI.ink,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
  },

  heroLogo: {
    width: 58,
    height: 58,
    borderRadius: 17,
  },

  heroTitle: {
    color: UI.white,
    fontSize: 33,
    fontWeight: '900',
    letterSpacing: -1.1,
    lineHeight: 36,
    marginBottom: 8,
  },

  heroTitleAccent: {
    color: UI.yellow,
  },

  heroSub: {
    color: '#E7E2FF',
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 20,
    marginBottom: 18,
  },

  heroBottom: {
    flexDirection: 'row',
    gap: 8,
  },

  heroStatChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 11,
  },

  heroStatText: {
    color: UI.white,
    fontSize: 11,
    fontWeight: '800',
  },

  /* Section */

  sectionHeading: {
    marginBottom: 14,
  },

  sectionTitle: {
    fontSize: 21,
    fontWeight: '900',
    color: UI.ink,
    letterSpacing: -0.5,
  },

  sectionSubtitle: {
    color: UI.inkSoft,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
  },

  /* Create */

  createCard: {
    backgroundColor: UI.coral,
    borderRadius: 20,
    marginBottom: 12,
    shadowColor: UI.coral,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 4,
  },

  createCardContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
  },

  createIconBox: {
    width: 52,
    height: 52,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  createTitle: {
    color: UI.white,
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: -0.2,
  },

  createSub: {
    color: '#FFF2F0',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 4,
  },

  actionArrow: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: UI.yellow,
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Join */

  joinCard: {
    backgroundColor: UI.white,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: UI.line,
    marginBottom: 12,
  },

  joinCardContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
  },

  joinIconBox: {
    width: 52,
    height: 52,
    borderRadius: 17,
    backgroundColor: UI.blueSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },

  joinTitle: {
    color: UI.ink,
    fontSize: 16,
    fontWeight: '900',
  },

  joinSub: {
    color: UI.muted,
    fontSize: 11,
    fontWeight: '600',
    marginTop: 4,
  },

  /* Rules */

  rulesCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: UI.yellowSoft,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#FFE99A',
    marginTop: 2,
  },

  rulesIconBox: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#FFE99A',
    alignItems: 'center',
    justifyContent: 'center',
  },

  rulesText: {
    color: UI.ink,
    fontSize: 14,
    fontWeight: '900',
  },

  rulesSub: {
    color: UI.inkSoft,
    fontSize: 11,
    fontWeight: '600',
    marginTop: 3,
  },

  homeFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    marginTop: 18,
  },

  footerDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: UI.green,
  },

  footerHandle: {
    color: UI.muted,
    fontSize: 11,
    fontWeight: '700',
  },

  /* Modal */

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(28,20,55,0.48)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },

  modalCard: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '85%',
    backgroundColor: UI.white,
    borderRadius: 26,
    padding: 22,
    shadowColor: '#1D1644',
    shadowOffset: { width: 0, height: 15 },
    shadowOpacity: 0.2,
    shadowRadius: 25,
    elevation: 12,
  },

  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },

  modalEyebrow: {
    color: UI.purple,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.2,
    marginBottom: 5,
  },

  modalTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: UI.ink,
    letterSpacing: -0.6,
  },

  modalClose: {
    width: 38,
    height: 38,
    borderRadius: 13,
    backgroundColor: UI.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },

  ruleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 18,
  },

  ruleEmoji: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: UI.purpleSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },

  ruleTitle: {
    fontSize: 13,
    fontWeight: '900',
    color: UI.ink,
    marginBottom: 4,
  },

  ruleBody: {
    fontSize: 12,
    lineHeight: 18,
    color: UI.inkSoft,
    fontWeight: '500',
  },

  modalButton: {
    backgroundColor: UI.purple,
    borderRadius: 16,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: UI.purple,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 3,
  },

  modalButtonText: {
    color: UI.white,
    fontSize: 15,
    fontWeight: '900',
  },

  disabled: {
    opacity: 0.6,
  },
});
