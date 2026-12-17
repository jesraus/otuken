// Specialist workers (owner 2026-12-16): Oduncu / Madenci Köylü (the hunter was dropped the same day). node test/specialist-test.mjs
// Each is trained only at its own building, goes to work by itself (nearest patch to the town center, a full mine sends
// it on to the next one), does only its own job, gathers faster and carries more. Plain villagers are unchanged.
import { Game, MINE_CAP } from '../src/sim/game.js';
import { UNITS, BUILDINGS, SPEC_RATE, SPEC_CARRY, isWorker } from '../src/data.js';

const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); console.log((c ? '  ok   ' : '  FAIL ') + m); };
const run = (g, s) => { for (let i = 0; i < s * 30; i++) g.update(1 / 30); };

const mk = () => {
  const g = new Game({ mapSize: 128, mapType: 'plains', enemies: 1, seed: 7, fog: 'explored' });
  g.ais.length = 0;
  const p = g.players[0]; for (const r of ['food', 'wood', 'stone', 'gold']) p.res[r] = 99999;
  p.popCap = 200;
  return g;
};
const tcOf = (g) => g.buildingsOf(0).find((b) => b.type === 'towncenter');
const camp = (g, type) => {
  const tc = tcOf(g);
  for (let r = 7; r < 30; r++) for (let a = 0; a < 16; a++) {
    const x = Math.round(tc.x + Math.cos(a * 0.39) * r), z = Math.round(tc.z + Math.sin(a * 0.39) * r);
    const b = g._addBuilding(type, 0, x, z, true);
    if (b) return b;
  }
  return null;
};
const newest = (g, type) => g.unitsOf(0).filter((u) => u.type === type).sort((a, b) => b.id - a.id)[0];

// --- data
ok(['oduncu', 'madenci'].every((t) => UNITS[t] && isWorker(t) && UNITS[t].spec), 'two specialist units, both workers');
ok(!UNITS.avci, 'no hunter villager (owner: "avcı köylü işi gereksiz")');
ok(BUILDINGS.towncenter.trains.join() === 'villager', 'Kağan Otağı trains plain villagers only');
ok(BUILDINGS.lumbercamp.trains.join() === 'oduncu' && BUILDINGS.minecamp.trains.join() === 'madenci', 'camps train their own specialist');
ok(['oduncu', 'madenci'].every((t) => (UNITS[t].cost.food || 0) + (UNITS[t].cost.wood || 0) > UNITS.villager.cost.food), 'specialists cost more than a villager');

// --- training place
{
  const g = mk(), tc = tcOf(g);
  ok(g.train(tc.id, 'oduncu') === false && g.train(tc.id, 'madenci') === false, 'town center refuses woodcutter / miner');
  const lc = camp(g, 'lumbercamp');
  ok(!!lc && g.train(lc.id, 'madenci') === false && g.train(lc.id, 'villager') === false, 'lumber camp refuses others');
}

// --- woodcutter: trained at the camp, walks to the tree nearest the TOWN CENTER by itself, gathers faster, carries more
{
  const g = mk(), tc = tcOf(g), lc = camp(g, 'lumbercamp');
  ok(g.train(lc.id, 'oduncu') !== false, 'lumber camp trains a woodcutter');
  run(g, 25);
  const u = newest(g, 'oduncu');
  ok(!!u, 'woodcutter spawned');
  const o = u && u.order;
  ok(!!o && o.type === 'gather' && o.res === 'wood', 'woodcutter went to cut wood with no command');
  if (o) {
    const t = g.getEntity(o.targetId);
    // nearest explored tree to the town center (as at the moment it chose)
    let bd = 1e9; for (const e of g.entities.values()) if (e.kind === 'resource' && e.type === 'tree' && !e.dead && g._isExplored(0, e.x, e.z)) bd = Math.min(bd, (e.x - tc.x) ** 2 + (e.z - tc.z) ** 2);
    ok(!!t && Math.abs(((t.x - tc.x) ** 2 + (t.z - tc.z) ** 2) - bd) < 1e-6, 'its tree is the one nearest the town center');
  }
  // carry: fills up to 10 + SPEC_CARRY before walking back
  let peak = 0; for (let i = 0; i < 90 * 30; i++) { g.update(1 / 30); if (u.carry) peak = Math.max(peak, u.carry.amount); }
  ok(peak === 10 + SPEC_CARRY + g.players[0].mods.carry, `woodcutter carries ${peak} (villager 10)`);
  // not an other job
  const stone = [...g.entities.values()].find((e) => e.kind === 'resource' && e.type === 'stone');
  const before = JSON.stringify(u.order && u.order.type);
  ok(g.cmdGather([u.id], stone.id) === false && JSON.stringify(u.order && u.order.type) === before, 'woodcutter refuses stone');
  const fnd = g.placeBuilding(0, 'house', Math.round(tc.x) + 9, Math.round(tc.z) - 9, [u.id]);
  ok(!(u.order && u.order.type === 'build'), 'woodcutter does not build');
  void fnd;
}

