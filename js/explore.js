import { initTheme } from './theme.js';
import { initNavbar } from './navbar.js';
import { $, CONFIG, card, listSubmissions, emptyState, skeletons } from './utils.js';
initNavbar(); initTheme('/assets/images/default-cover.webp');
const grid = $('#grid'), more = $('#more'), q = $('#q');
let all = [], shown = CONFIG.PAGE_SIZE;
function render() {
  const term = q.value.trim().toLowerCase();
  const list = all.filter((s) => s.title.toLowerCase().includes(term));
  if (!list.length) { grid.replaceChildren(emptyState(all.length ? 'No panoramas match your search.' : 'A world waiting to be shared.', all.length ? '' : 'No panoramas have been published yet.')); more.hidden = true; return; }
  grid.replaceChildren(...list.slice(0, shown).map((s) => card(s)));
  more.hidden = list.length <= shown;
}
q.addEventListener('input', () => { shown = CONFIG.PAGE_SIZE; render(); });
more.addEventListener('click', () => { shown += CONFIG.PAGE_SIZE; render(); });
(async () => {
  grid.replaceChildren(...skeletons(6));
  try { all = await listSubmissions(); render(); }
  catch (e) { grid.replaceChildren(emptyState('Could not load panoramas.', /index/i.test(e.message) ? 'A Firestore index is required. Open the browser console and follow the link, or deploy firestore.indexes.json.' : 'Firebase may be unavailable or not configured.')); console.error(e); }
})();
