// Civilizations, age-up blessings, the gods' powers and the undying commander (src/sim/kut.js, owner 2026-12-22).
// node test/kut-test.mjs
import { Game } from '../src/sim/game.js';
import { BOONS, CIVS, titanOf, CIV_IDS, boonsOf, PICK_MAX, HERO, HERO_REST, aiPicks, fainted } from '../src/sim/kut.js';
import { UNITS, BUILDINGS } from '../src/data.js';

const fails = [];
import { UNITS as UNITS_ } from '../src/data.js';
const ok = (c, m) => { if (!c) fails.push(m); console.log((c ? '  ok   ' : '  FAIL ') + m); return !!c; };
const make = (o = {}) => new Game({ mapSize: 160, enemies: 1, difficulty: 'easy', seed: 11, startRes: 'high', mapType: 'plains', ...o });
const run = (g, s) => { for (let i = 0; i < s * 30; i++) g.update(1 / 30); };

for (const a of [1, 2, 3, 4]) for (const c of ['turk', 'viking']) ok(boonsOf(a, c).length === 4, `age ${a}: four blessings (${c})`);
ok(boonsOf(1, 'viking').every(b => b.id !== 'bozkurt' && b.id !== 'asena') && UNITS_.bozkurt.civ === 'turk', 'the grey wolf is the Turks\' alone');
ok(Object.values(BOONS).filter(b => b.power).length === 4, 'one power an age');

