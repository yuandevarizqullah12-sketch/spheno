// TIFF -> WebP/JPEG conversion (client side). Decoder: UTIF.js, loaded on demand only when a TIFF is chosen.
const UTIF_SRC = 'https://cdn.jsdelivr.net/npm/utif@3.1.0/UTIF.js';
let loading = null;
function loadUTIF() {
  if (window.UTIF) return Promise.resolve(window.UTIF);
  loading ||= new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = UTIF_SRC;
    s.onload = () => res(window.UTIF);
    s.onerror = () => { loading = null; rej(new Error('Could not load the TIFF decoder. Check your connection and try again.')); };
    document.head.append(s);
  });
  return loading;
}
export const isTiffName = (n) => /\.tiff?$/i.test(n);

// Browsers report TIFF MIME inconsistently ('image/tiff', 'image/x-tiff', '' or octet-stream), so check the file header instead.
export async function sniffTiff(file) {
  const b = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  const II = b[0] === 0x49 && b[1] === 0x49, MM = b[0] === 0x4d && b[1] === 0x4d;
  if ((II && b[2] === 42 && b[3] === 0) || (MM && b[2] === 0 && b[3] === 42)) return 'tiff';
  if ((II && b[2] === 43) || (MM && b[3] === 43)) return 'bigtiff';
  return null;
}
const encode = (canvas, type, q) => new Promise((r) => canvas.toBlob(r, type, q));
// EXIF-style orientation -> canvas transform [a,b,c,d,e,f] given source w,h
const ORIENT = (w, h) => ({ 2: [-1, 0, 0, 1, w, 0], 3: [-1, 0, 0, -1, w, h], 4: [1, 0, 0, -1, 0, h], 5: [0, 1, 1, 0, 0, 0], 6: [0, 1, -1, 0, h, 0], 7: [0, -1, -1, 0, h, w], 8: [0, -1, 1, 0, 0, w] });

export async function tiffToBlob(file, { maxWidth, maxPixels, maxBytes, onStatus = () => {} }) {
  const UTIF = await loadUTIF();
  onStatus('Reading TIFF…');
  const buf = await file.arrayBuffer();
  let ifds;
  try { ifds = UTIF.decode(buf); } catch { throw new Error('This TIFF could not be parsed. It may be corrupted.'); }
  if (!ifds.length) throw new Error('No image data found in this TIFF.');
  const area = (i) => (i.t256?.[0] || 0) * (i.t257?.[0] || 0);
  const ifd = ifds.reduce((a, b) => (area(b) > area(a) ? b : a)); // largest page
  if (!area(ifd)) throw new Error('This TIFF has no readable dimensions.');
  if (area(ifd) > maxPixels) throw new Error(`This TIFF is ${(area(ifd) / 1e6).toFixed(0)} megapixels, too large to convert in a browser (limit ${maxPixels / 1e6} MP).`);

  onStatus('Decoding TIFF pixels (large files can take a while)…');
  await new Promise((r) => setTimeout(r, 30)); // let the UI paint
  try { UTIF.decodeImage(buf, ifd); } catch { throw new Error('Unsupported TIFF compression. Re-save it as uncompressed, LZW or Deflate TIFF, or export JPEG/PNG.'); }
  const rgba = UTIF.toRGBA8(ifd);
  const w = ifd.width, h = ifd.height;
  const src = document.createElement('canvas'); src.width = w; src.height = h;
  src.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, w * h * 4), w, h), 0, 0);

  onStatus('Converting to WebP…');
  const o = ifd.t274?.[0] || 1, swap = o >= 5 && o <= 8;
  const cw = swap ? h : w, ch = swap ? w : h, s = Math.min(1, maxWidth / cw);
  const out = document.createElement('canvas'); out.width = Math.round(cw * s); out.height = Math.round(ch * s);
  const ctx = out.getContext('2d'); ctx.imageSmoothingQuality = 'high';
  const t = ORIENT(w, h)[o] || [1, 0, 0, 1, 0, 0];
  ctx.setTransform(s * t[0], s * t[1], s * t[2], s * t[3], s * t[4], s * t[5]);
  ctx.drawImage(src, 0, 0); src.width = 0;

  let type = 'image/webp', blob = null;
  for (const q of [0.92, 0.85, 0.78, 0.7, 0.6]) {
    blob = await encode(out, type, q);
    if (!blob || blob.type !== 'image/webp') { type = 'image/jpeg'; blob = await encode(out, type, q); } // browser without WebP encoding
    if (blob && blob.size <= maxBytes) break;
  }
  const result = { blob, width: out.width, height: out.height, type: blob?.type, downscaledFrom: s < 1 ? `${cw}×${ch}` : null };
  out.width = 0;
  if (!blob || blob.size > maxBytes) throw new Error('The converted panorama is still larger than the upload limit. Resize it before uploading.');
  return result;
}
