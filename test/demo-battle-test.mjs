// The main menu's titan battle (2026-12-14): staged on open ground away from both town centres, the two sides
// fight, and a side that loses its titans gets a fresh wave. Only the menu's demo game uses it.
// node test/demo-battle-test.mjs
import { Game } from '../src/sim/game.js';
import { UNITS } from '../src/data.js';
import { startDemoBattle, demoBattleTick } from '../src/demo-battle.js';

const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); console.log((c ? '  ok   ' : '  FAIL ') + m); return !!c; };
const army = (g, o) => g.units.filter((u) => !u.dead && u.owner === o && u.type !== 'villager');
const titans = (g, o) => army(g, o).filter((u) => UNITS[u.type].titan);

for (const seed of [1, 2, 3, 4, 5, 6]) {
  const g = new Game({ mapSize: 96, enemies: 1, difficulty: 'normal', startRes: 'high', startAge: 1, sandbox: true, seed, demo: true });
  startDemoBattle(g);
  const s = g.demoBattle;
  ok(!!s, `seed ${seed}: battle staged`);
  if (!s) continue;
  const tcs = g.buildings.filter((b) => b.type === 'towncenter');
  ok(tcs.every((b) => Math.hypot(b.x - s.x, b.z - s.z) >= 14), `seed ${seed}: no town centre within 14 tiles of the fight`);
  ok(titans(g, 0).length === 2 && titans(g, 1).length === 2, `seed ${seed}: two titans a side`);
  let hurt = false, waves = 0;
  const before = new Set(g.units.map((u) => u.id));
  for (let t = 0; t < 30 * 150; t++) {
    g.update(1 / 30); demoBattleTick(g, 1 / 30);
    if (!hurt && g.units.some((u) => UNITS[u.type].titan && u.hp < u.maxHp)) hurt = true;
  }
  for (const u of g.units) if (!before.has(u.id) && UNITS[u.type].titan) waves++;
  ok(hurt, `seed ${seed}: the sides fight (a titan took damage)`);
  ok(waves > 0, `seed ${seed}: fresh waves came in (${waves} new titans in 150 s)`);
  ok(titans(g, 0).length + titans(g, 1).length <= 12, `seed ${seed}: titans stay few on the field (${titans(g, 0).length + titans(g, 1).length})`);
}

console.log(fails.length ? `\n${fails.length} failed` : '\nall ok');
process.exit(fails.length ? 1 : 0);
