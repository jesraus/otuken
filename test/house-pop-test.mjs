// the population limit (owner 2026-12-23): 30 before the first house, 20 villagers at the start, every house gives 20
// in every age, 800 at most; the free game likewise (2026-12-24); the AI builds its houses in time
import { Game, START_VILLAGERS } from '../src/sim/game.js';
import { START_POP, MAX_POP, MAX_HOUSES, HOUSE_POP } from '../src/data.js';
let bad = 0; const ok = (c, t) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if (!c) bad++; };
const g = new Game({ seed: 7, enemies: 1, mapSize: 128, mapType: 'river', difficulty: 'hard' });
const p = g.players[0], put = (t) => { const s = g.findPlace ? null : null; for (let r = 12; r < 40; r++) for (let a = 0; a < 24; a++) { const x = Math.round(p.startX + r * Math.cos(a / 24 * 6.283)), z = Math.round(p.startZ + r * Math.sin(a / 24 * 6.283)); if (g.canPlace(t, x, z, 0)) { const b = g._addBuilding(t, 0, x, z, true); g._popCap(p); return b; } } return s; };
ok(HOUSE_POP === 20 && MAX_POP === 800, 'a house gives 20, the limit is 800'); ok(START_POP === 30 && p.popCap === 30, 'the limit at the start is 30: ' + p.popCap);
ok(START_VILLAGERS === 20 && g.units.filter(u => u.owner === 0 && u.type === 'villager').length === 20, '20 villagers at the start');
ok(p.pop <= 30, 'the start fits under the limit: ' + p.pop);
ok(!!put('house') && p.popCap === 30 + HOUSE_POP, 'one house: ' + p.popCap);
p.age = 4; g._popCap(p); ok(p.popCap === 30 + HOUSE_POP, 'the same house in the last age: ' + p.popCap); p.age = 0; g._popCap(p);
const f = new Game({ seed: 7, enemies: 1, sandbox: true }); ok(f.players[0].popCap === START_POP, 'the free game counts its houses too: ' + f.players[0].popCap);
const old = JSON.parse(JSON.stringify(g.serialize())); delete old.cfg.houses; const o2 = Game.deserialize(old); o2._popCap(o2.players[0]); ok(o2.players[0].popCap === MAX_POP, 'a match saved before the rule keeps its limit');
const again = Game.deserialize(JSON.parse(JSON.stringify(g.serialize()))); again._popCap(again.players[0]); ok(again.players[0].popCap === p.popCap, 'a new save keeps the rule');
let stuck = 0; const T = +(process.env.MIN || 16) * 60;
for (let t = 0; t < T; t += .1) { g.update(.1); const a = g.players[1]; if (((t * 10) | 0) % 10 === 0 && a.pop >= a.popCap && a.popCap < MAX_POP) stuck++; if (Math.round(t * 10) % 2400 === 0) console.log('  ', (t / 60).toFixed(0) + ' min', 'age', a.age, 'pop', a.pop + '/' + a.popCap, 'houses', g.buildings.filter(b => b.owner === 1 && b.type === 'house').length, 'stuck s', stuck); }
const a = g.players[1]; ok(a.popCap > 30 && a.pop > 40, 'the AI grows past the first limit: ' + a.pop + '/' + a.popCap); ok(stuck < T * .15, 'and is seldom stopped by it: ' + stuck + ' s of ' + T);
{ // forty houses at most (owner 2026-12-24)
  const h = new Game({ seed: 7, enemies: 1, mapSize: 192, mapType: 'plains', startRes: 'high' }), o = h.players[0]; h.ais.length = 0; o.res.wood = o.res.gold = o.res.stone = o.res.food = 1e6; const w = h.units.filter(u => u.owner === 0 && u.type === 'villager').map(u => u.id);
  let n = 0; for (let z = 4; z < 186 && n < 60; z += 5) for (let x = 4; x < 186 && n < 60; x += 5) if (h.placeBuilding(0, 'house', x, z, w)) n++;
  ok(n === MAX_HOUSES && h.houseCount(0) === MAX_HOUSES, 'forty houses, not one more: ' + n);
}
console.log(bad ? bad + ' FAILED' : 'ALL OK'); process.exit(bad ? 1 : 0);
