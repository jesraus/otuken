// Ötüken - the two serpent caves (owner 2026-12-22: "yılan karakter oyunda mağaralarda bulunsun", "tarafsız ... oyun
// haritasında 2 tane bulunsun, ele geçirmek için 3. çağ ya da 4. çağa geçme şartı ve belirli başlı şartlar olsun").
// Abra and Yutpa are the two great serpents of the Altai under-world. Each sleeps before its cave until somebody of the
// right age comes. Whoever beats it brings his commander to the mouth of the cave: only he can carry out what lies in it.
// The treasure is taken once and goes straight to the player's stores, then the cave falls in and is gone (owner 2026-12-24:
// "hazineler alınınca mağara vs kaybolmalı, kullanıcıya içindeki ödül yansımalı"); the sunken treasure of the sea map likewise.
// A cave is an entity of its own kind ('lair', owner -1), so nothing that walks over buildings, units or resources
// meets it by accident. Pure simulation: no DOM, no three, deterministic.
import { dhypot } from './dmath.js';
import { UNITS } from '../data.js';
import { HERO } from './kut.js';
import { HOARD, KRAKEN, aiHoard, hoardShips, krakenSink, placeHoard } from './kraken.js';

export const LAIR_MEN = 0, LAIR_HOLD = 10, LAIR_R = 8, LAIR_SIZE = 5, LAIR_GONE = 4;
export const LAIRS = {
  abra: { id: 'abra', name: 'Abra Mağarası', guard: 'Abra', age: 2, first: { gold: 600, food: 300, bor: 150 },
    desc: 'Yeraltının dev yılanı Abra bu mağarayı bekler. 3. çağdan önce uyanmaz. Mağarayı alan, 10 köylüsünü yılan askere çevirebilir.' },
  yutpa: { id: 'yutpa', name: 'Yutpa Mağarası', guard: 'Yutpa', age: 3, first: { gold: 1000, food: 500, bor: 250 },
    desc: 'Yeraltının iki dev yılanından büyüğü Yutpa bu mağarayı bekler. 4. çağdan önce uyanmaz. Mağarayı alan, 10 köylüsünü yılan askere çevirebilir.' },
};
for (const L of [LAIRS.abra, LAIRS.yutpa]) L.yilan = 10;   // (owner 2026-12-25) and the leave to turn this many villagers into snake soldiers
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
// what a player still lacks to take a treasure: 'age' | 'guard' | 'hero' | 'men' | 'foe' | '' (it is being carried out) |
// 'gone': somebody has taken it already
export function lairWhy(g, e, pid, n = lairMen(g, e)) {
  const L = LAIRS[e.type], p = g.players[pid];
  if (e.won) return 'gone';
  if (!p || p.age < L.age) return 'age';
  if (lairGuard(g, e)) return 'guard';
  for (const o in n) if (g.isEnemy(pid, +o) && (n[o].men || n[o].hero)) return 'foe';
  const c = n[pid], q = lairNeed(e); if (q.hero && (!c || !c.hero)) return 'hero';
  return !c || c.men < q.men ? 'men' : '';
}
// the emptied cave (or wreck) is gone: its ground, its water, is open again
function lairGone(g, e) {
  const N = g.map.size; for (let j = 0; j < e.size; j++) for (let i = 0; i < e.size; i++) g.map.blocked[(e.tz + j) * N + e.tx + i] = 0;
  g._blkMark(e.tx, e.tz, e.size, e.size); g._navBlkV = (g._navBlkV || 0) + 1;
  const b = LAIRS[e.type].sea && e.guard && g.entities.get(e.guard); if (b && !b.dead) g._kill(b, null);
  g.lairs.splice(g.lairs.indexOf(e), 1); g.entities.delete(e.id); e.dead = true; g.events.emit('remove', { e });
}
// units ordered to a cave: the soldiers first deal with what stands in the way, then all gather before its mouth, where
// the commander begins by himself. Without him nobody can take it: they still go, and the player is told
export function lairOrder(g, ids, lairId, queue = false) {
  const e = g.entities.get(lairId); if (!e || e.kind !== 'lair' || e.won) return false;
  if (LAIRS[e.type].sea) {   // the sunken treasure: the ships lie down beside it; warships first deal with what guards it, once it is seen
    const sh = g._live(ids).filter((u) => u.naval), b = lairGuard(g, e); if (!sh.length) return false;
    const war = b && !b.hid ? sh.filter((u) => UNITS[u.type].atk > 0 && u.type !== 'fishboat').map((u) => u.id) : [], rest = sh.map((u) => u.id).filter((id) => !war.includes(id));
    if (war.length && g.cmdAttack(war, b.id, queue)) g.cmdMove(war, e.x, e.z + 6, true);
    if (rest.length) g.cmdMove(rest, e.x, e.z + 6, queue);
    return true;
  }
  const us = g._live(ids).filter((u) => !u.naval && !u.aboard); if (!us.length) return false;
  const pid = us[0].owner, p = g.players[pid], guard = lairGuard(g, e), all = us.map((u) => u.id);
  const foe = guard ? (p.age >= LAIRS[e.type].age ? guard : null) : null;
  const men = foe ? us.filter(soldier).map((u) => u.id) : []; let q = queue;
  if (men.length && g.cmdAttack(men, foe.id, queue)) q = true;
  if (q && !queue) { const rest = all.filter((id) => !men.includes(id)); if (rest.length) g.cmdMove(rest, e.x + e.dx * 5, e.z + e.dz * 5); g.cmdMove(men, e.x + e.dx * 5, e.z + e.dz * 5, true); }
  else g.cmdMove(all, e.x + e.dx * 5, e.z + e.dz * 5, queue);
  if (!us.some((u) => u.type === HERO)) g.events.emit('lairNo', { e, owner: pid, why: 'hero' });
  return true;
}
const pay = (g, p, r) => { for (const k in r) p.res[k] = (p.res[k] || 0) + r[k]; };
// once a second
export function lairTick(g) {
  if (!g.lairs.length) return;
  krakenSink(g);
  for (const e of g.lairs.slice()) {
    const L = LAIRS[e.type];
    if (e.won) { if (g.time - e.goneT >= LAIR_GONE) lairGone(g, e); continue; }
    let who = -1; const n = lairMen(g, e), hold = lairNeed(e).hold;
    for (const p of g.players) if (n[p.id] && !p.defeated && lairWhy(g, e, p.id, n) === '') { who = p.id; break; }
    if (who < 0) { if (e.cap > 0) e.cap = Math.max(0, e.cap - 2); if (!e.cap) e.by = -1; continue; }   // (left alone: the work falls back)
    if (e.by !== who) { e.by = who; e.cap = 0; g.events.emit('lairTry', { e, owner: who }); }
    if (++e.cap < hold) continue;
    e.holder = who; e.won = 1; e.goneT = g.time; e.cap = 0; e.by = -1; pay(g, g.players[who], L.first); if (L.yilan) g.players[who].yilan = (g.players[who].yilan || 0) + L.yilan;
    g.events.emit('lair', { e, owner: who });
  }
}
// villagers become snake soldiers where they stand, as many as the taken caves still allow; answers how many did
export function toSnakes(g, ids) {
  const us = g._live(ids).filter((u) => YILAN_FROM.has(u.type) && !u.aboard && !u.garrisoned); if (!us.length) return 0;
  const p = g.players[us[0].owner], go = us.filter((u) => u.owner === p.id).slice(0, Math.max(0, p.yilan || 0)); if (!go.length) return 0;
  g.cmdStop(go.map((u) => u.id)); const hp = g._uMaxHp(YILAN, p.id);
  for (const u of go) { u.type = YILAN; u.maxHp = u.hp = hp; u.carry = null; u.attackT = -99; g.events.emit('yilan', { e: u, owner: p.id }); }
  p.yilan -= go.length; return go.length;
}
export const YILAN = 'yilan', YILAN_FROM = new Set(['villager', 'oduncu', 'madenci']);
// an AI turns two at a time while it has villagers enough for its work
export function aiSnakes(g) {
  for (const p of g.players) {
    if (!p.isAI || p.defeated || !(p.yilan > 0)) continue;
    const vs = g.units.filter((u) => u.owner === p.id && !u.dead && u.type === 'villager' && !u.aboard && !u.garrisoned); if (vs.length < 18) continue;
    toSnakes(g, (vs.filter((u) => !u.order).concat(vs.filter((u) => u.order && u.order.type !== 'build'))).slice(0, 2).map((u) => u.id));
  }
}
// every so often: an AI whose army is at home sends it with the commander to a cave it may take
export function aiLairs(g) {
  if (g.cfg.mapType === 'kraken') return aiHoard(g);
  for (const p of g.players) {
    if (!p.isAI || p.defeated || p.age < 2 || !g.lairs.length) continue;
    const hero = g.units.find((u) => u.owner === p.id && u.type === HERO && !u.dead && !u.garrisoned && !u.aboard);
    if (!hero || hero.hp < hero.maxHp * 0.5 || (hero.order && !hero.order.auto)) continue;
    let e = null, bd = 1e9;
    for (const l of g.lairs) { const w = lairWhy(g, l, p.id); if (w === 'gone' || w === 'age' || w === 'foe') continue; const d = dhypot(l.x - hero.x, l.z - hero.z); if (d < bd) { bd = d; e = l; } }
    if (!e) continue;
    const b = lairGuard(g, e), want = b ? (e.type === 'abra' ? 26 : 36) : 20;
    const men = g.units.filter((u) => u.owner === p.id && !u.dead && !u.garrisoned && !u.aboard && u.type !== HERO && soldier(u) && !UNITS[u.type].titan && UNITS[u.type].cls !== 'siege' && (!u.order || u.order.auto) && dhypot(u.x - hero.x, u.z - hero.z) < 34).slice(0, want + 6);
    if (men.length < want) continue;
    g.cmdLair(men.map((u) => u.id).concat(hero.id), e.id);
  }
}
