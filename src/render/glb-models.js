// Ötüken - generated 3D building models (2026-11-17). Buildings of every age drawn from GLB files (Seedream concept ->
// Meshy 3D -> shrunk offline to ~7k triangles with a small 256px texture, kucult-doku.mjs)
// instead of the procedural models. View only: nothing here touches the simulation.
// An era's files load in the background the first time a building of that era is drawn; until a model is ready (or if
// it fails) the procedural model is drawn, and EntityView rebuilds the building once it arrives (glbVersion()).
// Team colour: the models carry a blue banner / roof cloth; texture pixels of that saturated blue are repainted per
// player colour (one texture copy per model and colour). Off switch for A/B: ?glb=0 in the URL.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fxSal } from './fx-shaders.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { assetUrls, cdnFailed } from '../cdn.js';

// the types that have a model, per era (files: assets/models/<era>/<type>.glb). Each age's buildings evolve from the
// previous age's model. Pasture (live sheep) and farm stay procedural; ships and the dock: see loadSea.
const BASE = ['towncenter', 'house', 'barracks', 'storage', 'lumbercamp', 'minecamp'];
const B1 = BASE.concat(['archery', 'stable', 'blacksmith', 'market', 'tower', 'temple']);
const B2 = B1.concat(['university', 'castle', 'siege']);
const B3 = B2.concat(['academy', 'bank']);
// walls and gates (from the Bronze Age): a one-tile wall piece, a small tower for corners / junctions / ends and the
// gatehouse of a 3-wide gate; each is stretched to the game's wall dimensions (addGlbPiece)
const WALLS = ['wallseg', 'wallpost', 'gatehouse'];
// the pasture (an empty pen: the game's own sheep walk in it) in every age, the farm's middle building from the Bronze Age
const FILES = { 0: BASE.concat(['pasture', 'temple']),   /* (2026-11-21: the temple opens in the Stone Age) */ 1: B1.concat(WALLS, ['pasture', 'farmmill']), 2: B2.concat(WALLS, ['pasture', 'farmmill']),
  3: B3.concat(WALLS, ['pasture', 'farmmill']), 4: B3.concat(WALLS, ['pasture', 'farmmill']) };
// (2026-12-13, Turkish myth reskin: "binalarda da türk mitolojisini hissedelim") the generated models of these are
// European half-timbered houses under slate roofs: they are drawn procedurally instead, as steppe camps of felt yurts,
// tuğ standards and balbal stones (entities.js BUILD). Their files are no longer loaded. Remove a type from this set to
// bring its generated model back. (Every era keeps at least one file, so eraSettled() still fires.)
const STEPPE = new Set(['towncenter', 'house', 'barracks', 'storage', 'lumbercamp', 'minecamp', 'archery', 'stable', 'blacksmith',
  'market', 'temple', 'university', 'castle', 'siege', 'academy', 'bank']);
// (owner 2026-12-16: "surları da taştan yapalım tahta sur beğenmedim") walls, gates and towers are drawn procedurally
// in stone in every age (entities.js wallStyle) instead of the Bozkurt Age's palisade files below; ?sur=ahsap brings
// the palisade back
export const STONE_WALLS = (() => { try { return !/[?&]sur=ahsap\b/.test(location.search); } catch (e) { return true; } })();
if (STONE_WALLS) for (const t of ['wallseg', 'wallpost', 'gatehouse', 'tower']) STEPPE.add(t);
// (owner 2026-12-21, the first age's own models: "şu denemelik yaptığımız modelleri canlıya alsak") Ötüken's own
// Creation Age camp (otuken-denemeler/cag1, Blender): the felt yurts and huts of the seven first-age buildings are
// models in that age; the later ages keep the procedural steppe camps. Each file is made at the game's scale (its
// footprint in the building's baseSize below, ground at y = 0, nothing under it): drawn as it is, not refitted.
const OWN0 = { towncenter: 4, house: 2, barracks: 3, storage: 2, lumbercamp: 2, minecamp: 2, temple: 3 };
const own0 = (era, type) => (era | 0) === 0 && Object.prototype.hasOwnProperty.call(OWN0, type);
// (owner 2026-12-22: "yapıları sil baştan değiştir türk yöresine uygun") Ötüken's own buildings (tools/make-buildings.py:
// ~5000 triangles and one small baked picture each), the same file in every age it is built in. It is read and prepared
// once and shared by the ages. Its ground is y = 0. YAPI: type -> file.
// (owner 2026-12-23: "dökümhane çok büyük modellenmiş ... çok göz yoruyor ... beğenmediğin tüm modellemeleri tekrar yap")
// every type has its own file now, made with calm pictures by tools/make-houses.py; early ones change with every age.
// YAPI: type -> the first age it is drawn in.
const YAPI = { towncenter: 0, house: 0, barracks: 0, storage: 0, lumbercamp: 0, minecamp: 0, temple: 0, pasture: 0, archery: 1, stable: 1, blacksmith: 1, market: 1, farmmill: 1,
  university: 2, castle: 2, siege: 2, academy: 2, otuken: 2, bank: 3 };
const isYapi = (type) => Object.prototype.hasOwnProperty.call(YAPI, type);
// (owner 2026-12-23: "okçu kuleleri uzun olmalı duvarlarla tam uyumlu olmalı duvarlar çağa göre değişmeli", "kuleler
// duvarlardan bile uzun ... uzun ince") the walls, corner towers, gates and archer towers of an age come from one set
// (tools/make-walls.py): a timber palisade, then rammed earth on a stone foot, then cut stone. One file and one picture
// per set; its pieces are drawn at their own size (surPiece). SUR: era -> set.
const SUR = [null, 'kazik', 'toprak', 'tas', 'tas'], SUR_AS = { wallseg: 'duz0', gatehouse: 'kapi', tower: 'okcu' };
const SHARED = new Map();     // file -> { r, wait: [fn] | null }
for (const k in FILES) { FILES[k] = FILES[k].filter(t => !isYapi(t) && (!STEPPE.has(t) || own0(+k, t))).concat(Object.keys(YAPI).filter(t => YAPI[t] <= +k)); if (STONE_WALLS && SUR[k]) FILES[k].push('sur'); }
// (2026-12-13, same reskin) walls, gates and towers keep the Bozkurt Age's wooden palisade models in the later ages too
// (the later files are European stone castles with gothic gates): the steppe fortified itself with timber stakes.
// The farm's middle building likewise keeps the Bozkurt Age's thatched granary (the later file is a Dutch windmill).
// The era whose files a wall piece / tower of this era is drawn from (entities.js fits them by it).
const PALISADE = { wallseg: 1, wallpost: 1, gatehouse: 1, tower: 1, farmmill: 1 };
export const wallEra = (era) => Math.min(era | 0, 1);
const PIECE = { wallseg: 1, wallpost: 1, gatehouse: 1 };
const LATE_ALIAS = { academy: 'university', bank: 'market' };   // (Askeri Okul, Hazine; see loadEra)
// which horizontal axis of a piece's file runs along the wall line ('z': turned a quarter round on load);
// default: the longer one (a gatehouse); per-file overrides where the piece is about as long as it is thick
const RUN_Z = {};
// (2026-11-20: the host's free monthly bandwidth ran out, the models were most of it) on the live site the models come
// from jsDelivr, pinned to the asset commit (src/cdn.js ASSET_PIN); a file the CDN cannot give comes from the host.
function loadGlb(rel, ok, fail) {
  const urls = assetUrls('models/' + rel);
  if (urls.length < 2) { loader.load(urls[0], ok, undefined, fail); return; }
  loader.load(urls[0], ok, undefined, () => { cdnFailed(); loader.load(urls[1], ok, undefined, fail); });
}
const ERA_STARTED = new Set(), ERA_DONE = new Set(), WANTED = new Set();   // (WANTED: eras a building asked for)
let loader = null;

