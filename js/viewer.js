import { initTheme } from './theme.js';
import { doc, getDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { db } from './firebase-config.js';
import { createPanorama } from './panorama.js';
import { $, toast, fmtDate, shareUrl, thumb } from './utils.js';

const id = new URLSearchParams(location.search).get('id') || '';
const stage = $('#stage'), status = $('#status'), bar = $('#bar');
let pano = null;
const fail = (msg) => { status.hidden = false; status.classList.add('err'); status.textContent = msg; };

async function init() {
  if (!/^[A-Za-z0-9]{10,64}$/.test(id)) return fail('This panorama link is not valid.');
  let s;
  try {
    const snap = await getDoc(doc(db, 'submissions', id));
    if (!snap.exists() || !snap.data().public) return fail('This panorama does not exist or is not public.');
    s = snap.data();
  } catch (e) { return fail('Could not load the panorama. Firebase may be unavailable or not configured.'); }
  initTheme(thumb(s.imageUrl, 160)); // tint the controls from the panorama itself
  document.title = `${s.title} — Spheno`; $('#title').textContent = s.title;
  $('#iCreator').textContent = s.creatorName; $('#iDesc').textContent = s.description || '—';
  $('#iLoc').textContent = s.location || '—'; $('#iDate').textContent = fmtDate(s.createdAt) || '—';
  try {
    pano = await createPanorama(stage, s.imageUrl, { onProgress: (p) => { if (p != null) { bar.style.width = Math.round(p * 100) + '%'; status.dataset.p = Math.round(p * 100) + '%'; } } });
    if (pano) status.hidden = true;
  } catch (e) { fail(e.message || 'The panorama image failed to load.'); }
}
$('#zin').onclick = () => pano?.zoom(10); $('#zout').onclick = () => pano?.zoom(-10); $('#reset').onclick = () => pano?.reset();
$('#auto').onclick = (e) => { if (pano) e.currentTarget.setAttribute('aria-pressed', pano.toggleAuto()); };
$('#info').onclick = (e) => { const p = $('#panel'); p.hidden = !p.hidden; e.currentTarget.setAttribute('aria-expanded', !p.hidden); };
const fsBtn = $('#fs');
if (!document.documentElement.requestFullscreen) fsBtn.hidden = true;
fsBtn.onclick = async () => { try { document.fullscreenElement ? await document.exitFullscreen() : await document.documentElement.requestFullscreen(); } catch { toast('Fullscreen is not available here.', 'error'); } };
$('#share').onclick = async () => {
  const url = shareUrl(id);
  try { await navigator.clipboard.writeText(url); toast('Link copied to clipboard.', 'success'); }
  catch { window.prompt('Copy this link:', url); } // clipboard blocked: let the user copy manually, no false success claim
};
$('#back').onclick = (e) => { e.preventDefault(); history.length > 1 && document.referrer.startsWith(location.origin) ? history.back() : (location.href = '/explore.html'); };
addEventListener('pagehide', () => pano?.destroy());
init();
