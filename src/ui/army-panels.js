// Aevum - two HUD panels (owner 2026-12-16):
//  * the unit panel, bottom-left right next to the resources: how many of each unit type you have, and a + per type that
//    trains one (Shift: five; owner: "yanlarındaki artılar gayet yeterli"), spread over every building that trains it,
//    least busy first;
//  * the production panel, bottom-right: what is being trained, how many, and the time left.
// They only read the game and send the same train commands as the command card (game.train: in a multiplayer match
// main.js turns that into a network command), so the simulation is untouched.
import { UNITS, BUILDINGS, isWorker } from '../data.js';
import { TRAIN_QUEUE_MAX, TITAN_MAX } from '../sim/game.js';
import { ico } from '../icons.js';
import { tr } from '../i18n.js';

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const safe = (fn, d) => { try { return fn(); } catch (err) { return d; } };
// unit types in the panel's order: workers first, then data.js order
const ORDER = (() => {
  const w = ['villager', 'oduncu', 'madenci'].filter((k) => UNITS[k]);
  return w.concat(Object.keys(UNITS).filter((k) => !w.includes(k)));
})();
const RANK = new Map(ORDER.map((k, i) => [k, i]));
// (owner 2026-12-17 "birlikler kısmını kendi içinde üçe böl. ordular, gemiler, köylüler"): the list in three groups, in
// that order; a group's title selects all of it (Shift: adds), a row still selects its own type. Caravans and the
// train are listed with the villagers (civil units) but the title selects the workers only.
export const GROUPS = [
  { key: 'army', name: 'Ordular', tip: 'Tıkla: bütün ordularını seç (Shift: seçime ekle).', has: (t) => grpOf(t) === 'army' },
  { key: 'naval', name: 'Gemiler', tip: 'Tıkla: bütün gemilerini seç (Shift: seçime ekle).', has: (t) => grpOf(t) === 'naval' },
  { key: 'worker', name: 'Köylüler', tip: 'Tıkla: bütün köylülerini seç (Shift: seçime ekle).', has: (t) => isWorker(t) },
];
export function grpOf(t) {
  const u = UNITS[t]; if (!u) return null;
  if (u.naval) return 'naval';
  return u.cls === 'civil' || u.cls === 'train' ? 'worker' : 'army';
}
export const fmtTime = (s) => { s = Math.max(0, Math.ceil(s)); const m = (s / 60) | 0, r = s % 60; return m + ':' + (r < 10 ? '0' : '') + r; };

export class ArmyPanels {
  constructor(ui) {
    this.ui = ui;
    this.rows = new Map(); this.prow = new Map();
    this.uT = 0; this.pT = 0; this.uSig = ''; this.pSig = '';
  }
  get game() { return this.ui.game; }
  me() { return this.ui._me(); }

  // ---------------------------------------------------------------- build
  build(blRow, hud) {
    const up = this.unitEl = el('div', 'unitpanel panel');
    const head = el('div', 'up-head');
    head.append(el('span', 'up-title', tr('Birlikler')));
    this.listEl = el('div', 'up-list');
    up.append(head, this.listEl);
    blRow.append(up);

    const pp = this.prodEl = el('div', 'prodpanel panel hidden');
    pp.append(el('div', 'pp-head', tr('Üretimde')));
    this.plistEl = el('div', 'pp-list');
    pp.append(this.plistEl);
    hud.append(pp);
  }

