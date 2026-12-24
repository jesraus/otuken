// Ötüken - boarding and landing with the transport ships (owner 2026-12-23: "yolcu gemileri 40 kişilik olmalı, gemilere
// toplu seçilen birimler en hızlı gidenden başlayarak bindirilmeli ... toplu kolay bir şekilde bindirilip indirilebilmeli").
// One order boards a whole selection: the fastest units get the first seats, those beyond a ship's room go to the next
// own transport, whoever finds no seat stays where he is. The ship comes to the shore nearest the people, waits for
// everyone on his way and lands them spread out. Pure simulation: no DOM, no three, deterministic.
import { UNITS } from '../data.js';
import { dcos, dhypot, dsin } from './dmath.js';

export const BOARD_R = 2.6;        // tiles from the ship at which a unit is aboard
const BOARD_SHORE = 2.6, BOARD_FAR = 4.8;   // ... or this near its spot on the shore, with the ship within this many
const FLEET_R = 45;                // other own transports this near the chosen one take those beyond its room
const SHIP_GAP = 3.8;              // two ships never get the same place at the shore
export const WAIT_MAX = 60;        // seconds a ship ordered away waits for those still walking to it
const LOST_T = 45;                 // seconds a unit waits at the shore for a ship that does not come

export const seats = (t) => (UNITS[t.type] && UNITS[t.type].cargo) || 10;
const isTp = (t) => !!t && !t.dead && t.kind === 'unit' && t.type === 'transport';
// units on their way to ship t (not aboard yet)
export function onWay(g, t) { const l = []; for (const u of g.units) if (!u.dead && !u.aboard && u.owner === t.owner && u.order && u.order.type === 'board' && u.order.targetId === t.id) l.push(u); return l; }
export const cargoOf = (t) => (t.cargo || []).length;

// ---------- the coast: every pair of a sailable tile and the dry tile beside it, with the sea and the land they belong
// to. The ground never changes after the map is made, so this is worked out once per map (the same on every client).
function coast(g) {
  const m = g.map; if (g._coastC && g._coastC.map === m) return g._coastC;
  const N = m.size, T = m.tiles, sail = g._navSailMask(), sea = new Int32Array(N * N), dry = new Int32Array(N * N), st = [];
  const label = (out, open) => {
    let n = 0;
    for (let i = 0; i < N * N; i++) {
      if (out[i] || !open(i)) continue;
      out[i] = ++n; st.push(i);
      while (st.length) {
        const k = st.pop(), x = k % N, z = (k / N) | 0;
        for (let d = 0; d < 4; d++) {
          const a = d === 0 ? x + 1 : d === 1 ? x - 1 : x, b = d === 2 ? z + 1 : d === 3 ? z - 1 : z; if (a < 0 || b < 0 || a >= N || b >= N) continue;
          const q = b * N + a; if (!out[q] && open(q)) { out[q] = n; st.push(q); }
        }
      }
    }
  };
  label(sea, (i) => sail[i] === 1); label(dry, (i) => T[i] !== 3 && T[i] !== 4 && T[i] !== 5);
  const list = [];
  for (let z = 1; z < N - 1; z++) for (let x = 1; x < N - 1; x++) {
    const w = z * N + x; if (!sail[w]) continue;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const l = w + j * N + i; if ((i || j) && dry[l]) list.push(w, l); }
  }
  return (g._coastC = { map: m, sea, dry, list });
}
// the part (1, 2, ...) of map layer v at (x, z), or of the nearest tile within r that has one; 0: none
function partAt(g, v, x, z, r) {
  const N = g.map.size, cx = Math.floor(x), cz = Math.floor(z); let best = 0, bd = 1e9;
  for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const a = cx + i, b = cz + j; if (a < 0 || b < 0 || a >= N || b >= N) continue; const p = v[b * N + a], d = i * i + j * j; if (p && d < bd) { bd = d; best = p; } }
  return best;
}
// the best place at the shore for ship t: score(lx, lz, wx, wz) small is good, land: that land only (0: any),
// free of other ships where that is possible. -> { lx, lz, wx, wz } or null
function shoreFor(g, t, land, score) {
  const c = coast(g), N = g.map.size, sea = partAt(g, c.sea, t.x, t.z, 4), L = c.list, all = [], held = [];
  if (!sea) return null;
  for (const s of g.units) { if (s === t || s.dead || !s.naval) continue; const o = s.order; held.push(o && o.wx != null ? [o.wx, o.wz] : o && o.type === 'move' ? [o.x, o.z] : [s.x, s.z]); }
  for (let k = 0; k < L.length; k += 2) {
    const w = L[k], l = L[k + 1]; if (c.sea[w] !== sea || (land && c.dry[l] !== land)) continue;
    const wx = (w % N) + 0.5, wz = ((w / N) | 0) + 0.5, lx = (l % N) + 0.5, lz = ((l / N) | 0) + 0.5;
    all.push([score(lx, lz, wx, wz), k, lx, lz, wx, wz]);
  }
  all.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let spare = null;
  for (const [, , lx, lz, wx, wz] of all) {
    const busy = held.some(([a, b]) => dhypot(a - wx, b - wz) < SHIP_GAP);
    if ((spare && busy) || !g._navPass(wx | 0, wz | 0) || !g._navLandPass(lx | 0, lz | 0, t.owner)) continue;
    const nm = g._navMode; g._navMode = false; const open = g._isOpen(lx | 0, lz | 0, t.owner); g._navMode = nm; if (!open) continue;   // (no way out of a pocket between trees and rocks)
    const s = { lx, lz, wx, wz }; if (!busy) return s;
    spare = s;
  }
  return spare;
}
// where people round (x, z) meet ship t: near them first, a short trip for the ship second
function meetAt(g, t, x, z) {
  const land = partAt(g, coast(g).dry, x, z, 4);
  return shoreFor(g, t, land, (lx, lz, wx, wz) => dhypot(lx - x, lz - z) + 0.35 * dhypot(wx - t.x, wz - t.z));
}
export const canMeet = (g, t, x, z) => !!meetAt(g, t, x, z);
// the shore nearest to (x, z) for landing; a click on dry land means that land
function landAt(g, t, x, z) {
  const c = coast(g), i = Math.floor(z) * g.map.size + Math.floor(x), sc = (lx, lz) => dhypot(lx - x, lz - z);
  return (c.dry[i] && shoreFor(g, t, c.dry[i], sc)) || shoreFor(g, t, 0, sc);
}