const GEO = new Map();        // 'era|type' -> { geo, img (texture source) | null, blue (team-colour mask) }
const MATS = new Map();       // 'era|type|color' -> material (texture repainted in that player's colour)
const VC_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92, metalness: 0 });   // untextured files
// (owner 2026-12-11) the renderer's fog-of-war patch, applied to every model material so they darken in the fog
let FOW = null;
const fowMat = (m) => { if (FOW && m && !m.userData.fow) { m.userData.fow = 1; FOW(m); } return m; };
export function setFowPatch(fn) { FOW = fn; fowMat(VC_MAT); for (const m of MATS.values()) fowMat(m); }
let version = 0;
// >= 0 while the main menu's background village is the game on screen: the age it stands in (see loadGlbModels)
let menuAge = -1, menuT = 0;
const MENU_NEXT_MS = 2500;

function enabled() {
  try { return !(typeof location !== 'undefined' && /[?&]glb=0\b/.test(location.search)); } catch (err) { return true; }
}

// the banner blue: saturated, fairly bright, hue 200-245 (sRGB 0..1); the dull blue-grey slate roofs stay as they are
function isTeamBlue(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx > 0 ? (mx - mn) / mx : 0;
  if (sat <= .55 || mx <= .45 || b !== mx) return false;
  const d = mx - mn; let h = (r - g) / d + 4; h *= 60; if (h < 0) h += 360;
  return h > 200 && h < 245;
}