  // ---------------------------------------------------------------- data
  // own finished buildings that train uid
  _pool(uid) {
    const g = this.game, me = this.me(), out = [];
    for (const b of g.buildings) if (!b.dead && b.done && b.owner === me && BUILDINGS[b.type] && (BUILDINGS[b.type].trains || []).includes(uid)) out.push(b);
    return out;
  }
  // why uid cannot be trained now ('' when it can), and whether it is shown at all (unlocked line, a building for it)
  _state(uid, pool) {
    const g = this.game, me = this.me(), p = g.players[me], u = UNITS[uid];
    if (!pool.length) return { show: false };
    if (u.legacy || (u.upgradedBy && p.techs?.has(u.upgradedBy)) || (u.reqTech && !p.techs?.has(u.reqTech))) return { show: false };
    if (!safe(() => g.isUnlocked(me, 'unit', uid), false)) return { show: false };
    let why = '';
    if (this._afford(u.cost) < 1) why = tr('Yetersiz kaynak');
    else if (p.pop + (u.pop ?? 1) > p.popCap) why = tr('Nüfus sınırı dolu (1000)');
    else if (u.titan && safe(() => g.titanCount(me, uid), 0) >= TITAN_MAX) why = tr('Titan sınırı dolu: bu titandan aynı anda en çok {0} tane', TITAN_MAX);
    return { show: true, why };
  }
  // how many of cost the player can pay for
  _afford(cost) {
    const res = this.game.players[this.me()].res || {};
    let n = Infinity;
    for (const k in cost) if (cost[k] > 0) n = Math.min(n, Math.floor((res[k] || 0) / cost[k]));
    return n === Infinity ? 999 : n;
  }
  // train n of uid: each one to the least busy building (an age-up in a building counts as very busy), as far as the
  // resources, the titan cap and the queues allow; returns how many were sent
  train(uid, n) {
    const g = this.game, u = UNITS[uid]; if (!g || !u) return 0;
    const pool = this._pool(uid); if (!pool.length) return 0;
    let left = Math.min(n, this._afford(u.cost));
    if (u.titan) left = Math.min(left, Math.max(0, TITAN_MAX - safe(() => g.titanCount(this.me(), uid), 0)));
    const qlen = new Map(pool.map((b) => [b, b.queue ? b.queue.length : 0]));
    const busy = (b) => qlen.get(b) + ((b.queue || []).some((q) => q.kind === 'age') ? 1000 : 0);
    const refused = new Set();
    let sent = 0;
    while (left > 0) {
      let best = null;
      for (const b of pool) {
        if (refused.has(b) || qlen.get(b) >= TRAIN_QUEUE_MAX) continue;
        if (!best || busy(b) < busy(best) || (busy(b) === busy(best) && b.id < best.id)) best = b;
      }
      if (!best) break;
      if (safe(() => g.train(best.id, uid), false) === false) { refused.add(best); continue; }
      qlen.set(best, qlen.get(best) + 1); left--; sent++;
    }
    return sent;
  }

  // ---------------------------------------------------------------- refresh (from UI.update, 8 times a second)
  refresh() {
    const g = this.game; if (!g || !this.unitEl) return;
    const now = performance.now();
    if (now - this.uT >= 400) { this.uT = now; safe(() => this._refreshUnits()); }
    if (now - this.pT >= 200) { this.pT = now; safe(() => this._refreshProd()); }
  }

