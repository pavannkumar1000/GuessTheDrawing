
import { ref, set, get, update } from 'firebase/database';
import { db } from './firebase';
import { getRandomWord } from '../utils/words';

// Waiting rooms expire after 10 minutes
const WAITING_ROOM_TTL = 10 * 60 * 1000;

// Generate a random 4-letter room code
const generateRoomCode = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';

  for (let i = 0; i < 4; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }

  return code;
};

// Create a structured error
const createRoomError = (code, message) => {
  const error = new Error(message);
  error.code = code;
  return error;
};

// Check whether a waiting room has expired
const isWaitingRoomExpired = (roomData) => {
  if (roomData?.status !== 'waiting') return false;

  const createdAt = Number(roomData.createdAt) || 0;

  if (!createdAt) return true;

  return Date.now() - createdAt > WAITING_ROOM_TTL;
};

// Generate a unique session ID
const generateSessionId = (hostUid) => {
  return `${Date.now()}_${hostUid}_${Math.random().toString(36).slice(2, 8)}`;
};

// Archive previous room session
const archiveRoomSession = async (roomCode, roomData) => {
  const sessionId =
    roomData.sessionId ||
    `${roomData.createdAt || Date.now()}_${roomData.hostId || 'unknown'}`;

  const roomPlayersRef = ref(db, `roomPlayers/${roomCode}`);
  const playersSnap = await get(roomPlayersRef);
  const playersData = playersSnap.exists() ? playersSnap.val() : null;

  const drawingRef = ref(db, `drawings/${roomCode}`);
  const drawingSnap = await get(drawingRef);
  const drawingData = drawingSnap.exists() ? drawingSnap.val() : null;

  const archiveUpdates = {};

  archiveUpdates[`roomHistory/${roomCode}/${sessionId}/room`] = roomData;
  archiveUpdates[`roomHistory/${roomCode}/${sessionId}/players`] = playersData;
  archiveUpdates[`roomHistory/${roomCode}/${sessionId}/drawing`] = drawingData;
  archiveUpdates[`roomHistory/${roomCode}/${sessionId}/archivedAt`] = Date.now();

  await update(ref(db), archiveUpdates);
};

// CREATE ROOM
export const createRoom = async (hostProfile, settings) => {
  try {
    let roomCode = generateRoomCode();
    let roomAvailable = false;
    let previousRoomData = null;

    // Find an available room code
    while (!roomAvailable) {
      const checkRef = ref(db, `rooms/${roomCode}`);
      const snapshot = await get(checkRef);

      if (!snapshot.exists()) {
        roomAvailable = true;
        previousRoomData = null;
      } else {
        const existingRoom = snapshot.val();

        const canReuse =
          existingRoom.status === 'ended' ||
          isWaitingRoomExpired(existingRoom);

        if (canReuse) {
          roomAvailable = true;
          previousRoomData = existingRoom;
        } else {
          roomCode = generateRoomCode();
        }
      }
    }

    // Archive previous session before reusing the code
    if (previousRoomData) {
      await archiveRoomSession(roomCode, previousRoomData);
    }

    const now = Date.now();
    const sessionId = generateSessionId(hostProfile.uid);

    const roomData = {
      roomCode,
      sessionId,
      hostId: hostProfile.uid,
      status: 'waiting',
      settings: {
        maxPlayers: settings.maxPlayers,
        rounds: settings.rounds,
        mode: settings.mode,
        entryCost: settings.mode === 'coin' ? 1 : 0,
      },
      createdAt: now,
    };

    await set(ref(db, `rooms/${roomCode}`), roomData);

    // Reset previous players and drawing
    await set(ref(db, `roomPlayers/${roomCode}`), null);
    await set(ref(db, `drawings/${roomCode}`), null);

    // Add host
    await set(ref(db, `roomPlayers/${roomCode}/${hostProfile.uid}`), {
      uid: hostProfile.uid,
      name: hostProfile.name,
      coins: hostProfile.coins,
      score: 0,
      isHost: true,
      joinedAt: Date.now(),
    });

    return roomCode;

  } catch (error) {
    console.error('Error creating room:', error);
    throw error;
  }
};

