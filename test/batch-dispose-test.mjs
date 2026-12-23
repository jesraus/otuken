// Units going invisible (friends' notes, 2026-12-14): an instanced batch that sat empty for 600 frames is disposed
// (its mesh leaves the scene) and must also leave its map, or the next unit of that kind is pushed into the dead
// batch and drawn nowhere. node test/batch-dispose-test.mjs
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../src/render/entities.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const grab = (from, to) => {
  const a = src.indexOf(from), b = src.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error('could not locate ' + JSON.stringify(from) + ' in src/render/entities.js');
  return src.slice(a, b);
};
const classSrc = grab('class IBatch {', '\n// health bars');
const flushSrc = grab('  _flushBatches() {', '\n  }\n') + '\n  }';

// a stand-in for the few THREE pieces IBatch touches
class Attr { constructor(a) { this.array = a; } setUsage() {} clearUpdateRanges() {} addUpdateRange() {} }
const THREE = {
  DynamicDrawUsage: 0,
  InstancedMesh: class {
    constructor(geo, mat, cap) { this.instanceMatrix = new Attr(new Float32Array(cap * 16)); this.count = 0; this.visible = true; this.matrix = {}; this.matrixWorld = { copy() {} }; }
    updateMatrix() {} dispose() {}
  },
  InstancedBufferAttribute: class extends Attr {},
};
const IBatch = new Function('THREE', 'UMAT', 'UMAT_DEPTH', classSrc + '\nreturn IBatch;')(THREE, {}, {});
const flushBatches = new Function('return ({' + flushSrc + '})._flushBatches;')();

const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); console.log((c ? '  ok   ' : '  FAIL ') + m); };

const scene = { kids: new Set(), add(m) { this.kids.add(m); }, remove(m) { this.kids.delete(m); } };
const flushAll = (ctx, n) => { for (let i = 0; i < n; i++) flushBatches.call(ctx); };
const mkCtx = (maps) => ({ _batchMaps: maps, _hpB: { flush() {} }, _hpF: { flush() {} } });

// 1) a batch stored WITHOUT _k (the GPU-posed body batch was made this way) leaves its map when disposed
{
  const M = new Map(), geo = {}, b = new IBatch(scene, geo, { userData: {} }, 0, true, true);
  M.set(geo, b);
  const ctx = mkCtx([M]);
  b.push(new Array(16).fill(0)); flushAll(ctx, 1);
  ok(scene.kids.has(b.mesh), 'a used batch is in the scene');
  flushAll(ctx, 602);
  ok(b.disposed, 'an empty batch is disposed after 600 frames');
  ok(!M.has(geo), 'a disposed batch made without _k leaves its map (the next unit gets a live batch)');
}
// 2) the same with _k set, as the other batches are made
{
  const M = new Map(), key = 'k', b = new IBatch(scene, {}, { userData: {} }, 0, true, true); b._k = key;
  M.set(key, b);
  flushAll(mkCtx([M]), 603);
  ok(!M.has(key), 'a disposed batch made with _k leaves its map');
}
// 3) every batch put into a map is found again by the key it was stored under
ok(!/new IBatch\([^;]*\);\s*this\._ib\.set\(gp\.body, b\)/.test(src), 'the body batch is stored with its key (_k) like the others');

if (fails.length) { console.log('\n' + fails.length + ' failed'); process.exit(1); }
console.log('\nall ok');