// --- gather rate: a woodcutter vs a villager on trees, same time
{
  const g = mk(), tc = tcOf(g);
  const v = g._addUnit('villager', 0, tc.x + 6, tc.z + 6), w = g._addUnit('oduncu', 0, tc.x + 6.5, tc.z + 6);
  const trees = [...g.entities.values()].filter((e) => e.kind === 'resource' && e.type === 'tree' && !e.dead).sort((a, b) => ((a.x - tc.x) ** 2 + (a.z - tc.z) ** 2) - ((b.x - tc.x) ** 2 + (b.z - tc.z) ** 2));
  g.cmdGather([v.id], trees[0].id); g.cmdGather([w.id], trees[1].id);
  const w0 = g.players[0].stats.gathered.wood || 0;
  let gv = 0, gw = 0;
  const sv = { a: 0 }, sw = { a: 0 };
  for (let i = 0; i < 240 * 30; i++) {
    const pv = v.carry ? v.carry.amount : 0, pw = w.carry ? w.carry.amount : 0;
    g.update(1 / 30);
    const nv = v.carry ? v.carry.amount : 0, nw = w.carry ? w.carry.amount : 0;
    if (nv > pv) gv += nv - pv; if (nw > pw) gw += nw - pw;
  }
  void w0; void sv; void sw;
  ok(gw > gv * 1.25, `woodcutter gathered ${gw}, villager ${gv} in 4 minutes`);
}

// --- miners: nearest mine to the town center; once MINE_CAP of them work that deposit the next goes to another one
{
  const g = mk(), tc = tcOf(g), mc = camp(g, 'minecamp');
  ok(!!mc && g.train(mc.id, 'madenci') !== false, 'mining camp trains a miner');
  const ids = [];
  for (let k = 0; k < MINE_CAP + 1; k++) { const u = g._addUnit('madenci', 0, mc.x + 2, mc.z + 2); ids.push(u.id); g._specSeek(u); }
  const deps = ids.map((id) => { const o = g.getEntity(id).order; return o && o.type === 'gather' ? g._depOf(g.getEntity(o.targetId)) : null; });
  ok(deps.every((d) => d != null), 'every miner went to a mine by itself');
  const first = deps[0], same = deps.filter((d) => d === first).length;
  ok(same === MINE_CAP && deps[MINE_CAP] !== first, `${MINE_CAP} miners on the nearest deposit, the next one elsewhere`);
  const t0 = g.getEntity(g.getEntity(ids[0]).order.targetId);
  ok(t0.type === 'stone' || t0.type === 'gold', 'a stone or gold mine');
  run(g, 40);
  ok(ids.every((id) => { const o = g.getEntity(id).order; return o && (o.type === 'gather' || o.type === 'return'); }), 'all miners still at work after 40 s');
  void tc;
}

// --- idle again: a woodcutter whose order is cleared finds work again by itself
{
  const g = mk(), tc = tcOf(g);
  const u = g._addUnit('oduncu', 0, tc.x + 6, tc.z + 6);
  u.order = null; u.queue.length = 0;
  run(g, 3);
  ok(!!u.order && u.order.type === 'gather', 'an idle woodcutter goes back to work');
}

