// The two serpent caves (src/sim/lair.js, owner 2026-12-22). node test/lair-test.mjs
import { Game } from '../src/sim/game.js';
import { LAIRS, LAIR_MEN, LAIR_HOLD, LAIR_PAY, SERPENTS, lairWhy, lairGuard, lairPost } from '../src/sim/lair.js';
import { HERO } from '../src/sim/kut.js';

const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); console.log((c ? '  ok   ' : '  FAIL ') + m); return !!c; };
const make = (o = {}) => new Game({ mapSize: 160, enemies: 1, difficulty: 'easy', seed: 11, startRes: 'high', mapType: 'plains', ...o });
const run = (g, s) => { for (let i = 0; i < s * 30; i++) g.update(1 / 30); };

for (const mapType of ['plains', 'lakes', 'hills', 'forest', 'islands', 'river']) for (const mapSize of [128, 192]) for (const seed of [3, 77]) {
  let g; try { g = make({ mapType, mapSize, seed, enemies: 3 }); } catch (e) { ok(false, `${mapType} ${mapSize} ${seed}: ${e.message}`); continue; }
  const d = Math.min(...g.players.map(p => Math.min(...g.lairs.map(l => Math.hypot(l.x - p.startX, l.z - p.startZ)))));
  if (g.lairs.length !== 2 || d < mapSize * 0.13 || g.lairs.some(l => !lairGuard(g, l))) ok(false, `${mapType} ${mapSize} ${seed}: ${g.lairs.length} caves, nearest start ${d.toFixed(0)}`);
}
ok(!fails.length, 'two caves with their serpents on every kind of map, not at anybody\'s door');
ok(make({ tutorial: true }).lairs.length === 0, 'none in the tutorial');
{ const a = make(), b = make(); ok(a.hash() === b.hash() && a.lairs[0].x === b.lairs[0].x, 'the same seed: the same caves'); }

const g = make(); g.ais.length = 0;
const [abra, yutpa] = ['abra', 'yutpa'].map(t => g.lairs.find(l => l.type === t)), p = g.players[0];
ok(abra && yutpa && LAIRS.abra.age === 2 && LAIRS.yutpa.age === 3, 'Abra from the third age, Yutpa from the fourth');
const hero = g.units.find(u => u.type === HERO && u.owner === 0), at = (u, l, i = 0) => { u.x = l.x + l.dx * 4.6 + (i % 5) * 0.6 - 1.2; u.z = l.z + l.dz * 4.6 + ((i / 5) | 0) * 0.6; u.order = null; u.queue = []; u.path = null; };
const men = []; for (let i = 0; i < LAIR_MEN; i++) men.push(g._addUnit('swordsman', 0, 20 + i * 0.5, 20));
const put = (l) => { at(hero, l); men.forEach((u, i) => { at(u, l, i + 1); u.hp = u.maxHp; }); g._buildGrid && g._buildGrid(); };

