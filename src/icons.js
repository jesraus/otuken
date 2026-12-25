// Ötüken - one icon set for the whole UI, all of it our own (owner 2026-12-22: "eski simgelerin hiç birinin kalmaması lazım"):
//  * units, buildings, techs, commands: painted pictures, assets/icons/img/<key>.webp (IMG_ICONS)
//  * signs of the bars and menus (envelope, gear, bell, lock ...): forged iron with turquoise enamel, modelled in
//    Blender like the logo; one small sheet assets/ui/simge.webp, shown by the classes .gd-<name> of style.css
import { UNITS, BUILDINGS, TECHS } from './data.js';
import { assetUrls } from './cdn.js';

const OK = /^[a-z0-9_-]+$/;
// the key of a sign -> its name on the forged sheet
const SIGNS = {
  'x-unknown': 'help', 'x-tech': 'tech', 'x-pop': 'users', 'x-ally': 'ally', 'x-lock': 'lock', 'x-buildings': 'fort', 'x-ageup': 'ageup', 'x-age': 'hour',
  'x-build': 'hammer', 'x-speed': 'speed', 'x-save': 'save', 'x-fullscreen': 'full', 'x-fullscreen-exit': 'full', 'x-flare': 'flare', 'x-chat': 'chat',
  'x-atk': 'swordup', 'x-armor': 'shield', 'x-hp': 'heart', 'x-range': 'range', 'x-stats': 'stats', 'x-quests': 'scroll', 'x-pause': 'pause', 'x-crown': 'crown', 'x-cargo': 'cargo',
  'n-tree': 'tree', 'n-berries': 'berry', 'n-deer': 'deer', 'n-fish': 'fish', 'n-bear': 'bear', 'n-wolf': 'wolf', 'm-home': 'home', 'm-settings': 'gear', 'm-continue': 'play',
};
// a forged sign (an empty svg box, so every size rule of .gi / .md-ico holds; the picture is its CSS background)
export const demir = (name, cls = 'gi') => `<svg class="${cls} gd gd-${name}" viewBox="0 0 24 24" aria-hidden="true"></svg>`;
const PIC = { 'u-genckraken': 'x-kraken' };   // (key -> another key whose picture it shows)