// ---------- boarding ----------
export function boardOrder(g, ids, shipId) {
  const t0 = g.entities.get(shipId); if (!isTp(t0)) return false;
  const all = g._live(ids).filter((u) => u.owner === t0.owner), picked = new Set(all.map((u) => u.id));
  const quick = (u) => UNITS[u.type].speed || 0, d0 = (u) => dhypot(u.x - t0.x, u.z - t0.z);
  const people = all.filter((u) => !u.naval).sort((a, b) => quick(b) - quick(a) || d0(a) - d0(b) || a.id - b.id);
  if (!people.length) return false;
  // the chosen ship, then the other selected ones, then those nearby that are not busy
  const c = coast(g), sea = partAt(g, c.sea, t0.x, t0.z, 4), more = [];
  for (const s of g.units) {
    if (s === t0 || !isTp(s) || s.owner !== t0.owner) continue;
    const sel = picked.has(s.id); if (!sel && (d0(s) > FLEET_R || (s.order && s.order.type === 'unload') || partAt(g, c.sea, s.x, s.z, 4) !== sea)) continue;
    more.push([sel ? 0 : 1, d0(s), s.id, s]);
  }
  more.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  let i = 0;
  for (const t of [t0, ...more.map((e) => e[3])]) {
    if (i >= people.length) break;
    if (!t.cargo) t.cargo = [];
    const room = seats(t) - t.cargo.length - onWay(g, t).filter((u) => !picked.has(u.id)).length; if (room <= 0) continue;
    const men = people.slice(i, i + room); let x = 0, z = 0; for (const u of men) { x += u.x; z += u.z; }
    x /= men.length; z /= men.length;
    // (a crowd round a bay can have its middle in the water: the man nearest to it stands on real ground)
    let mid = men[0]; for (const u of men) if (dhypot(u.x - x, u.z - z) < dhypot(mid.x - x, mid.z - z)) mid = u;
    const s = meetAt(g, t, mid.x, mid.z); if (!s) continue;
    for (const u of men) g._setOrder(u, { type: 'board', targetId: t.id, x: s.lx, z: s.lz, wx: s.wx, wz: s.wz });
    if (dhypot(t.x - s.wx, t.z - s.wz) > 0.6 || t.order) g._setOrder(t, { type: 'move', x: s.wx, z: s.wz });
    i += men.length;
  }
  if (!i) return false;
  if (i < people.length) g.events.emit('boardLeft', { transport: t0, owner: t0.owner, n: people.length - i });
  return true;
}
export function boardStep(g, u, o, dt) {
  const t = g.entities.get(o.targetId);
  if (!isTp(t) || t.owner !== u.owner) return g._next(u);
  if (!t.cargo) t.cargo = [];
  if (t.cargo.length >= seats(t)) {   // (somebody else took the seat: the next own ship with room nearby)
    let n = null, bd = FLEET_R;
    for (const s of g.units) { if (s === t || !isTp(s) || s.owner !== u.owner || (s.order && s.order.type === 'unload') || cargoOf(s) + onWay(g, s).length >= seats(s)) continue; const d = dhypot(s.x - u.x, s.z - u.z); if (d < bd) { bd = d; n = s; } }
    if (n && boardOrder(g, [u.id], n.id)) return;
    g.events.emit('shipFull', { unit: u, transport: t }); if (u.order === o) g._next(u); return;
  }
  const d = dhypot(t.x - u.x, t.z - u.z), ds = dhypot(o.x - u.x, o.z - u.z);
  if (d <= BOARD_R || (ds <= BOARD_SHORE && d <= BOARD_FAR)) {
    u.aboard = t.id; t.cargo.push(u.id);
    u.order = null; u.queue.length = 0; u.path = null; u.pk = null; u.targetId = null; u.state = 'idle'; u.anim = 'idle'; u.x = t.x; u.z = t.z;
    g.events.emit('board', { unit: u, transport: t }); return;
  }
  const there = dhypot(t.x - o.x, t.z - o.z) <= BOARD_FAR - 0.4;
  // the ship lies somewhere else and has nothing to do (pushed off, or its way was blocked): it is called to them again
  if (!there && !t.order && !(g.time < (t.callT || 0))) {
    t.callT = g.time + 3; t.calls = (t.calls || 0) + 1;
    const s = t.calls % 3 === 0 || o.wx == null ? meetAt(g, t, u.x, u.z) : null;
    if (s) for (const w of onWay(g, t)) { const q = w.order; q.x = s.lx; q.z = s.lz; q.wx = s.wx; q.wz = s.wz; w.path = null; w.pk = null; }
    if (o.wx != null) g._setOrder(t, { type: 'move', x: o.wx, z: o.wz });
  }
  // the crowd waits round the spot until the ship is there; then those behind move up
  if (ds > 0.35 && (there || ds > 3)) g._navPt(u, o.x, o.z, dt, 0.3);
  else { u.state = 'idle'; u.anim = 'idle'; u.path = null; }
  if (u.order !== o) return;
  o.w = !there && ds < 6 ? (o.w || 0) + dt : 0;
  if (o.w > LOST_T) g._next(u);
}