// plain float, non-indexed copy of a (possibly quantized / meshopt) primitive, with the node transform applied
// an attribute read straight from its array through the index (what toNonIndexed() + getX() return, the same
// denormalized values as doubles, without the copy and a call per value); null for an interleaved one
function flat(A, idx, n) {
  if (!A) return null;
  const il = !!A.isInterleavedBufferAttribute, a = il ? A.data.array : A.array, s = A.itemSize, out = new Float64Array(n * s);
  const st = il ? A.data.stride : s, off = il ? A.offset : 0;
  let k = 1, lo = -Infinity;
  if (A.normalized) {
    if (a instanceof Uint32Array) k = 4294967295; else if (a instanceof Uint16Array) k = 65535; else if (a instanceof Uint8Array) k = 255;
    else if (a instanceof Int32Array) { k = 2147483647; lo = -1; } else if (a instanceof Int16Array) { k = 32767; lo = -1; } else if (a instanceof Int8Array) { k = 127; lo = -1; }
  }
  for (let i = 0; i < n; i++) {
    const v = (idx ? idx[i] : i) * st + off, o = i * s;
    for (let c = 0; c < s; c++) out[o + c] = k === 1 ? a[v + c] : Math.max(a[v + c] / k, lo);
  }
  return out;
}
function plainGeo(mesh) {
  mesh.updateWorldMatrix(true, false);
  const G = mesh.geometry, ix = G.index ? G.index.array : null, n0 = ix ? G.index.count : G.attributes.position.count;
  const fp = flat(G.attributes.position, ix, n0), fc = flat(G.attributes.color, ix, n0), fu = flat(G.attributes.uv, ix, n0);
  if (fp !== undefined && fc !== undefined && fu !== undefined) {
    const e = mesh.matrixWorld.elements, cs = G.attributes.color ? G.attributes.color.itemSize : 0;
    const pos = new Float32Array(n0 * 3), col = fc ? new Float32Array(n0 * 3) : null, uv = fu ? new Float32Array(n0 * 2) : null;
    for (let i = 0; i < n0; i++) {
      const x = fp[i * 3], y = fp[i * 3 + 1], z = fp[i * 3 + 2], w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
      pos[i * 3] = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w;
      pos[i * 3 + 1] = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w;
      pos[i * 3 + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w;
      if (col) { col[i * 3] = fc[i * cs]; col[i * 3 + 1] = fc[i * cs + 1]; col[i * 3 + 2] = fc[i * cs + 2]; }
      if (uv) { uv[i * 2] = fu[i * 2]; uv[i * 2 + 1] = fu[i * 2 + 1]; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    if (col) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return g;
  }
  // (interleaved attributes: the general path)
  const src = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  const n = src.attributes.position.count, pos = new Float32Array(n * 3);
  const P = src.attributes.position, C = src.attributes.color, UV = src.attributes.uv, e = mesh.matrixWorld.elements;
  const col = C ? new Float32Array(n * 3) : null, uv = UV ? new Float32Array(n * 2) : null;
  for (let i = 0; i < n; i++) {
    // (Vector3.applyMatrix4 inlined: the same arithmetic, without a call per vertex)
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
    pos[i * 3] = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w;
    pos[i * 3 + 1] = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w;
    pos[i * 3 + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w;
    if (col) { col[i * 3] = C.getX(i); col[i * 3 + 1] = C.getY(i); col[i * 3 + 2] = C.getZ(i); }
    if (uv) { uv[i * 2] = UV.getX(i); uv[i * 2 + 1] = UV.getY(i); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  if (col) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// one geometry per file: footprint centred on the origin, base on y = 0, longest side 1 (scaled at use);
// wall pieces become a unit box with the wall line along x
// (in three steps, each its own task through prepLater: copy, shape, team mask; done(result or null))
// the mesh of a building's file for an age: ev<footprint> (every age) or ev<footprint>_<age it starts in>
function ownMesh(scene, era) {
  let best = null, b = -2, low = null, l = 99;
  scene.traverse((o) => { const q = o.isMesh && /^ev(\d+)(?:_(\d))?$/.exec(o.name || ''); if (!q) return; const a = q[2] ? +q[2] : -1; if (a <= era && a > b) { b = a; best = o; } if (a < l) { l = a; low = o; } });
  return best || low;
}
function prepare(scene, piece, key, done, pick = null, base = null) {
  let mesh = pick; if (!mesh) scene.traverse(o => { if (o.isMesh && !mesh) mesh = o; });   // (the shrunk files hold one primitive)
  if (!mesh) return done(null);
  const geo = plainGeo(mesh), map = mesh.material && mesh.material.map;
  const own = /^ev(\d+)/.exec(mesh.name || ''), W = own && mesh.geometry.attributes._sal;
  if (W) { const ix = mesh.geometry.index, n = ix ? ix.count : W.count, s = new Float32Array(n); for (let i = 0; i < n; i++) s[i] = W.getX(ix ? ix.getX(i) : i); geo.setAttribute('sal', new THREE.BufferAttribute(s, 1)); }
  prepLater(() => {
    try { if (own) prepOwn(geo, +own[1]); else prepShape(geo, piece, key); } catch (err) { console.warn('[glb] prepare failed', key, err); return done(null); }
    prepLater(() => {
      try { done(base ? Object.assign({}, base, { geo }) : prepMask(geo, map)); } catch (err) { console.warn('[glb] prepare failed', key, err); done(null); }
    }, true);
  }, true);
}
// a wall piece's file can stand a few degrees turned (the Middle Age gatehouse: its left tower sat a fifth of a tile in
// front of the wall line and its right one behind it, owner 2026-11-18): turn it so its footprint's bounding box is the
// smallest (its sides then run along the axes) before it is stretched to the wall's box
function footArea(p, a) {
  const c = Math.cos(a), s = Math.sin(a);
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i] * c + p[i + 2] * s, z = -p[i] * s + p[i + 2] * c;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  return (x1 - x0) * (z1 - z0);
}
function deskew(geo) {
  const p = geo.attributes.position.array, D = Math.PI / 180;
  let best = 0, bestA = footArea(p, 0);
  for (let d = -15; d <= 15; d++) { const A = footArea(p, d * D); if (A < bestA - 1e-9) { bestA = A; best = d * D; } }
  const c0 = best;
  for (let d = -10; d <= 10; d++) { const a = c0 + d * .1 * D, A = footArea(p, a); if (A < bestA - 1e-9) { bestA = A; best = a; } }
  if (Math.abs(best) > .3 * D) geo.rotateY(best);   // (a fraction of a degree: left as it is)
  return best;
}
// shear a unit-box piece along axis a (by axis b) so its extent along a is the smallest, then fit it to the unit box again
function unshear(geo, a, b) {
  const p = geo.attributes.position.array;
  const ext = (k) => { let lo = Infinity, hi = -Infinity; for (let i = 0; i < p.length; i += 3) { const v = p[i + a] - k * p[i + b]; if (v < lo) lo = v; if (v > hi) hi = v; } return hi - lo; };
  let best = 0, bestE = ext(0);
  for (let k = -.4; k <= .4001; k += .02) { const e = ext(k); if (e < bestE - 1e-9) { bestE = e; best = k; } }
  const c0 = best;
  for (let k = c0 - .02; k <= c0 + .0201; k += .002) { const e = ext(k); if (e < bestE - 1e-9) { bestE = e; best = k; } }
  if (Math.abs(best) < .01) return;   // (square enough: left as it is)
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < p.length; i += 3) { const v = p[i + a] - best * p[i + b]; p[i + a] = v; if (v < lo) lo = v; if (v > hi) hi = v; }
  const s = 1 / (hi - lo || 1), m = (lo + hi) / 2;
  for (let i = 0; i < p.length; i += 3) p[i + a] = (p[i + a] - m) * s;
  geo.attributes.position.needsUpdate = true;
}
// a unit-box piece whose front (or back) edge runs at a slant along the line: fit a line to the edge of its feet
// (lowest third, outer parts only: a gatehouse's towers, a wall's ends) and stretch the depth so that edge is straight
function untaper(geo) {
  const p = geo.attributes.position.array, NB = 20;
  for (const sg of [1, -1]) {
    const edge = new Array(NB).fill(-Infinity);
    for (let i = 0; i < p.length; i += 3) {
      if (p[i + 1] > .33 || Math.abs(p[i]) < .2) continue;
      const b = Math.min(NB - 1, Math.max(0, Math.floor((p[i] + .5) * NB))), z = sg * p[i + 2];
      if (z > edge[b]) edge[b] = z;
    }
    // least squares edge(x) = a + b x over the filled bins
    let n = 0, sx = 0, sz = 0, sxx = 0, sxz = 0;
    for (let b = 0; b < NB; b++) { if (!(edge[b] > .1)) continue; const x = (b + .5) / NB - .5, z = edge[b]; n++; sx += x; sz += z; sxx += x * x; sxz += x * z; }
    if (n < 4) continue;
    const den = n * sxx - sx * sx; if (Math.abs(den) < 1e-9) continue;
    const bb = (n * sxz - sx * sz) / den, aa = (sz - bb * sx) / n;
    if (Math.abs(bb) * .5 < .015) continue;   // (the edge is level within ~1.5 %: left as it is)
    for (let i = 0; i < p.length; i += 3) {
      const z = sg * p[i + 2]; if (z <= 0) continue;
      const L = aa + bb * p[i], f = Math.min(1.4, Math.max(.7, .5 / (L > .05 ? L : .05)));
      p[i + 2] = sg * z * f;
    }
  }
  // fit the box again
  let lo = Infinity, hi = -Infinity;
  for (let i = 2; i < p.length; i += 3) { if (p[i] < lo) lo = p[i]; if (p[i] > hi) hi = p[i]; }
  const s = 1 / (hi - lo || 1), m = (lo + hi) / 2;
  for (let i = 2; i < p.length; i += 3) p[i] = (p[i] - m) * s;
  geo.attributes.position.needsUpdate = true;
}
// (owner 2026-12-23: "bina modellerinin hepsi birbirine benziyor ve net değil") a building laid by hand from its own
// drawing (tools/make-houses.py, mesh name ev<footprint>): made at the game's scale, its place and ground kept. Edges stay
// sharp, round things (domes, tents) get smooth light: a corner shares the light of the faces less than ~40 degrees off.
// reusable hash table for prepOwn vertex-normal clustering (avoids per-GLB Map allocations and double hashing)
let _poCap = 0, _poGen = 0, _poStamp = null, _poKey = null, _poHead = null, _poCnt = null;
let _poNext = null, _poSlot = null;
function ensurePoTable(n) {
  let cap = 256; while (cap < n * 2) cap <<= 1;
  if (cap > _poCap) {
    _poCap = cap; _poGen = 0;
    _poStamp = new Int32Array(cap); _poKey = new Float64Array(cap);
    _poHead = new Int32Array(cap); _poCnt = new Uint8Array(cap);
  }
  if (!_poNext || _poNext.length < n) { _poNext = new Int32Array(n); _poSlot = new Int32Array(n); }
  if (++_poGen === 0x7fffffff) { _poStamp.fill(0); _poGen = 1; }
  return cap - 1;
}
function prepOwn(geo, side) {
  geo.scale(1 / side, 1 / side, 1 / side);
  const sal = geo.attributes.sal; if (sal) for (let i = 0; i < sal.array.length; i++) { const t = sal.array[i] * .25, k = Math.min(1, Math.max(0, (t - .04) / .035)); sal.array[i] = t * (1.5 + 1.5 * k) / side; }   // (felt walls breathe, awnings and hung cloth blow)
    // (WIND of tools/cutlib.py: 1 = .25 tiles)
  const p = geo.attributes.position.array, n = p.length / 3, F = new Float32Array(n), N = new Float32Array(n * 3);   // F: 3 numbers per face
  const mask = ensurePoTable(n), gen = _poGen, st = _poStamp, keys = _poKey, head = _poHead, cnt = _poCnt, next = _poNext, vSlot = _poSlot;
  for (let i = 0; i < n; i += 3) {
    const a = i * 3, ux = p[a + 3] - p[a], uy = p[a + 4] - p[a + 1], uz = p[a + 5] - p[a + 2], vx = p[a + 6] - p[a], vy = p[a + 7] - p[a + 1], vz = p[a + 8] - p[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z) || 1;
    F[i] = x / l; F[i + 1] = y / l; F[i + 2] = z / l;
    for (let c = 0; c < 3; c++) {
      const vi = i + c, q = a + c * 3;
      const qx = Math.round(p[q] * 4000), qy = Math.round(p[q + 1] * 4000), qz = Math.round(p[q + 2] * 4000);
      const k = (qx + 8192) * 268435456 + (qy + 1024) * 16384 + qz + 8192;
      let s = (Math.imul(qx, 73856093) ^ Math.imul(qy, 19349663) ^ Math.imul(qz, 83492791)) & mask;
      while (st[s] === gen && keys[s] !== k) s = (s + 1) & mask;
      if (st[s] !== gen) { st[s] = gen; keys[s] = k; head[s] = -1; cnt[s] = 0; }
      vSlot[vi] = s;
      const cur = cnt[s];
      if (cur < 48) { next[vi] = head[s]; head[s] = vi; cnt[s] = cur + 1; }
    }
  }
  for (let i = 0; i < n; i++) {
    const q = i * 3, f = i - (i % 3), fx = F[f], fy = F[f + 1], fz = F[f + 2];
    let x = 0, y = 0, z = 0;
    for (let idx = head[vSlot[i]]; idx !== -1; idx = next[idx]) {
      const g = ((idx / 3) | 0) * 3;
      if (fx * F[g] + fy * F[g + 1] + fz * F[g + 2] > .77) { x += F[g]; y += F[g + 1]; z += F[g + 2]; }
    }
    const l = Math.sqrt(x * x + y * y + z * z);
    if (l > 1e-6) { N[q] = x / l; N[q + 1] = y / l; N[q + 2] = z / l; } else { N[q] = fx; N[q + 1] = fy; N[q + 2] = fz; }
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.computeBoundingBox();
}
function prepShape(geo, piece, key) {
  // (gatehouses from the Middle Age on only: the Bronze Age gate and every wall piece were fine as they were, owner)
  const square = piece && /^[2-9]\|gatehouse$/.test(key);
  const [e0, t0] = key.split('|');
  if (own0(+e0, t0)) {   // (made at the game's scale: only brought to footprint 1, its own centre and ground kept)
    const k = 1 / OWN0[t0];
    geo.scale(k, k, k); geo.computeVertexNormals(); geo.computeBoundingBox();
    return;
  }
  if (square) deskew(geo);
  geo.computeBoundingBox();
  const b = geo.boundingBox, side = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) || 1;
  geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  geo.scale(1 / side, 1 / side, 1 / side);
  if (piece) {
    geo.computeBoundingBox();
    const bb = geo.boundingBox, runZ = key in RUN_Z ? RUN_Z[key] : (bb.max.z - bb.min.z) > (bb.max.x - bb.min.x);
    if (runZ) geo.rotateY(Math.PI / 2);
    geo.computeBoundingBox();
    const q = geo.boundingBox;
    geo.scale(1 / (q.max.x - q.min.x || 1), 1 / (q.max.y - q.min.y || 1), 1 / (q.max.z - q.min.z || 1));
    // (and slanted: the Middle Age gatehouse's front stood ~.2 tiles to the side of its back, a parallelogram no turn
    //  straightens, owner 2026-11-18: one tower stood proud of the wall, the other left a gap. Shear it square)
    if (square) { unshear(geo, 0, 2); unshear(geo, 2, 0); }
    // (and tapered: the Gunpowder Age gatehouse's right tower is shallower than its left one, so it sat behind the
    //  wall face while the left one stood proud. Its feet's front and back edges are each stretched to a straight line)
    if (square) untaper(geo);
  }
  geo.computeVertexNormals();   // non-indexed: flat normals per face
  geo.computeBoundingBox();
}
function detectChimneys(geo) {
  const p = geo && geo.attributes && geo.attributes.position && geo.attributes.position.array;
  const H = geo && geo.boundingBox ? geo.boundingBox.max.y : 0;
  if (!p || !(H > .15)) return null;
  const cut = H * .86, cl = [];
  for (let i = 0; i < p.length; i += 3) {
    const y = p[i + 1]; if (y < cut) continue;
    const x = p[i], z = p[i + 2];
    let hit = null;
    for (let j = 0; j < cl.length; j++) {
      const c = cl[j], dx = x - c.sx / c.n, dz = z - c.sz / c.n;
      if (dx * dx + dz * dz < .14 * .14) { hit = c; break; }
    }
    if (hit) { hit.sx += x; hit.sz += z; hit.n++; if (y > hit.my) hit.my = y; }
    else if (cl.length < 16) cl.push({ sx: x, sz: z, n: 1, my: y });
  }
  cl.sort((a, b) => b.my - a.my || b.n - a.n);
  const out = [];
  for (const c of cl) {
    if (c.n < 4) continue;
    const cx = c.sx / c.n, cz = c.sz / c.n;
    let dup = false;
    for (let i = 0; i < out.length; i += 3) if ((cx - out[i]) ** 2 + (cz - out[i + 2]) ** 2 < .12 * .12) { dup = true; break; }
    if (dup) continue;
    out.push(cx, c.my + .03, cz);
    if (out.length >= 6) break;
  }
  if (!out.length && cl.length) out.push(cl[0].sx / cl[0].n, H + .03, cl[0].sz / cl[0].n);
  return out.length ? out : null;
}
let _maskCv = null, _maskCx = null;
function prepMask(geo, map) {
  const r = { geo, hasImg: false, img: null, blue: null, map: null };
  if (map && map.image) {
    // texture: scan once on a shared scratch canvas; keep pixel copy only if team-blue pixels exist
    const im = map.image, w = im.width, h = im.height;
    if (!_maskCv) { _maskCv = document.createElement('canvas'); _maskCx = _maskCv.getContext('2d', { willReadFrequently: true }); }
    if (_maskCv.width !== w || _maskCv.height !== h) { _maskCv.width = w; _maskCv.height = h; }
    else _maskCx.clearRect(0, 0, w, h);
    _maskCx.drawImage(im, 0, 0);
    const data = _maskCx.getImageData(0, 0, w, h), px = data.data, idx = [], total = w * h;
    // inlined team-blue test (sat > .55, mx > .45, B == mx, 200 < hue < 245)
    for (let i = 0, j = 0; i < total; i++, j += 4) {
      const R = px[j], G = px[j + 1], B = px[j + 2];
      if (B < R || B < G || B <= 114) continue;
      const mn = R < G ? R : G, d = B - mn;
      if (d <= B * .55) continue;
      const rg = R - G;
      if (rg * 3 > -2 * d && rg * 12 < d) idx.push(i);
    }
    r.hasImg = true;
    r.img = idx.length ? data : null;
    r.blue = idx.length ? Int32Array.from(idx) : null;
    r.map = map; r.flipY = map.flipY;
  } else if (geo.attributes.color) {
    // untextured (vertex-coloured) file: mark the team-colour vertices
    const c = geo.attributes.color.array, n = c.length / 3, idx = [], s = new THREE.Color();
    for (let i = 0; i < n; i++) {
      s.setRGB(c[i * 3], c[i * 3 + 1], c[i * 3 + 2], THREE.LinearSRGBColorSpace);
      const f = (x) => x <= .0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - .055;
      if (isTeamBlue(f(s.r), f(s.g), f(s.b))) idx.push(i);
    }
    r.blue = idx.length ? Int32Array.from(idx) : null;
  }
  return r;
}

// Files that arrive together are prepared one per frame during play (2026-11-18: an era loading in the background made
// 50-230 ms main-thread stalls mid-match when several models were prepared back to back in one task)
const PREP_Q = [];
let prepBusy = false, prepFast = true;
export function setGlbFastPrep(on) { prepFast = !!on; }
function schedulePrep() {
  // 16 ms keeps at most ~1 prep job per 60 fps frame without delaying GLB arrival on slow GPUs
  setTimeout(prepPump, prepFast ? 0 : 16);
}
function prepLater(job, next) {   // (next: right after the running job, so a started model finishes first)
  if (next) PREP_Q.unshift(job); else PREP_Q.push(job);
  if (!prepBusy) { prepBusy = true; schedulePrep(); }
}
function prepPump() {
  if (prepFast) {
    const t0 = performance.now();
    do { const job = PREP_Q.shift(); if (job) job(); } while (PREP_Q.length && prepFast && performance.now() - t0 < 6);
  } else {
    const job = PREP_Q.shift();
    if (job) job();
  }
  if (PREP_Q.length) schedulePrep(); else prepBusy = false;
}

// A prepared model is drawn once into a 1x1 target on a later frame (one model a frame), so its geometry, texture
// and shader are on the GPU before a building first uses it (2026-11-18: an age-up's first frame was 75 ms, half of
// it these first uploads). Nothing on screen changes.
// (its picture goes to the card and its program is built in the light of the game's own scene, so nothing is left to do when it is first seen)
const WARM_Q = [];
const WARM_TEX_Q = [];
const WARMED = new Set();
const WARMED_PROGS = new Set();
let warmCols = [];
let warmStd = null, warmTick = 0, depthWarmed = false;
export function queueWarmTex(tex) {
  if (!tex || (tex.userData && tex.userData._wt)) return;
  if (!tex.userData) tex.userData = {};
  tex.userData._wt = 1;
  WARM_TEX_Q.push(tex);
}
function warmShadowDepth(renderer, camera, scene) {
  if (depthWarmed || !renderer.shadowMap || !renderer.shadowMap.enabled) return;
  depthWarmed = true;
  let rt = null, dMat = null, gMesh = null, gSkin = null;
  const prevRT = renderer.getRenderTarget();
  try {
    rt = new THREE.WebGLRenderTarget(1, 1);
    rt.texture.colorSpace = THREE.NoColorSpace;
    dMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    renderer.setRenderTarget(rt);
    // plain mesh shadow depth program
    gMesh = new THREE.BufferGeometry();
    gMesh.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), 3));
    const m = new THREE.Mesh(gMesh, dMat); m.frustumCulled = false;
    renderer.compile(m, camera, scene);
    // skinned mesh shadow depth program (titans: avoids first-spawn depth shader compile stall)
    gSkin = new THREE.BufferGeometry();
    gSkin.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), 3));
    gSkin.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), 4));
    gSkin.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]), 4));
    const bone = new THREE.Bone(), sm = new THREE.SkinnedMesh(gSkin, dMat);
    sm.add(bone); sm.bind(new THREE.Skeleton([bone])); sm.frustumCulled = false;
    renderer.compile(sm, camera, scene);
  } catch (err) { /* precompile is best-effort */ } finally {
    renderer.setRenderTarget(prevRT);
    if (gMesh) gMesh.dispose();
    if (gSkin) gSkin.dispose();
    if (dMat) dMat.dispose();
    if (rt) rt.dispose();
  }
}
function queueWarm(id, r, key = id) {   // (id: the look it stands for; ages that share a file warm it once)
  if (!r) return;
  if (warmCols.length) {
    if (r.blue) {
      for (let i = 0; i < warmCols.length; i++) {
        const col = warmCols[i], wk = id + '|' + col;
        if (!WARMED.has(wk)) { WARMED.add(wk); WARM_Q.push({ key, r, col }); }
      }
    } else {
      const col = warmCols[0], wk = id + '|n';
      if (!WARMED.has(wk)) { WARMED.add(wk); WARM_Q.push({ key, r, col }); }
    }
  } else {
    const wk = id + '|raw';
    if (!WARMED.has(wk)) { WARMED.add(wk); WARM_Q.push({ key, r, col: null }); }
  }
}
export function glbWarmColors(cols) {
  warmCols = [...new Set((cols || []).map(c => c & 0xffffff))];
  for (const [key, r] of GEO) queueWarm(r.sk || key, r, key);
}
function warmOneModel(renderer, scene, camera, ready, loading) {
  const it = WARM_Q.shift();
  const r = it.r;
  if (!warmStd) warmStd = new THREE.MeshStandardMaterial({ roughness: .9, metalness: 0 });
  let geo = r.geo, mat = VC_MAT;
  if (it.col != null && GEO.has(it.key)) {
    const L = look(it.key, it.col);
    geo = L.geo; mat = L.mat;
  } else if (r.hasImg) {
    mat = warmStd; if (mat.map !== r.map) { mat.map = r.map; mat.needsUpdate = !mat.userData.mapped; mat.userData.mapped = true; }
  }
  if (mat.map && mat.map.image) renderer.initTexture(mat.map);
  const pk = (mat.customProgramCacheKey ? mat.customProgramCacheKey() : '') + '|' + (mat.map ? 1 : 0) + '|' + (mat.vertexColors ? 1 : 0);
  if (!WARMED_PROGS.has(pk)) {
    WARMED_PROGS.add(pk);
    const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.receiveShadow = true;
    if (ready && ready.on && !loading) ready.ok(mat, m);
    else renderer.compile(m, camera, scene);
  }
}
// (2026-12-24) made ready in the light of the world itself: a scene of its own had other lights, so the graphics program built there was
// not the one the match needed, and that one was built in the middle of play (50-190 ms each on a weak chip)
export function glbWarm(renderer, scene, camera, ready = null, loading = false) {
  if (!renderer) return;
  if (loading && !depthWarmed) warmShadowDepth(renderer, camera, scene);
  if (!WARM_Q.length && !WARM_TEX_Q.length) return;
  if (loading) {
    const t0 = performance.now();
    while ((WARM_Q.length || WARM_TEX_Q.length) && performance.now() - t0 < 8) {
      if (WARM_Q.length) warmOneModel(renderer, scene, camera, ready, true);
      else { const tex = WARM_TEX_Q.shift(); if (tex && tex.image) renderer.initTexture(tex); }
    }
    return;
  }
  if (ready && ready.busy > 0) return;
  if ((++warmTick & 3) !== 0) return;
  if (WARM_Q.length) warmOneModel(renderer, scene, camera, ready, false);
  else if (WARM_TEX_Q.length) { const tex = WARM_TEX_Q.shift(); if (tex && tex.image) renderer.initTexture(tex); }
}

