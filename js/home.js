import { initTheme } from './theme.js';
import { initNavbar } from './navbar.js';
import { $, card, listSubmissions, emptyState, skeletons, el } from './utils.js';
initNavbar(); initTheme('/assets/images/default-cover.webp');
(async () => {
  const feat = $('#featuredBox'), rec = $('#recent'); rec.replaceChildren(...skeletons(3));
  try {
    const list = await listSubmissions(7);
    if (!list.length) { const e = emptyState('A world waiting to be shared.', 'No panoramas have been published yet.', el('a', { class: 'btn primary', href: '/upload.html' }, 'Share your sphere')); feat.replaceChildren(e); rec.replaceChildren(); $('#recentSec').hidden = true; return; }
    feat.replaceChildren(card(list[0], true)); rec.replaceChildren(...list.slice(1).map((s) => card(s)));
    $('#recentSec').hidden = list.length < 2;
  } catch { feat.replaceChildren(emptyState('Could not load panoramas.', 'Firebase may be unavailable or not configured.')); rec.replaceChildren(); }
})();
