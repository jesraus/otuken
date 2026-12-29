// Ötüken - takes the building models of the first Ötüken (github.com/mrtdemissek/otuken, assets/models/<age>/<type>.glb, CC BY-NC-SA 4.0)
// into this one (owner 2026-12-27: "bina modellerini esinlendiğimiz github reposundaki ötükenin güncellenmiş modelleri ile değiştir").
//   node tools/import-models.mjs <a folder with 0 1 2 3 4> [age ...] [--resim]     (--resim: only the pictures, put into the packed files that are there)
// The wolf heads on poles, roofs and gates belong to the Turks only (owner: "bozkurt her medeniyette çıkmamalı"): their triangles go to the
// end of the file's index list and the mesh says how many they are (extras.kurt), so glb-models.js can leave them out for the
// other peoples. The paving stones of the yards go (owner: "modellerin altına kaldırım taşı asfalt sakın koyma"): each is a piece of its
// own, thin and grey, lying on the model's bare earth. The triangles are put in
// the order of what they are made of (extras.doku: stone, wood, cloth, gold), so the game can lay its grain on them; the picture is made
// crisp (tools/atlas-picture.py: python with Pillow and scipy).
// Owner 2026-12-28 ("bayrakları dengele, çatı dokularını dengele, alakasız bozuk duran detaylar var"): the poles with a wolf head, tassel and
// pennant go, for sancak.js flies the one standard; so do the flat board wings and the thorny stars of the last age and the stones on the
// roof of the pen; the patterns of the roofs become quiet, and the dark prints the paving left in the earth of the yards go.
// Owner 2026-12-29 ("yapı birimlerinin ne olduğu hiçbir çağda çok belli değil", "son çağın çatıları göz yoruyor"): every kind of building has
// roofs of its own colour, the same in all ages (ROOF; tools/atlas-picture.py dyes them, calm and matt; src/render/sancak.js sews its sign on).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SRC = process.argv[2], OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'models');
if (!SRC) { console.log('node tools/import-models.mjs <folder with 0 1 2 3 4>'); process.exit(1); }
const PICS = process.argv.includes('--resim');
const SKIP = new Set(['otuken', 'factory']);   // (the titans' gate is this game's own; there is no foundry here)
const NO_YARD = new Set(['wallseg', 'wallhalf', 'wallpost', 'gatehouse', 'tower', 'dock', 'kazik']);
const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, READ = { 5120: 'readInt8', 5121: 'readUInt8', 5122: 'readInt16LE', 5123: 'readUInt16LE', 5125: 'readUInt32LE', 5126: 'readFloatLE' }, FULL = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };

const PY = path.join(path.dirname(fileURLToPath(import.meta.url)), 'atlas-picture.py');
const pixels = (webp) => { const b = execFileSync('python', [PY], { input: webp, maxBuffer: 1 << 28 }), w = b.readUInt32LE(0), h = b.readUInt32LE(4); return { w, h, d: b.subarray(8) }; };
// the colour of the roofs of each kind; the homes and strongholds (PLAIN) keep the hide, felt and boards of the first three ages as they are
const ROOF = { barracks: '8c443c', archery: '5d7850', stable: 'b08a50', siege: '77736a', academy: '98634a', blacksmith: '4d4a49', market: 'a5654f', bank: '6b4a5c', storage: 'a99564', university: '557b8a', temple: 'cbbf9f', dock: '587686', towncenter: 'b3a182', castle: '64666b', house: '8d7359', none: '6f6a64' }, PLAIN = new Set(['towncenter', 'castle', 'house', 'tower', 'gatehouse', 'wallpost', 'farmmill', 'kazik']);
const crisp = (webp, mask, roof) => execFileSync('python', [PY, 'new', roof], { input: Buffer.concat([mask, webp]), maxBuffer: 1 << 28 });   // (mask: a byte per pixel, 1 earth of a yard, 2 roof or cloth)
// what a piece is made of, by its colour: 0 stone and earth, 1 wood, 2 cloth, hide and tiles, 3 gold and fire (no grain)
// (wood only where the piece is long, a plank or a pole; the wide earth of a yard is earth)
function kind([r, g, b], p) {
  const L = [0, 1, 2].map((c) => p.hi[c] - p.lo[c]).sort((x, y) => y - x); if (L[1] > 1.2 && L[2] < .12 && p.hi[1] < .1) return 0;
  const hi = Math.max(r, g, b), lo = Math.min(r, g, b), s = hi ? (hi - lo) / hi : 0, h = hi === lo ? 0 : hi === r ? ((g - b) / (hi - lo) * 60 + 360) % 360 : hi === g ? 120 + (b - r) / (hi - lo) * 60 : 240 + (r - g) / (hi - lo) * 60;
  if (s < .27) return hi > 205 || (h > 90 && h < 250 && s > .12) ? 2 : 0;
  if (h > 8 && h < 55) return hi > 150 && s > .52 ? 3 : hi < 160 && L[0] > L[1] * 2.4 ? 1 : 2;
  return 2;
}