// start loading one era's models (once): a building of that era is being drawn (pre: a head start, nothing asked yet)
export function loadEra(era, pre) {
  era = era | 0;
  if (!FILES[era] || !enabled()) return;
  // (the menu's village is not a match: what it draws starts no age-up head start, see loadGlbModels)
  if (!pre && menuAge < 0 && !WANTED.has(era)) { WANTED.add(era); if (ERA_DONE.has(era)) loadEra(era + 1, true); }
  if (ERA_STARTED.has(era)) return;
  ERA_STARTED.add(era);
  if (!loader) { loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder); }
  let left = FILES[era].length;
  // once an era a building asked for is in (or failed), the next one (only that one) starts loading in the background, so an age-up finds its models ready
  const settle = () => {
    if (--left > 0) return;
    ERA_DONE.add(era); version++;
    if (menuAge >= 0) menuLater();
    else if (WANTED.has(era)) setTimeout(() => { if (menuAge < 0) loadEra(era + 1, true); else menuLater(); }, 1500);
  };
  for (const type of FILES[era]) {
    if (type === 'sur') {
      const set = SUR[era], got = (R) => { if (R) { for (const n in R) GEO.set(era + '|sur:' + n, R[n]); version++; queueWarm('sur|' + set, R.duz0, era + '|sur:duz0'); } settle(); };
      let S = SHARED.get('sur|' + set);
      if (S) { if (S.wait) S.wait.push(got); else setTimeout(() => got(S.r), 0); continue; }
      SHARED.set('sur|' + set, S = { r: null, wait: [got] });
      const fin = (r) => { S.r = r; const w = S.wait; S.wait = null; for (const f of w) f(r); };
      loadGlb('sur/' + set + '.glb', (gltf) => prepLater(() => { try { prepSur(gltf.scene, 'sur|' + set, fin); } catch (err) { console.warn('[glb] prepare failed', set, err); fin(null); } }),
        (err) => { console.warn('[glb] load failed', set, err && err.message); fin(null); });
      continue;
    }
    if (isYapi(type)) {
      const file = type, got = (r) => { if (r) { const key = era + '|' + type; GEO.set(key, r); version++; queueWarm('yapi|' + file, r, key); } settle(); };
      // (the file is read once; each age's own mesh in it is prepared when that age is first drawn, all with one picture)
      let S = SHARED.get(file);
      const give = (era0, f) => {
        const o = S.scene && ownMesh(S.scene, era0), id = o ? o.name : '*', was = S.made.get(id);
        if (!S.scene) return f(null);
        if (was) { if (was.wait) was.wait.push(f); else setTimeout(() => f(was.r), 0); return; }
        const M = { r: null, wait: [f] }; S.made.set(id, M);
        const fin = (r) => { if (r) { r.sk = 'yapi|' + file; if (!S.base) S.base = r; if (file === 'blacksmith') r.chim = detectChimneys(r.geo); } M.r = r; const w = M.wait; M.wait = null; for (const q of w) q(r); };
        prepLater(() => { try { prepare(S.scene, false, '9|' + file, fin, o, S.base); } catch (err) { console.warn('[glb] prepare failed', file, err); fin(null); } });
      };
      if (S) { if (S.wait) S.wait.push(() => give(era, got)); else give(era, got); continue; }
      SHARED.set(file, S = { scene: null, base: null, made: new Map(), wait: [() => give(era, got)] });
      const ready = (scene) => { S.scene = scene; const w = S.wait; S.wait = null; for (const f of w) f(); };
      loadGlb('yapi/' + file + '.glb', (gltf) => file === 'towncenter' ? loadCrests().then(() => ready(gltf.scene)) : ready(gltf.scene), (err) => { console.warn('[glb] load failed', file, err && err.message); ready(null); });
      continue;
    }
    // (2026-12-13, Turkish myth: no gunpowder or industry) the last two ages draw the Iron Age (era 2) models; the
    // three buildings that only those ages have take the look of an era-2 building of the same kind
    const srcEra = PALISADE[type] ? wallEra(era) : era >= 3 ? 2 : era, srcType = era >= 3 ? (LATE_ALIAS[type] || type) : type;
    loadGlb(srcEra + '/' + srcType + '.glb', (gltf) => prepLater(() => {
      const fin = (r) => {
        if (r) {
          const key = era + '|' + type;
          if (srcType === 'blacksmith') r.chim = detectChimneys(r.geo);
          GEO.set(key, r); version++; queueWarm(key, r);
        }
        settle();
      };
      try { prepare(gltf.scene, PIECE[type], srcEra + '|' + type, fin); }   // (shaped as the file's own era: see prepShape)
      catch (err) { console.warn('[glb] prepare failed', era, type, err); settle(); }
    }), (err) => { console.warn('[glb] load failed', era, type, err && err.message); settle(); });
  }
}
// an era's files have all arrived (or failed): a building can be drawn in it without waiting any longer
export function eraSettled(era) { return ERA_DONE.has(era | 0) || !enabled(); }
// A game was put on screen (EntityView.setGame). Its buildings ask for their own era when they are drawn (loadEra),
// so nothing is loaded blindly here (it used to be the Stone Age's 8 files, also for a match or a menu that never
// shows them).
// age == null: a match. Every era one of its buildings asks for starts the next one as a head start for the age-up,
//   as before (the eras a previous match asked for are forgotten, so this match's own buildings start that chain).
// age: the main menu's background village, standing in that age. First only what it shows; when that is in and the
//   menu has been idle for a moment, the eras a match will most likely want, one after the other: the Stone Age (the
//   usual start), then the age after the village's. (The menu used to fetch and prepare these 45 models, 14.6 MB,
//   all at once while the player was waiting for it.)
export function loadGlbModels(age) {
  if (age == null) { menuAge = -1; WANTED.clear(); return; }
  menuAge = Math.max(0, age | 0);
  menuLater();
}
function menuLater() {
  if (menuAge < 0 || menuT) return;
  menuT = setTimeout(() => {
    const go = () => { menuT = 0; menuNext(); };
    if (typeof requestIdleCallback === 'function') requestIdleCallback(go, { timeout: 4000 }); else go();
  }, MENU_NEXT_MS);
}
function menuNext() {
  if (menuAge < 0) return;
  for (const era of [menuAge, 0, menuAge + 1]) {
    if (!FILES[era] || ERA_DONE.has(era)) continue;
    if (!ERA_STARTED.has(era)) loadEra(era, true);
    return;   // (one era at a time: its last file calls menuLater again)
  }
}
export function glbVersion() { return version; }
export function hasGlb(type, era) { return GEO.has((era | 0) + '|' + type) || (type in SUR_AS && GEO.has((era | 0) + '|sur:' + SUR_AS[type])); }
export const hasSur = (era) => GEO.has((era | 0) + '|sur:duz0');
// this type has (or will have) a model in this era
export function glbPlanned(type, era) {
  const f = FILES[era | 0];
  if (f && f.includes('sur') && (type === 'wall' || type === 'gate' || type === 'tower')) return enabled();
  if (type === 'wall' || type === 'gate') type = 'wallseg';
  else if (type === 'farm') type = 'farmmill';
  return !!f && f.includes(type) && enabled();
}