// the keys drawn as pictures (assets/icons/img/<key>.webp); every unit and building of data.js has one
export const IMG_ICONS = new Set([
  'u-villager', 'u-spearman', 'u-swordsman', 'u-archer', 'u-lightcav', 'u-heavyinf', 'u-crossbow', 'u-knight', 'u-ram',
  'u-catapult', 'u-musketeer', 'u-cannon', 'u-cuirassier', 'u-rifleman', 'u-artillery', 'u-longbow',
  'u-sharpshooter', 'u-bayonet', 'u-guardsman', 'u-healer', 'u-fishboat', 'u-transport', 'u-galley', 'u-galleon',
  'u-ironclad', 'u-alevkusu',
  // Turkish myth / steppe units : pictures rendered from their own 3D models
  'u-bozkurt', 'u-atliokcu', 'u-tepegoz', 'u-tugrul', 'u-evren', 'b-kazik', 'b-otuken',
  // (2026-12-14) the three Yeniçeri, the temple shamans; pictures rendered from the new unit models
  'u-yeniceri', 'u-atliyeniceri', 'u-karakam', 'u-baksi',
  // (2026-12-16) Oduncu / Madenci Köylü, rendered from their models
  'u-oduncu', 'u-madenci',
  // (2026-12-22) painted portrait tiles for everything; the commander, the woman villager, the resources
  'u-kumandan', 'u-villagerk', 
  // (2026-12-23, owner: "köylüler resmi, titanların ufak görselleri, geyik kurt ayı meyve çalısı") one hand, one light
  'u-borulu', 'u-alpatli', 'u-katafrakt', 'u-rumatesi', 'u-seriarbalet', 'u-atesmizrak', 'u-olumsuz', 'u-savasfili', 'u-berserker', 'u-huskarl', 'u-yilan',
  'u-bizans-kumandan', 'u-cin-kumandan', 'u-sasani-kumandan', 'u-viking-kumandan',
  'u-cin-tepegoz', 'u-cin-tugrul', 'u-cin-evren', 'u-sasani-tepegoz', 'u-sasani-tugrul', 'u-sasani-evren', 'u-bizans-tepegoz', 'u-bizans-tugrul', 'u-viking-tepegoz', 'u-viking-tugrul', 'u-viking-evren',
  'm-deer', 'm-wolf', 'm-bear', 'm-berries', 'm-tree', 'm-stone', 'm-gold', 'm-bor', 'm-yutpa', 'x-kraken', 'x-hazine', 'u-bizans-evren',
  'r-food', 'r-wood', 'r-stone', 'r-gold', 'r-bor', 'r-pop',
  'b-towncenter', 'b-house', 'b-farm', 'b-barracks', 'b-archery', 'b-stable', 'b-blacksmith', 'b-market', 'b-storage',
  'b-tower', 'b-wall', 'b-gate', 'b-university', 'b-castle', 'b-siege', 'b-lumbercamp',
  'b-minecamp', 'b-temple', 'b-academy', 'b-dock', 'b-bank', 'b-pasture',
  // command card (owner: "bu kısımdaki ikonlar da")
  'c-eco', 'c-mil', 'c-def', 'c-tra', 'x-stop', 'x-explore', 'x-delete', 'x-back', 'x-amove', 'x-patrol',
  'x-stance-aggr', 'x-stance-def', 'x-stance-hold', 'x-unload', 'x-trade', 'f-box', 'f-wedge', 'f-line',
  // building cards: age-up, town bell, rotate, move, the market's resources
  'c-ageup', 'c-cag', 'u-seckinokcu', 'u-ayinci', 'u-bizans-ayinci', 'u-cin-ayinci', 'u-sasani-ayinci', 'u-viking-ayinci', 'c-bell', 'c-rotate', 'c-move', 'c-food', 'c-wood', 'c-stone',
]);
// every tech has a picture
for (const k of Object.keys(TECHS)) IMG_ICONS.add('t-' + k);
// (the URL is taken when the markup is made: the CDN while it works, the host after a few CDN failures)
const imgSrc = key => assetUrls('icons/img/' + key + '.webp')[0];

// (owner: "oyundayken bu ikonların yüklendiğini görüyorum yavaş yavaş geliyorlar") a picture icon was only
// fetched the first time a panel showed it, so command cards filled in one by one. Once the menu is up, every picture
// icon (~170 files, ~1 MB) is fetched and decoded in the background, a few at a time; the Image objects are kept so the
// decoded pictures stay in memory. Same URL as ico() makes, so the panels then take them from the cache.
const preloaded = [];
export function preloadIcons() {
  if (typeof Image === 'undefined' || preloaded.length) return;
  const keys = [...IMG_ICONS]; let i = 0;
  const next = () => {
    for (let n = 0; n < 8 && i < keys.length; n++, i++) {
      const im = new Image(); im.decoding = 'async'; im.src = imgSrc(keys[i]); preloaded.push(im);
      if (im.decode) im.decode().catch(() => {});
    }
    if (i < keys.length) setTimeout(next, 40);
  };
  next();
}

