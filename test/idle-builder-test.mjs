// Idle villagers take up a building left half done (friends' notes 2026-12-14): node test/idle-builder-test.mjs
import { Game, IDLE_BUILD_R } from '../src/sim/game.js';

const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); console.log((c ? '  ok   ' : '  FAIL ') + m); return !!c; };
const DT = 1 / 30;
const run = (g, sec) => { for (let t = 0; t < sec * 30; t++) g.update(DT); };

function clearArea(g, x0, z0, x1, z1) {
  const N = g.map.size;
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const k = z * N + x;
    if (g.resAt[k]) { const r = g.entities.get(g.resAt[k]); if (r) g._kill(r); }
    g.map.tiles[k] = 0; g.map.blocked[k] = 0;
  }
  g._blkMark(x0, z0, x1 - x0 + 1, z1 - z0 + 1);
  // the animals too (deer and wolves walk, so they are not in resAt): a wolf there chases the villagers home
  // (2026-12-14: after a map script change one lived at 70,75 and the builder fled to the town centre)
  for (const d of [...g.deer]) if (!d.dead && d.x > x0 - 20 && d.x < x1 + 20 && d.z > z0 - 20 && d.z < z1 + 20) g._kill(d);
}
function mkGame() {
  const g = new Game({ mapSize: 160, enemies: 1, difficulty: 'easy', seed: 31, startRes: 'high', mapType: 'continent' });
  g.ais.length = 0;
  g.players[0].age = 1;
  clearArea(g, 40, 40, 120, 120);
  return g;
}

// 1. the builder is called away half way; once idle again it goes back and finishes the house
{
  const g = mkGame();
  const v = g._addUnit('villager', 0, 74.5, 75.5);
  const bid = g.placeBuilding(0, 'house', 78, 75, [v.id]);
  run(g, 8);
  const b = g.entities.get(bid);
  const p0 = b.progress != null ? b.progress : b.hp;
  ok(b && !b.done && p0 > 0, 'house is under way');
  g.cmdMove([v.id], 70.5, 75.5);
  run(g, 4);
  ok(!v.order || v.order.type !== 'build', 'builder walked away (house left half done)');
  run(g, 4);
  ok(v.order && v.order.type === 'build' && v.order.targetId === bid, `idle builder took up the half-done house (order=${v.order ? v.order.type : 'idle'})`);
  run(g, 60);
  ok(b.done, 'the house got finished');
}

// 2. a villager that was never told anything goes to a foundation nobody builds
{
  const g = mkGame();
  const v = g._addUnit('villager', 0, 60.5, 60.5);
  g.cmdStop([v.id]);
  const busy = g._addUnit('villager', 0, 90.5, 90.5);
  const bid = g.placeBuilding(0, 'house', 66, 62, [busy.id]);
  g.cmdStop([busy.id]);
  g.cmdMove([busy.id], 100.5, 100.5);
  run(g, 3);
  ok(v.order && v.order.type === 'build' && v.order.targetId === bid, 'an idle villager nearby starts the abandoned foundation');
}

// 2b. a foundation someone is already building is not "left half done": idle villagers stay out of it (else they
//     also take the pasture / farm slots of the villagers the player sent, land-test)
{
  const g = mkGame();
  const v = g._addUnit('villager', 0, 60.5, 60.5);
  g.cmdStop([v.id]);
  const busy = g._addUnit('villager', 0, 70.5, 64.5);
  const bid = g.placeBuilding(0, 'house', 66, 62, [busy.id]);
  run(g, 3);
  ok(busy.order && busy.order.type === 'build' && busy.order.targetId === bid, 'the sent builder is building');
  ok(!(v.order && v.order.type === 'build'), 'an idle villager leaves a foundation that has a builder alone');
}

// 3. a foundation beyond IDLE_BUILD_R tiles is left alone
{
  const g = mkGame();
  const v = g._addUnit('villager', 0, 42.5, 42.5);
  const far = g._addUnit('villager', 0, 112.5, 112.5);
  g.placeBuilding(0, 'house', 110, 110, [far.id]);
  g._kill(far);
  run(g, 3);
  ok(IDLE_BUILD_R < 60 && !(v.order && v.order.type === 'build'), 'a far-off foundation does not pull an idle villager across the map');
}

// 4. a villager at work is not taken from its work, and an AI player's villagers are left to the AI
{
  const g = mkGame();
  const tree = g._addRes('tree', 60, 60, 500);
  const w = g._addUnit('villager', 0, 59.5, 60.5);
  g.cmdGather([w.id], tree.id);
  const helper = g._addUnit('villager', 0, 100.5, 100.5);
  const bid = g.placeBuilding(0, 'house', 64, 60, [helper.id]);
  g._kill(helper);
  g.players[1].isAI = true;
  const ai = g._addUnit('villager', 1, 66.5, 66.5);
  const aiHelper = g._addUnit('villager', 1, 100.5, 60.5);
  const aiB = g.placeBuilding(1, 'house', 70, 66, [aiHelper.id]);
  g._kill(aiHelper);
  g.cmdStop([ai.id]);
  run(g, 3);
  ok(!!bid && w.order && (w.order.type === 'gather' || w.order.type === 'return'), 'a woodcutter keeps cutting wood');
  ok(!!aiB && !(ai.order && ai.order.type === 'build'), 'an AI player\'s idle villager is left to the AI');
}

if (fails.length) { console.log('\n' + fails.length + ' failed'); process.exit(1); }
console.log('\nall ok');