// geometry + material for one model in one player's colour (cached per model and colour)
const VC_GEO = new Map();
const _paintCol = new THREE.Color();
let _paintImg = null;
function look(key, color) {
  const base = GEO.get(key), k = (base.sk || key) + '|' + color;
  if (base.hasImg) {
    let m = MATS.get(k);
    if (!m) {
      let tex = base.map;
      if (base.blue) {
        const { width: w, height: h } = base.img;
        if (!_paintImg || _paintImg.width !== w || _paintImg.height !== h) _paintImg = new ImageData(w, h);
        const px = _paintImg.data; px.set(base.img.data);
        const tc = _paintCol.setHex(color).convertLinearToSRGB(), bi = base.blue;
        const tr = tc.r * 255, tg = tc.g * 255, tb = tc.b * 255;
        for (let idx = 0; idx < bi.length; idx++) {
          const o = bi[idx] << 2;
          const l = Math.max(.55, Math.min(1.3, (px[o] + px[o + 1] + px[o + 2]) * (1 / 420)));   // keep the cloth's shading
          const r0 = tr * l, g0 = tg * l, b0 = tb * l;
          px[o] = r0 > 255 ? 255 : r0; px[o + 1] = g0 > 255 ? 255 : g0; px[o + 2] = b0 > 255 ? 255 : b0;
        }
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').putImageData(_paintImg, 0, 0);
        tex = new THREE.CanvasTexture(cv);
        tex.flipY = base.flipY; tex.colorSpace = THREE.SRGBColorSpace;
      }
      if (tex && tex.anisotropy < 8) { tex.anisotropy = 8; tex.needsUpdate = true; }
      m = fowMat(new THREE.MeshStandardMaterial({ map: tex, roughness: .9, metalness: 0 }));
      if (base.geo.attributes.sal) fxSal(m);
      MATS.set(k, m);
    }
    return { geo: base.geo, mat: m };
  }
  let g = VC_GEO.get(k);
  if (!g) {
    g = base.geo.clone();
    if (base.blue && g.attributes.color) {
      const col = g.attributes.color.array, tc = new THREE.Color(color), bi = base.blue;
      for (let idx = 0; idx < bi.length; idx++) {
        const o = bi[idx] * 3;
        const s = Math.max(.55, Math.min(1.3, (col[o] + col[o + 1] + col[o + 2]) / 3 / .25));
        col[o] = tc.r * s; col[o + 1] = tc.g * s; col[o + 2] = tc.b * s;
      }
    }
    VC_GEO.set(k, g);
  }
  return { geo: g, mat: VC_MAT };
}

