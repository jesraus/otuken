// Ötüken - the two serpent caves (owner 2026-12-22: "yılan karakter oyunda mağaralarda bulunsun", "tarafsız ... oyun
// haritasında 2 tane bulunsun, ele geçirmek için 3. çağ ya da 4. çağa geçme şartı ve belirli başlı şartlar olsun").
// Abra and Yutpa are the two great serpents of the Altai under-world. Each sleeps before its cave until somebody of the
// right age comes. Whoever beats it brings his commander with soldiers to the mouth of the cave: only the commander can
// raise the outpost ('karakol', owner 2026-12-23) that holds the cave. As long as it stands the cave is his: a one-time
// treasure and a small income. An enemy has to pull the outpost down first, then the cave is free for anybody again.
// A cave is an entity of its own kind ('lair', owner -1), so nothing that walks over buildings, units or resources
// meets it by accident. Pure simulation: no DOM, no three, deterministic.
import { dhypot } from './dmath.js';
import { BUILDINGS, UNITS } from '../data.js';
import { HERO } from './kut.js';
import { HOARD, KRAKEN, aiHoard, hoardShips, krakenSink, placeHoard } from './kraken.js';

export const LAIR_MEN = 15, LAIR_HOLD = 30, LAIR_R = 8, LAIR_SIZE = 5, LAIR_PAY = 10;
export const LAIRS = {
  abra: { id: 'abra', name: 'Abra Mağarası', guard: 'Abra', age: 2, first: { gold: 250, bor: 100 }, pay: { gold: 5 },
    desc: 'Yeraltının dev yılanı Abra bu mağarayı bekler. 3. çağdan önce uyanmaz.' },
  yutpa: { id: 'yutpa', name: 'Yutpa Mağarası', guard: 'Yutpa', age: 3, first: { gold: 350, bor: 150 }, pay: { gold: 4, bor: 2 },
    desc: 'Yeraltının iki dev yılanından büyüğü Yutpa bu mağarayı bekler. 4. çağdan önce uyanmaz.' },
};
export const LAIR_IDS = Object.keys(LAIRS);
LAIRS.kraken = HOARD;   // (the sunken treasure of the 'kraken' map, taken by ships: src/sim/kraken.js)
export const lairNeed = (e) => { const L = LAIRS[e.type]; return { men: L.men || LAIR_MEN, hold: L.hold || LAIR_HOLD, hero: !L.sea }; };
// the serpents fight by the rules of the wild beasts (PRED in game.js), each only against players of its cave's age
export const SERPENTS = {
  abra: { name: 'Abra', hp: 1500, atk: 30, rof: 1.8, spd: 1.7, aggro: 6, leash: 8, food: 300, age: 2, spl: 2, reach: 2.2 },
  kraken: KRAKEN,
  yutpa: { name: 'Yutpa', hp: 2400, atk: 42, rof: 1.8, spd: 1.7, aggro: 6.5, leash: 8, food: 400, age: 3, spl: 2.2, reach: 2.5 },
};

