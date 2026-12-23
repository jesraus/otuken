// only the commander takes a cave, and his outpost holds it (owner 2026-12-23, src/sim/lair.js). node test/lair-commander-test.mjs
import { Game } from '../src/sim/game.js';
import { BUILDINGS } from '../src/data.js';
import { LAIR_MEN, LAIR_HOLD, POST, aiLairs, lairGuard, lairPost, lairWhy } from '../src/sim/lair.js';
import { HERO } from '../src/sim/kut.js';
let bad = 0; const ok = (c, t) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if (!c) bad++; };
const run = (g, s) => { for (let i = 0; i < s * 10; i++) g.update(.1); };
const g = new Game({ mapSize: 160, enemies: 1, difficulty: 'easy', seed: 11, startRes: 'high', mapType: 'plains' }); g.ais.length = 0;
const L = g.lairs.find(l => l.type === 'abra'), p = g.players[0], q = g.players[1], no = []; g.events.on('lairNo', e => no.push(e));
const lost = []; g.events.on('lair', e => lost.push(e));
p.age = q.age = 2; for (const x of [p, q]) for (const k in x.res) x.res[k] = 2000;
const hero = g.units.find(u => u.type === HERO && u.owner === 0), men = [];
for (let i = 0; i < LAIR_MEN + 3; i++) { const f = g._freeNear(L.x + 12 + i % 5, L.z + 14 + ((i / 5) | 0), 0), u = g._addUnit('swordsman', 0, f.x, f.z); u.hp = u.maxHp = 5000; men.push(u); }
const ids = men.map(u => u.id);
ok(!g.isUnlocked(0, 'building', POST) && !g.placeBuilding(0, POST, 20, 20, g.units.filter(u => u.owner === 0 && u.type === 'villager').map(u => u.id)), 'no villager builds an outpost');
ok(g.execCommand(0, 'cmdLair', [ids, L.id]) && no.length === 1 && no[0].why === 'hero', 'soldiers alone: they go, and the hint is told');
let s = 0; while (lairGuard(g, L) && s++ < 120) run(g, 1); ok(!lairGuard(g, L), `they beat the serpent (${s} s)`);
run(g, 25); ok(L.holder < 0 && !L.cap && lairWhy(g, L, 0) === 'hero', 'and stand there: nothing without the commander');
{ const f = g._freeNear(L.x + 16, L.z + 16, 0); hero.x = f.x; hero.z = f.z; } no.length = 0; const st = p.res.stone;
g.cmdLair([hero.id], L.id); ok(!no.length, 'the commander is sent: no hint'); s = 0; while (!L.cap && s++ < 40) run(g, 1);
const b = lairPost(g, L); ok(b && !b.done && b.owner === 0 && p.res.stone === st - BUILDINGS[POST].cost.stone, `he begins the outpost and it is paid (${s} s)`);
ok(g.units.every(u => !u.order || u.order.targetId !== b.id) && !g.cmdBuild(g.units.filter(u => u.type === 'villager' && u.owner === 0).map(u => u.id), b.id), 'villagers do not touch it');
run(g, 8); const c = L.cap; g.cmdMove([hero.id], L.x + 30, L.z + 30); run(g, 10); ok(L.cap < c && L.holder < 0, `he leaves: the work falls back (${c} -> ${L.cap})`);
run(g, 20); ok(!lairPost(g, L) && p.res.stone === st, 'given up: the cost comes back');
g.cmdLair([hero.id], L.id); s = 0; while (L.holder < 0 && s++ < 40 + LAIR_HOLD) run(g, 1);
const o = lairPost(g, L); ok(L.holder === 0 && o && o.done && o.progress === 1, `he comes back: it stands, the cave is his (${s} s)`);
const l = Game.deserialize(g.serialize()); l.ais.length = 0; ok(l.hash() === g.hash() && lairPost(l, l.lairs.find(x => x.id === L.id)), 'saved and loaded alike');
const old = Game.deserialize(g.serialize()); old.ais.length = 0; { const e = old.lairs.find(x => x.id === L.id); old.entities.get(e.post).lair = 0; old._kill(old.entities.get(e.post), null); delete e.post; run(old, 3); ok(e.holder === 0 && lairPost(old, e) && lairPost(old, e).done, 'a cave held in an older save gets its outpost'); }
g.cmdMove(ids.concat(hero.id), p.startX, p.startZ); run(g, 12); ok(L.holder === 0, 'nobody has to stay');
const foe = g._addUnit('swordsman', 1, o.x + 3, o.z + 2); g.cmdAttack([foe.id], o.id); o.hp = 5; run(g, 6);
ok(L.holder === -1 && !L.post && lost.at(-1).post === 1, 'the outpost is pulled down: the cave is free again'); g._kill(foe, null);
{ // the AI sends its commander with the army
  const a = new Game({ mapSize: 160, enemies: 1, difficulty: 'hard', seed: 11, startRes: 'high', mapType: 'plains' }); a.ais.length = 0;
  const A = a.players[1], h = a.units.find(u => u.type === HERO && u.owner === 1); A.age = 2; for (const k in A.res) A.res[k] = 3000;
  for (let i = 0; i < 40; i++) { const f = a._freeNear(h.x + i % 7, h.z + ((i / 7) | 0), 1), u = a._addUnit('swordsman', 1, f.x, f.z); u.hp = u.maxHp = 3000; }
  aiLairs(a); let t = 0; const own = () => a.lairs.some(x => x.holder === 1); while (!own() && t < 300) { run(a, 5); t += 5; if (t % 20 === 0) aiLairs(a); }
  ok(own() && !h.dead, `the AI takes a cave with its commander (${t} s)`); }
console.log(bad ? bad + ' FAILED' : 'ALL OK'); process.exit(bad ? 1 : 0);