// add the model to a building's body group: fills `fit` (0..1) of the footprint `size`; returns its height (0: no model)
// (height > 0: stretched upward to that height, footprint unchanged)
export function addGlbBuilding(body, type, era, size, color, fit = .96, height = 0, even = false) {
  const key = (era | 0) + '|' + type;
  if (!GEO.has(key)) return 0;
  const L = look(key, color), m = new THREE.Mesh(L.geo, L.mat);
  let k = size * fit, mh = GEO.get(key).geo.boundingBox.max.y * k, m0y = 0;
  if (even === 'exact' && height) { m0y = height / mh; mh = height; }   // (exact: stretched or squashed to the height, width kept)
  else if (even && height && mh > height) { k *= height / mh; mh = height; }   // (even: a taller model shrinks whole to the height)
  m.scale.set(k, m0y ? k * m0y : height > mh ? k * height / mh : k, k);
  m.position.y = isYapi(type) || own0(era, type) ? 0 : -.14;   // (owner 2026-12-11: the model's own grass base ringed it in green on the soil; it sinks under the ground)
  m.castShadow = true; m.receiveShadow = true; m.userData.glb = true;   // (shared geometry: bake() keeps it as is)
  body.add(m);
  return Math.max(mh, height);
}
export function glbChimneys(type, era, size, fit = .96) {
  const r = GEO.get((era | 0) + '|' + type);
  if (!r || !r.chim || !r.chim.length) return null;
  const k = size * fit, out = [];
  for (let i = 0; i < r.chim.length; i += 3) out.push(r.chim[i] * k, r.chim[i + 1] * k - .02, r.chim[i + 2] * k);
  return out;
}

