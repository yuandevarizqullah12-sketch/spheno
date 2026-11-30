import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { auth } from './firebase-config.js';

// Resolves once with the first known auth state (user or null).
export const authReady = new Promise((resolve) => {
  const off = onAuthStateChanged(auth, (u) => { off(); resolve(u); }, () => resolve(null));
});
export const onUser = (cb) => onAuthStateChanged(auth, cb);

export async function requireAuth() {
  await authReady;
  if (!auth.currentUser) {
    const here = location.pathname.split('/').pop() + location.search;
    location.replace('/login.html?next=' + encodeURIComponent(here));
    return new Promise(() => {}); // page is navigating away
  }
  return auth.currentUser;
}
