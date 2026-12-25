// The age-up choice (four blessings, at most two), the gods' one-time powers in the HUD and the civilization picker
// (owner 2026-12-22). The rules are in src/sim/kut.js; pictures: assets/cards/<id>.webp. DOM only.
import { BOONS, CIVS, CIV_IDS, POWERS, PICK_MAX, boonsOf, titanOf, ageName } from '../sim/kut.js';
import { UNITS } from '../data.js';
import { ico, IMG_ICONS } from '../icons.js';
import { assetUrls } from '../cdn.js';
import { tr } from '../i18n.js';

// the commander of a people: five different faces, the same men as the models (kumandan, sasani-kumandan, ...)
export const leaderIcon = (civ) => { const k = 'u-' + civ + '-kumandan'; return ico(IMG_ICONS.has(k) ? k : 'u-kumandan'); };

const el = (tag, cls = '', html = '') => { const n = document.createElement(tag); if (cls) n.className = cls; if (html) n.innerHTML = html; return n; };
// the painted picture of a card; emblem: its own small bronze medallion (every card has a different one)
export const cardArt = (id, emblem) => {
  const box = el(emblem ? 'i' : 'div', emblem ? 'kut-badge' : 'kut-art');
  const im = new Image(); im.decoding = 'async'; im.alt = ''; im.draggable = false; im.src = assetUrls('cards/' + (emblem ? 'amblem/' : '') + id + '.webp')[0];
  im.onerror = () => { im.remove(); box.classList.add('noart'); };
  box.append(im); return box;
};

