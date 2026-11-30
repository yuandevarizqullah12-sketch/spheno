import { doc, getDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { db } from './firebase-config.js';
import { requireAuth } from './session.js';
import { initTheme } from './theme.js';
import { initNavbar } from './navbar.js';
import { $, el, card, fmtDate, emptyState } from './utils.js';
initNavbar(); initTheme('/assets/images/default-cover.webp');
(async () => {
  const param = new URLSearchParams(location.search).get('uid');
  const own = !param, uid = param || (await requireAuth()).uid, box = $('#profile');
  if (!/^[A-Za-z0-9]{10,64}$/.test(uid)) { box.replaceChildren(emptyState('Profile not found.')); return; }
  try {
    const [u, s] = await Promise.all([getDoc(doc(db, 'users', uid)), getDoc(doc(db, 'submissions', uid))]);
    if (!u.exists() && !s.exists()) { box.replaceChildren(emptyState('Profile not found.')); return; }
    const p = u.data() || { displayName: s.data().creatorName, photoURL: s.data().creatorPhoto };
    const sub = s.exists() && s.data().public ? { id: uid, ...s.data() } : null;
    box.replaceChildren(
      el('header', { class: 'p-head' }, el('img', { src: p.photoURL || '/assets/icons/user.svg', alt: '', referrerpolicy: 'no-referrer', width: 88, height: 88 }),
        el('div', {}, el('h1', {}, p.displayName), el('p', { class: 'muted' }, (p.createdAt ? 'Joined ' + fmtDate(p.createdAt) + ' · ' : '') + `${sub ? 1 : 0} panorama`))),
      sub ? el('div', { class: 'p-grid' }, card(sub, true)) : emptyState(own ? 'You have not shared your sphere yet.' : 'No panorama shared yet.', '', own ? el('a', { class: 'btn primary', href: '/upload.html' }, 'Share your sphere') : null));
  } catch { box.replaceChildren(emptyState('Could not load this profile.', 'Firebase may be unavailable or not configured.')); }
})();