  _refreshUnits() {
    const g = this.game, me = this.me();
    const have = new Map(), queued = new Map();
    for (const u of g.units) if (!u.dead && u.owner === me) have.set(u.type, (have.get(u.type) || 0) + 1);
    for (const b of g.buildings) if (!b.dead && b.owner === me) for (const q of b.queue || []) if (q.kind === 'unit') queued.set(q.id, (queued.get(q.id) || 0) + 1);
    const list = [];
    for (const uid of ORDER) {
      const u = UNITS[uid]; if (!u) continue;
      const pool = this._pool(uid), st = this._state(uid, pool), n = have.get(uid) || 0, qn = queued.get(uid) || 0;
      if (!st.show && !n && !qn) continue;
      list.push({ uid, n, qn, can: st.show, why: st.why || '' });
    }
    const gi = new Map(GROUPS.map((gr, i) => [gr.key, i]));
    list.sort((a, b) => gi.get(grpOf(a.uid)) - gi.get(grpOf(b.uid)) || RANK.get(a.uid) - RANK.get(b.uid));
    const sig = list.map((r) => r.uid + (r.can ? '+' : '-')).join(',');
    if (sig !== this.uSig) {   // the set of rows changed: rebuild (rare); otherwise only the numbers change below
      this.uSig = sig; this.listEl.textContent = ''; this.rows.clear(); this.grows = new Map();
      let last = null;
      for (const r of list) {
        const k = grpOf(r.uid);
        if (k !== last) { last = k; this.listEl.append(this._groupRow(GROUPS[gi.get(k)])); }
        this.listEl.append(this._unitRow(r.uid, r.can));
      }
      if (!list.length) this.listEl.append(el('div', 'up-empty', tr('Birim yok')));
    }
    for (const gr of GROUPS) {   // each title's count: what its click would select
      const h = this.grows && this.grows.get(gr.key); if (!h) continue;
      let c = 0; for (const [t, n] of have) if (gr.has(t)) c += n;
      const ct = String(c); if (h._n.textContent !== ct) h._n.textContent = ct;
    }
    for (const r of list) {
      const row = this.rows.get(r.uid); if (!row) continue;
      const nt = String(r.n); if (row._n.textContent !== nt) row._n.textContent = nt;
      const qt = r.qn ? '+' + r.qn : ''; if (row._q.textContent !== qt) row._q.textContent = qt;
      if (row._btn) { const dis = !!r.why; if (row._btn.disabled !== dis) row._btn.disabled = dis; row._why = r.why; }
      row.classList.toggle('none', !r.n);
    }
  }
  // own units the title of group gr selects (not aboard a ship, not sheltering)
  _groupIds(gr) {
    return this.game.units.filter((e) => !e.dead && e.owner === this.me() && gr.has(e.type) && !e.aboard && !e.garrisoned).map((e) => e.id);
  }
  _groupRow(gr) {
    const h = el('button', 'up-grp up-grp-' + gr.key, `<span class="up-gname">${tr(gr.name)}</span>`); h.type = 'button';
    h._n = el('b', 'up-gn', '0'); h.append(h._n);
    h.onclick = (ev) => {
      this.ui._click?.();
      const ids = this._groupIds(gr);
      if (ids.length) safe(() => (ev.shiftKey ? this.ui.app.select([...new Set([...(this.ui.app.selection || []), ...ids])]) : this.ui.app.select(ids)));
      else this.ui.app?.sfx?.('error');
    };
    this.ui._tip?.(h, () => ({ name: tr(gr.name), desc: tr(gr.tip) }));
    this.grows.set(gr.key, h);
    return h;
  }
  _unitRow(uid, can) {
    const u = UNITS[uid];
    const row = el('div', 'up-row' + (isWorker(uid) ? ' wk' : ''));
    const pick = el('button', 'up-pick', `${ico('u-' + uid)}<span class="up-name">${tr(u.short || u.name)}</span>`); pick.type = 'button';
    pick.onclick = (ev) => {
      this.ui._click?.();
      const ids = this.game.units.filter((e) => !e.dead && e.owner === this.me() && e.type === uid && !e.aboard && !e.garrisoned).map((e) => e.id);
      if (ids.length) safe(() => (ev.shiftKey ? this.ui.app.select([...new Set([...(this.ui.app.selection || []), ...ids])]) : this.ui.app.select(ids)));
    };
    this.ui._tip?.(pick, () => ({ name: tr(u.name), desc: tr('Tıkla: bu türden tüm birimlerini seç (Shift: seçime ekle).') }));
    row._n = el('b', 'up-n', '0'); row._q = el('small', 'up-q', '');
    row.append(pick, row._n, row._q);
    if (can) {
      const btn = row._btn = el('button', 'up-train', '+'); btn.type = 'button'; row.append(btn);
      btn.onclick = (ev) => {
        const sent = this.train(uid, ev.shiftKey ? 5 : 1);
        if (sent) { this.ui._click?.(); this.uT = 0; this.pT = 0; }
        else this.ui.app?.sfx?.('error');
      };
      this.ui._tip?.(btn, () => ({ name: tr('{0} üret', tr(u.name)), cost: u.cost, desc: (row._why ? `<span class="bad">${row._why}</span> · ` : '') + tr('Tıkla: 1 tane, Shift + tıkla: 5 tane. Bu birimi üreten binalara, en boş olandan başlayarak dağıtılır.') }));
    } else row.append(el('span', 'up-train ph'));
    this.rows.set(uid, row);
    return row;
  }

