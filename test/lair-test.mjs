// The two serpent caves (src/sim/lair.js, owner 2026-12-22). node test/lair-test.mjs
import { Game } from '../src/sim/game.js';
import { LAIRS, LAIR_GONE, LAIR_HOLD, SERPENTS, lairWhy, lairGuard } from '../src/sim/lair.js';
import { HERO } from '../src/sim/kut.js';
import { BUILDINGS, UNITS } from '../src/data.js';
const LAIR_MEN = 15;   // (a real army against the serpent; the cave itself asks for no number of soldiers since 2026-12-24)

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
  put(abra); const far = men; for (const u of far) { u.x = p.startX; u.z = p.startZ; } run(g, 2); ok(lairWhy(g, abra, 0) === '' && abra.cap >= 1, 'the commander alone is enough'); abra.cap = 0;
  put(abra); run(g, 5); ok(abra.cap >= 4 && abra.holder < 0, 'with both it is being taken');
  const s = Game.deserialize(g.serialize()); s.ais.length = 0; ok(s.lairs.length === 2 && s.lairs[0].cap === g.lairs[0].cap && s.hash() === g.hash(), 'saved and loaded alike');
  const foe = g._addUnit('archer', 1, abra.x + abra.dx * 6, abra.z + abra.dz * 6); foe.hp = foe.maxHp = 1e6; const c = abra.cap; run(g, 2);
  ok(lairWhy(g, abra, 0) === 'foe' && abra.cap < c, 'an enemy soldier there stops it'); g._kill(foe, null);
  put(abra); for (let i = 0; i < 4 && abra.holder < 0; i++) { put(abra); run(g, LAIR_HOLD / 2); }
  ok(abra.holder === 0 && abra.won === 1, 'held long enough: the treasure is his');
  ok(p.res.gold >= gold + LAIRS.abra.first.gold && p.res.bor >= bor + LAIRS.abra.first.bor && p.res.gold < gold + LAIRS.abra.first.gold * 2, 'it is in his stores, once');
}
{ // the emptied cave is gone, for everybody
  const at0 = abra.tz * g.map.size + abra.tx; let gone = 0; g.events.on('remove', ({ e }) => { if (e === abra) gone++; });
  ok(lairWhy(g, abra, 0) === 'gone' && lairWhy(g, abra, 1) === 'gone' && !g.cmdLair([hero.id], abra.id), 'nobody can take it again');
  const s = Game.deserialize(g.serialize()); s.ais.length = 0; run(g, LAIR_GONE + 2); run(s, LAIR_GONE + 2);
  ok(gone === 1 && g.lairs.length === 1 && !g.entities.get(abra.id), 'the cave falls in and is gone'); ok(!g.map.blocked[at0] && g.canPlace('house', abra.tx, abra.tz, 0) !== undefined, 'its ground is open again');
  ok(s.hash() === g.hash() && s.lairs.length === 1, 'saved while it falls: loaded alike'); ok(lairWhy(g, yutpa, 1) === 'age', 'Yutpa still sleeps');
}
{ // the cave's gift (owner 2026-12-25): ten snake soldiers, made of villagers, 1.5 times as strong as the strongest horseman
  const top = Math.max(...Object.values(UNITS).filter(d => d.cls === 'cavalry' && !d.titan && d.id !== HERO && d.id !== 'savasfili').map(d => d.atk)), Y = UNITS.yilan;
  ok(p.yilan === 10 && !(g.players[1].yilan > 0), 'the cave gave him leave for ten, nobody else');
  ok(Y.atk === UNITS.cuirassier.atk * 1.5 && Y.hp >= UNITS.cuirassier.hp && Y.atk >= top, `strength ${Y.atk}, the best horseman ${UNITS.cuirassier.atk}`);
  ok(!Object.values(BUILDINGS).some(b => (b.trains || []).includes('yilan')), 'no building trains them');
  const vs = []; for (let i = 0; i < 14; i++) vs.push(g._addUnit('villager', 0, p.startX + 6 + i * 0.4, p.startZ + 8)); const pop = p.pop;
  const his = g._addUnit('villager', 1, p.startX + 6, p.startZ + 10), sw = men[0];
  ok(!g.cmdYilan([his.id].concat()) || his.type === 'villager', 'a villager of somebody without a cave stays one'); g.cmdYilan([sw.id]); ok(sw.type === 'swordsman' && p.yilan === 10, 'a soldier cannot be turned');
  g.cmdYilan(vs.slice(0, 4).map(u => u.id)); ok(vs.slice(0, 4).every(u => u.type === 'yilan' && u.hp === u.maxHp && u.maxHp >= Y.hp) && p.yilan === 6, 'four turned, six left');
  const s = Game.deserialize(g.serialize()); s.ais.length = 0; ok(s.players[0].yilan === 6 && s.hash() === g.hash(), 'saved and loaded alike'); s.players[0].yilan = 5; ok(s.hash() !== g.hash(), 'and part of the check between players');
  g.cmdYilan(vs.map(u => u.id)); ok(vs.filter(u => u.type === 'yilan').length === 10 && p.yilan === 0, 'never more than ten'); run(g, 2); ok(p.pop === pop + 0 || p.pop >= pop, 'they still count as people');
  const u = vs[0], foe = g._addUnit('villager', 1, u.x + 1, u.z + 1); foe.hp = foe.maxHp = 500; g.cmdAttack([u.id], foe.id); run(g, 6); ok(foe.hp < 500, 'and it fights'); g._kill(foe, null);
}
ok(SERPENTS.abra.hp < SERPENTS.yutpa.hp, 'Yutpa is the greater one');
console.log(fails.length ? `\n${fails.length} FAILED` : '\nall ok'); process.exit(fails.length ? 1 : 0);
