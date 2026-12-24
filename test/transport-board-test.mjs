// boarding and landing in one go (owner 2026-12-23, src/sim/ferry.js). node test/transport-board-test.mjs
import { Game, cargoCap } from '../src/sim/game.js';
import { UNITS } from '../src/data.js';
import { onWay } from '../src/sim/ferry.js';
let bad = 0; const ok = (c, t) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if (!c) bad++; };
const run = (g, s) => { for (let i = 0; i < s * 10; i++) g.update(.1); };
const crowd = (g, x, z, types) => types.map((t, i) => { const f = g._freeNear(x + (i % 9) * .8 - 3, z + ((i / 9) | 0) * .8 - 3, 0); return g._addUnit(t, 0, f.x, f.z); });
const make = (seed, mapType = 'islands', mapSize = 128) => { const g = new Game({ mapSize, enemies: 1, difficulty: 'easy', seed, mapType, startRes: 'high' }); g.ais.length = 0; return g; };
const full = (t) => (t.cargo || []).length;
{
  const g = make(4), p = g.players[0], q = g.players[1], sh = g._navShore(p.startX, p.startZ, 0, 40, true), left = []; g.events.on('boardLeft', e => left.push(e.n));
  const t1 = g._addUnit('transport', 0, sh.wx, sh.wz), w = g._navNearPass(sh.wx + 4, sh.wz + 2, 8), t2 = g._addUnit('transport', 0, w.x, w.z);
  ok(cargoCap(t1) === 40, 'a transport carries 40');
  const men = crowd(g, p.startX + 8, p.startZ + 8, [...Array(30).fill('spearman'), ...Array(20).fill('lightcav'), ...Array(45).fill('archer')].filter(t => UNITS[t])), ids = men.map(u => u.id);
  ok(g.execCommand(0, 'cmdBoard', [ids, t1.id]), `one order for ${ids.length} units`);
  const fast = men.slice().sort((a, b) => UNITS[b.type].speed - UNITS[a.type].speed)[0].type, on1 = onWay(g, t1);
  ok(on1.length === 40 && onWay(g, t2).length === 40, '40 to the chosen ship, 40 to the next one'); ok(men.filter(u => u.type === fast).every(u => on1.includes(u)), `the fastest first (${fast})`);
  ok(left[0] === men.length - 80 && men.filter(u => !u.order || u.order.type !== 'board').length === men.length - 80, `${left[0]} without a seat stay`);
  const s0 = Game.deserialize(g.serialize()); s0.ais.length = 0; ok(s0.hash() === g.hash(), 'saved on the way');
  let s = 0; while (full(t1) + full(t2) < 80 && s++ < 150) run(g, 1); ok(full(t1) === 40 && full(t2) === 40, `both are full after ${s} s: ${full(t1)}, ${full(t2)}`);
  run(s0, 20); const s1 = Game.deserialize(s0.serialize()); s1.ais.length = 0; run(s0, 20); run(s1, 20); ok(s0.hash() === s1.hash(), 'loaded matches run alike');
  const far = g._navShore(q.startX, q.startZ, 0, 40, true); ok([t1, t2].every(t => g.cmdUnload(t.id, far.lx, far.lz)), 'both are sent to the far shore');
  s = 0; while (full(t1) + full(t2) && s++ < 300) run(g, 1); ok(!full(t1) && !full(t2), `all landed (${s} s)`); run(g, 12);
  const out = men.filter(u => u.x && !u.dead && Math.hypot(u.x - far.lx, u.z - far.lz) < 30), tiles = new Set(out.map(u => (u.x | 0) + ',' + (u.z | 0)));
  ok(out.length === 80 && out.every(u => g._navLandPass(u.x | 0, u.z | 0, 0)), 'everyone stands on land there: ' + out.length); ok(tiles.size >= 40, 'spread over ' + tiles.size + ' tiles');
  const m0 = out.map(u => [u.x, u.z]); g.cmdMove(out.map(u => u.id), q.startX, q.startZ); run(g, 12); ok(out.filter((u, i) => Math.hypot(u.x - m0[i][0], u.z - m0[i][1]) > 2).length > out.length * .97, 'and nobody is stuck');
}
{ // one by one (owner 2026-12-24): only the named ones step ashore, the others stay aboard
  const g = make(4), p = g.players[0], sh = g._navShore(p.startX, p.startZ, 0, 40, true), t = g._addUnit('transport', 0, sh.wx, sh.wz), men = crowd(g, p.startX + 6, p.startZ + 6, Array(10).fill('spearman'));
  g.cmdBoard(men.map(u => u.id), t.id); let s = 0; while (full(t) < 10 && s++ < 80) run(g, 1); ok(full(t) === 10, 'ten aboard');
  const one = t.cargo[3]; ok(g.execCommand(0, 'cmdUnload', [t.id, t.x, t.z, [one]]), 'one is sent ashore'); run(g, 6); ok(full(t) === 9 && !g.entities.get(one).aboard && g._navLandPass(g.entities.get(one).x | 0, g.entities.get(one).z | 0, 0), 'only that one stands on land');
  const two = t.cargo.slice(0, 2); for (const id of two) g.execCommand(0, 'cmdUnload', [t.id, t.x, t.z, [id]]); run(g, 6); ok(full(t) === 7 && two.every(id => !g.entities.get(id).aboard), 'two quick clicks: two land');
  ok(!g.execCommand(0, 'cmdUnload', [t.id, t.x, t.z, [one]]) && !g.execCommand(0, 'cmdUnload', [t.id, t.x, t.z, ['x']]), 'nobody who is not aboard');
  g.cmdUnload(t.id, t.x, t.z); run(g, 8); ok(!full(t), 'the rest in one go');
}
{ // the ship waits for those on their way; the second order leaves at once
  const g = make(4), p = g.players[0], q = g.players[1], sh = g._navShore(p.startX, p.startZ, 0, 40, true), t = g._addUnit('transport', 0, sh.wx, sh.wz), men = crowd(g, p.startX + 6, p.startZ + 6, Array(12).fill('spearman'));
  const near = g._addUnit('spearman', 0, sh.lx, sh.lz), far = g._navShore(q.startX, q.startZ, 0, 40, true);
  g.cmdBoard(men.concat(near).map(u => u.id), t.id); g.cmdUnload(t.id, far.lx, far.lz); let s = 0; while (full(t) < 13 && s++ < 60) run(g, 1);
  ok(full(t) === 13, `ordered away early, it waits for all 13 (${s} s)`); s = 0; while (full(t) && s++ < 300) run(g, 1); ok(!full(t), 'and then lands them');
}
{
  const g = make(4), p = g.players[0], q = g.players[1], sh = g._navShore(p.startX, p.startZ, 0, 40, true), t = g._addUnit('transport', 0, sh.wx, sh.wz), near = g._addUnit('spearman', 0, sh.lx, sh.lz), men = crowd(g, p.startX, p.startZ + 12, Array(6).fill('spearman')), far = g._navShore(q.startX, q.startZ, 0, 40, true);
  g.cmdBoard(men.concat(near).map(u => u.id), t.id); let s = 0; while (!full(t) && s++ < 20) run(g, 1); g.cmdUnload(t.id, far.lx, far.lz); run(g, .5); const n = full(t); g.cmdUnload(t.id, far.lx, far.lz); run(g, 2);
  ok(full(t) === n && n < 7 && !onWay(g, t).length, `the order given twice: it leaves with ${n}, the others stay`);
}
// other maps and ships far from the people
for (const [seed, type] of [[2, 'islands'], [9, 'islands'], [5, 'lakes'], [3, 'river'], [6, 'kraken']]) {
  const g = make(seed, type, 160), p = g.players[0], sh = g._navShore(p.startX, p.startZ, 0, 60, true); if (!sh) { console.log('     ' + type + ' ' + seed + ': no shore near'); continue; }
  const out = g._navNearPass(sh.wx + (sh.wx - sh.lx) * 9, sh.wz + (sh.wz - sh.lz) * 9, 9) || { x: sh.wx, z: sh.wz }, t = g._addUnit('transport', 0, out.x, out.z), men = crowd(g, p.startX + 8, p.startZ + 8, Array(40).fill('spearman'));
  const go = g.cmdBoard(men.map(u => u.id), t.id); let s = 0; while (go && full(t) < 40 && s++ < 150) run(g, 1); const n = full(t);
  g.cmdUnload(t.id, t.x, t.z); let k = 0; while (full(t) && k++ < 60) run(g, 1);
  ok(n === 40 && !full(t), `${type} ${seed}: ${n}/40 aboard in ${s} s, landed in ${k} s`);
}
console.log(bad ? bad + ' FAILED' : 'ALL OK'); process.exit(bad ? 1 : 0);