{ // too young: neither side touches the other
  const b = lairGuard(g, abra), hp = b.hp, h0 = men.reduce((s, u) => s + u.hp, 0);
  put(abra); g.cmdAttack(men.map(u => u.id), b.id); run(g, 6);
  ok(b.hp === hp && men.reduce((s, u) => s + u.hp, 0) === h0, 'before the third age the serpent and the soldiers leave each other alone');
  ok(lairWhy(g, abra, 0) === 'age', 'the cave says: the age');
}
{ // of age: it fights, and is beaten by a real army
  p.age = 2; for (const u of men) { u.maxHp = u.hp = 5000; } hero.maxHp = hero.hp = 5000; put(abra);
  const b = lairGuard(g, abra), h0 = men.reduce((s, u) => s + u.hp, 0) + hero.hp;
  ok(lairWhy(g, abra, 0) === 'guard', 'the cave says: the serpent');
  g.cmdAttack(men.map(u => u.id).concat(hero.id), b.id); run(g, 5);
  ok(b.hp < b.maxHp && men.reduce((s, u) => s + u.hp, 0) + hero.hp < h0, 'of age: they fight');
  let s = 0; while (lairGuard(g, abra) && s < 90) { run(g, 1); s++; }
  ok(!lairGuard(g, abra), `the serpent falls (${s} s against ${LAIR_MEN} swordsmen)`);
}
{ // taking it
  const gold = p.res.gold, bor = p.res.bor; abra.cap = 0; put(abra);
  hero.x += 40; run(g, 2); ok(lairWhy(g, abra, 0) === 'hero' && !abra.cap, 'not without the commander');
  put(abra); const far = men.slice(0, 3); for (const u of far) { u.x = p.startX; u.z = p.startZ; } run(g, 2); ok(lairWhy(g, abra, 0) === 'men' && !abra.cap, `not with fewer than ${LAIR_MEN} soldiers`);
  put(abra); run(g, 5); ok(abra.cap >= 4 && abra.holder < 0, 'with both it is being taken');
  const s = Game.deserialize(g.serialize()); s.ais.length = 0; ok(s.lairs.length === 2 && s.lairs[0].cap === g.lairs[0].cap && s.hash() === g.hash(), 'saved and loaded alike');
  const foe = g._addUnit('archer', 1, abra.x + abra.dx * 6, abra.z + abra.dz * 6); foe.hp = foe.maxHp = 1e6; const c = abra.cap; run(g, 2);
  ok(lairWhy(g, abra, 0) === 'foe' && abra.cap < c, 'an enemy soldier there stops it'); g._kill(foe, null);
  put(abra); for (let i = 0; i < 4 && abra.holder < 0; i++) { put(abra); run(g, LAIR_HOLD / 2); }
  ok(abra.holder === 0, 'held long enough: it is his');
  ok(p.res.gold >= gold + LAIRS.abra.first.gold && p.res.bor >= bor + LAIRS.abra.first.bor, 'the treasure is paid');
  const g1 = p.res.gold; run(g, LAIR_PAY * 2 + 1); ok(p.res.gold >= g1 + LAIRS.abra.pay.gold * 2 && p.res.gold <= g1 + LAIRS.abra.pay.gold * 4, 'and a small income after that');
}
{ // the other side can take it back, the treasure is not paid twice
  for (const u of men.concat(hero)) { u.x = p.startX; u.z = p.startZ + 2; u.order = null; }
  const q = g.players[1], h2 = g.units.find(u => u.type === HERO && u.owner === 1), gold = q.res.gold; q.age = 2;
  const m2 = []; for (let i = 0; i < LAIR_MEN; i++) m2.push(g._addUnit('swordsman', 1, 30, 30));
  for (let j = 0; j < 2; j++) q.res.stone = q.res.wood = 500;
  at(h2, abra); m2.forEach((u, j) => at(u, abra, j + 1)); run(g, 3); ok(lairWhy(g, abra, 1) === 'post' && abra.holder === 0, 'not while the first one\'s outpost stands');
  g._kill(lairPost(g, abra), h2); ok(abra.holder === -1, 'the outpost falls: the cave is free');
  for (let i = 0; i < 5 && abra.holder !== 1; i++) { at(h2, abra); m2.forEach((u, j) => at(u, abra, j + 1)); run(g, LAIR_HOLD / 2); }
  ok(abra.holder === 1, 'the other side takes it'); ok(q.res.gold < gold + LAIRS.abra.first.gold, 'without a second treasure');
  ok(lairWhy(g, yutpa, 1) === 'age', 'Yutpa still sleeps for the third age');
  g.players[1].defeated = true; run(g, 2); ok(abra.holder === -1, 'a beaten side loses its cave');
}
ok(SERPENTS.abra.hp < SERPENTS.yutpa.hp, 'Yutpa is the greater one');
console.log(fails.length ? `\n${fails.length} FAILED` : '\nall ok'); process.exit(fails.length ? 1 : 0);
