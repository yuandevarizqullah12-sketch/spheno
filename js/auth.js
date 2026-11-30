import { GoogleAuthProvider, signInWithPopup, signOut } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { doc, getDoc, setDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { auth, db } from './firebase-config.js';

export async function ensureUserDoc(u) {
  try {
    const ref = doc(db, 'users', u.uid);
    if (!(await getDoc(ref)).exists()) {
      await setDoc(ref, { displayName: u.displayName || 'Anonymous', photoURL: u.photoURL || '', createdAt: serverTimestamp() });
    }
  } catch (e) { console.warn('Could not create profile document', e); }
}
export async function signInWithGoogle() {
  const { user } = await signInWithPopup(auth, new GoogleAuthProvider());
  await ensureUserDoc(user);
  return user;
}
export const signOutUser = () => signOut(auth);
