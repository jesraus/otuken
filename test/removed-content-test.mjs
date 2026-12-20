// A save that still holds content the game no longer has (the mill, the trade cart, the railway: station, rail,
// train; the Kervan and Çelik Raylar research) loads without it and plays on: node test/removed-content-test.mjs
import { Game } from '../src/sim/game.js';
import { BUILDINGS, UNITS, TECHS } from '../src/data.js';

const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); console.log((c ? '  ok   ' : '  FAIL ') + m); return !!c; };
const GONE_B = ['mill', 'station', 'rail'], GONE_U = ['tradecart', 'train'], GONE_T = ['caravan', 'steelrails'];

ok(GONE_B.every(k => !BUILDINGS[k]) && GONE_U.every(k => !UNITS[k]) && GONE_T.every(k => !TECHS[k]), 'the removed content is gone from the data');
ok(!Object.values(BUILDINGS).some(b => (b.trains || []).some(u => GONE_U.includes(u)) || (b.researches || []).some(t => GONE_T.includes(t))), 'no building trains or researches it');

const g = new Game({
  mapSize: 128, enemies: 1, players: [{ kind: 'human', team: 1, name: 'Oyuncu' }, { kind: 'ai', team: 2, difficulty: 'normal' }],
  difficulty: 'normal', startRes: 'high', startAge: 0, seed: 4242, mapType: 'land', peaceTime: 0, ecoSpeed: 1,
});
for (let i = 0; i < 300; i++) g.update(1 / 30);
const N = g.map.size, tc = g.buildingsOf(0).find(b => b.type === 'towncenter'), vil = g.unitsOf(0).find(u => u.type === 'villager');

// free ground near the town center for the old buildings
const freeAt = (size, used) => {
  for (let r = 8; r < 40; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    const tx = (tc.x | 0) + dx, tz = (tc.z | 0) + dz; let free = true;
    for (let j = -1; j <= size && free; j++) for (let i = -1; i <= size && free; i++) { const x = tx + i, z = tz + j; if (x < 0 || z < 0 || x >= N || z >= N || g.map.blocked[z * N + x] !== 0 || used.has(z * N + x)) free = false; }
    if (free) { for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) used.add((tz + j) * N + tx + i); return [tx, tz]; }
  }
  return null;
};
const save = JSON.parse(JSON.stringify(g.serialize()));
const used = new Set(), olds = [];
let id = save.nextId;
const house = save.entities.find(e => e.kind === 'building' && e.owner === 0 && e.type === 'house') || save.entities.find(e => e.kind === 'building' && e.owner === 0);
for (const [type, size, solid] of [['mill', 7, 1], ['station', 3, 1], ['rail', 1, 3], ['rail', 1, 3]]) {
  const at = freeAt(size, used); if (!at) continue;
  const b = { ...JSON.parse(JSON.stringify(house)), id: id++, type, size, tx: at[0], tz: at[1], x: at[0] + size / 2, z: at[1] + size / 2, done: true, queue: [] };
  save.entities.push(b); olds.push(b);
}
ok(olds.length === 4, 'old mill, station and two rails put into the save');
// the save's blocked map as a plain array with the old buildings' tiles taken, as the old game had them
const blocked = Array.from(g.map.blocked);
for (const b of olds) for (let j = 0; j < b.size; j++) for (let i = 0; i < b.size; i++) blocked[(b.tz + j) * N + b.tx + i] = b.type === 'rail' ? 3 : 1;
delete save.map.blockedR; save.map.blocked = blocked;
const vSave = save.entities.find(e => e.id === vil.id);
for (const type of ['tradecart', 'train']) save.entities.push({ ...JSON.parse(JSON.stringify(vSave)), id: id++, type, order: type === 'tradecart' ? { type: 'trade', phase: 0 } : null, train: type === 'train' ? { a: olds[1].id, b: olds[1].id, path: [[olds[2].tx, olds[2].tz]], i: 0, dir: 1, s: 0, wait: 2 } : undefined, queue: [] });
save.nextId = id;
save.players[0].techs = [...save.players[0].techs, 'caravan', 'steelrails'];
save.players[0].pending = ['caravan'];
const tcSave = save.entities.find(e => e.id === tc.id);
tcSave.queue = [{ kind: 'unit', id: 'tradecart', t: 0, total: 30 }, { kind: 'unit', id: 'villager', t: 0, total: 25 }];
save.sim = { ...(save.sim || {}), railT: 3, railDirty: true, railP: [{ a: olds[1].id, b: olds[1].id, owner: 0, path: [] }] };

let g2 = null, err = null;
try { g2 = Game.deserialize(JSON.stringify(save)); } catch (e) { err = e; }
ok(g2 && !err, 'the old save loads' + (err ? ': ' + err.message : ''));
if (g2) {
  ok(!g2.buildings.some(b => GONE_B.includes(b.type)) && !g2.units.some(u => GONE_U.includes(u.type)), 'no mill, station, rail, trade cart or train after loading');
  ok(olds.every(b => !g2.entities.get(b.id)), 'their entities are gone from the entity map');
  ok(olds.every(b => { for (let j = 0; j < b.size; j++) for (let i = 0; i < b.size; i++) if (g2.map.blocked[(b.tz + j) * N + b.tx + i] !== 0) return false; return true; }), 'their tiles are free again');
  const p = g2.players[0];
  ok(!p.techs.has('caravan') && !p.techs.has('steelrails') && !p.pending.includes('caravan'), 'their research is dropped');
  const tc2 = g2.entities.get(tc.id);
  ok(tc2.queue.length === 1 && tc2.queue[0].id === 'villager', 'a queued trade cart is dropped, the queued villager stays');
  let stepErr = null;
  try { for (let i = 0; i < 30 * 30; i++) g2.update(1 / 30); } catch (e) { stepErr = e; }
  ok(!stepErr, '30 s of play after loading' + (stepErr ? ': ' + stepErr.message : ''));
  ok(g2.unitsOf(0).filter(u => u.type === 'villager').length >= g.unitsOf(0).filter(u => u.type === 'villager').length, 'the villagers are still there (and the queued one came out)');
  // a building can go where the old mill stood
  const m = olds[0], spot = [m.tx + 1, m.tz + 1];
  ok(g2.canPlace('house', spot[0], spot[1], 0), 'a house can be placed where the old mill stood');
  let s3 = null; try { s3 = Game.deserialize(g2.serializeText()); } catch (e) { s3 = null; }
  ok(s3 && s3.buildings.length === g2.buildings.length, 'it saves and loads again');
  ok(!/"(railP|railT|railDirty)"/.test(g2.serializeText()), 'the new save carries no railway state');
}

console.log(fails.length ? 'FAIL\n - ' + fails.join('\n - ') : 'ALL OK');
process.exit(fails.length ? 1 : 0);
