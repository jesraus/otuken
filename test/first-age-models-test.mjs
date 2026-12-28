// The first age's own building models (assets/models/0, owner 2026-12-21): glb-models.js draws them as they are
// (OWN0), so each file must be made at the game's scale: footprint within the building's baseSize, ground at y = 0,
// one textured primitive, a small texture. Run: node test/first-age-models-test.mjs
import { readFileSync } from 'node:fs';
import { BUILDINGS } from '../src/data.js';

const src = readFileSync(new URL('../src/render/glb-models.js', import.meta.url), 'utf8');
const m = /const OWN0 = (\{[^}]*\})/.exec(src);
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fails++; };
ok(!!m, 'glb-models.js has the OWN0 table');
const OWN0 = m ? Function('return ' + m[1])() : {};

for (const [type, size] of Object.entries(OWN0)) {
  ok(BUILDINGS[type] && BUILDINGS[type].baseSize === size, `${type}: OWN0 size ${size} is its baseSize`);
  const b = readFileSync(new URL(`../assets/models/0/${type}.glb`, import.meta.url));
  const jl = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + jl).toString()), bin = b.subarray(28 + jl);
  const prims = j.meshes.flatMap(x => x.primitives);
  ok(prims.length === 1 && prims[0].attributes.TEXCOORD_0 != null, `${type}: one textured primitive`);
  const pa = j.accessors[prims[0].attributes.POSITION], lo = pa.min, hi = pa.max;
  const w = Math.max(hi[0] - lo[0], hi[2] - lo[2]);
  ok(w > size * .8 && w <= size * 1.1, `${type}: footprint ${w.toFixed(2)} fits ${size}`);
  ok(lo[1] > -.4 && lo[1] < .05 && hi[1] > .5, `${type}: ground at y 0 (${lo[1].toFixed(2)}..${hi[1].toFixed(2)})`);
  ok(Math.abs((lo[0] + hi[0]) / 2) < .2 && Math.abs((lo[2] + hi[2]) / 2) < .2, `${type}: centred on its footprint`);
  const v = j.bufferViews[j.images[0].bufferView], img = bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength);
  const kind = img.toString('ascii', 12, 16);
  let tw = 0;
  if (kind === 'VP8 ') tw = img.readUInt16LE(26) & 0x3fff;
  else if (kind === 'VP8L') tw = (img.readUInt32LE(21) & 0x3fff) + 1;
  else if (kind === 'VP8X') tw = 1 + img.readUIntLE(24, 3);
  ok(tw > 0 && tw <= 1024, `${type}: texture ${tw}px (1024 at most: the owner's colour is laid on in the shader, all players share one copy)`);
}
console.log(fails ? `\n${fails} FAIL` : '\nALL OK');
process.exit(fails ? 1 : 0);
