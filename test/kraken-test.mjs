// The Kraken and its sunken treasure (src/sim/kraken.js, owner 2026-12-23). node test/kraken-test.mjs
import { Game } from '../src/sim/game.js';
import { LAIRS, lairGuard, lairWhy } from '../src/sim/lair.js';
import { DEN_R, HOARD, KRAKEN, kraken } from '../src/sim/kraken.js';
import { UNITS } from '../src/data.js';

const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); console.log((c ? '  ok   ' : '  FAIL ') + m); return !!c; };
const make = (o = {}) => { const g = new Game({ mapSize: 192, enemies: 1, difficulty: 'easy', seed: 11, startRes: 'high', mapType: 'kraken', ...o }); return g; };
const run = (g, s) => { for (let i = 0; i < s * 30; i++) g.update(1 / 30); };
const fleet = (g, type, n, d = 30, owner = 0) => { const l = g.lairs[0], out = []; for (let i = 0; i < n; i++) { const u = g._addUnit(type, owner, l.x - 8 + (i % 6) * 3.2, l.z + d + ((i / 6) | 0) * 3.2); out.push(u); } return out; };
const fight = (type, n, seed = 11, age = 3, mapSize = 192) => {
  const g = make({ seed, mapSize }); g.ais.length = 0; g.players[0].age = age;
  const us = fleet(g, type, n, 24), b = lairGuard(g, g.lairs[0]); g.cmdAttack(us.map(u => u.id), b.id);
  let t = 0; while (b.live && us.some(u => !u.dead) && t < 240) { run(g, 1); t++; }
  return { won: !b.live, lost: us.filter(u => u.dead).length, t, hp: Math.round(b.hp) };
};
if (process.argv[2] === 'olc') {
  for (const type of ['galley', 'galleon', 'ironclad']) for (const n of [8, 10, 12, 14, 15, 16, 18, 20, 24]) { const r = [11, 5].map(s => fight(type, n, s)); console.log(type, n, r.map(q => `${q.won ? 'yendi' : 'YENİLDİ ' + q.hp} kayıp ${q.lost} (${q.t} sn)`).join(' | ')); }
  process.exit(0);
}

for (const mapSize of [128, 192, 256, 384]) for (const seed of [3, 77]) for (const enemies of [1, 3, 7]) {
  const g = make({ mapSize, seed, enemies }), N = g.map.size, T = g.map.tiles, l = g.lairs[0], tag = `${mapSize} ${seed} ${enemies + 1}p`;
  let w = 0; for (let i = 0; i < N * N; i++) if (T[i] === 3 || T[i] === 4) w++;
  const d = l ? g.players.map(p => Math.hypot(l.x - p.startX, l.z - p.startZ)) : [0];
  if (!(g.lairs.length === 1 && l.type === 'kraken' && kraken(g) && w > N * N * (N * N / (enemies + 1) > 9000 ? 0.5 : 0.42) && Math.min(...d) > DEN_R + 14)) ok(false, `${tag}: ${g.lairs.length} treasure, water ${(w / N / N * 100).toFixed(0)} %, nearest start ${Math.min(...d).toFixed(0)}`);
}
ok(!fails.length, 'one guarded treasure in the open sea, mostly water, on every size');
{ const a = make(), b = make(); ok(a.hash() === b.hash(), 'the same seed: the same sea'); }

{ let sum = 0, k = 0; for (const n of [15, 16, 18, 20]) for (const mapSize of [128, 192]) { const r = fight('galleon', n, 11, 3, mapSize); sum += r.lost; k++; ok(r.won && r.lost >= 9 && r.lost <= 14, `${n} galleons beat it (${r.won ? 'won' : 'lost'}, ${r.lost} sunk, ${r.t} s)`); } sum /= k; ok(sum >= 11 && sum <= 13, `11-13 of them are lost (${sum.toFixed(1)} on average)`); }
{ const r = fight('galleon', 9); ok(!r.won, `9 galleons do not (${r.lost} sunk, ${r.hp} left)`); }

