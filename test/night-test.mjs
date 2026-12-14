// Targeted regressions for the December player reports. Run with node test/night-test.mjs.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { Game } from '../src/sim/game.js';
import { NetSession, MAX_MSG } from '../src/net/session.js';
import { isIdleMilitary } from '../src/input.js';

const make = () => {
  const g = new Game({ mapSize: 192, seed: 11, enemies: 1, mapType: 'plains' });
  g.ais.length = 0;
  return g;
};

// Exercise the wire packet and the replay log, including non-monotone selections.
for (const count of [480, 520, 1000]) {
  const s = Object.assign(Object.create(NetSession.prototype), {
    phase: 'game', humans: [0], me: 0, pending: [], recv: new Map([[0, new Map()]]),
    leftAt: new Map(), _log: [], execCount: 0,
  });
  const ids = Array.from({ length: count }, (_, i) => 94000 + (i * 37 % count) * 3);
  const args = [ids, 92.75, 77.5, true, null, [-1, 0]];
  assert.equal(s.issue('cmdMove', args), true);
  s._scheduleOwn(2);
  const packet = JSON.stringify(s._packet(0, 2));
  assert.ok(packet.length < MAX_MSG);
  s.recv.get(0).set(2, JSON.parse(packet).c);
  let received;
  s._execTurn({ execCommand(...cmd) { received = cmd; } }, 2);
  assert.deepEqual(received, [0, 'cmdMove', args]);
  assert.deepEqual(JSON.parse(s._log[0][3]), args);
  assert.equal(s.execCount, 1);
  console.log(count, 'units in one', packet.length, 'byte order');
}

{
  const g = make();
  g.map.tiles.fill(0);
  g.map.blocked.fill(0);
  const army = Array.from({ length: 520 }, (_, i) => g._addUnit('spearman', 0, 12 + i % 20, 20 + (i / 20 | 0)));
  assert.ok(army.every(isIdleMilitary));
  g.cmdMove(army.map(u => u.id), 155, 120);
  assert.ok(!army.some(isIdleMilitary));
  let ticks = 0;
  while (ticks < 10 && army.some(u => !u.path)) { g.update(1 / 30); ticks++; }
  assert.ok(army.every(u => u.path), 'all ranks started within a third of a second');
  console.log('520 routes started in', ticks, 'ticks');
}

registerHooks({
  resolve(specifier, ctx, next) {
    if (specifier.endsWith('/render/renderer.js')) return { url: 'data:text/javascript,export const CLIMATES = {temperate:{}}; export const climateOf=()=>"temperate"', shortCircuit: true };
    return next(specifier, ctx);
  },
});
const { UI } = await import('../src/ui/ui.js');
{
  const game = make(), p = game.players[0], tc = game.buildingsOf(0)[0];
  const ui = Object.assign(Object.create(UI.prototype), { app: { game }, _click() {}, _refreshTech() {} });
  for (const [i, type] of ['barracks', 'storage', 'lumbercamp'].entries()) game._addBuilding(type, 0, 80 + i * 10, 80, true);
  game.time = 300;
  p.res = { food: 1000, wood: 500, stone: 0, gold: 0 };
  assert.ok(game.ageUp(tc.id));
  assert.equal(ui._ageSpec().cost, undefined);
  assert.equal(ui._ageSpec().check().ok, false);
  assert.equal(game.ageUp(tc.id), false);
  for (let i = 0; i < 6000 && !p.age; i++) game.update(1 / 30);
  assert.equal(p.age, 1, 'Bronze Age completes after one payment');
  const owners = ui._techBuildings();
  ui.techTiles = ['loom', 'axe', 'wheelbarrow', 'nets'].map(id => ({ id, ow: owners[id] }));
  p.res.food = 110; p.res.wood = 100;
  const issued = [];
  game.research = (building, id) => { issued.push(id); return true; };
  ui._researchAll();
  assert.deepEqual(issued, ['loom', 'axe'], 'queued MP research stays within the shared budget');
}
console.log('ALL OK');
