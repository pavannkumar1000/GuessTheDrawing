// app/_layout.js
import { useEffect, useRef } from 'react';
import * as Linking from 'expo-linking';
import { Stack, useRouter } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { COLORS } from '../utils/constants';

function extractRoomCodeFromUrl(url) {
  if (!url || typeof url !== 'string') return '';
  try {
    const parsed = Linking.parse(url);
    const rawCode = parsed?.queryParams?.code;
    if (!rawCode) return '';
    const cleaned = String(rawCode).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    return cleaned.length === 4 ? cleaned : '';
  } catch (e) {
    return '';
  }
}

export default function RootLayout() {
  const router = useRouter();
  const incomingUrl = Linking.useURL();
  const lastHandledUrlRef = useRef('');

  useEffect(() => {
    if (!incomingUrl || incomingUrl === lastHandledUrlRef.current) return;
    const roomCode = extractRoomCodeFromUrl(incomingUrl);
    if (!roomCode) return;

    lastHandledUrlRef.current = incomingUrl;
    router.push(`/join-room?code=${roomCode}`);
  }, [incomingUrl, router]);

  return (
    <SafeAreaProvider>
      <Stack
        screenOptions={{
          headerStyle: {
            backgroundColor: COLORS.primary,
          },
          headerTintColor: COLORS.white,
          headerTitleStyle: {
            fontWeight: 'bold',
            fontSize: 18,
          },
          headerShadowVisible: false,
          contentStyle: {
            backgroundColor: COLORS.background,
          },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="create-room" options={{ title: 'Create Room' }} />
        <Stack.Screen name="join-room" options={{ title: 'Join Room' }} />
        <Stack.Screen
          name="waiting-room"
          options={{ title: 'Waiting Room', headerBackVisible: false }}
        />
        <Stack.Screen
          name="game"
          options={{ title: 'Playing...', headerBackVisible: false }}
        />
        <Stack.Screen
          name="results"
          options={{ title: 'Match Results', headerBackVisible: false }}
        />
      </Stack>
    </SafeAreaProvider>
  );
}