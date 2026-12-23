// a tower's own upgrades (owner 2026-12-23): b.lv 0..2. node test/tower-level-test.mjs
import { Game, buildingRange, effectiveRange, CASTLE_VOLLEY, CASTLE_AGE_ATK, TOWER_AGE_ATK } from '../src/sim/game.js';
import { BUILDINGS, TOWER_UP } from '../src/data.js';
let bad = 0; const ok = (c, t) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if (!c) bad++; };
const run = (g, s) => { for (let i = 0; i < s * 10; i++) g.update(.1); };
const g = new Game({ seed: 7, enemies: 1, mapSize: 128, mapType: 'plains', difficulty: 'easy', startRes: 'high' }); g.ais.length = 0;
const p = g.players[0], put = (t, o = 0) => { const q = g.players[o]; for (let r = 8; r < 40; r++) for (let a = 0; a < 24; a++) { const x = Math.round(q.startX + r * Math.cos(a / 24 * 6.283)), z = Math.round(q.startZ + r * Math.sin(a / 24 * 6.283)); if (g.canPlace(t, x, z, o)) return g._addBuilding(t, o, x, z, true); } return null; };
const rich = () => { for (const k in p.res) p.res[k] = 5000; };
const t = put('tower'); p.age = 1; rich();
ok(!g.cmdTowerUp(t.id), 'not before the third age');
p.age = 4; g._rescaleBuildings(p); const hp0 = t.maxHp, r0 = buildingRange(t, p), wood = p.res.wood;
ok(!g.execCommand(1, 'cmdTowerUp', [t.id]) && g.execCommand(0, 'cmdTowerUp', [t.id]) && p.res.wood === wood - TOWER_UP[1].cost.wood, 'the owner orders it and pays, nobody else can');
ok(!g.cmdTowerUp(t.id), 'one step at a time');
g.cancelQueue(t.id, 0); ok(p.res.wood === wood && !t.queue.length, 'cancelled: the cost comes back');
g.cmdTowerUp(t.id); const s = Game.deserialize(g.serialize()); s.ais.length = 0; ok(s.hash() === g.hash(), 'saved while it runs'); run(g, 80); run(s, 80);
ok(t.lv === 1 && t.maxHp > hp0 * 1.3 && t.hp === t.maxHp && buildingRange(t, p) === r0 + .5, 'level 2: ' + t.maxHp + ' health, range ' + buildingRange(t, p));
ok(s.hash() === g.hash(), 'the loaded match goes on alike');
g.cmdTowerUp(t.id); run(g, 120); ok(t.lv === 2 && buildingRange(t, p) === r0 + 1, 'level 3'); ok(!g.cmdTowerUp(t.id) && g.canTowerUp(t).max, 'and no further');
const atk = BUILDINGS.tower.atk + TOWER_UP[2].atk + 4 * TOWER_AGE_ATK, c = BUILDINGS.castle.atk + 4 * CASTLE_AGE_ATK;
ok(atk * TOWER_UP[2].shots < c * CASTLE_VOLLEY && t.maxHp < g._bMaxHp('castle', 0), `the castle stays stronger: ${atk * TOWER_UP[2].shots} / ${c * CASTLE_VOLLEY}, ${t.maxHp} / ${g._bMaxHp('castle', 0)}`);
{ const seen = new Set(); g.events.on('attack', (e) => { if (e.attacker === t) seen.add(1); }); const foes = [0, 1].map(i => { const u = g._addUnit('spearman', 1, t.x + 5, t.z + i); u.hp = u.maxHp = 1e5; return u; }); run(g, 5); ok(seen.size && foes.every(u => u.hp < u.maxHp), 'two arrows, two targets'); }
const old = JSON.parse(JSON.stringify(g.serialize())); for (const e of old.entities || old.buildings || []) delete e.lv; ok(!!Game.deserialize(old), 'a save without levels loads');
{ // the AI upgrades a tower of its own when it can spare the cost
  const a = new Game({ seed: 7, enemies: 1, mapSize: 128, mapType: 'plains', difficulty: 'hard', startRes: 'high', startAge: 3 }), A = a.players[1], up = []; a.events.on('towerUp', e => up.push(e.lv)); let b = null;
  for (let r = 10; r < 40 && !b; r++) for (let k = 0; k < 24 && !b; k++) { const x = Math.round(A.startX + r * Math.cos(k / 24 * 6.283)), z = Math.round(A.startZ + r * Math.sin(k / 24 * 6.283)); if (a.canPlace('tower', x, z, 1)) b = a._addBuilding('tower', 1, x, z, true); }
  for (let i = 0; i < 8 && up.length < 2; i++) { for (const k in A.res) A.res[k] = 9000; run(a, 60); } ok(up.length > 0, 'the AI upgrades its tower: ' + up); }
console.log(bad ? bad + ' FAILED' : 'ALL OK'); process.exit(bad ? 1 : 0);