// ---------- landing ----------
// who: only these of its people step ashore, the others sail on (owner 2026-12-24: "tek tek indiremiyoruz askerleri")
export function unloadOrder(g, shipId, x, z, who = null) {
  const t = g.entities.get(shipId); if (!isTp(t)) return false;
  if (who) {
    const w = who.filter((id) => (t.cargo || []).includes(id)); if (!w.length) return false;
    const c = t.order; if (c && c.type === 'unload' && !c.wait) { if (c.who) for (const id of w) if (!c.who.includes(id)) c.who.push(id); return true; }   // (it is landing already)
    const s = landAt(g, t, x, z); if (!s) return false;
    g._setOrder(t, { type: 'unload', wx: s.wx, wz: s.wz, x: s.wx, z: s.wz, who: w }); return true;
  }
  const way = onWay(g, t); if (!cargoOf(t) && !way.length) return false;
  const s = landAt(g, t, x, z); if (!s) return false;
  // it waits for those still walking to it; the same order once more: it leaves at once
  const again = !!(t.order && t.order.type === 'unload' && t.order.wait > g.time), o = { type: 'unload', wx: s.wx, wz: s.wz, x: s.wx, z: s.wz };
  if (way.length && !again) { o.wait = g.time + WAIT_MAX; o.px = way[0].order.wx; o.pz = way[0].order.wz; }
  if (again) for (const u of way) g._next(u);
  g._setOrder(t, o);
  return true;
}
export function unloadStep(g, t, o, dt) {
  if (o.wait) {
    const way = onWay(g, t);
    if (way.length && g.time < o.wait) {
      if (o.px == null || g._navPt(t, o.px, o.pz, dt, 0.5)) { t.state = 'idle'; t.anim = 'idle'; }
      if (t.order === o) return;
      g._setOrder(t, o);   // (its way back to the shore was given up: it goes with those it has)
    }
    for (const u of way) g._next(u);   // (too late: they stay)
    o.wait = 0; t.path = null; t.pk = null; for (const k of ['qe', 'qt', 'qw', 'fail', 'st']) delete o[k];
  }
  if (!cargoOf(t) || (o.who && !o.who.some((id) => t.cargo.includes(id)))) return g._next(t);
  const arrived = g._navPt(t, o.wx, o.wz, dt, 0.5), left = dhypot(o.wx - t.x, o.wz - t.z);
  // (other ships in the way: from a few tiles off it lands them all the same)
  if (left < 7) o.nt = (o.nt || 0) + dt;
  if (!arrived && left > 2.2 && !(o.nt > 5)) { if (!t.order && left < 7) t.order = o; return; }
  const spots = landing(g, t);
  if (!spots.length) {   // no room here: another stretch of the shore, a few times
    if (!arrived && !(o.nt > 9)) return;
    const n = (o.tries || 0) + 1, s = n < 4 ? landAt(g, t, o.wx + dcos(n * 2.1) * 6, o.wz + dsin(n * 2.1) * 6) : null;
    if (!s) return g._next(t);
    g._setOrder(t, { type: 'unload', wx: s.wx, wz: s.wz, x: s.wx, z: s.wz, tries: n, ...(o.who ? { who: o.who } : {}) }); return;
  }
  // the first ones step ashore right at the ship, everybody walks on to a place of his own, so the shore is free again
  const near = Math.max(1, spots.filter((s) => s.d < 4.6).length), out = [], ids = o.who ? t.cargo.filter((id) => o.who.includes(id)) : t.cargo.slice(); t.cargo = t.cargo.filter((id) => !ids.includes(id));
  ids.forEach((id, k) => {
    const e = g.entities.get(id); if (!e || e.dead) return;
    const s = spots[k % near], own = spots[k % spots.length], r = Math.min(0.35, Math.floor(k / near) * 0.12);
    const nx = s.x + dcos(k * 2.4) * r, nz = s.z + dsin(k * 2.4) * r, ok = g._navLandPass(nx | 0, nz | 0, e.owner);
    delete e.aboard; e.x = ok ? nx : s.x; e.z = ok ? nz : s.z;
    e.order = null; e.queue.length = 0; e.path = null; e.pk = null; e.targetId = null; e.state = 'idle'; e.anim = 'idle';
    if (dhypot(own.x - e.x, own.z - e.z) > 0.8) g._setOrder(e, { type: 'move', x: own.x, z: own.z });
    out.push(e);
  });
  g.events.emit('unload', { transport: t, units: out });
  if (t.order === o) g._next(t);
}
// free ground reached from the ship's side, nearest first: a walk over the land, so nobody is put behind a wall
function landing(g, t) {
  const N = g.map.size, cx = Math.floor(t.x), cz = Math.floor(t.z), own = t.owner, first = [], seen = new Set(), out = [];
  const free = (x, z) => g._navLandPass(x, z, own) && !g._walled(t.x, t.z, x + 0.5, z + 0.5, null, own);
  for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const x = cx + i, z = cz + j, d = dhypot(i, j); if (d < 4.6 && !g._navWater(x, z) && free(x, z)) first.push([d, z * N + x]); }
  if (!first.length) for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (free(cx + i, cz + j)) first.push([dhypot(i, j), (cz + j) * N + cx + i]);   // (a sandbank)
  first.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (!first.length) return out;
  const q = [first[0][1]]; seen.add(q[0]);
  for (let h = 0; h < q.length && out.length < 90; h++) {
    const k = q[h], x = k % N, z = (k / N) | 0;
    out.push({ x: x + 0.5, z: z + 0.5, d: dhypot(x + 0.5 - t.x, z + 0.5 - t.z), k });
    for (let s = 0; s < 4; s++) { const a = s === 0 ? x + 1 : s === 1 ? x - 1 : x, b = s === 2 ? z + 1 : s === 3 ? z - 1 : z, n = b * N + a; if (seen.has(n) || dhypot(a + 0.5 - t.x, b + 0.5 - t.z) > 11 || !g._navLandPass(a, b, own) || g._navWater(a, b)) continue; seen.add(n); q.push(n); }
  }
  return out.sort((a, b) => a.d - b.d || a.k - b.k);
}
