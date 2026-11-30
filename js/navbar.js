import { doc, getDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { db } from './firebase-config.js';
import { onUser } from './session.js';
import { signOutUser } from './auth.js';
import { el, toast } from './utils.js';

let ac = null; // listeners of the currently rendered account dropdown
export function initNavbar() {
  const nav = document.getElementById('nav'); if (!nav) return;
  const page = location.pathname.split('/').pop();
  const link = (h, t) => el('a', { href: h, 'aria-current': page === h.slice(1) ? 'page' : false }, t);
  const right = el('div', { class: 'nav-right' });
  const burger = el('button', { class: 'burger', 'aria-label': 'Open menu', 'aria-expanded': 'false', 'aria-controls': 'links' }, el('span'), el('span'));
  const links = el('div', { class: 'links', id: 'links' }, link('/explore.html', 'Explore'), link('/upload.html', 'Upload'));
  nav.replaceChildren(el('div', { class: 'nav-in' },
    el('a', { class: 'brand', href: '/index.html', 'aria-label': 'Spheno home' }, el('span', { class: 'ring', 'aria-hidden': 'true' }), 'Spheno'),
    links, right, burger));
  const setOpen = (o) => { nav.classList.toggle('open', o); burger.setAttribute('aria-expanded', o); burger.setAttribute('aria-label', o ? 'Close menu' : 'Open menu'); };
  burger.addEventListener('click', () => setOpen(!nav.classList.contains('open')));
  links.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });
  document.addEventListener('click', (e) => { if (!nav.contains(e.target)) setOpen(false); });
  matchMedia('(min-width: 641px)').addEventListener('change', () => setOpen(false));
  const onScroll = () => nav.classList.toggle('solid', scrollY > 24);
  onScroll(); addEventListener('scroll', onScroll, { passive: true });

  onUser(async (u) => {
    ac?.abort(); right.replaceChildren();
    if (!u) { right.append(el('a', { class: 'btn small', href: '/login.html' }, 'Sign in')); return; }
    let has = false;
    try { has = (await getDoc(doc(db, 'submissions', u.uid))).exists(); } catch { /* menu still works */ }
    right.append(menu(u, has));
  });
}
function menu(u, has) {
  ac = new AbortController(); const { signal } = ac;
  const img = el('img', { src: u.photoURL || '/assets/icons/user.svg', alt: '', referrerpolicy: 'no-referrer', width: 34, height: 34 });
  const btn = el('button', { class: 'avatar', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': 'Account menu' }, img);
  const out = el('button', { role: 'menuitem', class: 'danger', onclick: async () => {
    try { await signOutUser(); location.href = '/login.html'; } catch (e) { toast('Sign out failed: ' + e.message, 'error'); }
  } }, 'Sign out');
  const m = el('div', { class: 'menu', role: 'menu', hidden: true },
    el('div', { class: 'menu-id' }, el('strong', {}, u.displayName || 'Account'), el('span', { class: 'mono' }, 'google account')),
    el('a', { role: 'menuitem', href: '/profile.html' }, 'My profile'),
    has ? el('a', { role: 'menuitem', href: `/viewer.html?id=${u.uid}` }, 'My panorama') : el('a', { role: 'menuitem', href: '/upload.html' }, 'Upload panorama'),
    out);
  const set = (open) => { m.hidden = !open; btn.setAttribute('aria-expanded', open); if (open) m.querySelector('a,button').focus(); };
  btn.addEventListener('click', () => set(m.hidden));
  document.addEventListener('click', (e) => { if (!m.hidden && !m.contains(e.target) && !btn.contains(e.target)) set(false); }, { signal });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !m.hidden) { set(false); btn.focus(); } }, { signal });
  m.addEventListener('click', (e) => { if (e.target.closest('a')) set(false); });
  return el('div', { class: 'menu-wrap' }, btn, m);
}