// JOIN ROOM
export const joinRoom = async (roomCode, playerProfile) => {
  try {
    const upperCode = String(roomCode || '').trim().toUpperCase();

    if (!upperCode) {
      throw createRoomError(
        'EMPTY_CODE',
        'Please enter a room code.'
      );
    }

    const roomRef = ref(db, `rooms/${upperCode}`);
    const snapshot = await get(roomRef);

    if (!snapshot.exists()) {
      throw createRoomError(
        'ROOM_NOT_FOUND',
        "We couldn't find this room. Please check the code."
      );
    }

    const roomData = snapshot.val();

    // Reject ended rooms
    if (roomData.status === 'ended') {
      throw createRoomError(
        'ROOM_ENDED',
        'This room is no longer available. The game has ended.'
      );
    }

    // Reject expired waiting rooms
    if (isWaitingRoomExpired(roomData)) {
      throw createRoomError(
        'ROOM_EXPIRED',
        'This room has expired. Please join another room.'
      );
    }

    // Only waiting rooms can be joined
    if (roomData.status !== 'waiting') {
      throw createRoomError(
        'GAME_STARTED',
        'This game has already started. You cannot join now.'
      );
    }

    const playersRef = ref(db, `roomPlayers/${upperCode}`);
    const playersSnap = await get(playersRef);

    const playersMap = playersSnap.exists()
      ? playersSnap.val() || {}
      : {};

    const currentPlayers = Object.keys(playersMap).length;

    if (playersMap[playerProfile.uid]) {
      return upperCode;
    }

    if (currentPlayers >= roomData.settings.maxPlayers) {
      throw createRoomError(
        'ROOM_FULL',
        'This room has reached its maximum player limit.'
      );
    }

    if (roomData.settings.mode === 'coin') {
      if (
        (Number(playerProfile.coins) || 0) <
        roomData.settings.entryCost
      ) {
        throw createRoomError(
          'INSUFFICIENT_COINS',
          `You need ${roomData.settings.entryCost} coin to join this room.`
        );
      }
    }

    await set(
      ref(db, `roomPlayers/${upperCode}/${playerProfile.uid}`),
      {
        uid: playerProfile.uid,
        name: playerProfile.name,
        coins: playerProfile.coins,
        score: 0,
        isHost: false,
        joinedAt: Date.now(),
      }
    );

    return upperCode;

  } catch (error) {
    // Pass errors to the Join Room screen for UI handling
    throw error;
  }
};

// START GAME
export const startGame = async (roomCode, players) => {
  try {
    const upperCode = String(roomCode || '').trim().toUpperCase();

    if (!players || players.length < 2) {
      throw new Error('Need at least 2 players to start.');
    }

    const sortedPlayers = [...players].sort(
      (a, b) => (a.joinedAt || 0) - (b.joinedAt || 0)
    );

    const turnOrder = sortedPlayers.map((p) => p.uid);
    const secretWord = getRandomWord();

    const updates = {};

    updates[`rooms/${upperCode}/status`] = 'playing';
    updates[`rooms/${upperCode}/currentRound`] = 1;
    updates[`rooms/${upperCode}/turnOrder`] = turnOrder;
    updates[`rooms/${upperCode}/currentDrawerId`] = turnOrder[0];
    updates[`rooms/${upperCode}/currentWord`] = secretWord;
    updates[`rooms/${upperCode}/roundStartedAt`] = Date.now();
    updates[`rooms/${upperCode}/timeLimit`] = 60;
    updates[`drawings/${upperCode}`] = null;

    players.forEach((p) => {
      updates[`roomPlayers/${upperCode}/${p.uid}/score`] = 0;
      updates[`roomPlayers/${upperCode}/${p.uid}/hasGuessedCorrectly`] = false;
    });

    await update(ref(db), updates);

    return true;

  } catch (error) {
    console.error('Start game error:', error);
    throw error;
  }
};

