// services/drawingService.js
import { ref, push, set, onValue, remove } from 'firebase/database';
import { db } from './firebase';

const VIRTUAL_CANVAS_SIZE = 1000;

function isValidStroke(stroke) {
  return (
    stroke &&
    typeof stroke.path === 'string' &&
    stroke.path.trim().length > 0 &&
    typeof stroke.color === 'string' &&
    stroke.color.trim().length > 0 &&
    typeof stroke.width === 'number' &&
    Number.isFinite(stroke.width) &&
    stroke.width > 0 &&
    stroke.coordSpace === VIRTUAL_CANVAS_SIZE
  );
}

// Save a completed normalized stroke to Firebase
export const saveStroke = async (roomCode, strokeData) => {
  const cleanRoom = String(roomCode || '').trim().toUpperCase();
  if (!cleanRoom || !isValidStroke(strokeData)) return;

  try {
    const strokesRef = ref(db, `drawings/${cleanRoom}`);
    const newStrokeRef = push(strokesRef);
    await set(newStrokeRef, {
      id: newStrokeRef.key,
      path: strokeData.path.trim(),
      color: strokeData.color.trim(),
      width: strokeData.width,
      coordSpace: VIRTUAL_CANVAS_SIZE,
      createdAt: Date.now(),
    });
  } catch (error) {
    console.error('Error saving stroke:', error);
  }
};

// Listen to live strokes
export const subscribeToDrawings = (roomCode, callback) => {
  const cleanRoom = String(roomCode || '').trim().toUpperCase();
  if (!cleanRoom) {
    callback([]);
    return () => {};
  }

  const strokesRef = ref(db, `drawings/${cleanRoom}`);
  const unsubscribe = onValue(
    strokesRef,
    (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val() || {};
        const strokesArray = Object.entries(data)
          .map(([key, value]) => ({
            id: value?.id || key,
            ...value,
          }))
          .filter(isValidStroke)
          .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
        callback(strokesArray);
      } else {
        callback([]);
      }
    },
    (error) => {
      console.error('Error subscribing to drawings:', error);
      callback([]);
    }
  );

  return unsubscribe;
};

// Clear the canvas in Firebase
export const clearCanvasDB = async (roomCode) => {
  const cleanRoom = String(roomCode || '').trim().toUpperCase();
  if (!cleanRoom) return;

  try {
    const strokesRef = ref(db, `drawings/${cleanRoom}`);
    await remove(strokesRef);
  } catch (error) {
    console.error('Error clearing canvas:', error);
  }
};