{ // fishing boats: one blow; an auto fisher does not go there
  const g = make(); g.ais.length = 0; const [u] = fleet(g, 'fishboat', 1, 14), t = make(); t.ais.length = 0; const [v] = fleet(t, 'transport', 1, 14);
  g.cmdMove([u.id], g.lairs[0].x, g.lairs[0].z + 9); t.cmdMove([v.id], t.lairs[0].x, t.lairs[0].z + 9); run(g, 9); run(t, 9);
  ok(u.dead, 'a fishing boat that comes near is sunk with one blow'); ok(v.dead, 'so is a transport');
  const s = g._navNearestFreeShoal(g.lairs[0].x, g.lairs[0].z + 5, null, null); ok(s && Math.hypot(s.x - g.lairs[0].x, s.z - g.lairs[0].z - 6.5) >= DEN_R, 'no boat picks a shoal in its den by itself');
}
{ // ships bound elsewhere sail round the den
  const g = make(); g.ais.length = 0; const l = g.lairs[0], [u] = fleet(g, 'transport', 1, 30); u.x = l.x; u.z = l.z + 28; g.cmdMove([u.id], l.x, l.z - 24);
  let near = 99; for (let i = 0; i < 40 * 30; i++) { g.update(1 / 30); near = Math.min(near, Math.hypot(u.x - l.x, u.z - l.z - 6.5)); }
  ok(!u.dead && Math.hypot(u.x - l.x, u.z - l.z + 24) < 6, `a transport crosses the map round the den (nearest ${near.toFixed(1)})`);
}
{ // it heals, stays near its treasure; the treasure is taken once, by ships
  const g = make(); g.ais.length = 0; const l = g.lairs[0], b = lairGuard(g, l), p = g.players[0];
  b.hp = 1000; b.hitT = g.time; run(g, 8); const h = b.hp; run(g, 20); ok(h === 1000 && b.hp > 1400, 'left alone, its wounds close');
  const us = fleet(g, 'galleon', 4, 7); ok(lairWhy(g, l, 0) === 'guard', 'the treasure says: the Kraken');
  for (const u of us) { u.maxHp = u.hp = 9e5; } b.hp = 1; g.cmdAttack(us.map(u => u.id), b.id); run(g, 8); ok(!b.live && !kraken(g), 'it falls');
  const g0 = p.res.gold; g.cmdMove(us.map(u => u.id), l.x, l.z + 6); run(g, HOARD.hold + 8);
  ok(l.won === 1 && l.holder === 0 && p.res.gold - g0 >= LAIRS.kraken.first.gold, 'three warships beside the wreck lift the treasure'); const g1 = p.res.gold; run(g, 25); ok(p.res.gold === g1 && lairWhy(g, l, 1) === 'gone', 'once');
  ok(!g.entities.has(b.id), 'the dead Kraken sinks out of the game');
}
{ // anybody takes the open treasure: one fishing boat, one transport, sent there with a right click
  for (const type of ['fishboat', 'transport', 'galley']) { const g = make(); g.ais.length = 0; const l = g.lairs[0], b = kraken(g); g._kill(b, null); l.guard = 0;
    const [u] = fleet(g, type, 1, 26); g.execCommand(0, 'cmdLair', [[u.id], l.id]); let s = 0; while (!l.won && s++ < 60) run(g, 1); ok(l.won === 1 && l.holder === 0, `one ${type} takes the treasure (${s} s)`); }
}
{ // save and load in the middle of the fight
  const g = make(); g.ais.length = 0; g.players[0].age = 3; const us = fleet(g, 'galleon', 16, 24); g.cmdAttack(us.map(u => u.id), lairGuard(g, g.lairs[0]).id); run(g, 14);
  const h = Game.deserialize(JSON.parse(JSON.stringify(g.serialize()))); h.ais.length = 0; ok(h.lairs.length === 1 && kraken(h) && kraken(h).hp === kraken(g).hp, 'loaded'); run(g, 12); run(h, 12); ok(g.hash() === h.hash(), 'a loaded fight goes on exactly the same');
}
console.log(fails.length ? `${fails.length} FAILED` : 'ALL OK'); process.exit(fails.length ? 1 : 0);
