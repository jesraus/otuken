// Battle tactics in the HUD and the serpents' caves on the selection panel (owner 2026-12-22). The rules are in
// src/sim/tactics.js and src/sim/lair.js; this file only shows them and passes the player's order on. DOM only.
import { TACTICS, TACTIC_IDS, KINDS, tacCheck, tacOf, tacTech } from '../sim/tactics.js';
import { LAIRS, LAIR_MEN, LAIR_PAY, SERPENTS, lairGuard, lairMen, lairNeed, lairWhy } from '../sim/lair.js';
import { BUILDINGS, UNITS } from '../data.js';
import { ico, demir } from '../icons.js';
import { tr } from '../i18n.js';

const el = (tag, cls = '', html = '') => { const n = document.createElement(tag); if (cls) n.className = cls; if (html) n.innerHTML = html; return n; };

// ---------- the shapes, seen from above, the enemy at the top: gold = foot, turquoise = archers, cream = riders ----------
const LOCK = demir('lock', 'tac-lock');
const needText = (T) => Object.keys(T.need).map((k) => (k === 'hero' ? tr('kumandan') : `${T.need[k]} ${tr(KINDS[k])}`)).join(', ');

// the strip over the command card while soldiers are selected: a click orders the tactic, a dim one says what it lacks
export class TacticBar {
  constructor(ui, host) { this.ui = ui; this.el = el('div', 'tac-bar hidden'); this.sig = ''; this.nodes = new Map(); host.append(this.el); }
  _men() { const g = this.ui.game, me = this.ui._me(); return (this.ui.sel || []).map((id) => g.entities.get(id)).filter((u) => u && u.kind === 'unit' && !u.dead && u.owner === me && UNITS[u.type] && UNITS[u.type].atk > 0 && UNITS[u.type].cls !== 'civil'); }
  refresh() {
    const g = this.ui.game, me = this.ui._me(), p = g && g.players[me], us = p && !p.defeated && !p.spectator ? this._men() : [];
    const list = us.length > 1 || (us.length && us[0].tac) ? TACTIC_IDS.filter((id) => TACTICS[id].age <= p.age) : [];
    const sig = list.join(); if (sig !== this.sig) { this.sig = sig; this._build(list); }
    if (!list.length) return;
    const now = us.find((u) => tacOf(g, u));
    for (const id of list) {
      const n = this.nodes.get(id), c = tacCheck(g, me, id, us), on = !!now && now.tac === id; n.c = c;
      const lack = c.why === 'men' ? Object.keys(c.have).find((k) => c.have[k][0] < c.have[k][1]) : '';
      const st = on ? 'on' : c.why || 'ok', txt = on ? Math.ceil(now.tacT - g.time) + ' sn' : c.why === 'wait' ? Math.ceil(c.wait) + ' sn' : lack ? (lack === 'hero' ? '0/1' : `${c.have[lack][0]}/${c.have[lack][1]}`) : '';
      if (n.st !== st) { n.st = st; n.b.dataset.st = st; n.b.setAttribute('aria-disabled', st === 'ok' ? 'false' : 'true'); }
      if (n.txt !== txt) { n.txt = txt; n.t.textContent = txt; }
    }
  }
  _build(list) {
    this.el.innerHTML = ''; this.nodes.clear(); this.el.classList.toggle('hidden', !list.length); if (!list.length) return;
    this.el.append(el('span', 'tac-h', tr('Taktikler')));
    for (const id of list) {
      const b = el('button', 'tac-b', ico('t-t_' + id, 'tac-img') + LOCK), t = el('i', 'tac-t'), T = TACTICS[id]; b.type = 'button'; b.append(t); b.setAttribute('aria-label', tr(T.name));
      b.onclick = () => this.order(id); this.ui._tip(b, () => this._tip(id)); this.nodes.set(id, { b, t, st: '', txt: null }); this.el.append(b);
    }
  }
  _lack(id, c) {
    if (c.why === 'tech') return tr('Önce Askeri Okul’da araştır.');
    if (c.why === 'wait') return tr('Ordu dinleniyor: {0} saniye sonra yeniden kullanılır.', Math.ceil(c.wait));
    if (c.why !== 'men') return '';
    return tr('Eksik: {0}', Object.keys(c.have).filter((k) => c.have[k][0] < c.have[k][1]).map((k) => (k === 'hero' ? tr('kumandan') : `${c.have[k][1] - c.have[k][0]} ${tr(KINDS[k])}`)).join(', '));
  }
  _tip(id) {
    const T = TACTICS[id], c = this.nodes.get(id)?.c, bad = c ? this._lack(id, c) : '';
    const have = c && c.why !== 'tech' ? Object.keys(c.have).map((k) => `<span class="${c.have[k][0] >= c.have[k][1] ? 'ok' : 'no'}">${k === 'hero' ? tr('kumandan') : tr(KINDS[k])} <b>${c.have[k][0]}/${c.have[k][1]}</b></span>`).join('') : '';
    return { name: tr(T.name), desc: tr(T.desc), extraHtml: `<div class="tac-need">${tr('Gereken')}: ${needText(T)}</div>${have ? `<div class="tac-have">${have}</div>` : ''}${bad ? `<div class="tac-bad">${bad}</div>` : ''}` };
  }
  order(id) {
    const ui = this.ui, g = ui.game, c = tacCheck(g, ui._me(), id, this._men());
    if (!c.ok) { ui.toast(`${tr(TACTICS[id].name)}: ${this._lack(id, c)}`, 'warn'); ui.app.audio?.ui?.('error'); return; }
    ui._click(); if (g.cmdTactic(this._men().map((u) => u.id), id) === false) ui.app.audio?.ui?.('error');
  }
}

