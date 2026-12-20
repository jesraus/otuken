// Ötüken - the main menu's background battle of titans (view only: it plays in the menu's own throwaway demo game).
import { UNITS } from './data.js';

// (owner 2026-12-14: "titanlar ön planda olsun ... savaş ortamı türk mitolojisi tarzında") the menu's background is a
// battle of titans out on the field between the two camps, not the town centre: each side a titan pair with Bozkurts,
// Alps and archers, sent at the other; a side that thins out gets a fresh wave, so the fight never ends. Only the
// menu's own throwaway game (cfg.demo) ever sees this; real matches never call it.
const DEMO_WAVES = [
  ['evren', 'tepegoz', 'bozkurt', 'bozkurt', 'swordsman', 'swordsman', 'swordsman', 'atliokcu', 'atliokcu'],
  ['sahmaran', 'tepegoz', 'bozkurt', 'bozkurt', 'heavyinf', 'heavyinf', 'heavyinf', 'archer', 'archer'],
];
export function demoBattleSpot(game) {
  const a = game.players[0], b = game.players[1];
  if (!a || !b) return null;
  const dx = b.startX - a.startX, dz = b.startZ - a.startZ, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L;
  // off to one side of the line between the camps (no town centre in the shot), on the openest ground found there:
  // the fewest trees, rocks and water tiles along the 20-tile line the two sides march down
  const N = game.map.size, mx = (a.startX + b.startX) / 2, mz = (a.startZ + b.startZ) / 2, bl = game.map.blocked;
  const in_ = (v) => Math.max(14, Math.min(N - 14, v));
  const tcs = game.buildings.filter((t) => t.type === 'towncenter');
  let best = null;
  for (const k of [1, -1]) for (const off of [12, 15, 18, 21, 25]) for (const along of [-6, 0, 6]) {
    const x = in_(mx - uz * off * k + ux * along), z = in_(mz + ux * off * k + uz * along);
    if (tcs.some((t) => Math.hypot(x - t.x, z - t.z) < 16)) continue;   // (no town centre in the shot)
    let bad = 0;
    for (let t = -11; t <= 11; t++) for (let w = -3; w <= 3; w++) {
      const tx = Math.round(x + ux * t - uz * w), tz = Math.round(z + uz * t + ux * w);
      if (tx < 0 || tz < 0 || tx >= N || tz >= N || (bl && bl[tz * N + tx] === 1) || (game.map.isWalkable && !game.map.isWalkable(tx, tz))) bad++;
    }
    if (!best || bad < best.bad) best = { bad, x, z };
  }
  return best && { x: best.x, z: best.z, ux, uz };
}
function demoWave(game, side) {
  const s = game.demoBattle, sign = side === 0 ? -1 : 1, ids = [];
  DEMO_WAVES[side].forEach((type, i) => {   // three ranks of three, across the line of the fight
    const w = (i % 3 - 1) * 2.4, d = 8 + ((i / 3) | 0) * 2.2;
    const f = game._freeNear(s.x + s.ux * d * sign - s.uz * w, s.z + s.uz * d * sign + s.ux * w, side);
    const u = game._addUnit(type, side, f.x, f.z); if (u) ids.push(u.id);
  });
  game.cmdAttackMove(ids, s.x - s.ux * 8 * sign, s.z - s.uz * 8 * sign);
}
export function startDemoBattle(game) {
  const s = demoBattleSpot(game);
  if (!s) return;
  game.demoBattle = Object.assign(s, { t: 0 });
  demoWave(game, 0); demoWave(game, 1);
}
export function demoBattleTick(game, dt) {
  const s = game.demoBattle;
  if (!s || (s.t += dt) < 6) return;
  s.t = 0;
  for (const side of [0, 1]) {
    const army = game.units.filter((u) => !u.dead && u.owner === side && u.type !== 'villager');
    if (!army.some((u) => UNITS[u.type] && UNITS[u.type].titan) || army.length < 4) demoWave(game, side);
    else { const idle = army.filter((u) => u.state === 'idle').map((u) => u.id); if (idle.length) game.cmdAttackMove(idle, s.x, s.z); }
  }
}
