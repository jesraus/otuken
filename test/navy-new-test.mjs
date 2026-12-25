// The firebird ship (a long, guided reach against buildings, one shot in 12 s, dearer than every other ship) and the young
// Kraken that follows whoever beat the great one (owner 2026-12-25).
import { Game, effectiveRange } from '../src/sim/game.js';
import { lairGuard } from '../src/sim/lair.js';
import { UNITS, BUILDINGS } from '../src/data.js';
const fails = []; const ok = (c, m) => { if (!c) fails.push(m); console.log((c ? '  ok   ' : '  FAIL ') + m); };
const make = (o = {}) => { const g = new Game({ mapSize: 128, enemies: 1, difficulty: 'easy', seed: 11, startRes: 'high', mapType: 'kraken', fog: 'off', reveal: true, ...o }); g.ais.length = 0; for (const p of g.players) p.age = 3; return g; };
const run = (g, s, each) => { for (let i = 0; i < s * 30; i++) { g.update(1 / 30); if (each) each(); } };
const U = UNITS.alevkusu, sum = (c) => Object.values(c).reduce((a, b) => a + b, 0), ships = ['fishboat', 'transport', 'galley', 'galleon', 'ironclad'];
ok(ships.every(s => sum(U.cost) > sum(UNITS[s].cost) && U.cost.gold > (UNITS[s].cost.gold || 0)), 'dearer than every other ship');
ok(U.rof === 12 && BUILDINGS.dock.trains.includes('alevkusu'), 'one shot in 12 seconds, built in the dock');
{ const g = make(), p = g.players[0]; ok(effectiveRange('unit', 'alevkusu', p) >= 3 * effectiveRange('unit', 'galley', p), `reaches three times as far as the others (${effectiveRange('unit', 'alevkusu', p)} / ${effectiveRange('unit', 'galley', p)})`); }
{ // it hits a building from far off, and a ship that sails away while the bird is in the air
  const g = make(), l = g.lairs[0], N = g.map.size; const S = g._addUnit('alevkusu', 0, l.x - 24, l.z + 26), T = g._addUnit('galley', 1, l.x - 4, l.z + 30);
  g.cmdMove([T.id], T.x + 14, T.z); run(g, 1.5); g.cmdAttack([S.id], T.id); let shots = 0, last = 0, x0 = 0; const h0 = T.hp; g.events.on('attack', ({ attacker }) => { if (attacker === S) { shots++; if (shots === 1) { x0 = T.x; last = g.time; } } });
  let hit = 0; run(g, 5, () => { if (!hit && T.hp < h0) hit = T.x; });
  ok(shots === 1 && hit - x0 > 1.5, `the bird follows a ship on the move (${h0} -> ${Math.round(T.hp)}, it went ${(hit - x0).toFixed(1)} meanwhile)`);
  const tc = g.buildings.find(b => b.owner === 1 && b.type === 'towncenter'); let best = null; for (let z = 2; z < N - 2; z++) for (let x = 2; x < N - 2; x++) { const d = Math.hypot(x - tc.x, z - tc.z); if (g.map.tiles[z * N + x] === 4 && d > 26 && d < 32 && Math.hypot(x - l.x, z - l.z) > 24) { best = [x, z]; break; } }
  const A = g._addUnit('alevkusu', 0, best[0] + .5, best[1] + .5), b0 = tc.hp; let n = 0; g.events.on('attack', ({ attacker }) => { if (attacker === A) n++; }); g.cmdAttack([A.id], tc.id); run(g, 26); const one = (b0 - tc.hp) / Math.max(1, n);
  ok(n >= 2 && n <= 3 && one > 200, `hits a town centre from ${Math.hypot(A.x - tc.x, A.z - tc.z).toFixed(0)} tiles: ${n} shots in 26 s, ${one.toFixed(0)} each`);
  const B = g._addUnit('ironclad', 0, 0, 0); ok(g._dmg(U.atk, U.bonus, false, tc) / 12 > g._dmg(UNITS.ironclad.atk, UNITS.ironclad.bonus, false, tc) / UNITS.ironclad.rof, 'per second it is better against buildings than the Dragon Ship'); B.hp = 0;
}
{ // the last blow brings a young Kraken with a third of the strength; it goes where it is sent, in water only
  const g = make(), l = g.lairs[0], k = lairGuard(g, l), big = k.maxHp; let ours = null; g.events.on('krakenOurs', (q) => { ours = q; });
  const ss = []; for (let i = 0; i < 16; i++) ss.push(g._addUnit('galleon', 0, l.x - 8 + (i % 6) * 3.2, l.z + 24 + ((i / 6) | 0) * 3.2)); g.cmdAttack(ss.map(u => u.id), k.id); let t = 0; while (k.live && t < 200) { run(g, 1); t++; } run(g, 14);
  const y = ours && ours.e; ok(y && y.owner === 0 && y.type === 'genckraken' && !g.units.some(u => u.type === 'genckraken' && u.owner === 1), 'the winner gets the young Kraken');
  ok(y && Math.abs(y.maxHp / big - 1 / 3) < .02 && UNITS.genckraken.atk === 80, `a third of its health (${y && y.maxHp} / ${big}) and of its blow`);
  if (y) { const N = g.map.size, wet = () => { const q = g.map.tiles[(y.z | 0) * N + (y.x | 0)]; return q === 3 || q === 4; }; let dry = 0; const x0 = y.x, z0 = y.z; g.cmdMove([y.id], y.x + 14, y.z + 6); run(g, 9, () => { if (!wet()) dry++; }); ok(Math.hypot(y.x - x0, y.z - z0) > 6 && !dry, 'it goes where it is sent');
    const p = g.players[1]; g.cmdMove([y.id], p.startX, p.startZ); run(g, 40, () => { if (!wet()) dry++; }); ok(!dry, 'sent ashore it stays in the water');
    const e = g._addUnit('transport', 1, y.x + 3, y.z), h = e.hp; e.x = y.x + 3; e.z = y.z; g.cmdAttack([y.id], e.id); run(g, 7); ok(e.hp < h, 'its arms strike ships'); }
  const w = make(), a = make(); run(w, 5); run(a, 5); ok(w.hash() === a.hash(), 'the same on both sides');
}
console.log(fails.length ? `FAIL: ${fails.length}` : 'ALL OK'); process.exit(fails.length ? 1 : 0);
