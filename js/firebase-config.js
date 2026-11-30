// Firebase is initialised ONCE here. Every other module imports { auth, db } from this file.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, setPersistence, browserLocalPersistence } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

// Replace with YOUR web-app config (Firebase console > Project settings > Your apps).
// These values are public identifiers, not secrets.
export const firebaseConfig = {
  apiKey: "AIzaSyAEGqQdv44pMPwJT30CzjJw2uHn8GZEP5w",
  authDomain: "spheno.firebaseapp.com",
  projectId: "spheno",
  appId: "1:774862241346:web:a9e0a5b0ce4ae58036b7db",
};
export const isConfigured = !String(firebaseConfig.apiKey).startsWith('YOUR_');

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
setPersistence(auth, browserLocalPersistence).catch(() => {}); // session survives refreshes/revisits
export const db = getFirestore(app);