// opens the choice for `age`; onGo(ids) starts the age-up. The match goes on behind it (it also runs in multiplayer).
export function ageChoice(ui, age, onGo) {
  ui.kutClose?.();
  const civ = ui.game?.players?.[ui._me()]?.civ || 'turk', picks = [];
  const o = el('div', 'kut-ov'), box = el('div', 'kut-box'); ui.kutEl = o; o.append(box); ui.root.classList.add('kut-acik');   // (the HUD steps aside: only the land and the four cards)
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
  box.append(el('div', 'kut-kicker', tr('Yeni çağ: {0}', tr(ageName(age, civ)))), el('h2', 'kut-title', tr('Güçlerini seç')),
    el('p', 'kut-sub', tr('Çağ atlayınca kazanacağın en fazla {0} özelliği seç. Bu seçim maç boyunca geçerli.', PICK_MAX)));
  const row = el('div', 'kut-cards'); box.append(row);
  const foot = el('div', 'kut-foot'), no = el('button', 'mbtn kut-no', tr('Vazgeç')), go = el('button', 'mbtn primary kut-go');
  const nodes = new Map();
  const paint = () => {
    for (const [id, n] of nodes) { const on = picks.includes(id); n.classList.toggle('on', on); n.classList.toggle('dim', !on && picks.length >= PICK_MAX); n.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    go.textContent = picks.length ? tr('Çağ atla ({0}/{1})', picks.length, PICK_MAX) : tr('Önce seçimini yap');
    go.disabled = !picks.length;
  };
  boonsOf(age, civ).forEach((b, i) => {
    const c = el('button', 'kut-card'); c.type = 'button'; c.style.setProperty('--i', String(i));
    c.append(cardArt(b.id), el('span', 'kut-who', tr(b.who)), el('b', 'kut-name', tr(b.name)), el('span', 'kut-desc', tr(b.desc)));
    c.append(el('i', 'kut-key', String(i + 1)), el('i', 'kut-tik', tr('Seçildi')));
    c.onclick = () => { const k = picks.indexOf(b.id); if (k >= 0) picks.splice(k, 1); else { if (picks.length >= PICK_MAX) picks.shift(); picks.push(b.id); } ui._click(); paint(); };
    nodes.set(b.id, c); row.append(c);
  });
  const close = () => { o.remove(); if (ui.kutEl === o) { ui.kutEl = ui.kutClose = null; ui.root.classList.remove('kut-acik'); } removeEventListener('keydown', key, true); };
  ui.kutClose = close;
  const start = () => { if (go.disabled) return; close(); if (onGo(picks.slice()) === false) ui.toast(tr('Çağ atlanamadı: kaynakların yetmiyor olabilir.'), 'bad'); else ui._click(); };
  const key = (e) => {
    if (!o.isConnected) { close(); return; }
    const n = +e.key;
    if (e.key === 'Escape') close(); else if (e.key === 'Enter') start(); else if (n >= 1 && n <= nodes.size) [...nodes.values()][n - 1].click(); else return;
    e.preventDefault(); e.stopPropagation();
  };
  addEventListener('keydown', key, true);
  no.type = go.type = 'button'; no.onclick = () => { ui._click(); close(); }; go.onclick = start;
  for (const t of ['mousedown', 'mouseup', 'click', 'contextmenu', 'wheel']) o.addEventListener(t, (e) => e.stopPropagation());
  o.addEventListener('mousedown', (e) => { if (e.target === o) close(); });
  foot.append(no, go); box.append(foot); paint(); ui.root.append(o);
  return o;
}

// the powers the player still has: round buttons over the command card. Click one, then the spot on the map.
export class PowerBar {
  constructor(ui) { this.ui = ui; this.el = el('div', 'kut-powers hidden'); this.sig = null; ui.hudEl.append(this.el); }
  refresh() {
    const g = this.ui.game, p = g && g.players[this.ui._me()], l = (p && !p.defeated && p.powers) || [];
    const sig = l.join(); if (sig === this.sig) return; this.sig = sig;
    this.el.innerHTML = ''; this.el.classList.toggle('hidden', !l.length);
    for (const id of l) {
      const P = POWERS[id]; if (!P) continue;
      const b = el('button', 'kut-power'); b.type = 'button'; b.append(cardArt(id, true)); b.setAttribute('aria-label', tr(P.name));
      b.onclick = () => { this.ui._click(); if (!P.help && this.ui.game.isPeace?.()) { this.ui.toast(tr('Barış süresinde saldırı gücü kullanılamaz.'), 'warn'); return; } this.ui.app.input?.startPower?.(id); };
      this.ui._tip(b, () => ({ name: tr(P.name), desc: tr(P.desc) + ' ' + tr('Bir kez kullanılır: tıkla, sonra haritada yeri seç.') }));
      this.el.append(b);
    }
  }
}

// the small flag of a people: its historical standard (assets/ui/bayrak.webp, the sheet of render/sancak.js), with the
// player's colour along the pole if `color` is given
const FLAGS = ['turk', 'bizans', 'cin', 'sasani', 'viking', 'random'];
export function civFlag(civ, color) {
  const i = Math.max(0, FLAGS.indexOf(FLAGS.includes(civ) ? civ : 'random')), c = typeof color === 'number' ? '#' + color.toString(16).padStart(6, '0') : /^#[0-9a-f]{3,8}$/i.test(color || '') ? color : '';
  return `<i class="civ-flag${c ? ' owned' : ''}" aria-hidden="true" style="--fx:${(i % 3) * 50}%;--fy:${((i / 3) | 0) * 100}%${c ? ';--fc:' + c : ''}"></i>`;
}
// what sets a people apart, in plain words: its gathering, its giants, its own soldiers
const GAIN = { food: 'Yiyecek', gold: 'Altın', stone: 'Taş' };
// the state each people stands for in the game's time (owner 2026-12-23: "Türkler ya da temsili bir boyun adını yaz")
const STATE = { turk: 'Göktürk Kağanlığı', bizans: 'Doğu Roma İmparatorluğu', cin: 'Tang Hanedanı', sasani: 'Sasani İmparatorluğu', viking: 'Kuzey Denizi boyları' };
const civGains = (c) => Object.keys(c.gather).map((r) => `${tr(GAIN[r])} +%${c.gather[r]}`);
const civMen = (c) => c.units.map((u) => tr(UNITS[u].name));
const civGiants = (id) => ['tepegoz', 'tugrul', 'evren'].map((t) => tr((titanOf(id, t) || [UNITS[t].name])[0]));
// civilization cards for the new game screen; `S.civ` holds the pick ('random' or an id of CIVS)
export function civPicker(S, click, voice) {
  const box = el('div', 'civ-pick'), info = el('div', 'civ-info'), row = el('div', 'civ-row');
  const paint = () => {
    row.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.civ === S.civ));
    const c = CIVS[S.civ]; info.innerHTML = c ? `<span class="civ-yuz">${leaderIcon(c.id)}</span><span class="civ-ad"><b>${tr(c.name)}</b><span>${tr(STATE[c.id])}</span></span><dl><dt>${tr('Kumandan')}</dt><dd>${tr(c.leader)}</dd><dt>${tr('Toplama hızı')}</dt><dd>${Object.keys(c.gather).map((r) => `${ico('r-' + r)}${tr(GAIN[r])} <b>+%${c.gather[r]}</b>`).join('  ')}</dd><dt>${tr('Özel askerler')}</dt><dd>${civMen(c).join(', ')}</dd><dt>${tr('Titanlar')}</dt><dd>${civGiants(c.id).join(', ')}</dd></dl>` : tr('Uygarlığın maç başında kura ile belli olur.');
  };
  if (!CIVS[S.civ]) S.civ = 'random';
  for (const id of ['random', ...CIV_IDS]) {
    const b = el('button', 'civ-b', `${civFlag(id)}<span>${tr(CIVS[id] ? CIVS[id].name : 'Rastgele')}</span>`); b.type = 'button'; b.dataset.civ = id;
    b.onclick = () => { click(); if (S.civ !== id && voice) voice(id); S.civ = id; paint(); }; row.append(b);
  }
  box.append(row, info); paint(); return box;
}
export const civOptions = () => [['random', tr('Rastgele uygarlık')], ...CIV_IDS.map((id) => [id, tr(CIVS[id].name)])];
export const civTitle = (id) => (CIVS[id] ? [...civGains(CIVS[id]), ...civMen(CIVS[id]), ...civGiants(id)].join(' · ') : '');
// the civilizations of a single player match: mine first, then different ones for the others
export function drawCivs(mine, n) {
  const pool = CIV_IDS.slice(); for (let i = pool.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const first = CIVS[mine] ? mine : pool[0], rest = pool.filter((c) => c !== first);
  return Array.from({ length: n }, (_, i) => (i ? rest[(i - 1) % rest.length] : first));
}
export { BOONS };
