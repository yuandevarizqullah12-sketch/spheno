import { collection, query, where, orderBy, limit, getDocs } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { db } from './firebase-config.js';

export const CONFIG = {
  MAX_BYTES: 25 * 1024 * 1024,        // JPG / PNG / WebP upload limit
  MAX_TIFF_BYTES: 60 * 1024 * 1024,   // TIFF input limit (converted before upload)
  MAX_UPLOAD_BYTES: 25 * 1024 * 1024, // size of the file actually sent to ImageKit (free-plan limit)
  MAX_OUTPUT_WIDTH: 8192,             // TIFF conversion width cap (browser/GPU safety)
  MAX_TIFF_PIXELS: 150e6,             // refuse TIFFs that would exhaust browser memory
  LIST_LIMIT: 48, PAGE_SIZE: 12
};
export const $ = (s, r = document) => r.querySelector(s);
export function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) n.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null) n.append(c);
  return n;
}
export function toast(msg, type = 'info') {
  const box = document.getElementById('toasts'); if (!box) return;
  const t = el('div', { class: 'toast ' + type }, msg); box.append(t);
  setTimeout(() => t.remove(), 4500);
}
export const thumb = (u, w = 640) => (u ? u + (u.includes('?') ? '&' : '?') + `tr=w-${w},q-70` : '');
export const fmtDate = (ts) => (ts?.toDate ? ts.toDate().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : '');
export const fmtBytes = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.round(b / 1024) + ' KB');
export const shareUrl = (id) => `${location.origin}/viewer.html?id=${encodeURIComponent(id)}`;

export async function listSubmissions(n = CONFIG.LIST_LIMIT) {
  const q = query(collection(db, 'submissions'), where('public', '==', true), orderBy('createdAt', 'desc'), limit(n));
  return (await getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }));
}
export function card(s, big = false) {
  const img = el('img', { src: thumb(s.imageUrl, big ? 1200 : 640), alt: `Panorama: ${s.title}`, loading: 'lazy', decoding: 'async' });
  img.addEventListener('error', () => img.replaceWith(el('div', { class: 'img-fallback' }, 'Preview unavailable')));
  return el('a', { class: 'card' + (big ? ' big' : ''), href: `/viewer.html?id=${encodeURIComponent(s.id)}` },
    el('div', { class: 'thumb' }, img),
    el('div', { class: 'meta' }, el('h3', {}, s.title), el('p', { class: 'mono' }, s.creatorName + (s.location ? ' · ' + s.location : ''))));
}
export function emptyState(title, text, link) {
  return el('div', { class: 'empty' }, el('h3', {}, title), text ? el('p', {}, text) : null, link || null);
}
export const skeletons = (n) => Array.from({ length: n }, () => el('div', { class: 'card skel', 'aria-hidden': 'true' }, el('div', { class: 'thumb' }), el('div', { class: 'meta' }, el('h3', {}, ' '), el('p', {}, ' '))));
