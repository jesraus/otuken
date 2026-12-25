// The serpents' caves on the selection panel (owner 2026-12-22). The rules are in
// src/sim/lair.js; this file only shows them and passes the player's order on. DOM only.
import { LAIRS, SERPENTS, lairGuard, lairMen, lairNeed, lairWhy } from '../sim/lair.js';
import { UNITS } from '../data.js';
import { ico, demir } from '../icons.js';
import { tr } from '../i18n.js';

const el = (tag, cls = '', html = '') => { const n = document.createElement(tag); if (cls) n.className = cls; if (html) n.innerHTML = html; return n; };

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
  on('krakenOurs', ({ e, owner }) => { if (owner === me()) { ui.toast(`${KRAKEN} ${tr('Genç Kraken emrine girdi! Onu seçip denizde istediğin yere gönder.')}`, 'good', e.x, e.z); ui.pings.push({ x: e.x, z: e.z, t: performance.now(), big: true }); } else if (side(owner)) ui.toast(tr('{0}: genç bir Kraken emrine girdi.', nm(owner)), 'good', e.x, e.z); });
  let risen = -99;
  on('krakenRise', ({ e, ids }) => {   // it rises against your ships: said once in a while, not at every blow
    const g = ui.game, t = performance.now() / 1000; if (t - risen < 25 || !ids.some((id) => { const u = g.entities.get(id); return u && u.owner === me(); })) return;
    risen = t; ui.toast(`${KRAKEN} ${tr('Kraken gemilerine saldırıyor!')}`, 'bad', e.x, e.z); ui.pings.push({ x: e.x, z: e.z, t: performance.now(), big: true });
  });
  on('serpentFall', ({ e, owner }) => { if (SERPENTS[e.type].sea) { ui.toast(`${KRAKEN} ${owner >= 0 && side(owner) ? tr('Kraken yenildi! Hazineyi almak için herhangi bir gemini batığın yanına gönder.') : tr('Kraken yenildi, hazine sahipsiz kaldı.')}`, 'good', e.x, e.z); return; } if (owner >= 0 && side(owner)) ui.toast(tr('{0} yenildi. Hazineyi almak için kumandanını mağaranın önüne gönder.', tr(SERPENTS[e.type].name)), 'good', e.x, e.z); });
}
// the treasures on the minimap, from the first minute on, also where nobody has been yet (owner 2026-12-25: they were hard to find):
// a dark coin with a golden rim, a cave's mouth or a chest on it, and a ring that spreads slowly. Returns how many are left
const coins = {};
function coin(sea, far) {
  const key = (sea ? 's' : 'c') + (far ? 1 : 0); if (coins[key]) return coins[key];
  const c = coins[key] = document.createElement('canvas'), S = c.width = c.height = 72, x = c.getContext('2d'), gold = far ? '#c79a45' : '#ffd257', M = S / 2;
  x.fillStyle = 'rgba(6,8,12,.55)'; x.beginPath(); x.arc(M, M + 2, 32, 0, 7); x.fill();
  let q = x.createLinearGradient(0, 8, 0, 64); q.addColorStop(0, far ? '#dcb873' : '#fff0b8'); q.addColorStop(.5, gold); q.addColorStop(1, '#7a4f17'); x.fillStyle = q; x.beginPath(); x.arc(M, M, 30, 0, 7); x.fill();
  q = x.createRadialGradient(M, M - 8, 4, M, M, 26); q.addColorStop(0, '#2f4450'); q.addColorStop(1, '#0d161d'); x.fillStyle = q; x.beginPath(); x.arc(M, M, 24, 0, 7); x.fill();
  x.fillStyle = gold; x.strokeStyle = '#1b1208'; x.lineWidth = 2.4; x.lineJoin = 'round';
  if (sea) { x.beginPath(); x.moveTo(20, 35); x.quadraticCurveTo(20, 21, 36, 21); x.quadraticCurveTo(52, 21, 52, 35); x.closePath(); x.fill(); x.stroke(); x.beginPath(); x.rect(20, 35, 32, 16); x.fill(); x.stroke(); x.fillStyle = '#1b1208'; x.fillRect(32.500, 31, 7, 10); }
  else { x.beginPath(); x.moveTo(17, 51); x.quadraticCurveTo(18, 30, 27, 25); x.lineTo(35, 18); x.lineTo(45, 25); x.quadraticCurveTo(54, 32, 55, 51); x.closePath(); x.fill(); x.stroke(); x.fillStyle = '#120c06'; x.beginPath(); x.moveTo(27, 51); x.quadraticCurveTo(27, 33, 36, 33); x.quadraticCurveTo(45, 33, 45, 51); x.closePath(); x.fill(); }
  return c;
}
export function lairDots(ctx, g, k, hex, seen) {
  let n = 0; const now = performance.now() / 2600;
  for (const e of g.lairs || []) {
    if (e.won) continue;
    const x = e.x * k, y = e.z * k, far = !seen(e), r = far ? 7.5 : 8.5, f = (now + n * .37) % 1; n++;
    ctx.strokeStyle = `rgba(255,214,110,${(.85 * (1 - f)).toFixed(2)})`; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(x, y, r + f * 9, 0, 7); ctx.stroke();
    ctx.drawImage(coin(LAIRS[e.type].sea, far), x - r, y - r, r * 2, r * 2);
    if (e.by >= 0) { ctx.strokeStyle = hex(e.by); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r + 1.6, -Math.PI / 2, -Math.PI / 2 + 6.283 * Math.min(1, e.cap / lairNeed(e).hold)); ctx.stroke(); }   // (being carried out: by whom, how far)
  }
  return n;
}
