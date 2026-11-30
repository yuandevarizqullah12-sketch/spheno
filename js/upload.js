import { doc, getDoc, setDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { db } from './firebase-config.js';
import { requireAuth } from './session.js';
import { initTheme } from './theme.js';
import { initNavbar } from './navbar.js';
import { createPanorama } from './panorama.js';
import { isTiffName, sniffTiff, tiffToBlob } from './tiff.js';
import { CONFIG, $, el, toast, thumb, fmtBytes, shareUrl } from './utils.js';

initNavbar(); initTheme('/assets/images/default-cover.webp');
const OK_MIME = ['image/jpeg', 'image/png', 'image/webp'];
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
let user, pending = null, uploaded = null, busy = false, previewUrl = null, token = 0, pano360 = null;
const f = { file: $('#file'), title: $('#title'), desc: $('#desc'), loc: $('#loc'), go: $('#publish'), status: $('#stat'), warn: $('#warn'), info: $('#fileInfo'), img: $('#prevImg'), prog: $('#prog') };
$('#limits').textContent = `JPG, PNG, WebP up to ${fmtBytes(CONFIG.MAX_BYTES)}. TIFF/TIF up to ${fmtBytes(CONFIG.MAX_TIFF_BYTES)} (converted to WebP in your browser before upload).`;

function setStatus(msg, kind = '') { f.status.textContent = msg; f.status.className = 'stat ' + kind; }
function lock(v) { busy = v; for (const k of ['file', 'title', 'desc', 'loc']) f[k].disabled = v; f.go.disabled = v || !pending; $('#p360').disabled = v || !pending; }

async function inspect(file) {
  const ext = (file.name.match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase();
  if (isTiffName(file.name)) {
    if (file.size > CONFIG.MAX_TIFF_BYTES) throw new Error(`This TIFF is ${fmtBytes(file.size)}. The limit is ${fmtBytes(CONFIG.MAX_TIFF_BYTES)}.`);
    const kind = await sniffTiff(file); // MIME is unreliable for TIFF
    if (kind === 'bigtiff') throw new Error('BigTIFF files are not supported. Export a standard TIFF, JPEG or PNG.');
    if (!kind) throw new Error('This file has a .tif extension but is not a valid TIFF.');
    setStatus('Converting TIFF…', 'busy');
    const r = await tiffToBlob(file, { maxWidth: CONFIG.MAX_OUTPUT_WIDTH, maxPixels: CONFIG.MAX_TIFF_PIXELS, maxBytes: CONFIG.MAX_UPLOAD_BYTES, onStatus: (m) => setStatus(m, 'busy') });
    return { blob: r.blob, width: r.width, height: r.height, converted: true, note: r.downscaledFrom ? `Resized from ${r.downscaledFrom} to fit the ${CONFIG.MAX_OUTPUT_WIDTH}px width limit.` : '' };
  }
  if (!OK_MIME.includes(file.type) || !['jpg', 'jpeg', 'png', 'webp'].includes(ext)) throw new Error('Unsupported file type. Use JPG, PNG, WebP or TIFF.');
  if (file.size > CONFIG.MAX_BYTES) throw new Error(`This file is ${fmtBytes(file.size)}. The limit is ${fmtBytes(CONFIG.MAX_BYTES)}.`);
  let bmp; try { bmp = await createImageBitmap(file); } catch { throw new Error('This image could not be read. It may be corrupted.'); }
  const r = { blob: file, width: bmp.width, height: bmp.height, converted: false, note: '' }; bmp.close(); return r;
}

f.file.addEventListener('change', async () => {
  const file = f.file.files[0], my = ++token;
  pending = null; uploaded = null; f.warn.hidden = true; f.go.disabled = true; $('#p360').disabled = true;
  if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = null; } f.img.removeAttribute('src'); f.info.textContent = '';
  if (!file) return setStatus('');
  lock(true);
  try {
    const r = await inspect(file); if (my !== token) return;
    r.name = file.name; pending = r;
    previewUrl = URL.createObjectURL(r.blob); f.img.src = previewUrl; f.img.alt = 'Preview of your panorama';
    f.info.textContent = `${file.name} · ${fmtBytes(file.size)} · ${r.width}×${r.height}` + (r.converted ? ` · converted to ${r.blob.type.replace('image/', '').toUpperCase()} (${fmtBytes(r.blob.size)})` : '');
    const ratio = r.width / r.height, w = [];
    if (Math.abs(ratio - 2) > 0.05) w.push(`This image is ${ratio.toFixed(2)}:1. Spherical panoramas are normally 2:1 (equirectangular), so it may look distorted in 360°.`);
    if (r.width < 2000) w.push('Low resolution: panoramas look soft below ~4000px wide.');
    if (r.note) w.push(r.note);
    if (w.length) { f.warn.textContent = w.join(' '); f.warn.hidden = false; }
    setStatus(r.converted ? 'TIFF converted. Ready to publish.' : 'Ready to publish.', 'ok');
  } catch (e) { if (my === token) { setStatus(e.message, 'err'); f.file.value = ''; } }
  finally { if (my === token) lock(false); }
});

$('#p360').addEventListener('click', async () => {
  const d = $('#dlg360'), box = $('#box360'); d.showModal();
  try { pano360 = await createPanorama(box, previewUrl); } catch (e) { box.textContent = e.message; }
});
$('#dlg360').addEventListener('close', () => { pano360?.destroy(); pano360 = null; $('#box360').replaceChildren(); });
$('#close360').addEventListener('click', () => $('#dlg360').close());

$('#form').addEventListener('submit', (e) => {
  e.preventDefault(); if (busy || !pending) return;
  if (!f.title.value.trim()) { setStatus('Please add a title.', 'err'); f.title.focus(); return; }
  $('#dlgConfirm').showModal();
});
$('#cancelPub').addEventListener('click', () => $('#dlgConfirm').close());
$('#confirmPub').addEventListener('click', () => { $('#dlgConfirm').close(); publish(); });

function ikUpload(blob, a, name) {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    fd.append('file', blob, name); fd.append('fileName', name); fd.append('publicKey', a.publicKey);
    fd.append('signature', a.signature); fd.append('expire', a.expire); fd.append('token', a.token);
    fd.append('folder', `/spheno/${user.uid}`); fd.append('useUniqueFileName', 'true');
    const x = new XMLHttpRequest(); x.open('POST', 'https://upload.imagekit.io/api/v1/files/upload');
    x.upload.onprogress = (e) => { if (e.lengthComputable) { f.prog.hidden = false; f.prog.value = e.loaded / e.total * 100; setStatus(`Uploading… ${Math.round(e.loaded / e.total * 100)}%`, 'busy'); } };
    x.onload = () => { try { const j = JSON.parse(x.responseText); x.status < 300 && j.url ? resolve(j) : reject(new Error(j.message || `ImageKit rejected the upload (${x.status}).`)); } catch { reject(new Error('Unexpected response from ImageKit.')); } };
    x.onerror = () => reject(new Error('Network error while uploading to ImageKit.'));
    x.send(fd);
  });
}

