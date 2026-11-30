// Adaptive theme: samples an image once (32x32 canvas), derives a palette, writes CSS variables on :root.
// analyse() and buildTheme() are pure so they can be tested without a DOM.
const KEY = 'spheno-theme', cache = new Map();
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function rgb2hsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}
export function hsl2rgb(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}
const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// RGBA pixel data -> { brightness 0-1, hue 0-360, sat 0-1, warmth -1..1 }
export function analyse(data) {
  const bins = Array.from({ length: 12 }, () => ({ w: 0, hs: 0, ss: 0 }));
  let L = 0, n = 0, warm = 0, wt = 0;
  for (let i = 0; i < data.length; i += 4) {
    const [h, s, l] = rgb2hsl(data[i], data[i + 1], data[i + 2]);
    const w = s * (1 - Math.abs(2 * l - 1)); // vivid mid-tones count most; greys and clipped highlights don't
    L += l; n++; wt += w;
    const hw = h > 180 ? h - 360 : h; // keep reds contiguous around 0
    warm += (h < 70 || h > 320 ? 1 : h > 160 && h < 280 ? -1 : 0) * w;
    const b = bins[Math.floor(h / 30) % 12]; b.w += w; b.hs += hw * w; b.ss += s * w;
  }
  const top = bins.reduce((a, b) => (b.w > a.w ? b : a));
  const vivid = wt / n; // overall colourfulness
  if (!top.w || vivid < 0.02) return { brightness: L / n, hue: 25, sat: 0.12, warmth: 0.2 }; // greyscale image -> neutral warm
  return { brightness: L / n, hue: (top.hs / top.w + 360) % 360, sat: top.ss / top.w, warmth: wt ? warm / wt : 0 };
}

export const FALLBACK = { brightness: 0.45, hue: 18, sat: 0.4, warmth: 0.8 }; // dusk: lavender-grey, peach, dusty rose

export function buildTheme({ brightness, hue, sat, warmth }) {
  const h = hue, s = clamp(sat, 0.18, 0.5) * (warmth < -0.2 ? 0.8 : 1); // cool scenes get calmer accents
  const hsl = (hh, ss, ll, a) => `hsl(${hh.toFixed(0)} ${(ss * 100).toFixed(0)}% ${(ll * 100).toFixed(0)}%${a != null ? ' / ' + a : ''})`;
  const ambL = clamp(0.06 + brightness * 0.09, 0.07, 0.13), ambS = clamp(s * 0.4, 0.08, 0.2);
  const ambient = hsl2rgb(h, ambS, ambL);
  let accL = 0.72, text1 = [0.94, 0.2], text2 = [0.78, 0.1], muted = [0.64, 0.06];
  // contrast guards: text >= 7:1, secondary >= 4.5:1, muted >= 4.5:1, accent >= 4.5:1 against ambient
  const need = (l, sat, min) => { let v = l; while (v < 0.98 && contrast(hsl2rgb(h, sat, v), ambient) < min) v += 0.02; return v; };
  text1[0] = need(text1[0], text1[1], 7); text2[0] = need(text2[0], text2[1], 4.5); muted[0] = need(muted[0], muted[1], 4.5); accL = need(accL, s, 4.5);
  return {
    '--ambient-color': hsl(h, ambS, ambL), '--surface-solid': hsl(h, ambS, ambL + 0.035),
    '--surface-color': hsl(h, ambS, ambL + 0.03, 0.72),
    '--accent-color': hsl(h, s, accL), '--accent-soft': hsl(h, s, accL, 0.16), '--accent-deep': hsl(h, s * 0.8, 0.45),
    '--text-primary': hsl(h, text1[1], text1[0]), '--text-secondary': hsl(h, text2[1], text2[0]), '--text-muted': hsl(h, muted[1], muted[0]),
    '--border-color': hsl(h, 0.2, 0.9, 0.16),
    '--overlay-strength': clamp(0.32 + (brightness - 0.35) * 0.9, 0.32, 0.72).toFixed(2) // brighter photo -> stronger scrim
  };
}
function apply(vars, tone) {
  const r = document.documentElement; for (const [k, v] of Object.entries(vars)) r.style.setProperty(k, v);
  r.dataset.tone = tone;
  try { sessionStorage.setItem(KEY, JSON.stringify({ vars, tone })); } catch { /* storage may be blocked */ }
}
async function sample(url) {
  const img = new Image(); img.crossOrigin = 'anonymous'; img.decoding = 'async'; img.src = url; await img.decode();
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, 32, 32);
  return x.getImageData(0, 0, 32, 32).data; // throws if the canvas is tainted (no CORS)
}
// Restore the previous page's theme synchronously so navigation never flashes the default palette.
try { const s = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (s) { for (const [k, v] of Object.entries(s.vars)) document.documentElement.style.setProperty(k, v); document.documentElement.dataset.tone = s.tone; } } catch { /* ignore */ }

// Extract only when an image changes; results are cached for the page session.
export async function initTheme(url) {
  if (!url) return;
  if (!cache.has(url)) {
    cache.set(url, sample(url).then(analyse).catch(() => FALLBACK)); // any failure -> designed fallback
  }
  const st = await cache.get(url);
  apply(buildTheme(st), st.brightness > 0.55 ? 'bright' : 'dark');
}