// one wall piece (unit box from prepare) stretched to w (along the line) x h x d, centred at (x, z), turned by rot
export function addGlbPiece(body, type, era, color, w, h, d, x, z, rot) {
  const key = (era | 0) + '|' + type;
  if (!GEO.has(key)) return false;
  const L = look(key, color), m = new THREE.Mesh(L.geo, L.mat);
  m.scale.set(w, h, d); m.position.set(x, 0, z); m.rotation.y = rot || 0;
  m.castShadow = true; m.receiveShadow = true; m.userData.glb = true;
  body.add(m);
  return true;
}

// one piece of the age's wall set at its own size (tiles, ground y = 0); k: scale, kx: along its line
export function addSurPiece(body, name, era, color, x, z, rot, k = 1, kx = k) {
  const key = (era | 0) + '|sur:' + name; if (!GEO.has(key)) return null;
  const L = look(key, color), m = new THREE.Mesh(L.geo, L.mat);
  m.scale.set(kx, k, k); m.position.set(x, 0, z); m.rotation.y = rot || 0; m.castShadow = true; m.receiveShadow = true; m.userData.glb = true;
  body.add(m); return m;
}
// a wall set's file: every mesh is one piece, all share one picture (and so one material per player colour)
// split one piece per prepLater task so mid-match age-up never stalls on all wall pieces in one tick
function prepSur(scene, sk, done) {
  const meshes = [];
  scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const R = {}; let first = null, i = 0;
  const step = () => {
    if (i >= meshes.length) { done(R); return; }
    const o = meshes[i++];
    try {
      const geo = plainGeo(o); geo.computeVertexNormals(); geo.computeBoundingBox(); geo.computeBoundingSphere();
      if (!first) { first = prepMask(geo, o.material && o.material.map); first.sk = sk; }
      R[o.name] = Object.assign({}, first, { geo });
    } catch (err) { console.warn('[glb] sur piece failed', sk, o.name, err); }
    if (i < meshes.length) prepLater(step, true); else done(R);
  };
  step();
}

