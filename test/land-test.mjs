// Pasture headless test: node test/land-test.mjs
import { Game } from '../src/sim/game.js';
import { BUILDINGS, UNITS, TECHS } from '../src/data.js';

const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); else console.log('  ok ', m); return !!c; };
const step = (g, sec) => { for (let i = 0; i < sec * 10; i++) g.update(0.1); };

ok(BUILDINGS.pasture && TECHS.breeding, 'defs exist');

function spotNear(g, type, cx, cz, r0 = 4, r1 = 30) {
  for (let r = r0; r <= r1; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
    if (g.canPlace(type, cx + dx, cz + dz, 0)) return [cx + dx, cz + dz];
  }
  return null;
}

// ---------- pasture ----------
function pastureRun(workers) {
  const g = new Game({ mapSize: 96, enemies: 1, difficulty: 'easy', seed: 21 });
  g.ais.length = 0; // keep the test about player 0
  const p = g.players[0]; p.res.wood = 2000; p.res.food = 2000;
  const s = spotNear(g, 'pasture', p.startX + 4, p.startZ + 4);
  const vs = [];
  for (let i = 0; i < workers; i++) { const f = g._freeNear(s[0] + 1.5 + (i % 3) * 0.6, s[1] + 4.5 + (i / 3 | 0) * 0.6, 0); vs.push(g._addUnit('villager', 0, f.x, f.z)); }
  const id = g.placeBuilding(0, 'pasture', s[0], s[1], vs.map(v => v.id));
  const b = g.getEntity(id);
  step(g, 60);
  if (!b.done) return { done: false };
  g.cmdGather(vs.map(v => v.id), id);
  step(g, 8);
  const f0 = p.res.food;
  step(g, 60);
  const inside = vs.every(v => v.x >= b.tx - 0.05 && v.x <= b.tx + b.size + 0.05 && v.z >= b.tz - 0.05 && v.z <= b.tz + b.size + 0.05);
  return { done: true, food: p.res.food - f0, inside, sheep: b.pasture.sheep, anim: vs.map(v => v.anim) };
}
for (const n of [1, 2, 6]) {
  const r = pastureRun(n);
  console.log(`pasture ${n} workers:`, JSON.stringify(r));
  ok(r.done, `pasture built (${n})`);
  ok(r.food > 0, `pasture yields food with ${n} workers (${r.food}/min)`);
  ok(r.inside, `${n} workers stand inside the pen`);
  ok(r.anim && r.anim.every(a => a === 'farm'), `${n} workers animate 'farm'`);
}

console.log(fails.length ? 'FAIL\n - ' + fails.join('\n - ') : 'ALL OK');
process.exit(fails.length ? 1 : 0);
