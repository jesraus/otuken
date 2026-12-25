// Ötüken - the Kraken and the sunken treasure it guards (owner 2026-12-23: "ağırlıklı su olan harita, düşman ve ödülün
// kraken olduğu ... kraken tarafından korunan bir hazine olsun, yaklaşan balıkçı gemilerine tek atsın, saldırı hızı yavaş
// olsun ama güçlü olsun, 15-20 gemilik bir filo ile öldürülecek güçte olsun, 11-13 tanesi kaybedilsin").
// Map type 'kraken' only: a wide open sea with the wreck in its middle and the Kraken before it.
// Its arms come up beside the ships and fall on them after a moment. How many ships one blow reaches grows with the fleet
// round it (one in KRAKEN.share), so the ships lost until it dies hardly depend on whether 15 or 20 came:
// test/kraken-test.mjs plays those battles.
// (owner 2026-12-24: "ilk başta gözükmemeli, sadece hazine gözükmeli, yaklaşan gemi olunca çevresinde ortaya çıkmalı ...
// yaklaşan herkesi hedef almalı ... krakenin onları gezmesi lazım") It lies hidden (d.hid) under the wreck: not drawn, not to be
// hit. Any ship that comes within KRAKEN.wake, armed or not, wakes it: it breaks the water beside that ship, and after every blow
// it swims on to another one, while the ships shoot from their own range. When all are gone it dives, and heals below.
// Pure simulation: no DOM, no three, deterministic.
import { dhypot, datan2, dsin, dcos } from './dmath.js';
import { UNITS } from '../data.js';

export const KRAKEN = { name: 'Kraken', sea: 1, age: 0, hp: 2950, atk: 240, rof: 5, spd: 4.4, wake: 15, leash: 19, food: 1, reach: 14, near: 8.5, wash: 9, wind: 1, rise: 1.7, dive: 1.6, share: 5, fleet: 16, arms: 8, hide: [19, 0.1] };
export const HOARD = { id: 'kraken', name: 'Batık Hazine', guard: 'Kraken', age: 0, sea: 1, men: 1, hold: 10, r: 11, first: { gold: 3000, wood: 1500, food: 1500, bor: 300 },
  desc: 'Denizin ortasında karaya oturmuş eski bir hazine gemisi. Başında Kraken bekler; onu ancak büyük bir filo yener.' };
export const DEN_R = 16;   // ships on their way elsewhere sail round this much water about the wreck while the Kraken lives
export const isSeaMap = (type) => type === 'islands' || type === 'kraken';
// thick hide: heavy stones help less than their size says, so fleets of any ship type stay close to each other
export const hide = (dmg) => Math.max(1, Math.round(KRAKEN.hide[0] + dmg * KRAKEN.hide[1]));