function clean(buf, yard, post, sun, type, era) {
  const jl = buf.readUInt32LE(12), J = JSON.parse(buf.subarray(20, 20 + jl).toString()), bin = Buffer.from(buf.subarray(28 + jl, 28 + jl + buf.readUInt32LE(20 + jl)));
  const node = J.nodes.find((n) => n.mesh != null), prim = J.meshes[node.mesh].primitives[0], A = J.accessors[prim.attributes.POSITION], I = J.accessors[prim.indices];
  if (J.bufferViews.some((v) => v.extensions)) return { webp: null, buf, heads: 0, gone: 0, tri: I.count / 3 };   // (the older, packed files: no wolves, no paving)
  const av = J.bufferViews[A.bufferView], iv = J.bufferViews[I.bufferView], st = av.byteStride || SIZE[A.componentType] * 3, a0 = (av.byteOffset || 0) + (A.byteOffset || 0), i0 = (iv.byteOffset || 0) + (I.byteOffset || 0), is = SIZE[I.componentType];
  const k = node.scale || [1, 1, 1], t = node.translation || [0, 0, 0], P = new Float64Array(A.count * 3), X = new Uint32Array(I.count);
  for (let i = 0; i < A.count; i++) for (let c = 0; c < 3; c++) { let v = bin[READ[A.componentType]](a0 + i * st + c * SIZE[A.componentType]); if (A.normalized) v = Math.max(v / FULL[A.componentType], -1); P[i * 3 + c] = v * k[c] + t[c]; }
  for (let i = 0; i < I.count; i++) X[i] = bin[READ[I.componentType]](i0 + i * is);
  // the pieces the model is put together from
  const up = new Int32Array(A.count).map((_, i) => i), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, at = new Map();
  for (let i = 0; i < A.count; i++) { const h = [0, 1, 2].map((c) => Math.round(P[i * 3 + c] * 2000)).join(); if (at.has(h)) up[root(i)] = root(at.get(h)); else at.set(h, i); }
  for (let i = 0; i < X.length; i += 3) { up[root(X[i])] = root(X[i + 1]); up[root(X[i + 1])] = root(X[i + 2]); }
  const parts = new Map();
  for (let i = 0; i < X.length; i += 3) {
    const r = root(X[i]); let p = parts.get(r); if (!p) parts.set(r, p = { tri: [], lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] });
    p.tri.push(i); for (let q = 0; q < 3; q++) for (let c = 0; c < 3; c++) { const v = P[X[i + q] * 3 + c]; p.lo[c] = Math.min(p.lo[c], v); p.hi[c] = Math.max(p.hi[c], v); }
  }
  const all = [...parts.values()], len = (p, c) => p.hi[c] - p.lo[c];
  // a head is one piece of 30 triangles; its eyes and mouth are small pieces inside its box
  const heads = all.filter((p) => { const w = Math.max(len(p, 0), len(p, 2)); return p.tri.length === 30 && len(p, 1) > .15 && len(p, 1) < .4 && w > .2 && w < .6 && p.hi[1] > .9; });
  const U = J.accessors[prim.attributes.TEXCOORD_0], uv = J.bufferViews[U.bufferView], us = uv.byteStride || SIZE[U.componentType] * 2, u0 = (uv.byteOffset || 0) + (U.byteOffset || 0), im = J.bufferViews[J.images[0].bufferView];
  const pic = pixels(bin.subarray(im.byteOffset || 0, (im.byteOffset || 0) + im.byteLength)), T = (J.materials[prim.material].pbrMetallicRoughness.baseColorTexture.extensions || {}).KHR_texture_transform || {};
  const tex = (i, c) => { let v = bin[READ[U.componentType]](u0 + i * us + c * SIZE[U.componentType]); if (U.normalized) v = Math.max(v / FULL[U.componentType], -1); return v * (T.scale ? T.scale[c] : 1) + (T.offset ? T.offset[c] : 0); };
  const colour = (p, topOnly) => {   // (of its faces, or of those that look up)
    const m = [0, 0, 0]; let n = 0;
    for (const i of p.tri) {
      const [a, b, c] = [X[i], X[i + 1], X[i + 2]]; if (topOnly && (P[b * 3 + 2] - P[a * 3 + 2]) * (P[c * 3] - P[a * 3]) - (P[b * 3] - P[a * 3]) * (P[c * 3 + 2] - P[a * 3 + 2]) <= 0) continue;
      const x = Math.min(pic.w - 1, Math.floor((tex(a, 0) + tex(b, 0) + tex(c, 0)) / 3 * pic.w)), y = Math.min(pic.h - 1, Math.floor((tex(a, 1) + tex(b, 1) + tex(c, 1)) / 3 * pic.h)), o = (y * pic.w + x) * 3;
      for (let k = 0; k < 3; k++) m[k] += pic.d[o + k]; n++;
    }
    return n ? m.map((v) => v / n) : null;
  };
  // paving: a thin grey piece on the earth (y .06), wider than a pebble; the raised yards of the last age too
  const stones = new Set();
  if (yard) for (const p of all) {
    if (p.hi[1] > .1 || p.hi[1] < .04 || len(p, 0) * len(p, 2) < .012 || p.tri.length > 60) continue;
    if (p.hi[1] < .09 && (p.tri.length === 12 && len(p, 0) > .35 && len(p, 0) < .5 && len(p, 2) < .25 || p.tri.length === 10 && len(p, 0) > .25 && len(p, 0) < .36 && len(p, 2) > .25 && len(p, 2) < .36)) { for (const i of p.tri) stones.add(i); continue; }   // (the laid slabs of the archers)
    const c = colour(p, true); if (!c) continue; const hi = Math.max(...c), lo = Math.min(...c);
    if ( hi > 70 && (hi - lo) / hi < .27) for (const i of p.tri) stones.add(i);
  }
  const inside = (p, h) => [0, 1, 2].every((c) => p.lo[c] >= h.lo[c] - .02 && p.hi[c] <= h.hi[c] + .02);
  const wolf = new Set(); for (const p of all) if (heads.some((h) => p === h || (p.tri.length < 30 && inside(p, h)))) for (const i of p.tri) wolf.add(i);
  // the roof of a corner tower: a plain corner of a slanted wall goes without it
  const roof = new Set(); if (post) for (const p of all) if (p.hi[1] > 1.77) for (const i of p.tri) roof.add(i);
  // what looks out of place (see the top of this file)
  const odd = new Set(), mid = (p, c) => (p.lo[c] + p.hi[c]) / 2, near = (p, q, d) => Math.hypot(mid(p, 0) - mid(q, 0), mid(p, 2) - mid(q, 2)) < d, drop = (p) => odd.add(p);
  for (const f of all) if ((f.tri.length === 92 || f.tri.length === 54) && f.lo[1] > .55 && len(f, 1) > .15 && len(f, 1) < .4) {   // (a pennant or a tassel: its pole, and all that is tied to the upper end of it)
    const pole = all.filter((p) => len(p, 1) > .55 && Math.max(len(p, 0), len(p, 2)) < .14 && p.hi[1] > f.lo[1] && near(p, f, .4)).sort((a, b) => b.hi[1] - a.hi[1])[0]; if (!pole) continue;
    drop(f); drop(pole);
    for (const p of all) if (p.lo[1] > pole.hi[1] - .55 && Math.max(len(p, 0), len(p, 1), len(p, 2)) < .5 && near(p, pole, .34) && ([92, 54, 40, 48, 30, 16, 12, 6, 4].includes(p.tri.length) || p.lo[1] > pole.hi[1] - .12)) drop(p);
  }
  const wings = all.filter((p) => p.tri.length === 116 && len(p, 1) > .35 && len(p, 1) < .5 && len(p, 2) < .1);
  for (const a of wings) for (const b of wings) if (a.lo[0] < b.lo[0] && near(a, b, .55)) for (const p of all) if (p.lo[1] > a.lo[1] - .02 && p.lo[0] > a.lo[0] - .02 && p.hi[0] < b.hi[0] + .02 && Math.abs(mid(p, 2) - mid(a, 2)) < .2) drop(p);
  if (!sun) for (const c of all) if (c.tri.length === 20 && c.lo[1] > 1.8 && len(c, 1) < .24) { const ray = all.filter((p) => (p.tri.length === 12 || p.tri.length === 10) && Math.max(len(p, 0), len(p, 1), len(p, 2)) < .16 && Math.hypot(...[0, 1, 2].map((k) => mid(p, k) - mid(c, k))) < .3); if (ray.length > 7) { drop(c); ray.forEach(drop); } }
  for (const p of all) if (p.tri.length === 20 && p.lo[1] > .7 && len(p, 1) < .15 && len(p, 1) > .06 && len(p, 0) < .24 && len(p, 2) < .24 && len(p, 0) > .1 && len(p, 2) > .1) { const c = colour(p), hi = Math.max(...c); if ((hi - Math.min(...c)) / hi < .35) drop(p); }
  for (const p of odd) for (const i of p.tri) { stones.add(i); wolf.delete(i); }
  // which pixels are the earth of a yard, which a roof or cloth
  const mask = Buffer.alloc(pic.w * pic.h), leaves = all.filter((p) => { const c = p.hi[1] > .5 && colour(p); return c && c[1] > c[0] * 1.12 && c[1] > c[2] * 1.25; });   // (the crown of a tree is no roof)
  const team = (p) => p.tri.some((i) => { const x = Math.min(pic.w - 1, Math.floor((tex(X[i], 0) + tex(X[i + 1], 0) + tex(X[i + 2], 0)) / 3 * pic.w)), y = Math.min(pic.h - 1, Math.floor((tex(X[i], 1) + tex(X[i + 1], 1) + tex(X[i + 2], 1)) / 3 * pic.h)), o = (y * pic.w + x) * 3; return pic.d[o + 2] > 115 && pic.d[o + 2] - pic.d[o] > .55 * pic.d[o + 2]; });
  for (const p of all) {
    const L = [0, 1, 2].map((c) => len(p, c)).sort((a, b) => b - a), c = colour(p) || [0, 0, 0], shell = p.lo[1] > 1.2 && L[1] > .5 && L[2] > .25 && p.tri.length >= 72, leaf = leaves.some((q) => q === p || near(p, q, .5) && Math.abs(mid(p, 1) - mid(q, 1)) < .5 && L[0] < 1), k = shell && kind(c, p) === 0 ? 2 : kind(c, p), v = L[1] > 1.2 && p.hi[1] < .1 ? 1 : p.hi[1] > .5 && L[0] > .3 && (k === 2 || (k === 0 && Math.max(...c) > 150) || team(p)) ? 2 : 0, slab = k === 1 && p.hi[1] > .5 && L[0] > .3 && L[1] > .08 && L[2] < .5, tile = p.tri.length === 7 && k === 2 && p.lo[1] > .5; if (!v && !slab && !tile) continue;
    for (const i of p.tri) {
      // (3: a roof, what looks up; 4: a roof of boards; shell: the pale felt of a great round tent, not stone)
      const [A3, B3, C3] = [0, 1, 2].map((q) => X[i + q] * 3), e = (o, c) => P[o + c] - P[A3 + c], n3 = [e(B3, 1) * e(C3, 2) - e(B3, 2) * e(C3, 1), e(B3, 2) * e(C3, 0) - e(B3, 0) * e(C3, 2), e(B3, 0) * e(C3, 1) - e(B3, 1) * e(C3, 0)], up1 = n3[1] / (Math.hypot(...n3) || 1) > .16 && Math.min(P[A3 + 1], P[B3 + 1], P[C3 + 1]) > .4, w1 = leaf ? v : tile ? 3 : up1 ? (slab ? 4 : v === 2 ? 3 : v) : v; if (!w1) continue;
      const [ax, ay, bx, by, cx, cy] = [0, 1, 2].flatMap((q) => [tex(X[i + q], 0) * pic.w, tex(X[i + q], 1) * pic.h]), D = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (!D) continue;
      for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy))); y <= Math.min(pic.h - 1, Math.max(ay, by, cy)); y++) for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx))); x <= Math.min(pic.w - 1, Math.max(ax, bx, cx)); x++) {
        const u = ((x + .5 - ax) * (cy - ay) - (cx - ax) * (y + .5 - ay)) / D, w = ((bx - ax) * (y + .5 - ay) - (x + .5 - ax) * (by - ay)) / D; if (u > -.05 && w > -.05 && u + w < 1.05) mask[y * pic.w + x] = w1;
      }
    }
  }
  const webp = crisp(bin.subarray(im.byteOffset || 0, (im.byteOffset || 0) + im.byteLength), mask, era < 3 && PLAIN.has(type) ? '-' : ROOF[type] || ROOF.none);
  if (PICS) return { webp };
  const order = [], doku = [0, 0, 0, 0], of = new Map(all.map((p) => [p, kind(colour(p) || [0, 0, 0], p)]));
  for (let q = 0; q < 4; q++) for (const p of all) if (of.get(p) === q) for (const i of p.tri) if (!wolf.has(i) && !stones.has(i) && !roof.has(i)) { order.push(i); doku[q]++; }
  for (const i of wolf) order.push(i); for (const i of roof) order.push(i);
  const put = { 1: 'writeUInt8', 2: 'writeUInt16LE', 4: 'writeUInt32LE' }[is];
  order.forEach((i, n) => { for (let q = 0; q < 3; q++) bin[put](X[i + q], i0 + (n * 3 + q) * is); });
  I.count = order.length * 3; J.meshes[node.mesh].extras = { doku, ...(wolf.size ? { kurt: wolf.size } : {}), ...(roof.size ? { cati: roof.size } : {}) };
  const views = J.bufferViews.map((v, n) => (n === J.images[0].bufferView ? webp : bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + (n === I.bufferView ? I.count * is : v.byteLength)))), chunks = []; let at0 = 0;
  views.forEach((b, n) => { J.bufferViews[n].byteOffset = at0; J.bufferViews[n].byteLength = b.length; chunks.push(b); at0 += b.length; const pad = (4 - at0 % 4) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); at0 += pad; } });
  const body = Buffer.concat(chunks); J.buffers[0].byteLength = body.length;
  let js = Buffer.from(JSON.stringify(J)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 32)]);
  const out = Buffer.alloc(28 + js.length + body.length); buf.copy(out, 0, 0, 12); out.writeUInt32LE(out.length, 8); out.writeUInt32LE(js.length, 12); out.write('JSON', 16, 'latin1'); js.copy(out, 20);
  out.writeUInt32LE(body.length, 20 + js.length); out.write('BIN\0', 24 + js.length, 'latin1'); body.copy(out, 28 + js.length);
  return { buf: out, heads: heads.length, gone: stones.size, n: wolf.size, odd: odd.size, tri: X.length / 3 };
}