// the markup of icon `key` (it is safe to put into innerHTML; toast() keeps exactly this markup)
export function ico(key, cls = '') {
  if (PIC[key]) key = PIC[key];
  if (!IMG_ICONS.has(key) || !OK.test(key)) return demir(SIGNS[key] || 'help', 'gi' + (cls ? ' ' + cls : ''));
  return `<img class="gi gi-img${cls ? ' ' + cls : ''}" src="${imgSrc(key)}" alt="" aria-hidden="true" draggable="false">`;
}
// matches the markup ico() makes, after HTML escaping (used to keep icons inside escaped text)
// an <img> icon is kept only with our own icon address (the pinned CDN or ./assets/icons/img/): text a
// player writes (chat, DMs, names) must never make another browser load an outside picture
export const ICO_ESCAPED_RE = /&lt;svg class=&quot;gi( [a-z0-9 -]+)?&quot; viewBox=&quot;0 0 24 24&quot; aria-hidden=&quot;true&quot;&gt;&lt;\/svg&gt;|&lt;img class=&quot;gi gi-img( [a-z0-9 -]+)?&quot; src=&quot;(?:https:\/\/cdn\.jsdelivr\.net\/gh\/flickrz\/otuken@[0-9a-f]{7,40}\/|\.\/)assets\/icons\/img\/[a-z0-9_-]+\.webp&quot; alt=&quot;&quot; aria-hidden=&quot;true&quot; draggable=&quot;false&quot;&gt;/g;
const unesc = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
// the game's own lines may begin with a sign written as an emoji (the text is the key of the translations): it is drawn as
// a forged icon, never in the system's emoji font (owner 2026-12-22: "eski simgelerin hiç birinin kalmaması lazım")
const MOJI = { '⛔': 'lock', '⚓': 'cargo', '⚔': 'swords', '🔁': 'speed', '🚩': 'flare', '🕊': 'ally', '⚠': 'bell', '⏸': 'pause', '▶': 'play', '🏅': 'trophy', '🏆': 'trophy', '☁': 'save', '💾': 'save',
  '⏳': 'hour', '⏱': 'hour', '✨': 'star', '✦': 'star', '👁': 'eye', '🤖': 'gear', '👤': 'user', '👑': 'crown', '👋': 'exit', '☠': 'skull', '✉': 'mail', '🔔': 'bell', '💬': 'chat', '📷': 'cam', '🔒': 'lock', '⚡': 'speed' };
const MOJI_RE = new RegExp('(' + Object.keys(MOJI).join('|') + ')\\uFE0F?', 'gu');
export const simgele = html => String(html).replace(MOJI_RE, (_, m) => demir(MOJI[m]));   // HTML in, HTML out
// plain text into a node, its signs as icons
export const simgeYaz = (node, text) => { const s = String(text); MOJI_RE.lastIndex = 0; if (MOJI_RE.test(s)) node.innerHTML = simgele(s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')); else node.textContent = s; return node; };
// escaped text in which our icons stay icons
export const keepIcons = escaped => simgele(String(escaped).replace(ICO_ESCAPED_RE, unesc));
// plain text without icon markup (for title attributes, aria labels, logs)
export const stripIcons = s => String(s).replace(/<svg class="gi[^]*?<\/svg>\s*/g, '').replace(/<img class="gi[^>]*>\s*/g, '');

export const RES_ICONS = { food: ico('r-food', 'res-food'), wood: ico('r-wood', 'res-wood'), stone: ico('r-stone', 'res-stone'), gold: ico('r-gold', 'res-gold'), bor: ico('r-bor', 'res-bor') };
export const CAT_ICONS = { eco: ico('c-eco'), mil: ico('c-mil'), def: ico('c-def'), tra: ico('c-tra') };
export const NATURE_ICONS = { tree: ico('m-tree'), stone: ico('m-stone'), gold: ico('m-gold'), bor: ico('m-bor'), berries: ico('m-berries'), deer: ico('m-deer'), wolf: ico('m-wolf'), bear: ico('m-bear'), fish: ico('n-fish') };

// the data's emoji icons become sprite icons (UI only: the simulation never reads `icon`)
let applied = false;
export function applyIcons() {
  if (applied) return; applied = true;
  // (no picture of its own yet: it borrows a near one until assets/icons/img has it)
  const own = (key, stand) => ico(IMG_ICONS.has(key) ? key : stand);
  for (const [k, d] of Object.entries(UNITS)) d.icon = k === 'ayinci' ? own('u-ayinci', 'u-karakam') : ico('u-' + k);
  for (const [k, d] of Object.entries(BUILDINGS)) d.icon = ico('b-' + k);
  for (const [k, d] of Object.entries(TECHS)) d.icon = ico('t-' + k);
}
