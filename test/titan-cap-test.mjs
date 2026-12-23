// Titan cap (owner 2026-12-22): at most TITAN_MAX titans in all, whatever their kinds.
// node test/titan-cap-test.mjs
import { Game, TITAN_MAX } from '../src/sim/game.js';
import { ritualBack } from '../src/sim/rites.js';
import { UNITS } from '../src/data.js';

const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); console.log((c ? '  ok   ' : '  FAIL ') + m); return !!c; };

const titans = Object.keys(UNITS).filter(k => UNITS[k].titan);
ok(TITAN_MAX === 3 && titans.length === 3, 'three kinds, three in all: ' + titans.join(', '));
const make = () => {
  const g = new Game({ mapSize: 160, enemies: 1, difficulty: 'easy', seed: 7, startRes: 'high', mapType: 'continent' });
  g.ais.length = 0;
  const p = g.players[0]; p.age = 4; p.popCap = 1000;
  for (const k of Object.keys(p.res)) p.res[k] = 1e7;
  p.res.bor = 1e7;
  const temples = []; for (let i = 0; i < 6; i++) { const b = g._addBuilding('otuken', 0, 40 + i * 14, 40, true); ritualBack(b); temples.push(b); }   // (every gate with its ritual done)
  return { g, temples, train: (t) => temples.some(b => g.train(b.id, t)) };
};
{ const { g, train, temples } = make();
  for (const t of titans) ok(train(t), `mixed: ${t} may be trained`);
  temples.forEach(b => ritualBack(b)); for (const t of titans) ok(!train(t), `mixed: a fourth titan (${t}) is refused`);
  ok(g.titanCount(0) === TITAN_MAX, 'three titans in all'); }
{ const { g, train, temples } = make();
  for (let i = 0; i < TITAN_MAX; i++) ok(train(titans[0]), `one kind: #${i + 1} may be trained`);
  temples.forEach(b => ritualBack(b)); for (const t of titans) ok(!train(t), `one kind: then ${t} is refused`);
  ok(g.titanCount(0, titans[0]) === TITAN_MAX, 'counted by kind'); }

if (fails.length) { console.log('\n' + fails.length + ' failed'); process.exit(1); }
console.log('\nall ok');
