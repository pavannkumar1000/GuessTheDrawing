// services/firebase.js
import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  getReactNativePersistence,
  initializeAuth,
} from 'firebase/auth';
import { getDatabase } from 'firebase/database';
import AsyncStorage from '@react-native-async-storage/async-storage';

const firebaseConfig = {
  apiKey: "AIzaSyCoCbuiqv1qjtL-ktjaMw2DlA7JbrIiI7E",
  authDomain: "guessthedrawing-a1942.firebaseapp.com",
  databaseURL: "https://guessthedrawing-a1942-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "guessthedrawing-a1942",
  storageBucket: "guessthedrawing-a1942.firebasestorage.app",
  messagingSenderId: "215609303460",
  appId: "1:215609303460:web:dc97e96bef4eb2284d2131"
};

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

let auth;
try {
  auth = initializeAuth(app, {
    persistence: getReactNativePersistence(AsyncStorage),
  });
} catch (error) {
  auth = getAuth(app);
}

const db = getDatabase(app);

export { auth, db };
export default app;