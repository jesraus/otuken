// Battle tactics in the HUD and the serpents' caves on the selection panel (owner 2026-12-22). The rules are in
// src/sim/tactics.js and src/sim/lair.js; this file only shows them and passes the player's order on. DOM only.
import { TACTICS, TACTIC_IDS, KINDS, tacCheck, tacOf, tacTech } from '../sim/tactics.js';
import { LAIRS, SERPENTS, lairGuard, lairMen, lairNeed, lairWhy } from '../sim/lair.js';
import { UNITS } from '../data.js';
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
export const serpentDef = (type) => (SERPENTS[type] ? SERPENTS[type].sea ? { name: SERPENTS[type].name, icon: KRAKEN, res: 'food', desc: 'Denizin dibindeki dev. Batık hazineyi bekler. Yaklaşan balıkçı teknesini tek vuruşta batırır. Ağır vurur ama yavaştır: yenmek için 15-20 savaş gemisi gerekir, çoğu da batar.' } : { name: SERPENTS[type].name, icon: SNAKE, res: 'food', desc: 'Yeraltının dev yılanı. Mağarasını bekler, uzağa gitmez. Yenilirse mağarasındaki hazine alınabilir.' } : null);
const goods = (r) => Object.keys(r).map((k) => `<span>${ico('r-' + k)} <b>${r[k]}</b></span>`).join(' ');
// { f: 0..1 of the bar, text, html } for the panel of a selected treasure (a cave, or the wreck at sea)
export function lairPanel(ui, e) {
  const g = ui.game, me = ui._me(), L = LAIRS[e.type], q = lairNeed(e), p = g.players[me], n = lairMen(g, e), why = lairWhy(g, e, me, n), b = lairGuard(g, e), mine = n[me] || { men: 0, hero: 0 };
  const line = (ok, t) => `<span class="lair-${ok ? 'ok' : 'no'}">${ok ? '✓' : '✗'} ${t}</span>`, out = [];
  const text = e.won ? (e.holder === me ? tr('Hazine senin') : tr('Hazineyi alan: {0}', ui._pname(e.holder))) : e.by >= 0 ? (L.sea ? tr('Hazine yükleniyor: {0}/{1} sn', e.cap, q.hold) : tr('Hazine çıkarılıyor: {0}/{1} sn', e.cap, q.hold)) : tr('Sahipsiz');
  if (!e.won) {
    if (!L.sea) out.push(line(p && p.age >= L.age, tr('{0}. çağ', L.age + 1)));
    out.push(line(!b, b ? tr('{0} yenilmeli (%{1})', tr(L.guard), Math.ceil(b.hp / b.maxHp * 100)) : tr('{0} yenildi', tr(L.guard))));
    if (L.sea) out.push(line(mine.men >= q.men, mine.men ? tr('Gemin hazinenin yanında') : tr('Bir gemini hazinenin yanına getir')));
    else out.push(line(!!mine.hero, mine.hero ? tr('Kumandan burada') : tr('Kumandanını mağaranın önüne getir')));
    out.push(line(why !== 'foe', why !== 'foe' ? tr('Çevrede düşman yok') : tr('Düşmanı uzaklaştır')), `<span class="lair-hint">${tr('Sonra {0} saniye bekle', q.hold)}</span>`);
  }
  return { f: e.won ? 1 : e.cap / q.hold, text, html: `<div class="lair-gain"><span>${tr('Hazine')} ${goods(L.first)}</span>${L.yilan ? `<span>${ico('u-yilan')} <b>${tr('{0} yılan asker izni', L.yilan)}</b></span>` : ''}</div>` + (out.length ? `<div class="lair-need">${out.join('')}</div>` : '') };
}
// the messages of both; called once per match by UI (on: its own listener helper)
export function bindWar(ui, on) {
  const me = () => ui._me(), nm = (id) => ui._pname(id), side = (id) => id === me() || ui._ally(me(), id);
  on('lairTry', ({ e, owner }) => {
    const L = LAIRS[e.type], s = lairNeed(e).hold, mine = owner === me();
    if (mine) ui.toast(L.sea ? tr('Hazine gemilerine yükleniyor: {0} saniye batığın yanında kal.', s) : tr('Kumandan mağaradaki hazineyi çıkarıyor: {0} saniye yerini koru.', s), 'info', e.x, e.z);
    else ui.toast(side(owner) ? tr('Müttefikin {0} hazineyi alıyor.', nm(owner)) : tr('{0} hazineyi alıyor, durdur!', nm(owner)), side(owner) ? 'info' : 'bad', e.x, e.z);
  });
  on('lairNo', ({ e, owner }) => { if (owner === me()) ui.hint('lair', tr('Mağaradaki hazineyi kumandan çıkarır: onu da gönder.'), 'warn', 4); });
  on('lair', ({ e, owner }) => {   // carried off: what was in it is in the stores now, and it is said large; the numbers above light up
    const L = LAIRS[e.type], n = tr(L.name), icon = L.sea ? CHEST : CAVE;
    if (owner !== me()) { ui.toast(tr('{0}: hazineyi {1} aldı.', n, nm(owner)), side(owner) ? 'good' : 'bad', e.x, e.z); return; }
    ui.toast(`${icon} ${tr('Hazine senin!')} ${Object.keys(L.first).map((k) => `${ico('r-' + k)} ${L.first[k]}`).join(' ')}`, 'good', e.x, e.z);
    const box = document.createElement('div'); box.className = 'odul'; box.innerHTML = `<div class="odul-b">${icon}<b>${tr('Hazine senin!')}</b></div><div class="odul-k">${Object.keys(L.first).map((k) => `<span>${ico('r-' + k)}<b>+${L.first[k]}</b></span>`).join('')}</div><small>${tr('Kaynaklarına eklendi')}</small>${L.yilan ? `<div class="odul-y">${ico('u-yilan')}<span>${tr('{0} köylünü yılan askere çevirebilirsin: köylü seç, Yılan Askere Çevir düğmesine bas.', L.yilan)}</span></div>` : ''}`;
    document.querySelectorAll('.odul').forEach((o) => o.remove()); document.getElementById('ui').append(box); setTimeout(() => box.remove(), L.yilan ? 8000 : 5200);
    for (const k in L.first) { const r = ui.resEls?.[k]?.closest?.('.res') || ui.resEls?.[k]; if (r?.classList) { r.classList.remove('kazanc'); void r.offsetWidth; r.classList.add('kazanc'); setTimeout(() => r.classList.remove('kazanc'), 2600); } }
  });
  let risen = -99;
  on('krakenRise', ({ e, ids }) => {   // it rises against your ships: said once in a while, not at every blow
    const g = ui.game, t = performance.now() / 1000; if (t - risen < 25 || !ids.some((id) => { const u = g.entities.get(id); return u && u.owner === me(); })) return;
    risen = t; ui.toast(`${KRAKEN} ${tr('Kraken gemilerine saldırıyor!')}`, 'bad', e.x, e.z); ui.pings.push({ x: e.x, z: e.z, t: performance.now(), big: true });
  });
  on('serpentFall', ({ e, owner }) => { if (SERPENTS[e.type].sea) { ui.toast(`${KRAKEN} ${owner >= 0 && side(owner) ? tr('Kraken yenildi! Hazineyi almak için herhangi bir gemini batığın yanına gönder.') : tr('Kraken yenildi, hazine sahipsiz kaldı.')}`, 'good', e.x, e.z); return; } if (owner >= 0 && side(owner)) ui.toast(tr('{0} yenildi. Hazineyi almak için kumandanını mağaranın önüne gönder.', tr(SERPENTS[e.type].name)), 'good', e.x, e.z); });
  on('tactic', ({ id, owner, x, z, n }) => { if (owner === me()) ui.toast(tr('{0}: {1} asker düzene giriyor.', tr(TACTICS[id].name), n), 'info', x, z); });
}
// caves on the minimap: a small golden arch, until the treasure in it is taken
export function lairDots(ctx, g, k, hex, seen) {
  for (const e of g.lairs || []) {
    if (e.won || !seen(e)) continue;
    const x = e.x * k, y = e.z * k, r = Math.max(4, 3 * k);
    if (LAIRS[e.type].sea) {   // the treasure: a small golden chest
      ctx.lineWidth = 1.2; ctx.strokeStyle = '#1a1626'; ctx.fillStyle = '#f0b53a'; ctx.beginPath(); ctx.rect(x - r, y - r * .1, r * 2, r); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - r, y - r * .1); ctx.quadraticCurveTo(x - r, y - r, x, y - r); ctx.quadraticCurveTo(x + r, y - r, x + r, y - r * .1); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#1a1626'; ctx.fillRect(x - r * .2, y - r * .3, r * .4, r * .55); continue;
    }
    ctx.beginPath(); ctx.moveTo(x - r, y + r * .8); ctx.quadraticCurveTo(x - r, y - r, x, y - r); ctx.quadraticCurveTo(x + r, y - r, x + r, y + r * .8); ctx.closePath();
    ctx.fillStyle = '#d9a441'; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = '#1a1626'; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y + r * .8, r * .42, Math.PI, 0); ctx.fillStyle = '#14101f'; ctx.fill();
  }
}
export { tacTech };