{ // the commander
  const g = make(); g.ais.length = 0;
  const h = g.units.find(u => u.type === HERO && u.owner === 0), foe = g.units.find(u => u.type === HERO && u.owner === 1);
  ok(!!h && !!foe && !g.units.some(u => u.type === 'spearman'), 'every side starts with a commander, no spearman');
  ok(!g.deleteEntity(h.id), 'he cannot be deleted');
  const hx = h.x, hz = h.z; foe.x = h.x + 1; foe.z = h.z; g.cmdAttack([foe.id], h.id);
  g._applyDamage(h, 99999, foe);
  ok(!h.dead && fainted(h) && h.anim === 'die' && Math.abs(h.x - hx) < .01 && Math.abs(h.z - hz) < .01, 'beaten: he faints where he stands');
  ok(HERO_REST === 120, 'for two minutes');
  const hp = h.hp; g._applyDamage(h, 50, foe); ok(h.hp === hp, 'no damage while he lies there');
  run(g, 1); ok(!(foe.order && foe.order.targetId === h.id), 'whoever struck him lets go'); ok(!g.cmdAttack([foe.id], h.id), 'nobody can aim at him');
  g.cmdMove([h.id], hx + 5, hz); ok(!h.order, 'he takes no orders');
  const h2 = Game.deserialize(g.serialize()).units.find(u => u.id === h.id);
  ok(fainted(h2) && h2.heroT === h.heroT, 'saved lying down');
  run(g, HERO_REST - 6); ok(fainted(h), 'still down just before'); run(g, 8);
  ok(!h.dead && !h.garrisoned && h.anim !== 'die' && h.hp === h.maxHp, 'back on his feet at full health');
  g.cmdMove([h.id], hx + 5, hz); ok(!!h.order, 'and takes orders again');
  for (const b of g.buildings.slice()) if (b.owner === 0) g._kill(b, foe);
  h.immT = 0; g._applyDamage(h, 99999, foe); ok(!h.dead && h.hp > 0, 'without a town centre he survives too');
  g.update(1 / 30); run(g, 2); ok(g.over && !g.over.won, 'but he alone does not keep a side in the match');
}
{ // blessings
  const g = make({ dev: false }); g.ais.length = 0;
  const p = g.players[0], tc = g.buildings.find(b => b.owner === 0 && b.type === 'towncenter');
  g._addBuilding('barracks', 0, tc.tx + 8, tc.tz, true); g._addBuilding('pasture', 0, tc.tx + 8, tc.tz + 8, true); g._addBuilding('storage', 0, tc.tx - 8, tc.tz, true);
  for (const k in p.res) p.res[k] = 1e5; p.ageAt = -1e4;
  ok(g.execCommand ? g.execCommand(0, 'ageUp', [tc.id, ['bozkurt', 'nope', 'demirci', 'umay', 'asena']]) : g.ageUp(tc.id, ['bozkurt', 'umay', 'asena']), 'age-up with picks');
  ok(JSON.stringify(tc.queue[0].picks) === '["bozkurt","umay"]' && PICK_MAX === 2, 'only two, only of this age');
  const vhp = g._uMaxHp('villager', 0);
  tc.queue[0].t = tc.queue[0].total; run(g, 1);
  ok(p.age === 1 && p.boons.length === 2, 'they arrive with the age');
  ok(g.units.filter(u => u.owner === 0 && u.type === 'bozkurt').length === 2, 'two wolves come');
  ok(g._uMaxHp('villager', 0) > vhp, 'the bonus works');
  const v = g.units.find(u => u.owner === 0 && u.type === 'villager'); v.hp = 1;
  ok(g.cmdPower(0, 'umay', v.x, v.z) && v.hp > 1, 'Umay heals');
  ok(!g.cmdPower(0, 'umay', v.x, v.z), 'one time only');
  p.powers = ['ulgen', 'erlik', 'kurgan'];
  const etc = g.buildings.find(b => b.owner === 1); const n = g.units.length;
  ok(!g.cmdPower(0, 'ulgen', etc.x, etc.z) && p.powers.length === 3, 'no lightning into the unseen');
  ok(g.cmdPower(0, 'erlik', tc.x + 6, tc.z + 6) && g.units.length === n + 3, 'Erlik raises three');
  const s = Game.deserialize(g.serialize()); ok(JSON.stringify(s.players[0].powers) === JSON.stringify(p.powers) && s.players[0].boons.length === 2 && s._uMaxHp('villager', 0) === g._uMaxHp('villager', 0), 'saved and loaded');
}
{ // civilizations
  const g = make({ players: CIV_IDS.slice(0, 4).map((civ, i) => ({ kind: i ? 'ai' : 'human', team: i + 1, civ })) });
  ok(g.players.every((p, i) => p.civ === CIV_IDS[i]), 'every player his civilization');
  const plain = make({ players: [{ kind: 'human', team: 1 }, { kind: 'ai', team: 2 }] });
  ok(!plain.players[0].civ, 'none unless asked for');
  const s = make({ players: [{ kind: 'human', team: 1, civ: 'bizans' }, { kind: 'ai', team: 2 }] });
  ok(s.players[0].mods.gather.stone > plain.players[0].mods.gather.stone && s.players[0].mods.gather.food === plain.players[0].mods.gather.food, 'the Byzantines cut stone faster, nothing else');
}
for (let k = 0; k < 40; k++) { const a = aiPicks(k * 977, k % 8, 1 + (k % 4)); if (a.length !== 2 || a[0] === a[1] || a.some(x => BOONS[x].age !== 1 + (k % 4))) { ok(false, 'aiPicks ' + k); break; } if (k === 39) ok(true, 'an AI always takes two different ones of the age'); }
ok(CIV_IDS.length === 5 && Object.values(CIVS).every(c => c.leader && c.units.length === 2 && Object.keys(c.fx).join() === 'gather' && Object.values(c.gather).reduce((a, b) => a + b, 0) === 8), 'five peoples: they differ in gathering, giants and two soldiers only');
{ // a people's own soldiers
  const g = make({ players: [{ kind: 'human', team: 1, civ: 'bizans' }, { kind: 'ai', team: 2, civ: 'cin' }] }); g.players[0].age = g.players[1].age = 4;
  ok(Object.values(CIVS).every(c => c.units.every(u => UNITS[u] && UNITS[u].civ === c.id && Object.values(BUILDINGS).some(b => b.trains && b.trains.includes(u)))), 'every one of them has a place to train');
  ok(g.isUnlocked(0, 'unit', 'katafrakt') && !g.isUnlocked(1, 'unit', 'katafrakt') && g.isUnlocked(1, 'unit', 'seriarbalet') && !g.isUnlocked(0, 'unit', 'savasfili'), 'only their own people can train them');
}
{ // no bonus is a big one (owner: "aşırı güçlü olmamalı")
  const big = []; const look = (id, fx) => { for (const k in fx || {}) { const v = fx[k]; for (const n of typeof v === 'number' ? [v] : Object.values(v)) if (n > (k === 'towerAtk' ? 1 : 0.08)) big.push(id + '.' + k); } };
  for (const c of Object.values(CIVS)) look(c.id, c.fx); for (const b of Object.values(BOONS)) look(b.id, b.fx); ok(!big.length, 'every bonus stays within 8 % ' + big);
  ok(Object.values(CIVS).filter(c => c.id !== 'turk').every(c => ['tepegoz', 'tugrul', 'evren'].every(t => titanOf(c.id, t))) && !titanOf('turk', 'evren'), 'peoples from outside call their own titans');
}

if (fails.length) { console.log('\n' + fails.length + ' failed'); process.exit(1); }
console.log('\nall ok');
