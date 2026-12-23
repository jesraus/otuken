// Ötüken - the player's own colour: the ring round the portrait and the level on the card of the main menu
// (src/ui/menu3.js .kim). Kept per player in this browser; picked in Profil Ayarları.
import { tr } from '../i18n.js';

export const BANNER_COLORS = [
  { id: 'gok', name: 'Gök Mavisi', rgb: '45, 156, 170' },
  { id: 'kizil', name: 'Kızıl', rgb: '186, 48, 56' },
  { id: 'bordo', name: 'Bordo', rgb: '128, 34, 58' },
  { id: 'lacivert', name: 'Lacivert', rgb: '52, 88, 170' },
  { id: 'zumrut', name: 'Zümrüt', rgb: '36, 138, 94' },
  { id: 'mor', name: 'Mor', rgb: '122, 74, 172' },
  { id: 'gece', name: 'Gece', rgb: '92, 102, 116' },
  { id: 'fildisi', name: 'Fildişi', rgb: '196, 184, 156' },
];
const KEY = 'otuken.banner', DEF = 'gok';
const known = (id) => BANNER_COLORS.some((x) => x.id === id);
const readAll = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } };

// -> {c} for the player (uid) in this browser
export function getBanner(uid) { const b = readAll()[uid || '-']; return { c: b && known(b.c) ? b.c : DEF }; }
export const colorOf = (uid) => { const { c } = getBanner(uid); return BANNER_COLORS.find((x) => x.id === c); };
export function setBanner(uid, b) {
  const v = { c: known(b.c) ? b.c : DEF };
  try { const all = readAll(); all[uid || '-'] = v; localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) { /* not kept: still shown this session */ }
  try { window.dispatchEvent(new CustomEvent('otuken-banner', { detail: v })); } catch (e) { /* ignore */ }
  return v;
}

// ---- the picker (Profil Ayarları) ----  opts = { uid }
export function bannerPicker(opts) {
  const row = document.createElement('div'); row.className = 'bn-row';
  const draw = () => { const { c } = getBanner(opts.uid); for (const b of row.children) b.classList.toggle('on', b.dataset.id === c); };
  for (const c of BANNER_COLORS) {
    const b = document.createElement('button'); b.className = 'bn-sw'; b.type = 'button'; b.dataset.id = c.id; b.title = tr(c.name); b.setAttribute('aria-label', tr(c.name));
    b.style.setProperty('--sw', 'rgb(' + c.rgb + ')');
    b.onclick = () => { setBanner(opts.uid, { c: c.id }); draw(); };
    row.append(b);
  }
  draw();
  return row;
}

export default { BANNER_COLORS, getBanner, setBanner, colorOf, bannerPicker };