// the wreck in the middle of the open sea (last step of the map generator)
export function placeHoard(g) {
  const N = g.map.size, m = g.map, S = 5, half = 2, c = N >> 1, sea = (x, z) => { const t = m.tiles[z * N + x]; return t === 3 || t === 4; };
  let at = null;
  for (let r = 0; r < N * 0.2 && !at; r++) for (let j = -r; j <= r && !at; j++) for (let i = -r; i <= r && !at; i++) {
    if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
    let ok = true; for (let b = -7; b <= 10 && ok; b++) for (let a = -7; a <= 7 && ok; a++) if (!sea(c + i + a, c + j + b)) ok = false;
    if (ok) at = [c + i, c + j];
  }
  if (!at) return;
  const [cx, cz] = at, tx = cx - half, tz = cz - half;
  for (let j = -2; j < S + 2; j++) for (let i = -2; i < S + 2; i++) { const k = (tz + j) * N + tx + i, id = g.resAt[k]; if (id) { g.entities.delete(id); g.resAt[k] = 0; g._navFishC = null; } }
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) m.blocked[(tz + j) * N + tx + i] = 1;
  g._blkMark(tx, tz, S, S);
  const e = { id: g.nextId++, kind: 'lair', type: 'kraken', owner: -1, x: cx + 0.5, z: cz + 0.5, tx, tz, size: S, rot: 0, dx: 0, dz: 1, hp: 1, maxHp: 1, dead: false, holder: -1, cap: 0, by: -1, won: 0, payT: 0, guard: 0 };
  g.entities.set(e.id, e); g.lairs.push(e);
  const x = e.x, z = e.z + 6.5;
  const b = { id: g.nextId++, kind: 'resource', type: 'kraken', owner: -1, x, z, rot: 0, hp: KRAKEN.hp, maxHp: KRAKEN.hp, dead: false, amount: KRAKEN.food, maxAmount: KRAKEN.food, variant: 0, scale: 1,
    wt: 0, wx: x, wz: z, hunted: false, live: true, naval: true, hx: x, hz: z, cd: 0, tid: 0, st: 0, lair: e.id, hid: 1 };
  g.entities.set(b.id, b); g.deer.push(b); e.guard = b.id;
  g._navBlkV = (g._navBlkV || 0) + 1;
}
// the living Kraken of this game, or null
export function kraken(g) {
  if (g.cfg.mapType !== 'kraken') return null;
  for (const l of g.lairs) if (l.type === 'kraken') { const b = g.entities.get(l.guard); return b && b.live && !b.dead ? b : null; }
  return null;
}
export const inDen = (g, x, z) => { const k = kraken(g); return !!k && dhypot(x - k.hx, z - k.hz) < DEN_R; };
// what sailing over a tile costs (game.js _navCostD): the coast distances with the den as dear as a rocky shore
export function denCost(g, D) {
  const k = kraken(g); if (!k) return D;
  const N = g.map.size, C = D.slice(), R = DEN_R | 0, cx = k.hx | 0, cz = k.hz | 0;
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const x = cx + i, z = cz + j; if (x < 0 || z < 0 || x >= N || z >= N || i * i + j * j > R * R) continue; const q = z * N + x; if (C[q] > 1) C[q] = 1; }
  return C;
}
const isShip = (u) => u.kind === 'unit' && u.naval && !u.dead && !u.aboard && u.owner >= 0;
const armed = (u) => UNITS[u.type].atk > 0;
const inside = (d, u, R) => dhypot(u.x - d.hx, u.z - d.hz) <= R;
// open water for its body at (x, z), not too far from its treasure
function room(g, d, x, z) {
  if (dhypot(x - d.hx, z - d.hz) > KRAKEN.leash) return false;
  const D = g._navCoastDist(), N = g.map.size;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const p = (x + i * 1.6) | 0, q = (z + j * 1.6) | 0; if (p < 2 || q < 2 || p >= N - 2 || q >= N - 2) return false; const k = q * N + p; if (D[k] < 2 || g.map.blocked[k]) return false; }
  return true;
}
// up out of the deep beside ship u: on the side of the treasure if it can, else somewhere round the ship, else at the wreck
function surface(g, d, u) {
  const a0 = Math.round(datan2(d.hx - u.x, d.hz - u.z) / 0.5) * 0.5; let at = [d.hx, d.hz];
  for (const k of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6]) { const x = u.x + dsin(a0 + k * 0.5) * 5.5, z = u.z + dcos(a0 + k * 0.5) * 5.5; if (room(g, d, x, z)) { at = [x, z]; break; } }
  d.x = d.wx = at[0]; d.z = d.wz = at[1]; d.rot = datan2(u.x - d.x, u.z - d.z);
  d.hid = 0; d.upT = g.time; d.dnT = 0; d.cd = KRAKEN.rise - KRAKEN.wind + 0.3; d.tid = u.id; d.last = 0; d.calm = 0; d.big = 0;
  g.events.emit('krakenUp', { e: d });
}
// one tick of the living Kraken (instead of the wild beasts' _predTick); always true: it does not stroll about
export function krakenTick(g, d, dt) {
  const K = KRAKEN;
  if (d.cd > 0) d.cd -= dt;
  const near = (R) => { const L = []; g._near(d.x, d.z, R + 1, (u) => { if (isShip(u)) { const q = dhypot(u.x - d.x, u.z - d.z); if (q <= R) L.push([q, u.id, u]); } }); return L.sort((a, b) => a[0] - b[0] || a[1] - b[1]); };
  const foe = d.foe && g.time - d.foeT < 8 ? g.entities.get(d.foe) : null, hitBy = foe && isShip(foe) && inside(d, foe, K.leash + 9) ? foe : null;
  if (d.hid) {   // below, under its treasure: whoever comes near wakes it
    const s = near(K.wake)[0], u = s ? s[2] : hitBy; if (u) surface(g, d, u);
    else if (d.hp < d.maxHp && g.time - (d.hitT == null ? -99 : d.hitT) > 12) d.hp = Math.min(d.maxHp, d.hp + d.maxHp * 0.02 * dt);
    return true;
  }
  if (d.dnT) { if (g.time - d.dnT >= K.dive) { d.hid = 1; d.dnT = 0; d.x = d.wx = d.hx; d.z = d.wz = d.hz; d.rot = 0; } return true; }
  if (d.slam && g.time >= d.slam.t) {   // the raised arms come down, on whoever has not got away
    const s = d.slam; d.slam = null;
    for (const id of s.ids) {
      const u = g.entities.get(id); if (!u || !isShip(u) || dhypot(u.x - d.x, u.z - d.z) > K.reach + 3) continue;
      g._applyDamage(u, armed(u) ? Math.max(K.atk, Math.ceil(u.maxHp / 2)) : u.maxHp * 10, d, null);
    }
    g.events.emit('krakenHit', { e: d, ids: s.ids });
  }
  // everyone who is still about its waters, near or far: it goes from ship to ship, never twice running for the same one
  const all = near(K.leash * 2).filter((s) => inside(d, s[2], K.leash + 4));
  let t = d.tid ? all.find((s) => s[1] === d.tid) : null; t = t ? t[2] : null;
  if (!t && all.length) { const s = all.find((q) => q[1] !== d.last) || all[0]; t = s[2]; }
  if (!t) t = hitBy;
  if (!t) {   // all gone: a moment more, then it dives
    d.tid = 0; d.calm = (d.calm || 0) + dt; if (d.calm > 4) { d.dnT = g.time; d.slam = null; g.events.emit('krakenDown', { e: d }); }
    return true;
  }
  d.calm = 0; d.tid = t.id; g._angry.push(d); d.rot = datan2(t.x - d.x, t.z - d.z);
  // its bulk drives the water before it: no ship lies right against it, they are washed out to where they can shoot from
  for (const [q, , u] of near(K.wash)) {
    const s = Math.min(3.5, (K.wash - q) * 1.6) * dt, k = q > 0.05 ? s / q : 0, a = u.id * 2.4, nx = u.x + (k ? (u.x - d.x) * k : dsin(a) * s), nz = u.z + (k ? (u.z - d.z) * k : dcos(a) * s), nm = g._navMode;
    g._navMode = true; if (g._canStep(u.x, u.z, nx, nz, u.owner)) { u.x = nx; u.z = nz; } g._navMode = nm;
  }
  if (g.time - d.upT < K.rise) return true;
  const dx = t.x - d.x, dz = t.z - d.z, L = dhypot(dx, dz);
  if (!d.slam && L > K.near) {
    const s = Math.min(L - K.near, K.spd * dt), nx = d.x + dx / L * s, nz = d.z + dz / L * s;
    if (room(g, d, nx, nz)) { d.x = nx; d.z = nz; } else if (room(g, d, nx, d.z)) d.x = nx; else if (room(g, d, d.x, nz)) d.z = nz;
  }
  const ships = d.cd <= 0 && !d.slam ? near(K.reach) : [];
  if (ships.length) {
    const war = all.filter((s) => armed(s[2])).length, n = Math.min(K.arms, Math.max(1, Math.ceil(war / K.share)));
    const own = ships.findIndex((s) => s[1] === t.id); if (own > 0) ships.unshift(ships.splice(own, 1)[0]);   // (first the one it came for)
    const ids = ships.slice(0, n).map((s) => s[1]);
    d.big = Math.max(d.big || 0, war); d.cd = K.rof * Math.max(0.6, Math.min(1, K.fleet / d.big)); d.attackT = g.time; d.slam = { t: g.time + K.wind, ids };
    d.last = t.id; const rest = all.filter((s) => !ids.includes(s[1])); d.tid = rest.length ? rest[Math.min(rest.length - 1, rest.length >> 1)][1] : 0;   // then on, right through the fleet
    g.events.emit('krakenRise', { e: d, ids, t: g.time + K.wind });
  }
  d.wx = d.x; d.wz = d.z;
  return true;
}
// everybody of each player about the wreck, in the form of lairMen: { pid: { men, hero } } (owner 2026-12-24: "hazineleri herkes
// toplayabilsin ve minimum asker sayısı vs olmasın": any ship, a fishing boat too, or anybody who stands ashore beside it)
export function hoardShips(g, e) {
  const n = {};
  g._near(e.x, e.z, HOARD.r + 1, (u) => { if (u.kind !== 'unit' || u.dead || u.aboard || u.garrisoned || !(u.owner >= 0) || dhypot(u.x - e.x, u.z - e.z) > HOARD.r) return; const c = n[u.owner] || (n[u.owner] = { men: 0, hero: 0 }); c.men++; });
  return n;
}
// a boat beside the open treasure: it stays to load it instead of going back to its fish
export const atHoard = (g, u) => g.lairs.some((l) => l.type === 'kraken' && !l.won && !l.guard && dhypot(u.x - l.x, u.z - l.z) <= HOARD.r);
// once a second: the beaten Kraken sinks out of sight for good; a young one a third as strong comes up in its place and follows
// whoever struck the last blow (owner 2026-12-25)
export const YOUNG = 'genckraken';
export function krakenSink(g) {
  for (const l of g.lairs) if (l.type === 'kraken' && l.guard) { const b = g.entities.get(l.guard); if (b && !b.live && !b.dead && g.time - (b.deathTime || 0) > 9) { g._kill(b, null); l.guard = 0; const p = g.players[b.by]; if (p && !p.defeated) { const u = g._addUnit(YOUNG, p.id, b.x, b.z); g.events.emit('krakenOurs', { e: u, owner: p.id }); } } }
}
// every so often: an AI with a real fleet goes for the Kraken, one with a few ships for the open treasure
export function aiHoard(g) {
  const l = g.lairs.find((e) => e.type === 'kraken'); if (!l || l.won) return;
  const b = kraken(g), want = b ? 17 : 1;
  for (const p of g.players) {
    if (!p.isAI || p.defeated) continue;
    const war = g.units.filter((u) => u.owner === p.id && isShip(u) && armed(u) && u.hp > u.maxHp * 0.5);
    if (war.length < want) continue;
    const ids = (b ? war : war.slice().sort((a, c) => dhypot(a.x - l.x, a.z - l.z) - dhypot(c.x - l.x, c.z - l.z) || a.id - c.id).slice(0, 6)).map((u) => u.id);
    if (b) g.cmdAttack(ids, b.id); else g.cmdMove(ids, l.x, l.z + 6);
  }
}
