// The world beyond the map's edge (map.outer, view only) must have no NaN heights: a NaN there made the far
// hills' mesh lose triangles (owner 2026-12-14). Builds many seeds of every land type and checks outer.hv,
// and that the map's own heights are finite too. node test/outer-nan-test.mjs [seeds]
import { Game, MAP_TYPES } from '../src/sim/game.js';

const SEEDS = +(process.argv[2] || 40);
const TYPES = [...MAP_TYPES, 'nile'];
const fails = [];
let built = 0;
for (const mapType of TYPES) {
  for (let seed = 1; seed <= SEEDS; seed++) {
    let g;
    try { g = new Game({ mapSize: 96, mapType, enemies: 1, difficulty: 'easy', startRes: 'normal', startAge: 0, sandbox: false, seed }); }
    catch (e) { fails.push(mapType + ' seed ' + seed + ': throws ' + e.message); continue; }
    built++;
    const O = g.map.outer;
    if (O) { let n = 0, first = -1; for (let i = 0; i < O.hv.length; i++) if (!Number.isFinite(O.hv[i])) { n++; if (first < 0) first = i; }
      if (n) fails.push(mapType + ' seed ' + seed + ': ' + n + ' NaN outer heights (first at ' + (first % (O.M + 1)) + ',' + ((first / (O.M + 1)) | 0) + ')'); }
    for (const h of g.map.heights) if (!Number.isFinite(h)) { fails.push(mapType + ' seed ' + seed + ': NaN map height'); break; }
  }
}
console.log('built', built, 'maps');
if (fails.length) { console.log('FAIL\n' + fails.slice(0, 20).join('\n') + (fails.length > 20 ? '\n... ' + (fails.length - 20) + ' more' : '')); process.exit(1); }
console.log('ok: no NaN in the outer world or the map');