// SUBMIT GUESS
export const submitGuess = async (
  roomCode,
  playerUid,
  drawerUid,
  guessText,
  secretWord,
  alreadyGuessed
) => {
  try {
    const upperCode = String(roomCode || '').trim().toUpperCase();
    const cleanGuess = String(guessText || '').trim().toLowerCase();
    const cleanSecret = String(secretWord || '').trim().toLowerCase();

    if (alreadyGuessed) {
      return { success: false, message: 'Already guessed!' };
    }

    if (!cleanGuess || !cleanSecret) {
      return { success: false, message: 'Wrong guess, try again!' };
    }

    if (cleanGuess === cleanSecret) {
      const playersRef = ref(db, `roomPlayers/${upperCode}`);
      const snapshot = await get(playersRef);

      if (snapshot.exists()) {
        const players = snapshot.val() || {};

        const currentGuesserScore =
          Number(players[playerUid]?.score) || 0;

        const currentDrawerScore =
          Number(players[drawerUid]?.score) || 0;

        const updates = {};

        updates[`roomPlayers/${upperCode}/${playerUid}/score`] =
          currentGuesserScore + 100;

        updates[`roomPlayers/${upperCode}/${playerUid}/hasGuessedCorrectly`] = true;

        if (drawerUid && players[drawerUid]) {
          updates[`roomPlayers/${upperCode}/${drawerUid}/score`] =
            currentDrawerScore + 50;
        }

        await update(ref(db), updates);

        return { success: true, message: 'Correct!' };
      }
    }

    return { success: false, message: 'Wrong guess, try again!' };

  } catch (error) {
    console.error('Guess error:', error);
    return { success: false, message: 'Error submitting guess.' };
  }
};

// NEXT TURN
export const nextTurn = async (roomCode) => {
  const upperCode = String(roomCode || '').trim().toUpperCase();
  const roomRef = ref(db, `rooms/${upperCode}`);
  const snap = await get(roomRef);

  if (!snap.exists()) return;

  const room = snap.val();

  const turnOrder = Array.isArray(room.turnOrder)
    ? room.turnOrder
    : [];

  if (turnOrder.length === 0) return;

  const currentIndex = turnOrder.indexOf(room.currentDrawerId);
  const safeIndex = currentIndex >= 0 ? currentIndex : 0;

  if (safeIndex === turnOrder.length - 1) {
    const totalRounds = Number(room.settings?.rounds) || 1;
    const currentRound = Number(room.currentRound) || 1;

    if (currentRound >= totalRounds) {
      await update(ref(db, `rooms/${upperCode}`), {
        status: 'ended',
      });
      return;
    }

    const newWord = getRandomWord();

    const updates = {};

    updates[`rooms/${upperCode}/currentRound`] = currentRound + 1;
    updates[`rooms/${upperCode}/currentDrawerId`] = turnOrder[0];
    updates[`rooms/${upperCode}/currentWord`] = newWord;
    updates[`rooms/${upperCode}/roundStartedAt`] = Date.now();
    updates[`drawings/${upperCode}`] = null;

    const playersRef = ref(db, `roomPlayers/${upperCode}`);
    const playersSnap = await get(playersRef);

    if (playersSnap.exists()) {
      Object.keys(playersSnap.val() || {}).forEach((uid) => {
        updates[`roomPlayers/${upperCode}/${uid}/hasGuessedCorrectly`] = false;
      });
    }

    await update(ref(db), updates);

  } else {
    const nextDrawerId = turnOrder[safeIndex + 1];
    const newWord = getRandomWord();

    const updates = {};

    updates[`rooms/${upperCode}/currentDrawerId`] = nextDrawerId;
    updates[`rooms/${upperCode}/currentWord`] = newWord;
    updates[`rooms/${upperCode}/roundStartedAt`] = Date.now();
    updates[`drawings/${upperCode}`] = null;

    const playersRef = ref(db, `roomPlayers/${upperCode}`);
    const playersSnap = await get(playersRef);

    if (playersSnap.exists()) {
      Object.keys(playersSnap.val() || {}).forEach((uid) => {
        updates[`roomPlayers/${upperCode}/${uid}/hasGuessedCorrectly`] = false;
      });
    }

    await update(ref(db), updates);
  }
};

