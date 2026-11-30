import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

async function fetchBlob(url, onProgress) {
  const res = await fetch(url, { mode: 'cors' });
  if (!res.ok) throw new Error(`Image request failed (${res.status}).`);
  const total = +res.headers.get('content-length') || 0;
  if (!res.body || !total) { onProgress?.(null); return res.blob(); }
  const reader = res.body.getReader(), parts = []; let got = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; onProgress?.(got / total); }
  return new Blob(parts, { type: res.headers.get('content-type') || 'image/jpeg' });
}

export async function createPanorama(container, url, { onProgress } = {}) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true }); }
  catch { throw new Error('WebGL is not available in this browser, so the 360° viewer cannot start.'); }
  const ac = new AbortController(), { signal } = ac;
  let blobUrl, tex, geo, mat, raf = 0, alive = true, auto = false;
  let lon = 0, lat = 0, fov = 75;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 1100);
  const dom = renderer.domElement; dom.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:grab';
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); container.append(dom);

  const destroy = () => {
    alive = false; cancelAnimationFrame(raf); raf = 0; ac.abort(); ro.disconnect();
    tex?.dispose(); geo?.dispose(); mat?.dispose(); renderer.dispose(); renderer.forceContextLoss(); dom.remove();
    if (blobUrl) URL.revokeObjectURL(blobUrl);
  };
  const ro = new ResizeObserver(() => {
    const w = container.clientWidth || 1, h = container.clientHeight || 1;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); schedule();
  });
  ro.observe(container);

  try {
    const blob = await fetchBlob(url, onProgress); if (!alive) return null;
    blobUrl = URL.createObjectURL(blob);
    const img = new Image(); img.src = blobUrl;
    try { await img.decode(); } catch { throw new Error('This image could not be decoded by your browser.'); }
    if (!alive) return null;
    let source = img; const max = renderer.capabilities.maxTextureSize;
    if (img.naturalWidth > max) { // keep within GPU limits
      const c = document.createElement('canvas'); c.width = max; c.height = Math.round(max * img.naturalHeight / img.naturalWidth);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); source = c;
    }
    tex = new THREE.Texture(source); tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy(); tex.needsUpdate = true;
    geo = new THREE.SphereGeometry(500, 64, 40); geo.scale(-1, 1, 1); // inward-facing
    mat = new THREE.MeshBasicMaterial({ map: tex }); scene.add(new THREE.Mesh(geo, mat));
  } catch (e) { destroy(); throw e; }

  function frame() {
    raf = 0; if (!alive) return;
    if (auto) lon += 0.08;
    lat = Math.max(-85, Math.min(85, lat));
    const phi = THREE.MathUtils.degToRad(90 - lat), th = THREE.MathUtils.degToRad(lon);
    camera.fov = fov; camera.updateProjectionMatrix();
    camera.lookAt(500 * Math.sin(phi) * Math.cos(th), 500 * Math.cos(phi), 500 * Math.sin(phi) * Math.sin(th));
    renderer.render(scene, camera);
    if (auto) schedule();
  }
  function schedule() { if (!raf && alive) raf = requestAnimationFrame(frame); }

  const ptrs = new Map(); let pinch = 0;
  const clampFov = (v) => Math.max(30, Math.min(100, v));
  dom.addEventListener('pointerdown', (e) => { dom.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, e); dom.style.cursor = 'grabbing'; }, { signal });
  dom.addEventListener('pointermove', (e) => {
    const prev = ptrs.get(e.pointerId); if (!prev) return;
    ptrs.set(e.pointerId, e);
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      if (pinch) fov = clampFov(fov - (d - pinch) * 0.2); pinch = d;
    } else {
      const k = 0.12 * (fov / 75); lon -= (e.clientX - prev.clientX) * k; lat += (e.clientY - prev.clientY) * k;
    }
    schedule();
  }, { signal });
  const up = (e) => { ptrs.delete(e.pointerId); pinch = 0; dom.style.cursor = 'grab'; };
  dom.addEventListener('pointerup', up, { signal }); dom.addEventListener('pointercancel', up, { signal });
  dom.addEventListener('wheel', (e) => { e.preventDefault(); fov = clampFov(fov + e.deltaY * 0.05); schedule(); }, { passive: false, signal });
  container.addEventListener('keydown', (e) => {
    const m = { ArrowLeft: () => (lon -= 4), ArrowRight: () => (lon += 4), ArrowUp: () => (lat += 4), ArrowDown: () => (lat -= 4), '+': () => (fov = clampFov(fov - 6)), '=': () => (fov = clampFov(fov - 6)), '-': () => (fov = clampFov(fov + 6)) }[e.key];
    if (m) { e.preventDefault(); m(); schedule(); }
  }, { signal });
  ro.disconnect(); ro.observe(container); schedule();

  return {
    zoom: (d) => { fov = clampFov(fov - d); schedule(); },
    reset: () => { lon = 0; lat = 0; fov = 75; schedule(); },
    toggleAuto: () => { auto = !auto; schedule(); return auto; },
    destroy
  };
}