  // the production panel: one row per unit type in the queues: how many, the next one's time left (a progress bar),
  // and when the last of them is done
  _refreshProd() {
    const g = this.game, me = this.me();
    const agg = new Map();
    for (const b of g.buildings) {
      if (b.dead || b.owner !== me || !b.queue || !b.queue.length) continue;
      let acc = 0; const seen = new Set();
      for (let i = 0; i < b.queue.length; i++) {
        const q = b.queue[i];
        const rate = safe(() => g.queueRate(b, q), 1) || 1;
        const left = Math.max(0, (q.total - q.t) / rate);
        acc += left;
        if (q.kind !== 'unit') continue;
        let a = agg.get(q.id); if (!a) agg.set(q.id, a = { n: 0, next: Infinity, nextF: 0, all: 0, stuck: false, blds: new Set() });
        a.n++; a.blds.add(b.id); a.all = Math.max(a.all, acc);
        if (i === 0 && q.t >= q.total) a.stuck = true;
        // the next one of this type: the first of it in each building, done when everything before it is done too
        if (!seen.has(q.id)) { seen.add(q.id); if (acc < a.next) { a.next = acc; a.nextF = i === 0 && q.total > 0 ? q.t / q.total : 0; } }
      }
    }
    const ids = [...agg.keys()].sort((a, b) => (RANK.get(a) ?? 999) - (RANK.get(b) ?? 999));
    this.prodEl.classList.toggle('hidden', !ids.length);
    if (ids.length) this._lift();
    const sig = ids.join(',');
    if (sig !== this.pSig) {
      this.pSig = sig; this.plistEl.textContent = ''; this.prow.clear();
      for (const uid of ids) this.plistEl.append(this._prodRow(uid));
    }
    for (const uid of ids) {
      const a = agg.get(uid), row = this.prow.get(uid); if (!row) continue;
      row._blds = a.blds;
      const nt = '×' + a.n; if (row._n.textContent !== nt) row._n.textContent = nt;
      const t = a.stuck && a.next === 0 ? tr('nüfus dolu') : fmtTime(a.next);
      if (row._t.textContent !== t) row._t.textContent = t;
      row.classList.toggle('stuck', a.stuck && a.next === 0);
      const all = a.n > 1 ? tr('hepsi {0}', fmtTime(a.all)) : '';
      if (row._all.textContent !== all) row._all.textContent = all;
      const w = Math.round(a.nextF * 1000) / 10 + '%';
      if (row._bar.style.width !== w) row._bar.style.width = w;
    }
  }
  // the bottom panels (selection + command card) reach under the production panel on narrower screens: lift it above
  // them. Only the horizontal extents are compared, which the lift does not change (so it never flickers).
  _lift() {
    const bt = this.ui.hudEl && this.ui.hudEl.querySelector('.bottom'); if (!bt) return;
    const a = bt.getBoundingClientRect(), b = this.prodEl.getBoundingClientRect();
    const hit = a.width > 0 && b.width > 0 && a.right > b.left - 6 && a.left < b.right + 6;
    if (this.prodEl.classList.contains('lift') !== hit) this.prodEl.classList.toggle('lift', hit);
  }
  _prodRow(uid) {
    const u = UNITS[uid];
    const row = el('button', 'pp-row'); row.type = 'button';
    row.innerHTML = `${ico('u-' + uid)}<span class="pp-name">${tr(u.short || u.name)}</span>`;
    row._n = el('b', 'pp-n'); row._t = el('span', 'pp-t'); row._all = el('small', 'pp-all');
    const bar = el('i', 'pp-bar'); row._bar = el('i'); bar.append(row._bar);
    row.append(row._n, row._t, row._all, bar);
    row.onclick = () => { this.ui._click?.(); if (row._blds && row._blds.size) safe(() => this.ui.app.select([...row._blds])); };
    this.ui._tip?.(row, () => ({ name: tr(u.name), desc: tr('Sağdaki süre: sıradaki birimin çıkmasına kalan süre. "hepsi": bu türün son biriminin çıkmasına kalan süre. Tıkla: üreten binaları seç.') }));
    this.prow.set(uid, row);
    return row;
  }
}