let files = 0, sum = 0;
// the new picture in a file that is there already (packed by tools/pack-models.py: its geometry stays as it is)
function putPicture(file, webp) {
  const b = fs.readFileSync(file), jl = b.readUInt32LE(12), J = JSON.parse(b.subarray(20, 20 + jl).toString()), bin = b.subarray(28 + jl), im = J.images[0].bufferView;
  const at = (v) => (v.extensions && v.extensions.EXT_meshopt_compression) || v, chunks = []; let n = 0;
  J.bufferViews.map((v, i) => [at(v), i]).filter(([v]) => !v.buffer).sort((a, c) => (a[0].byteOffset || 0) - (c[0].byteOffset || 0)).forEach(([v, i]) => {
    const d = i === im ? webp : bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength), pad = (16 - d.length % 16) % 16; v.byteOffset = n; v.byteLength = d.length; chunks.push(d, Buffer.alloc(pad)); n += d.length + pad;
  });
  const body = Buffer.concat(chunks); J.buffers[0].byteLength = body.length; let js = Buffer.from(JSON.stringify(J)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 32)]);
  const head = Buffer.alloc(20), mid = Buffer.alloc(8); b.copy(head, 0, 0, 20); head.writeUInt32LE(28 + js.length + body.length, 8); head.writeUInt32LE(js.length, 12); mid.writeUInt32LE(body.length, 0); mid.write('BIN\0', 4, 'latin1');
  fs.writeFileSync(file, Buffer.concat([head, js, mid, body])); return 28 + js.length + body.length;
}
const ONLY = process.argv.slice(3).filter((a) => /^\d$/.test(a)).map(Number);   // (ages to do; none given: all)
for (const era of [0, 1, 2, 3, 4].filter((e) => !ONLY.length || ONLY.includes(e))) for (const f of fs.readdirSync(path.join(SRC, String(era)))) {
  if (!f.endsWith('.glb') || SKIP.has(f.slice(0, -4))) continue;
  const r = clean(fs.readFileSync(path.join(SRC, String(era), f)), era > 1 && !NO_YARD.has(f.slice(0, -4)), era > 2 && f === 'wallpost.glb', f === 'temple.glb', f.slice(0, -4), era);
  if (PICS && !r.webp) { console.log('no picture: ' + era + '/' + f); continue; }
  if (PICS) { files++; sum += putPicture(path.join(OUT, String(era), f), r.webp); continue; }
  files++; sum += r.buf.length;
  fs.mkdirSync(path.join(OUT, String(era)), { recursive: true }); fs.writeFileSync(path.join(OUT, String(era), f), r.buf);
  if (r.heads || r.gone) console.log(`${era}/${f}: ${r.heads} wolf heads, ${r.gone} of ${r.tri} triangles left out (${r.odd} odd pieces), ${(r.buf.length / 1024) | 0} KB`);
}
console.log(files + ' files, ' + (sum / 1048576).toFixed(1) + ' MB');