async function publish() {
  lock(true); f.prog.hidden = true;
  try {
    user = await requireAuth();
    if ((await getDoc(doc(db, 'submissions', user.uid))).exists()) return showExisting();
    if (!uploaded) { // an already-uploaded file is reused on retry: no duplicate uploads
      setStatus('Authorizing upload…', 'busy');
      const r = await fetch('/api/imagekit-auth', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await user.getIdToken() }, body: JSON.stringify({ mime: pending.blob.type, size: pending.blob.size }) });
      const a = await r.json().catch(() => ({}));
      if (r.status === 409) return showExisting();
      if (!r.ok) throw new Error(a.error || `Upload authorization failed (${r.status}).`);
      uploaded = await ikUpload(pending.blob, a, `panorama-${Date.now()}.${EXT[pending.blob.type] || 'jpg'}`);
    }
    setStatus('Saving your panorama…', 'busy'); f.prog.hidden = true;
    await setDoc(doc(db, 'submissions', user.uid), {
      uid: user.uid, title: f.title.value.trim(), description: f.desc.value.trim(),
      imageUrl: uploaded.url, thumbnailUrl: thumb(uploaded.url, 640), storagePath: uploaded.filePath || '',
      creatorName: user.displayName || 'Anonymous', creatorPhoto: user.photoURL || '', location: f.loc.value.trim(),
      createdAt: serverTimestamp(), status: 'published', public: true
    });
    toast('Your sphere is published.', 'success'); showExisting(true);
  } catch (e) {
    const saveStep = !!uploaded;
    setStatus((saveStep ? 'The image uploaded but publishing failed: ' : '') + e.message + (saveStep ? ' Press Publish to retry saving (the image will not be uploaded again).' : ' You can retry.'), 'err');
    lock(false);
  }
}

async function showExisting(fresh = false) {
  $('#gate').hidden = true; $('#formWrap').hidden = true; $('#doneWrap').hidden = false;
  const s = (await getDoc(doc(db, 'submissions', user.uid))).data(); if (!s) return;
  $('#doneTitle').textContent = fresh ? 'Your sphere is published.' : 'You have already shared your sphere.';
  const link = shareUrl(user.uid);
  $('#doneBody').replaceChildren(
    el('img', { src: thumb(s.imageUrl, 1000), alt: `Panorama: ${s.title}`, class: 'done-img' }),
    el('p', { class: 'muted' }, `${s.title} · Status: ${s.status}`),
    el('div', { class: 'row' }, el('a', { class: 'btn primary', href: `/viewer.html?id=${user.uid}` }, 'View panorama'),
      el('button', { class: 'btn', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(link); toast('Link copied.', 'success'); } catch { window.prompt('Copy this link:', link); } } }, 'Copy share link')));
}

(async () => {
  user = await requireAuth();
  try {
    if ((await getDoc(doc(db, 'submissions', user.uid))).exists()) return showExisting();
  } catch { $('#gate').textContent = 'Could not check your account. Firebase may be unavailable or not configured.'; return; }
  $('#gate').hidden = true; $('#formWrap').hidden = false;
})();
addEventListener('pagehide', () => { pano360?.destroy(); if (previewUrl) URL.revokeObjectURL(previewUrl); });