// ---------- farm crops ----------
// One generated wheat clump (assets/models/trees/crop.glb, ~100 flat-coloured triangles) replaces the farm's tuft
// shape for every age. Normalised to a 1 x 1 x 1 box standing on y = 0 like the tuft; its colours become a grey
// shading so the crop stage colours (instance colours: seed, shoot, ripe, gold, stubble) still tint it.
let CROP = null;
function prepCrop(scene) {
  let mesh = null; scene.traverse(o => { if (o.isMesh && !mesh) mesh = o; });
  if (!mesh) return null;
  const g = plainGeo(mesh);
  g.computeBoundingBox();
  const b = g.boundingBox;
  g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  g.scale(1 / ((b.max.x - b.min.x) || 1), 1 / ((b.max.y - b.min.y) || 1), 1 / ((b.max.z - b.min.z) || 1));
  const C = g.attributes.color && g.attributes.color.array;
  if (C) {
    let avg = 0; const n = C.length / 3;
    for (let i = 0; i < n; i++) avg += (C[i * 3] + C[i * 3 + 1] + C[i * 3 + 2]) / 3;
    avg = avg / n || 1;
    for (let i = 0; i < n; i++) { const l = Math.min(1.3, Math.max(.4, (C[i * 3] + C[i * 3 + 1] + C[i * 3 + 2]) / 3 / avg * .9)); C[i * 3] = C[i * 3 + 1] = C[i * 3 + 2] = l; }
  }
  g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}
export function loadCrop() {
  if (CROP !== null || !enabled()) return;
  CROP = false;   // (loading)
  if (!loader) { loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder); }
  loadGlb('trees/crop.glb', (gltf) => { try { CROP = prepCrop(gltf.scene) || false; } catch (err) { CROP = false; } },
    (err) => console.warn('[glb] crop load failed', err && err.message));
}
// the wheat clump geometry, or null while it is not loaded
export function cropGeo() { return CROP || null; }

// ---------- the signs of the peoples ----------
// (owner 2026-12-23: "türklerin şehir merkezinin simgesi keçi boynuzu değil bozkurt olmalı, keçiyi başka bir ülkede kullan") the carved
// sign over a town centre's door (tools/make-crests.py): the grey wolf, the ram, the double eagle, the dragon or the raven, in
// weathered wood for the first two ages and gold after them. In before the town centre itself is drawn.
const CREST = ['turk', 'sasani', 'bizans', 'cin', 'viking']; let crestP = null;
function loadCrests() {
  return crestP || (crestP = new Promise((res) => loadGlb('yapi/simge.glb', (gltf) => {
    let base = null, i = 0;
    const next = () => {
      if (i >= CREST.length * 2) return res(); const n = i++;
      prepLater(() => { try { prepare(gltf.scene, false, 'c|' + n, (r) => { if (r) { r.sk = 'yapi|simge'; if (!base) base = r; GEO.set('c|' + n, r); if (!n) queueWarm('c|' + n, r); } next(); }, ownMesh(gltf.scene, n), base); } catch (err) { console.warn('[glb] crest prepare failed', n, err); next(); } });
    };
    next();
  }, (err) => { console.warn('[glb] crests load failed', err && err.message); res(); })));
}
// the sign of a people, h high, its middle at (x, y, z), leaning back by `lean`
export function addCrest(parent, civ, era, x, y, z, h, lean = 0) {
  const n = CREST.indexOf(civ), key = 'c|' + (n + (era < 2 ? CREST.length : 0)); if (n < 0 || !GEO.has(key)) return null;
  const L = look(key, 0xffffff), m = new THREE.Mesh(L.geo, L.mat); m.scale.setScalar(h); m.position.set(x, y, z); m.rotation.x = -lean;
  m.castShadow = true; m.receiveShadow = true; m.userData.glb = true; parent.add(m); return m;
}

// ---------- ships and docks ----------
// the ships and the harbour, laid by hand (tools/make-ships.py, make-houses.py): one file each, loaded the first time one is drawn;
// until then the procedural model is drawn and the view rebuilds it once the file is in (glbVersion()). Ships look to +z, y = 0 is the water.
const SHIPS = ['fishboat', 'transport', 'galley', 'galleon', 'ironclad'], SHIP_SIDE = 7;   // (order and size of the meshes ev7_0 .. ev7_4)
let seaStarted = false;
export function loadSea() {
  if (seaStarted || !enabled()) return;
  seaStarted = true;
  if (!loader) { loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder); }
  loadDock();
  loadGlb('yapi/gemi.glb', (gltf) => {
    let base = null, i = 0;
    const next = () => {
      if (i >= SHIPS.length) return; const n = i++, key = 's|' + SHIPS[n];
      prepLater(() => { try { prepare(gltf.scene, false, key, (r) => { if (r) { r.sk = 'yapi|gemi'; if (!base) base = r; r.geo.computeBoundingBox(); GEO.set(key, r); version++; queueWarm(key, r); } next(); }, ownMesh(gltf.scene, n), base); } catch (err) { console.warn('[glb] ship prepare failed', SHIPS[n], err); next(); } });
    };
    next();
  }, (err) => console.warn('[glb] ships load failed', err && err.message));
}
// a ship at its own size; returns [mesh, height of its top over the water] (null: not loaded)
export function addShip(parent, type, color) {
  const key = 's|' + type; if (!GEO.has(key)) return null;
  const L = look(key, color), m = new THREE.Mesh(L.geo, L.mat); m.scale.setScalar(SHIP_SIDE);
  m.castShadow = true; m.receiveShadow = true; m.userData.glb = true; parent.add(m);
  return [m, L.geo.boundingBox.max.y * SHIP_SIDE];
}
// the harbour: one file (yapi/dock.glb) with a mesh for every age, its pier to +z
function loadDock() {
  loadGlb('yapi/dock.glb', (gltf) => {
    let base = null, a = 0;
    const next = () => {
      if (a > 4) return; const era = a++;
      prepLater(() => { try { prepare(gltf.scene, false, 's|dock' + era, (r) => { if (r) { r.sk = 'yapi|dock'; if (!base) base = r; r.geo.computeBoundingBox(); GEO.set('s|dock' + era, r); version++; queueWarm('s|dock' + era, r); } next(); }, ownMesh(gltf.scene, era), base); } catch (err) { console.warn('[glb] dock prepare failed', err); } });
    };
    next();
  }, (err) => console.warn('[glb] dock load failed', err && err.message));
}
export const dockFile = (era) => 'dock' + Math.max(0, Math.min(4, era | 0));
export function hasSea(name) { return GEO.has('s|' + name); }
// the model with its long side (z) `len` long, base at y, turned by rotY; returns the mesh (null: not loaded)
export function addSeaModel(parent, name, color, len, y = 0, rotY = 0) {
  const key = 's|' + name;
  if (!GEO.has(key)) return null;
  const L = look(key, color), m = new THREE.Mesh(L.geo, L.mat), b = L.geo.boundingBox;
  const k = len / ((b.max.z - b.min.z) || 1);
  m.scale.set(k, k, k); m.position.y = y; m.rotation.y = rotY;
  m.castShadow = true; m.receiveShadow = true; m.userData.glb = true;
  parent.add(m);
  return m;
}
