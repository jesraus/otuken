// Titan cap (friends' notes 2026-12-14): at most TITAN_MAX of EACH titan, so 9 in all but never 4 of one kind.
// node test/titan-cap-test.mjs
import { Game, TITAN_MAX } from '../src/sim/game.js';
import { UNITS } from '../src/data.js';

const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); console.log((c ? '  ok   ' : '  FAIL ') + m); return !!c; };

const g = new Game({ mapSize: 160, enemies: 1, difficulty: 'easy', seed: 7, startRes: 'high', mapType: 'continent' });
g.ais.length = 0;
const p = g.players[0];
p.age = 4;
for (const k of Object.keys(p.res)) p.res[k] = 1e7;
p.res.bor = 1e7;
p.popCap = 1000;
const titans = Object.keys(UNITS).filter(k => UNITS[k].titan);
ok(titans.length === 3, 'three titans: ' + titans.join(', '));
// a finished temple of each, so queues are not the limit
const temples = [];
for (let i = 0; i < 6; i++) {
  const b = g._addBuilding('otuken', 0, 40 + i * 14, 40, true);
  temples.push(b);
}
const trainOne = (t) => temples.some(b => g.train(b.id, t));
for (const t of titans) {
  for (let i = 0; i < TITAN_MAX; i++) ok(trainOne(t), `${t} #${i + 1} may be trained`);
  ok(!trainOne(t), `${t} #${TITAN_MAX + 1} is refused`);
  ok(g.titanCount(0, t) === TITAN_MAX, `${TITAN_MAX} ${t} counted`);
}
ok(g.titanCount(0) === TITAN_MAX * titans.length, `${TITAN_MAX * titans.length} titans in all`);

if (fails.length) { console.log('\n' + fails.length + ' failed'); process.exit(1); }
console.log('\nall ok');