// --- a patch it was sent to but never got a load from (unreachable) is skipped next time
{
  const g = mk(), tc = tcOf(g);
  const u = g._addUnit('oduncu', 0, tc.x + 6, tc.z + 6);
  g._specSeek(u); const first = u.order.targetId;
  u.order = null; u.queue.length = 0; u.specGot = 0; u.specT = 0;   // (as after giving up on the way)
  g._idleSpec(u, 1 / 30);
  ok(!!u.order && u.order.targetId !== first && (u.specBad || []).includes(first), 'an unreachable tree is skipped, the next one taken');
  // one it did gather from is not skipped
  const v = g._addUnit('oduncu', 0, tc.x + 6, tc.z + 7);
  g._specSeek(v); const t1 = v.order.targetId; v.specGot = 1; v.order = null; v.specT = 0;
  g._idleSpec(v, 1 / 30);
  ok(!(v.specBad || []).includes(t1), 'a tree it gathered from is not skipped');
}

// --- (owner: "madenciler boş ocağı otomatik bulmuyor") many miners on a full-size map: every one finds a free deposit,
// also far from the town center, never more than MINE_CAP on one
{
  const g = new Game({ mapSize: 320, mapType: 'plains', enemies: 1, seed: 7, fog: 'explored' }); g.ais.length = 0;
  const tc = tcOf(g), per = new Map(); let lost = 0, far = 0;
  // as many miners as the deposits within 48 tiles hold, and 8 more: those must go farther
  const near = new Set(); for (const e of g.entities.values()) if (e.kind === 'resource' && (e.type === 'stone' || e.type === 'gold') && Math.hypot(e.x - tc.x, e.z - tc.z) <= 48) near.add(g._depOf(e));
  const N = near.size * MINE_CAP + MINE_CAP;
  for (let k = 0; k < N; k++) {
    const u = g._addUnit('madenci', 0, tc.x + 6, tc.z + 6);
    if (!g._specSeek(u)) { lost++; continue; }
    const t = g.getEntity(u.order.targetId), d = g._depOf(t); per.set(d, (per.get(d) || 0) + 1);
    if (!near.has(d)) far++;
  }
  ok(lost === 0, `${N} miners all found a mine (${lost} without)`);
  ok(Math.max(...per.values()) <= MINE_CAP, `at most ${MINE_CAP} on one deposit (${[...per.values()].join(",")})`);
  ok(far === MINE_CAP, `the last ${MINE_CAP} went to deposits farther than 48 tiles (${far})`);
}

// --- (owner 2026-12-17: "oduncu köylü ve madenci köylü zili çalınca şehir merkezine sığınmıyor") the bell shelters every
// worker in the Town Center, also past the 20 the plain villagers used to fill
{
  const g = mk(), tc = tcOf(g), sp = [];
  for (let k = 0; k < 20; k++) g._addUnit('villager', 0, tc.x + 6, tc.z + 6);
  for (let k = 0; k < 40; k++) sp.push(g._addUnit(k % 2 ? 'oduncu' : 'madenci', 0, tc.x + 8 + (k % 6), tc.z + 8 + ((k / 6) | 0)));
  for (let i = 0; i < 30 * 5; i++) g.update(1 / 30);
  ok(g.cmdTownBell(0) !== false, 'the bell rings');
  for (let i = 0; i < 30 * 40; i++) g.update(1 / 30);
  const inside = sp.filter((u) => u.garrisoned === tc.id).length;
  ok(inside === sp.length, `all ${sp.length} woodcutters and miners are inside the town center (${inside})`);
  g.cmdTownBell(0);
  for (let i = 0; i < 30 * 20; i++) g.update(1 / 30);
  const back = sp.filter((u) => !u.garrisoned && u.order && (u.order.type === 'gather' || u.order.type === 'return')).length;
  ok(back === sp.length, `second ring: they come out and go back to work (${back})`);
}

// --- determinism with specialists: two identical games stay identical
{
  const sig = () => {
    const g = mk(), tc = tcOf(g), lc = camp(g, 'lumbercamp'), mc = camp(g, 'minecamp');
    for (let k = 0; k < 3; k++) { g.train(tc.id, 'villager'); g.train(lc.id, 'oduncu'); g.train(mc.id, 'madenci'); }
    run(g, 150);
    const p = g.players[0];
    return JSON.stringify([p.res, g.units.filter((u) => !u.dead).map((u) => [u.id, u.type, Math.round(u.x * 1000), Math.round(u.z * 1000), u.order && u.order.type])]);
  };
  ok(sig() === sig(), 'same game twice: same result');
}

console.log(fails.length ? `${fails.length} FAILURES` : 'ALL OK');
process.exit(fails.length ? 1 : 0);