// two caves on open ground, far from every start and from each other, as fair as the land allows. Their own seeded
// stream: the rest of a map is the same as it was before there were caves.
export function placeLairs(g) {
  if (g.cfg.tutorial || g.cfg.mapSize < 96) return;
  if (g.cfg.mapType === 'kraken') return placeHoard(g);   // (one guarded treasure at sea in their stead)
  const N = g.map.size, m = g.map, starts = g.players.filter((p) => !p.spectator).map((p) => [p.startX, p.startZ]);
  if (!starts.length) return;
  let s = ((g.cfg.seed | 0) ^ 0x1a17) >>> 0 || 9;
  const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // the ground the first start can walk to (on islands: any land)
  const seen = new Uint8Array(N * N), q = [], isl = g.cfg.mapType === 'islands';
  const open = (i) => { const t = m.tiles[i]; return t !== 3 && t !== 4 && t !== 5; };
  if (!isl) {
    const c = (starts[0][1] | 0) * N + (starts[0][0] | 0); seen[c] = 1; q.push(c);
    for (let h = 0; h < q.length; h++) { const i = q[h], x = i % N, z = (i / N) | 0; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = x + dx, b = z + dz, k = b * N + a; if (a < 2 || b < 2 || a >= N - 2 || b >= N - 2 || seen[k]) continue; const t = m.tiles[k]; if (t === 4 || t === 5) continue; const id = g.resAt[k], r = id && g.entities.get(id); if (m.blocked[k] === 1 && !(r && r.type === 'tree') && !g.buildingAt(a, b)) continue; seen[k] = 1; q.push(k); } }
  }
  const half = (LAIR_SIZE - 1) / 2;
  const fits = (cx, cz) => {
    let lo = 1e9, hi = -1e9;
    for (let j = -half - 1; j <= half + 5; j++) for (let i = -half - 1; i <= half + 1; i++) {   // (with the yard before its mouth)
      const x = cx + i, z = cz + j; if (x < 4 || z < 4 || x >= N - 4 || z >= N - 4) return false;
      const k = z * N + x; if (!open(k) || (!isl && !seen[k]) || g.buildingAt(x, z)) return false;
      const id = g.resAt[k], r = id && g.entities.get(id); if (r && r.type !== 'tree') return false;
      const h = m.heightAt(x + 0.5, z + 0.5); lo = Math.min(lo, h); hi = Math.max(hi, h);
    }
    return hi - lo < 1.6;
  };
  const got = [];
  for (const id of LAIR_IDS) {
    let best = null, bs = -1e9;
    for (let pass = 0; pass < 3 && !best; pass++) for (let k = 0; k < 500; k++) {
      const x = (6 + rnd() * (N - 12)) | 0, z = (6 + rnd() * (N - 12)) | 0, d = starts.map(([a, b]) => dhypot(a - x, b - z)).sort((a, b) => a - b);
      if (d[0] < N * [0.27, 0.2, 0.13][pass] || got.some((e) => dhypot(e.x - x, e.z - z) < N * [0.3, 0.2, 0.12][pass])) continue;
      const sc = (d.length > 1 ? -(d[1] - d[0]) : -Math.abs(d[0] - N * 0.45)) + Math.min(d[0], N * 0.45) * 0.4 + (got.length ? Math.min(N * 0.5, dhypot(got[0].x - x, got[0].z - z)) * 0.3 : 0);
      if (sc > bs && fits(x, z)) { bs = sc; best = [x, z]; }
    }
    if (best) got.push(addLair(g, id, best[0], best[1], rnd));
  }
}
function addLair(g, id, cx, cz, rnd) {
  const N = g.map.size, m = g.map, half = (LAIR_SIZE - 1) / 2, tx = cx - half, tz = cz - half;
  const turn = 0, dir = [0, 1];   // its mouth looks to the camera; the trees on its yard go
  for (let j = -half - 2; j <= half + 6; j++) for (let i = -half - 3; i <= half + 3; i++) {
    const x = cx + i, z = cz + j; if (x < 1 || z < 1 || x >= N - 1 || z >= N - 1) continue;
    const k = z * N + x, rid = g.resAt[k], r = rid && g.entities.get(rid); if (r && r.type === 'tree') { g.entities.delete(rid); g.resAt[k] = 0; m.blocked[k] = 0; }
  }
  for (let j = 0; j < LAIR_SIZE; j++) for (let i = 0; i < LAIR_SIZE; i++) m.blocked[(tz + j) * N + tx + i] = 1;
  g._blkMark(tx, tz, LAIR_SIZE, LAIR_SIZE);
  const e = { id: g.nextId++, kind: 'lair', type: id, owner: -1, x: cx + 0.5, z: cz + 0.5, tx, tz, size: LAIR_SIZE, rot: turn * Math.PI / 2, dx: dir[0], dz: dir[1], hp: 1, maxHp: 1, dead: false, holder: -1, cap: 0, by: -1, won: 0, payT: 0, guard: 0 };
  g.entities.set(e.id, e); g.lairs.push(e);
  const P = SERPENTS[id], gx = e.x + dir[0] * (half + 2.5), gz = e.z + dir[1] * (half + 2.5);
  const b = { id: g.nextId++, kind: 'resource', type: id, owner: -1, x: gx, z: gz, rot: e.rot, hp: P.hp, maxHp: P.hp, dead: false, amount: P.food, maxAmount: P.food, variant: 0, scale: 1,
    wt: 0, wx: gx, wz: gz, hunted: false, live: true, hx: gx, hz: gz, cd: 0, tid: 0, st: rnd() * 0.5, lair: e.id };
  g.entities.set(b.id, b); g.deer.push(b); e.guard = b.id;
  return e;
}
export const lairGuard = (g, e) => { const b = e.guard && g.entities.get(e.guard); return b && b.live && !b.dead ? b : null; };
const soldier = (u) => { const d = UNITS[u.type]; return !!d && !d.naval && d.atk > 0 && d.cls !== 'civil'; };
// who stands round the cave: { pid: { men, hero } }
export function lairMen(g, e) {
  if (LAIRS[e.type].sea) return hoardShips(g, e);
  const n = {};
  g._near(e.x, e.z, LAIR_R + 1, (u) => {
    if (u.kind !== 'unit' || u.dead || u.aboard || u.garrisoned || !(u.owner >= 0) || !soldier(u) || dhypot(u.x - e.x, u.z - e.z) > LAIR_R) return;
    const c = n[u.owner] || (n[u.owner] = { men: 0, hero: 0 }); if (u.type === HERO) c.hero = 1; else c.men++;
  });
  return n;
}
// what a player still lacks to take a cave: 'age' | 'guard' | 'post' (another's outpost stands there) | 'hero' | 'men' |
// 'foe' | 'cost' | '' (his commander is building) | 'own';
// a treasure is taken once: 'gone' for everybody else afterwards
export function lairWhy(g, e, pid, n = lairMen(g, e)) {
  const L = LAIRS[e.type], p = g.players[pid];
  if (e.holder >= 0 && (e.holder === pid || g.isAlly(e.holder, pid))) return 'own';
  if (e.won && !L.pay) return 'gone';
  if (!p || p.age < L.age) return 'age';
  if (lairGuard(g, e)) return 'guard';
  const b = lairPost(g, e); if (b && b.owner !== pid) return 'post';
  for (const o in n) if (g.isEnemy(pid, +o) && (n[o].men || n[o].hero)) return 'foe';
  const c = n[pid], q = lairNeed(e); if (q.hero && (!c || !c.hero)) return 'hero';
  return !c || c.men < q.men ? 'men' : q.hero && !b && !g.canAfford(pid, BUILDINGS[POST].cost) ? 'cost' : '';
}
// ---------- the outpost ----------
export const POST = 'karakol';
export const lairPost = (g, e) => { const b = e.post && g.entities.get(e.post); return b && !b.dead ? b : null; };
// room for it beside the yard, never on the way to the mouth
function postSpot(g, e, pid) {
  const n = BUILDINGS[POST].size; let best = null, bd = 1e9;
  for (let j = -7; j <= 8; j++) for (let i = -8; i <= 8; i++) {
    const tx = Math.floor(e.x) + i, tz = Math.floor(e.z) + j, x = tx + n / 2, z = tz + n / 2;
    if ((Math.abs(x - e.x) < 3.4 && z > e.z) || dhypot(x - e.x, z - e.z) > LAIR_R + 1 || !g.canPlace(POST, tx, tz, pid)) continue;
    const d = dhypot(x - (e.x + 4), z - (e.z + 3)); if (d < bd) { bd = d; best = [tx, tz]; }
  }
  return best;
}
function putPost(g, e, pid, done) {
  const s = postSpot(g, e, pid); if (!s) return null;   // (no room at all: the cave is held without one)
  const b = g._addBuilding(POST, pid, s[0], s[1], done); b.lair = e.id; e.post = b.id; return b;
}
// an unfinished one is given up: its cost comes back
function dropPost(g, e) { const b = lairPost(g, e); if (b) { if (!b.done) g._refund(b.owner, BUILDINGS[POST].cost); g._kill(b, null); } e.post = 0; }
// the outpost fell (Game._kill): the cave is free again
export function lairPostLost(g, b) {
  const e = g.entities.get(b.lair); if (!e || e.post !== b.id) return;
  e.post = 0; e.cap = 0; e.by = -1; if (e.holder !== b.owner) return;
  e.holder = -1; e.payT = 0; g.events.emit('lair', { e, was: b.owner, owner: -1, post: 1 });
}
// units ordered to a cave: the soldiers first deal with what stands in the way, then all gather before its mouth, where
// the commander begins by himself. Without him nobody can take it: they still go, and the player is told
export function lairOrder(g, ids, lairId, queue = false) {
  const e = g.entities.get(lairId); if (!e || e.kind !== 'lair' || LAIRS[e.type].sea) return false;
  const us = g._live(ids).filter((u) => !u.naval && !u.aboard); if (!us.length) return false;
  const pid = us[0].owner, p = g.players[pid], b = lairPost(g, e), guard = lairGuard(g, e), all = us.map((u) => u.id);
  const foe = guard ? (p.age >= LAIRS[e.type].age ? guard : null) : b && g.isEnemy(pid, b.owner) ? b : null;
  const men = foe ? us.filter(soldier).map((u) => u.id) : []; let q = queue;
  if (men.length && g.cmdAttack(men, foe.id, queue)) q = true;
  if (q && !queue) { const rest = all.filter((id) => !men.includes(id)); if (rest.length) g.cmdMove(rest, e.x + e.dx * 5, e.z + e.dz * 5); g.cmdMove(men, e.x + e.dx * 5, e.z + e.dz * 5, true); }
  else g.cmdMove(all, e.x + e.dx * 5, e.z + e.dz * 5, queue);
  if (!us.some((u) => u.type === HERO) && !(e.holder >= 0 && g.isAlly(e.holder, pid))) g.events.emit('lairNo', { e, owner: pid, why: 'hero' });
  return true;
}
const pay = (g, p, r) => { for (const k in r) p.res[k] = (p.res[k] || 0) + r[k]; };
// once a second
export function lairTick(g) {
  if (!g.lairs.length) return;
  krakenSink(g);
  for (const e of g.lairs) {
    const L = LAIRS[e.type], h = e.holder >= 0 ? g.players[e.holder] : null;
    if (h && (h.defeated || h.left)) { if (lairPost(g, e)) dropPost(g, e); if (e.holder >= 0) { e.holder = -1; e.payT = 0; g.events.emit('lair', { e, was: h.id, owner: -1 }); } }
    // (a match saved before there were outposts: the holder's stands there finished)
    if (e.post == null && !L.sea) { e.post = 0; if (e.holder >= 0) putPost(g, e, e.holder, true); }
    if (e.holder >= 0 && L.pay && ++e.payT >= LAIR_PAY) { e.payT = 0; pay(g, g.players[e.holder], L.pay); }
    let who = -1; const n = lairMen(g, e), hold = lairNeed(e).hold;
    for (const p of g.players) if (n[p.id] && !p.defeated && lairWhy(g, e, p.id, n) === '') { who = p.id; break; }
    if (who < 0) {   // (left alone: the work falls back, then the site is given up)
      if (e.cap > 0) e.cap = Math.max(0, e.cap - 2);
      const b = lairPost(g, e); if (b && !b.done) { b.progress = e.cap / hold; if (!e.cap) dropPost(g, e); }
      if (!e.cap) e.by = -1; continue;
    }
    if (e.by !== who) {
      e.by = who; e.cap = 0; g.events.emit('lairTry', { e, owner: who });
      if (!L.sea && !lairPost(g, e) && putPost(g, e, who, false)) g._pay(who, BUILDINGS[POST].cost);
    }
    const b = lairPost(g, e);
    if (b && !b.done) { b.progress = Math.min(1, (e.cap + 1) / hold); b.hp = Math.min(b.maxHp, b.hp + b.maxHp / hold); }
    if (++e.cap < hold) continue;
    if (b && !b.done) g._complete(b);
    const was = e.holder, first = !e.won; e.holder = who; e.cap = 0; e.by = -1; e.payT = 0;
    if (first) { e.won = 1; pay(g, g.players[who], L.first); }
    g.events.emit('lair', { e, was, owner: who, first });
  }
}
// every so often: an AI whose army is at home sends it with the commander to a cave it may take
export function aiLairs(g) {
  if (g.cfg.mapType === 'kraken') return aiHoard(g);
  for (const p of g.players) {
    if (!p.isAI || p.defeated || p.age < 2 || !g.lairs.length) continue;
    const hero = g.units.find((u) => u.owner === p.id && u.type === HERO && !u.dead && !u.garrisoned && !u.aboard);
    if (!hero || hero.hp < hero.maxHp * 0.5 || (hero.order && !hero.order.auto) || !g.canAfford(p.id, BUILDINGS[POST].cost)) continue;
    let e = null, bd = 1e9;
    for (const l of g.lairs) { const w = lairWhy(g, l, p.id); if (w === 'own' || w === 'age' || w === 'foe' || w === 'cost') continue; const d = dhypot(l.x - hero.x, l.z - hero.z); if (d < bd) { bd = d; e = l; } }
    if (!e) continue;
    const b = lairGuard(g, e), want = b ? (e.type === 'abra' ? 26 : 36) : LAIR_MEN + 5;
    const men = g.units.filter((u) => u.owner === p.id && !u.dead && !u.garrisoned && !u.aboard && u.type !== HERO && soldier(u) && !UNITS[u.type].titan && UNITS[u.type].cls !== 'siege' && (!u.order || u.order.auto) && dhypot(u.x - hero.x, u.z - hero.z) < 34).slice(0, want + 6);
    if (men.length < want) continue;
    g.cmdLair(men.map((u) => u.id).concat(hero.id), e.id);
  }
}
