// (owner 2026-12-24) winged titans go straight over water, mountains and woods; only buildings stand in their way: node test/titan-flight-test.mjs
import { Game } from '../src/sim/game.js';
let bad = 0; const ok = (c, m) => { console.log(c ? '  ok ' : 'FAIL ', m); if (!c) bad++; };
const run = (g, s, f) => { for (let i = 0; i < s * 10; i++) { g.update(0.1); if (f) f(); } };
for (const [mapType, type, civ, flies] of [['kraken', 'evren', 'turk', 1], ['kraken', 'tugrul', 'viking', 1], ['islands', 'evren', 'sasani', 1], ['mountains', 'tugrul', 'turk', 1], ['kraken', 'evren', 'bizans', 0], ['kraken', 'tepegoz', 'turk', 0]]) {
  const g = new Game({ mapSize: 192, enemies: 1, difficulty: 'easy', seed: 5, sandbox: true, mapType, civs: [civ, 'cin'] }); g.ais.length = 0;
  const A = g.players[0], B = g.players[1], N = g.map.size, name = mapType + ' ' + civ + ' ' + type;
  const f = g._freeNear(A.startX + 7, A.startZ + 7, 0), u = g._addUnit(type, 0, f.x, f.z); u.stance = 'hold';
  // a spot of open water, or of rock, between the two starts
  let to = null; const want = mapType === 'mountains' ? 5 : 4;
  for (let i = 0, best = 1e9; i < N * N; i++) if (g.map.tiles[i] === want) { const x = i % N + .5, z = (i / N | 0) + .5, d = Math.hypot(x - (A.startX + B.startX) / 2, z - (A.startZ + B.startZ) / 2); if (d < best && x > 3 && z > 3 && x < N - 3 && z < N - 3) { best = d; to = [x, z]; } }
  ok(!!to, name + ': a goal on tile ' + want);
  const L = Math.hypot(to[0] - u.x, to[1] - u.z), x0 = u.x, z0 = u.z; let way = 0, px = u.x, pz = u.z, inside = 0, over = 0;
  g.cmdMove([u.id], to[0], to[1]);
  run(g, 90, () => { way += Math.hypot(u.x - px, u.z - pz); px = u.x; pz = u.z; const i = (u.z | 0) * N + (u.x | 0); if (g._bAt[i] && !g._pass(u.x | 0, u.z | 0, 0)) inside++; if (g.map.tiles[i] === 4 || g.map.tiles[i] === 5 || g.resAt[i]) over++; });
  const left = Math.hypot(to[0] - u.x, to[1] - u.z);
  if (flies) { ok(left < 1, name + ': arrives (left ' + left.toFixed(1) + ' of ' + L.toFixed(0) + ')'); ok(way < L * 1.15, name + ': flies straight, ' + way.toFixed(0) + ' for ' + L.toFixed(0)); ok(over > 0, name + ': passed over water, rock or trees'); run(g, 5); ok(Math.hypot(to[0] - u.x, to[1] - u.z) < 2, name + ': stays there'); }
  else ok(left > 2 && over === 0, name + ': walks, never on water');
  ok(!inside, name + ': never inside a building');
  // to the enemy's town centre: it must get there and hurt it
  if (flies) { const tc = g.buildings.find((b) => b.owner === 1 && b.type === 'towncenter'), hp = tc.hp; g.cmdAttack([u.id], tc.id); run(g, 90); ok(tc.dead || tc.hp < hp, name + ': attacks across the water'); const s = JSON.stringify(g.serialize ? g.serialize() : 0); ok(s.length > 1, name + ': saves'); }
}
console.log(bad ? bad + ' FAIL' : 'ALL OK'); process.exit(bad ? 1 : 0);
