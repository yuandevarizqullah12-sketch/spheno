import { initTheme } from './theme.js';
import { isConfigured } from './firebase-config.js';
import { authReady } from './session.js';
import { signInWithGoogle, signOutUser } from './auth.js';

const $ = (id) => document.getElementById(id), body = document.body;
initTheme('/assets/images/login-world.webp');
const DUR = 10000, reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = matchMedia('(max-width: 700px)').matches;
const nextRaw = new URLSearchParams(location.search).get('next') || '';
const NEXT = /^[a-z]+\.html(\?[\w=&.-]*)?$/i.test(nextRaw) ? '/' + nextRaw : '/index.html';
let raf = 0;
const setState = (s) => { body.dataset.state = s; };
const paint = (p, fl, jx, jy) => { const s = body.style; s.setProperty('--p', p.toFixed(4)); s.setProperty('--fl', fl.toFixed(4)); s.setProperty('--jx', jx.toFixed(2) + 'px'); s.setProperty('--jy', jy.toFixed(2) + 'px'); };

function fillUser(u) {
  $('avatar').src = u.photoURL || '/assets/icons/user.svg'; $('uname').textContent = u.displayName || 'Account';
  $('enter').href = NEXT;
}
function finish(u, returning) {
  cancelAnimationFrame(raf); raf = 0; paint(1, 0, 0, 0); fillUser(u);
  $('doneTitle').innerHTML = returning ? 'Welcome back.' : 'You have successfully<br>logged in to your account.';
  $('doneText').textContent = returning ? 'Your session is active.' : 'Your world is ready to be explored.';
  $('signout').hidden = !returning; setState('done'); $('enter').focus();
}
function restore(u) {
  setState('leaving');
  setTimeout(() => {
    if (reduce) return finish(u, false);
    setState('restoring');
    const t0 = performance.now(); let last = t0, phase = 0, lastJ = 0, jx = 0, jy = 0;
    const tick = (now) => {
      const t = Math.min(1, (now - t0) / DUR), p = t * t * (3 - 2 * t); // time-based: tab hiding cannot desync it
      phase += ((now - last) / 1000) * Math.PI * 2 * (0.8 + 2.2 * t); last = now; // ~0.8Hz -> 3Hz, never faster
      if (now - lastJ > 110 && !small) { lastJ = now; jx = (Math.random() - 0.5) * 8 * (1 - p); jy = (Math.random() - 0.5) * 5 * (1 - p); }
      $('count').textContent = Math.ceil(10 * (1 - t));
      if (t >= 1) return finish(u, false);
      paint(p, Math.sin(phase) * 0.07 * (1 - t * t), jx, jy); // low-intensity brightness drift only
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }, 550);
}

const probe = new Image(); probe.onerror = () => { $('bgNote').hidden = false; console.info('Spheno: add your photo at assets/images/login-world.webp'); }; probe.src = '/assets/images/login-world.webp';
addEventListener('pagehide', () => cancelAnimationFrame(raf));
$('signout').addEventListener('click', async () => { await signOutUser(); location.reload(); });
$('google').addEventListener('click', async () => {
  const b = $('google'); $('err').textContent = ''; b.disabled = true;
  try { restore(await signInWithGoogle()); }
  catch (e) {
    b.disabled = false;
    const m = { 'auth/popup-closed-by-user': 'The sign-in window was closed before finishing.', 'auth/popup-blocked': 'Your browser blocked the sign-in popup. Allow popups and try again.', 'auth/network-request-failed': 'Network error. Check your connection.', 'auth/unauthorized-domain': 'This domain is not authorized in Firebase Authentication settings.' };
    $('err').textContent = m[e.code] || 'Sign-in failed: ' + (e.message || 'unknown error');
  }
});
(async () => {
  if (!isConfigured) { $('err').textContent = 'Firebase is not configured yet. Fill in js/firebase-config.js (see README).'; $('google').disabled = true; setState('idle'); return; }
  const u = await authReady;
  if (u) { finish(u, true); } else { paint(0, 0, 0, 0); setState('idle'); } // returning users never replay the sequence
})();