// ---------- the caves ----------
const CAVE = demir('cave');
const SNAKE = ico('m-yutpa');
const KRAKEN = ico('x-kraken'), CHEST = ico('x-hazine');   // (the sea's own pair: src/sim/kraken.js)
export const lairDef = (type) => (LAIRS[type] ? { name: LAIRS[type].name, desc: LAIRS[type].desc, icon: LAIRS[type].sea ? CHEST : CAVE } : null);
export const serpentDef = (type) => (SERPENTS[type] ? SERPENTS[type].sea ? { name: SERPENTS[type].name, icon: KRAKEN, res: 'food', desc: 'Denizin dibindeki dev. Batık hazineyi bekler. Yaklaşan balıkçı teknesini tek vuruşta batırır. Ağır vurur ama yavaştır: yenmek için 15-20 savaş gemisi gerekir, çoğu da batar.' } : { name: SERPENTS[type].name, icon: SNAKE, res: 'food', desc: 'Yeraltının dev yılanı. Mağarasını bekler, uzağa gitmez. Yenilirse mağara ele geçirilebilir.' } : null);
const goods = (r) => Object.keys(r).map((k) => `<span>${ico('r-' + k)} <b>${r[k]}</b></span>`).join(' ');
// { f: 0..1 of the bar, text, html } for the panel of a selected cave
export function lairPanel(ui, e) {
  if (LAIRS[e.type].sea) return hoardPanel(ui, e);
  const LAIR_HOLD = lairNeed(e).hold;
  const g = ui.game, me = ui._me(), L = LAIRS[e.type], p = g.players[me], n = lairMen(g, e), why = lairWhy(g, e, me, n), b = lairGuard(g, e), mine = n[me] || { men: 0, hero: 0 };
  const own = e.holder >= 0 ? g.players[e.holder] : null, line = (ok, t) => `<span class="lair-${ok ? 'ok' : 'no'}">${ok ? '✓' : '✗'} ${t}</span>`;
  const text = own ? (e.holder === me ? tr('Mağara senin') : tr('Sahibi: {0}', ui._pname(e.holder))) : e.by >= 0 ? tr('Karakol kuruluyor: {0}/{1} sn', e.cap, LAIR_HOLD) : tr('Sahipsiz');
  const gain = `<div class="lair-gain"><span>${tr('İlk alana')} ${goods(L.first)}</span><span>${tr('{0} saniyede bir', LAIR_PAY)} ${goods(L.pay)}</span></div>`, out = [];
  if (why !== 'own') out.push(line(p && p.age >= L.age, tr('{0}. çağ', L.age + 1)), line(!b, b ? tr('{0} yenilmeli (%{1})', tr(L.guard), Math.ceil(b.hp / b.maxHp * 100)) : tr('{0} yenildi', tr(L.guard))),
    line(!!mine.hero, mine.hero ? tr('Kumandan burada') : tr('Kumandanını getir: mağarayı yalnız o alabilir')), line(mine.men >= LAIR_MEN, tr('{0}/{1} asker', Math.min(99, mine.men), LAIR_MEN)), line(why !== 'foe', why !== 'foe' ? tr('Çevrede düşman yok') : tr('Düşmanı uzaklaştır')), ...(why === 'post' ? [line(false, tr('Düşman karakolunu yık'))] : []), ...(why === 'cost' ? [line(false, tr('Karakol için {0}', goods(BUILDINGS.karakol.cost)))] : []), `<span class="lair-hint">${tr('Kumandan {0} saniyede kurar', LAIR_HOLD)}</span>`);
  return { f: own ? 1 : e.cap / LAIR_HOLD, text, html: gain + (out.length ? `<div class="lair-need">${out.join('')}</div>` : '') };
}
// the sunken treasure: taken once, by warships
function hoardPanel(ui, e) {
  const g = ui.game, me = ui._me(), L = LAIRS[e.type], q = lairNeed(e), n = lairMen(g, e), why = lairWhy(g, e, me, n), b = lairGuard(g, e), men = (n[me] || { men: 0 }).men;
  const line = (ok, t) => `<span class="lair-${ok ? 'ok' : 'no'}">${ok ? '✓' : '✗'} ${t}</span>`, out = [];
  const text = e.won ? (e.holder === me ? tr('Hazine senin') : e.holder >= 0 ? tr('Hazineyi alan: {0}', ui._pname(e.holder)) : tr('Hazine alındı')) : e.by >= 0 ? tr('Hazine yükleniyor: {0}/{1} sn', e.cap, q.hold) : tr('Sahipsiz');
  if (!e.won) out.push(line(!b, b ? tr('{0} yenilmeli (%{1})', tr(L.guard), Math.ceil(b.hp / b.maxHp * 100)) : tr('{0} yenildi', tr(L.guard))),
    line(men >= q.men, tr('{0}/{1} savaş gemisi', Math.min(99, men), q.men)), line(why !== 'foe', why !== 'foe' ? tr('Çevrede düşman yok') : tr('Düşmanı uzaklaştır')), `<span class="lair-hint">${tr('Sonra {0} saniye bekle', q.hold)}</span>`);
  return { f: e.won ? 1 : e.cap / q.hold, text, html: `<div class="lair-gain"><span>${tr('Hazine')} ${goods(L.first)}</span></div>` + (out.length ? `<div class="lair-need">${out.join('')}</div>` : '') };
}
// the messages of both; called once per match by UI (on: its own listener helper)
export function bindWar(ui, on) {
  const me = () => ui._me(), nm = (id) => ui._pname(id), side = (id) => id === me() || ui._ally(me(), id);
  on('lairTry', ({ e, owner }) => {
    const L = LAIRS[e.type], LAIR_HOLD = lairNeed(e).hold;
    if (L.sea) { ui.toast(owner === me() ? tr('Hazine gemilerine yükleniyor: {0} saniye batığın yanında kal.', LAIR_HOLD) : side(owner) ? tr('Müttefikin {0} hazineyi yüklüyor.', nm(owner)) : tr('{0} hazineyi yüklüyor, durdur!', nm(owner)), side(owner) ? 'info' : 'bad', e.x, e.z); return; }
    if (owner === me()) ui.toast(tr('Kumandan {0} için karakol kuruyor: {1} saniye yerini koru.', tr(L.name), LAIR_HOLD), 'info', e.x, e.z);
    else if (e.holder >= 0 && side(e.holder)) { ui.toast(tr('{0} saldırı altında, düşman ele geçiriyor!', tr(L.name)), 'bad', e.x, e.z); ui.pings.push({ x: e.x, z: e.z, t: performance.now(), big: true }); }
  });
  on('lairNo', ({ e, owner }) => { if (owner === me()) ui.hint('lair', tr('Mağarayı yalnız kumandan alabilir: askerlerinle birlikte onu da gönder.'), 'warn', 4); });
  on('lair', ({ e, was, owner, first, post }) => {
    const L = LAIRS[e.type], n = tr(L.name);
    if (owner < 0) { if (post) ui.toast(was === me() ? tr('Karakol yıkıldı: {0} yeniden boşta.', n) : tr('{0} yeniden boşta.', n), was === me() ? 'bad' : 'info', e.x, e.z); return; }
    if (L.sea) { ui.toast(owner === me() ? `${CHEST} ${tr('Batık hazine senin!')} ${goods(L.first)}` : tr('Batık hazineyi {0} aldı.', nm(owner)), side(owner) ? 'good' : 'bad', e.x, e.z); return; }
    if (owner === me()) { ui.toast(`${CAVE} ${tr('{0} artık senin.', n)}${first ? ' ' + goods(L.first) : ''}`, 'good', e.x, e.z); }
    else if (side(owner)) ui.toast(tr('{0} müttefikin {1} tarafından alındı.', n, nm(owner)), 'good', e.x, e.z);
    else ui.toast(was === me() ? tr('{0} elinden gitti: {1} aldı.', n, nm(owner)) : tr('{0} artık {1} elinde.', n, nm(owner)), 'bad', e.x, e.z);
  });
  let risen = -99;
  on('krakenRise', ({ e, ids }) => {   // it rises against your ships: said once in a while, not at every blow
    const g = ui.game, t = performance.now() / 1000; if (t - risen < 25 || !ids.some((id) => { const u = g.entities.get(id); return u && u.owner === me(); })) return;
    risen = t; ui.toast(`${KRAKEN} ${tr('Kraken gemilerine saldırıyor!')}`, 'bad', e.x, e.z); ui.pings.push({ x: e.x, z: e.z, t: performance.now(), big: true });
  });
  on('serpentFall', ({ e, owner }) => { if (SERPENTS[e.type].sea) { ui.toast(`${KRAKEN} ${owner >= 0 && side(owner) ? tr('Kraken yenildi! Hazineyi almak için {0} savaş gemisiyle batığın yanında bekle.', LAIRS[e.type].men) : tr('Kraken yenildi, hazine sahipsiz kaldı.')}`, 'good', e.x, e.z); return; } if (owner >= 0 && side(owner)) ui.toast(tr('{0} yenildi. Mağarayı almak için kumandanın ve {1} askerinle önünde bekle.', tr(SERPENTS[e.type].name), LAIR_MEN), 'good', e.x, e.z); });
  on('tactic', ({ id, owner, x, z, n }) => { if (owner === me()) ui.toast(tr('{0}: {1} asker düzene giriyor.', tr(TACTICS[id].name), n), 'info', x, z); });
}
// caves on the minimap: a small arch in the colour of its holder
export function lairDots(ctx, g, k, hex, seen) {
  for (const e of g.lairs || []) {
    if (!seen(e)) continue;
    const x = e.x * k, y = e.z * k, r = Math.max(4, 3 * k);
    if (LAIRS[e.type].sea) {   // the treasure: a small golden chest, dull once it is empty
      ctx.lineWidth = 1.2; ctx.strokeStyle = '#1a1626'; ctx.fillStyle = e.won ? '#8d8a99' : '#f0b53a'; ctx.beginPath(); ctx.rect(x - r, y - r * .1, r * 2, r); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - r, y - r * .1); ctx.quadraticCurveTo(x - r, y - r, x, y - r); ctx.quadraticCurveTo(x + r, y - r, x + r, y - r * .1); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#1a1626'; ctx.fillRect(x - r * .2, y - r * .3, r * .4, r * .55); continue;
    }
    ctx.beginPath(); ctx.moveTo(x - r, y + r * .8); ctx.quadraticCurveTo(x - r, y - r, x, y - r); ctx.quadraticCurveTo(x + r, y - r, x + r, y + r * .8); ctx.closePath();
    ctx.fillStyle = e.holder >= 0 ? hex(e.holder) : '#8d8a99'; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = '#1a1626'; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y + r * .8, r * .42, Math.PI, 0); ctx.fillStyle = '#14101f'; ctx.fill();
  }
}
export { tacTech };
