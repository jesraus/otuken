// Friends' notes, second round (owner 2026-12-14): 50-unit transports, at most 5 a player, the temple's shaman warriors
// (Ateş Şamanı's spirit fire splashes, the Davulcu Şaman's drum slows foes only), the three Yeniçeri, the new siege engines.
// node test/friends-notes-2-test.mjs
import { Game, cargoCap } from '../src/sim/game.js';
import { UNITS, BUILDINGS } from '../src/data.js';

const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); console.log((c ? '  ok   ' : '  FAIL ') + m); return !!c; };
const fresh = (seed = 7) => {
  const g = new Game({ mapSize: 160, enemies: 1, difficulty: 'easy', seed, startRes: 'high', mapType: 'continent' });
  g.ais.length = 0;
  for (const p of g.players) { p.age = 4; for (const k of Object.keys(p.res)) p.res[k] = 1e7; p.popCap = 1000; }
  return g;
};
const step = (g, s) => { for (let i = 0; i < s * 30; i++) g.update(1 / 30); };

// --- where the new units come from
ok(BUILDINGS.barracks.trains.includes('yeniceri') && BUILDINGS.barracks.trains.includes('musketeer'), 'the Kışla trains the sword and the archer Yeniçeri');
ok(BUILDINGS.stable.trains.includes('atliyeniceri'), 'the Ahır trains the Atlı Yeniçeri');
ok(['healer', 'karakam', 'baksi'].every(t => BUILDINGS.temple.trains.includes(t)), 'the temple trains Şifacı, Ateş Şamanı and Davulcu Şaman');
ok(UNITS.karakam.atk > 0 && UNITS.baksi.atk > 0, 'the temple shamans deal damage');
{
  const g = fresh(); const t = g._addBuilding('temple', 0, 60, 60, true); const b = g._addBuilding('barracks', 0, 75, 60, true), s = g._addBuilding('stable', 0, 90, 60, true);
  ok(g.train(t.id, 'karakam') && g.train(t.id, 'baksi'), 'a temple queues a Ateş Şamanı and a Davulcu Şaman');
  ok(g.train(b.id, 'yeniceri') && g.train(s.id, 'atliyeniceri'), 'the barracks and the stable queue the new Yeniçeri');
}

// --- transports: 40 aboard, 5 a player
ok(cargoCap({ type: 'transport' }) === 40, 'a transport carries 40');
{
  const g = fresh();
  const docks = [0, 1, 2, 3, 4, 5].map(i => g._addBuilding('dock', 0, 30 + i * 12, 30, true));
  let n = 0; for (const d of docks) if (g.train(d.id, 'transport')) n++;
  ok(n === 5, `only 5 transports may be trained or queued (${n})`);
  // a real shore (the map's own: a fixed spot breaks whenever the map script changes): the ship on its water, the men on its land
  let sh = null; for (let r = 0; r < 80 && !sh; r += 4) for (let a = 0; a < 16 && !sh; a++) sh = g._navShore(80 + Math.cos(a * 0.3927) * r, 80 + Math.sin(a * 0.3927) * r, 1, 14, true);
  ok(!!sh, 'the test finds a shore');
  const tp = g._addUnit('transport', 1, sh.wx, sh.wz);
  const men = []; for (let i = 0; i < 60; i++) men.push(g._addUnit('spearman', 1, sh.lx + (i % 6) * .2, sh.lz + ((i / 6) | 0) * .2));
  let full = 0; g.events.on('shipFull', () => full++);
  g.cmdBoard(men.map(u => u.id), tp.id); step(g, 10);
  ok(tp.cargo.length === 40, `40 board, the rest stay ashore (${tp.cargo.length} aboard)`);
}

// --- Davulcu Şaman's drum slows foes, not friends; Ateş Şamanı's fire splashes
{
  const g = fresh();
  const foe = g._addUnit('swordsman', 1, 80, 80), friend = g._addUnit('swordsman', 0, 80.5, 80);
  const before = [g._speed(foe), g._speed(friend)];
  g._addUnit('baksi', 0, 82, 80); g.update(1 / 30);
  ok(Math.abs(g._speed(foe) - before[0] * UNITS.baksi.drum.k) < 1e-9, `a foe near the drum moves at ${UNITS.baksi.drum.k}x`);
  ok(g._speed(friend) === before[1], 'a friend near the drum keeps its speed');
  const far = g._addUnit('swordsman', 1, 100, 100); g.update(1 / 30);
  ok(g._speed(far) === before[0], 'a foe far from the drum keeps its speed');
}
{
  const g = fresh();
  const kam = g._addUnit('karakam', 0, 60, 60), a = g._addUnit('spearman', 1, 66, 60), b = g._addUnit('spearman', 1, 66.6, 60.3);
  const hp0 = [a.hp, b.hp]; g.cmdAttack([kam.id], a.id); step(g, 6);
  ok(a.hp < hp0[0] && b.hp < hp0[1], `the Ateş Şamanı's spirit fire burns its target and the one beside it (${Math.round(a.hp)}, ${Math.round(b.hp)})`);
}

// --- siege engines: real engines now
ok(UNITS.cannon.name === 'Dev Yay' && UNITS.artillery.name === 'Büyük Mancınık', 'the Arrade and the Ejder Mancınığı are gone');
ok(UNITS.cannon.proj === 'arrow' && UNITS.cannon.bolt, 'the Dev Yay shoots heavy bolts');
{ // its bolts land (a projectile type the sim does not know never arrives)
  const g = fresh(); const c = g._addUnit('cannon', 0, 40, 48), t = g._addUnit('heavyinf', 1, 47, 48); const hp0 = t.hp;
  g.cmdAttack([c.id], t.id); step(g, 8);
  ok(t.hp < hp0 || t.dead, `the Dev Yay's bolts hit (${Math.round(t.hp)} / ${hp0})`);
  ok(g.projectiles.every(p => Number.isFinite(p.dur)), 'every projectile has a finite flight time');
}

console.log(fails.length ? `\n${fails.length} FAILED` : '\nALL OK');
process.exit(fails.length ? 1 : 0);
