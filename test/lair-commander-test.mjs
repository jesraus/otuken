// only the commander carries out a cave's treasure (owner 2026-12-23 / 24, src/sim/lair.js). node test/lair-commander-test.mjs
import { Game } from '../src/sim/game.js';
import { LAIR_HOLD, aiLairs, lairGuard, lairWhy } from '../src/sim/lair.js';
import { HERO } from '../src/sim/kut.js';
const LAIR_MEN = 15;   // (a real army against the serpent; the cave itself asks for no number of soldiers since 2026-12-24)
let bad = 0; const ok = (c, t) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if (!c) bad++; };
const run = (g, s) => { for (let i = 0; i < s * 10; i++) g.update(.1); };
const g = new Game({ mapSize: 160, enemies: 1, difficulty: 'easy', seed: 11, startRes: 'high', mapType: 'plains' }); g.ais.length = 0;
const L = g.lairs.find(l => l.type === 'abra'), p = g.players[0], q = g.players[1], no = []; g.events.on('lairNo', e => no.push(e));
const lost = []; g.events.on('lair', e => lost.push(e));
p.age = q.age = 2; for (const x of [p, q]) for (const k in x.res) x.res[k] = 2000;
const hero = g.units.find(u => u.type === HERO && u.owner === 0), men = [];
for (let i = 0; i < LAIR_MEN + 3; i++) { const f = g._freeNear(L.x + 12 + i % 5, L.z + 14 + ((i / 5) | 0), 0), u = g._addUnit('swordsman', 0, f.x, f.z); u.hp = u.maxHp = 5000; men.push(u); }
const ids = men.map(u => u.id);
ok(g.execCommand(0, 'cmdLair', [ids, L.id]) && no.length === 1 && no[0].why === 'hero', 'soldiers alone: they go, and the hint is told');
let s = 0; while (lairGuard(g, L) && s++ < 120) run(g, 1); ok(!lairGuard(g, L), `they beat the serpent (${s} s)`);
run(g, 25); ok(L.holder < 0 && !L.cap && lairWhy(g, L, 0) === 'hero', 'and stand there: nothing without the commander');
{ const f = g._freeNear(L.x + 16, L.z + 16, 0); hero.x = f.x; hero.z = f.z; } no.length = 0; const gold = p.res.gold;
g.cmdLair([hero.id], L.id); ok(!no.length, 'the commander is sent: no hint'); s = 0; while (!L.cap && s++ < 40) run(g, 1); ok(L.cap > 0, `he begins (${s} s)`);
run(g, 4); const c = L.cap; g.cmdMove([hero.id], L.x + 30, L.z + 30); run(g, 10); ok(L.cap < c && L.holder < 0, `he leaves: the work falls back (${c} -> ${L.cap})`);
g.cmdLair([hero.id], L.id); s = 0; while (L.holder < 0 && s++ < 40 + LAIR_HOLD) run(g, 1);
ok(L.holder === 0 && lost.length === 1 && lost[0].owner === 0 && p.res.gold >= gold + 600, `he comes back: the treasure is his (${s} s)`);
run(g, 6); ok(!g.lairs.includes(L) && !g.entities.get(L.id), 'and the cave is gone');
{ // the AI sends its commander with the army
  const a = new Game({ mapSize: 160, enemies: 1, difficulty: 'hard', seed: 11, startRes: 'high', mapType: 'plains' }); a.ais.length = 0;
  const A = a.players[1], h = a.units.find(u => u.type === HERO && u.owner === 1); A.age = 2; for (const k in A.res) A.res[k] = 3000;
  for (let i = 0; i < 40; i++) { const f = a._freeNear(h.x + i % 7, h.z + ((i / 7) | 0), 1), u = a._addUnit('swordsman', 1, f.x, f.z); u.hp = u.maxHp = 3000; }
  aiLairs(a); let t = 0; let got = 0; a.events.on('lair', e => { if (e.owner === 1) got++; }); const own = () => got > 0; while (!own() && t < 300) { run(a, 5); t += 5; if (t % 20 === 0) aiLairs(a); }
  ok(own() && !h.dead, `the AI takes a cave with its commander (${t} s)`); }
console.log(bad ? bad + ' FAILED' : 'ALL OK'); process.exit(bad ? 1 : 0);