// PROCESS COIN PAYOUT
export const processCoinPayout = async (
  roomCode,
  players,
  winnerUid = null
) => {
  const upperCode = String(roomCode || '').trim().toUpperCase();
  const roomRef = ref(db, `rooms/${upperCode}`);
  const snap = await get(roomRef);

  if (!snap.exists()) return;

  const room = snap.val();

  if (room.settings?.mode !== 'coin' || room.payoutDone) return;

  if (!Array.isArray(players) || players.length === 0) return;

  const entryCost = Number(room.settings.entryCost) || 1;
  const now = Date.now();

  const latestPlayers = await Promise.all(
    players.map(async (p) => {
      let score = Number(p.score) || 0;
      let currentCoins = Number(p.coins) || 0;

      try {
        const scoreSnap = await get(
          ref(db, `roomPlayers/${upperCode}/${p.uid}/score`)
        );

        if (
          scoreSnap.exists() &&
          Number.isFinite(Number(scoreSnap.val()))
        ) {
          score = Number(scoreSnap.val());
        }

      } catch (err) {
        console.error(`Failed to read latest score for ${p.uid}:`, err);
      }

      try {
        const coinsSnap = await get(
          ref(db, `users/${p.uid}/coins`)
        );

        if (
          coinsSnap.exists() &&
          Number.isFinite(Number(coinsSnap.val()))
        ) {
          currentCoins = Number(coinsSnap.val());
        }

      } catch (err) {
        console.error(`Failed to read latest coins for ${p.uid}:`, err);
      }

      return {
        ...p,
        score,
        currentCoins,
      };
    })
  );

  // Sort by score descending, then joinedAt ascending
  const ordered = [...latestPlayers].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return (a.joinedAt || 0) - (b.joinedAt || 0);
  });

  const highestScore = ordered[0].score;

  const winners = ordered.filter(
    (p) => p.score === highestScore
  );

  const losers = ordered.filter(
    (p) => p.score < highestScore
  );

  const updates = {};
  const payoutSummary = {};

  // Everyone tied for first place
  if (losers.length === 0) {
    ordered.forEach((p) => {
      payoutSummary[p.uid] = {
        uid: p.uid,
        name: p.name,
        score: p.score,
        delta: 0,
        previousCoins: p.currentCoins,
        updatedCoins: p.currentCoins,
        outcome: 'draw',
      };
    });

    updates[`rooms/${upperCode}/payoutDone`] = true;
    updates[`rooms/${upperCode}/payoutOutcome`] = 'draw';
    updates[`rooms/${upperCode}/payoutSummary`] = payoutSummary;

    await update(ref(db), updates);
    return;
  }

  // Deduct entry cost from losers
  let totalPoolFromLosers = 0;

  losers.forEach((loser) => {
    const deducted = Math.min(loser.currentCoins, entryCost);
    const updatedCoins = loser.currentCoins - deducted;

    totalPoolFromLosers += deducted;

    updates[`users/${loser.uid}/coins`] = updatedCoins;
    updates[`roomPlayers/${upperCode}/${loser.uid}/coins`] = updatedCoins;

    payoutSummary[loser.uid] = {
      uid: loser.uid,
      name: loser.name,
      score: loser.score,
      delta: -deducted,
      previousCoins: loser.currentCoins,
      updatedCoins,
      outcome: 'loss',
    };

    const txId = `loss_${upperCode}_${loser.uid}`;

    updates[`coinTransactions/${txId}`] = {
      transactionId: txId,
      uid: loser.uid,
      type: 'match_loss',
      amount: -deducted,
      previousBalance: loser.currentCoins,
      updatedBalance: updatedCoins,
      roomId: upperCode,
      timestamp: now,
    };
  });

  // Distribute losers' coins among winners
  const baseShare = Math.floor(
    totalPoolFromLosers / winners.length
  );

  const remainder = totalPoolFromLosers % winners.length;

  winners.forEach((winner, idx) => {
    const share = baseShare + (idx < remainder ? 1 : 0);
    const updatedCoins = winner.currentCoins + share;

    updates[`users/${winner.uid}/coins`] = updatedCoins;
    updates[`roomPlayers/${upperCode}/${winner.uid}/coins`] = updatedCoins;

    payoutSummary[winner.uid] = {
      uid: winner.uid,
      name: winner.name,
      score: winner.score,
      delta: share,
      previousCoins: winner.currentCoins,
      updatedCoins,
      outcome: winners.length > 1 ? 'shared_win' : 'win',
    };

    const txId = `win_${upperCode}_${winner.uid}`;

    updates[`coinTransactions/${txId}`] = {
      transactionId: txId,
      uid: winner.uid,
      type: winners.length > 1
        ? 'shared_match_win'
        : 'match_win',
      amount: share,
      previousBalance: winner.currentCoins,
      updatedBalance: updatedCoins,
      roomId: upperCode,
      timestamp: now,
    };
  });

  updates[`rooms/${upperCode}/payoutDone`] = true;

  updates[`rooms/${upperCode}/payoutOutcome`] =
    winners.length > 1 ? 'shared_win' : 'win';

  updates[`rooms/${upperCode}/winnerUid`] =
    winners.length === 1
      ? winners[0].uid
      : (winnerUid || null);

  updates[`rooms/${upperCode}/payoutSummary`] = payoutSummary;

  await update(ref(db), updates);
};
