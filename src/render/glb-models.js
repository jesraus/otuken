// Ötüken - the game's own 3D building models, drawn from GLB files (assets/models/<age> of the first Ötüken, taken in by
// tools/import-models.mjs, and assets/models/yapi of this one) instead of the procedural models. View only: nothing here touches the simulation.
// An era's files load in the background the first time a building of that era is drawn; until a model is ready (or if
// it fails) the procedural model is drawn, and EntityView rebuilds the building once it arrives (glbVersion()).
// Team colour: the models carry a blue banner / roof cloth; texture pixels of that saturated blue are repainted per
// player colour (one texture copy per model and colour). Off switch for A/B: ?glb=0 in the URL.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fxSal } from './fx-shaders.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { assetUrls, cdnFailed } from '../cdn.js';

// (owner 2026-12-16: "surları da taştan yapalım tahta sur beğenmedim") while the walls of an age are not in yet, walls, gates and
// towers are drawn procedurally in stone (entities.js wallStyle)
export const STONE_WALLS = true;
// (owner 2026-12-27: "bina modellerini esinlendiğimiz github reposundaki ötükenin güncellenmiş modelleri ile değiştir") the buildings of
// the first Ötüken, their own file in every age (assets/models/<age>/<type>.glb), all made at one scale: 1 tile = .4444 file units.
// OWN, the buildings on a plot: type -> the width (file units) that stands for the plot; brought to width 1 on load, their own
// centre and ground kept, then scaled by the plot (addGlbBuilding).
const OWN0 = { towncenter: 4, house: 2, barracks: 3, storage: 2, lumbercamp: 2, minecamp: 2, temple: 3 };
const OWN1 = { ...OWN0, archery: 3, stable: 3, blacksmith: 3, market: 3 };
const OWN2 = { ...OWN1, university: 3, castle: 4, siege: 3, kazik: 2, pasture: 3, academy: 3 };   // (the stake is as wide as its 2 tile plot; the pen: the sheep walk in its middle)
const OWN3 = { ...OWN2, bank: 3 };
const OWN = [OWN0, OWN1, OWN2, OWN3, OWN3];
const own = (era, type) => Object.prototype.hasOwnProperty.call(OWN[era | 0] || {}, type);
// OWNT, the pieces drawn as large as their file is, in tiles (addGlbOwn): walls, gates, towers and the yards whose size is not a plot's
const WALL_SET = ['tower', 'wallseg', 'wallhalf', 'wallpost', 'gatehouse'], LATE = new Set([...WALL_SET, 'dock', 'farmmill']);
const OWNT = [null, new Set(WALL_SET), LATE, LATE, LATE];
const TILES = 2.25;          // tiles per file unit
export const hasOwnT = (type, era) => !!OWNT[era | 0] && OWNT[era | 0].has(type);
// LEGACY: files of no fixed scale, refitted on load, their own grass base sunk into the ground
const LEGACY = [['pasture'], ['pasture', 'farmmill'], [], [], []];
// YAPI, this game's own (tools/make-buildings.py, make-houses.py; the same file in every age): type -> the first age it is drawn in. The
// titans' gate is one great stone gate here, as the owner had it made.
const YAPI = { otuken: 2 };
const isYapi = (type) => Object.prototype.hasOwnProperty.call(YAPI, type);
// what an age draws from files
const FILES = [0, 1, 2, 3, 4].map((k) => [...Object.keys(OWN[k]), ...(OWNT[k] || []), ...LEGACY[k], ...Object.keys(YAPI).filter((t) => YAPI[t] <= k)]);
// the people whose building is being made (entities.js makeBuilding): the wolf heads of the files are drawn for the Turks only
let CIV = 'turk';
export function setGlbCiv(civ) { CIV = civ || 'turk'; }
const SHARED = new Map();     // file -> { r, wait: [fn] | null }
// (the host's free monthly bandwidth ran out, the models were most of it) on the live site the models come
// from Cloudflare Pages on the live site (src/cdn.js); a file that cannot be had there comes from the host.
function loadGlb(rel, ok, fail) {
  const urls = assetUrls('models/' + rel);
  if (urls.length < 2) { loader.load(urls[0], ok, undefined, fail); return; }
  loader.load(urls[0], ok, undefined, () => { cdnFailed(); loader.load(urls[1], ok, undefined, fail); });
}
// blacksmith smoke, where detectChimneys picks a post or a roof ornament instead of the furnace (width 1)
const CHIM = { 1: [-.193, .403, -.167], 3: [-.207, .546, -.173] };
const ERA_STARTED = new Set(), ERA_DONE = new Set(), WANTED = new Set();   // (WANTED: eras a building asked for)
let loader = null;

const GEO = new Map();        // 'era|type' -> { geo, img (texture source) | null, blue (team-colour mask) }
const MATS = new Map();       // 'era|type|color' -> material (texture repainted in that player's colour)
const VC_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92, metalness: 0 });   // untextured files
// (owner) the renderer's fog-of-war patch, applied to every model material so they darken in the fog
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

// one geometry per file, shaped by its kind (OWN, OWNT, LEGACY; a mesh named ev<footprint>: prepOwn)
// (in three steps, each its own task through prepLater: copy, shape, team mask; done(result or null))
// the mesh of a building's file for an age: ev<footprint> (every age) or ev<footprint>_<age it starts in>
function ownMesh(scene, era) {
  let best = null, b = -2, low = null, l = 99;
  scene.traverse((o) => { const q = o.isMesh && /^ev(\d+)(?:_(\d+))?$/.exec(o.name || ''); if (!q) return; const a = q[2] ? +q[2] : -1; if (a <= era && a > b) { b = a; best = o; } if (a < l) { l = a; low = o; } });
  return best || low;
}
function prepare(scene, key, done, pick = null, base = null) {
  let mesh = pick; if (!mesh) scene.traverse(o => { if (o.isMesh && !mesh) mesh = o; });   // (the shrunk files hold one primitive)
  if (!mesh) return done(null);
  const geo = plainGeo(mesh), map = mesh.material && mesh.material.map;
  const hand = /^ev(\d+)/.exec(mesh.name || ''), wolf = (mesh.userData.kurt | 0) * 3, W = hand && mesh.geometry.attributes._sal;
  if (W) { const ix = mesh.geometry.index, n = ix ? ix.count : W.count, s = new Float32Array(n); for (let i = 0; i < n; i++) s[i] = W.getX(ix ? ix.getX(i) : i); geo.setAttribute('sal', new THREE.BufferAttribute(s, 1)); }
  prepLater(() => {
    try { const D = mesh.userData.doku; if (D) dokuUv(geo, D); if (hand) prepOwn(geo, +hand[1]); else prepShape(geo, key); if (wolf) geo.userData.wolf = wolf; if (mesh.userData.cati) geo.userData.cati = mesh.userData.cati * 3; } catch (err) { console.warn('[glb] prepare failed', key, err); return done(null); }
    const next = () => prepLater(() => {
      try { done(base ? Object.assign({}, base, { geo }) : prepMask(geo, map)); } catch (err) { console.warn('[glb] prepare failed', key, err); done(null); }
    }, true);
    if (!hand && mesh.userData.uzak && !geo.index) {
      prepLater(() => { try { weldLod(geo, mesh.userData.uzak, mesh.userData.golge, mesh.userData.kurt | 0, mesh.userData.cati | 0); } catch (err) { console.warn('[glb] weldLod failed', key, err); } next(); }, true);
    } else next();
  }, true);
}

// Buildings from afar and their shadows (owner 2026-12-28: "FPS istediğim gibi değil"): only the triangles that a camera, or the sun,
// can see at all, marked in the file by tools/pack-models.py. No corner is moved, so the look stays. All three share one set of corners:
// the index holds the whole building, then what is seen from afar, then what throws the shadow. Made in a frame slice of its own.
const GLB_FAR_IN = 37, GLB_FAR_OUT = 31;   // camera distance: farther than the first one the far copy, nearer than the second one the whole building again
let glbFar = false;
const LOD_GEOS = [];

export function updateGlbLod(dist) {
  const next = glbFar ? dist >= GLB_FAR_OUT : dist > GLB_FAR_IN;
  if (next === glbFar) return;
  glbFar = next;
  for (let i = 0; i < LOD_GEOS.length; i++) {
    const g = LOD_GEOS[i], L = g.userData.lod;
    if (L) g.setDrawRange(glbFar ? L.farStart : 0, glbFar ? L.far : L.full);
  }
}

// Reusable scratch hash table for weldLod (avoids per-GLB GC pressure during era loads)
let _wHtCap = 0, _wGen = 0, _wLo = null, _wHi = null, _wVal = null, _wMark = null;
function ensureWeldTable(n) {
  let cap = 4096; while (cap < n * 2) cap <<= 1;
  if (cap > _wHtCap) {
    _wHtCap = cap; _wGen = 0;
    _wLo = new Int32Array(cap); _wHi = new Int32Array(cap); _wVal = new Int32Array(cap); _wMark = new Uint32Array(cap);
  }
  if (++_wGen === 0) { _wMark.fill(0); _wGen = 1; }
  return cap - 1;
}

const markBits = (b64) => { const t = atob(b64), a = new Uint8Array(t.length); for (let i = 0; i < a.length; i++) a[i] = t.charCodeAt(i); return a; };
function weldLod(geo, uzak, golge, wolf, cati) {   // (wolf, cati: how many triangles at the end are wolf heads, a loose roof: left out for some, see forCiv)
  const Pa = geo.attributes.position, Na = geo.attributes.normal, Ua = geo.attributes.uv, Da = geo.attributes.doku;
  if (!Pa || !Na || geo.index) return;
  const total = Pa.count, tris = total / 3, B = [markBits(uzak), markBits(golge)];
  if (B[0].length !== Math.ceil(tris / 8) || B[1].length !== B[0].length) return;
  const mask = ensureWeldTable(total), gen = _wGen, htLo = _wLo, htHi = _wHi, htVal = _wVal, htMark = _wMark;

  const P0 = Pa.array, N0 = Na.array, U0 = Ua ? Ua.array : null, D0 = Da ? Da.array : null, C0 = geo.attributes.color ? geo.attributes.color.array : null;
  const idx = new Uint32Array(total), origOf = new Uint32Array(total);
  const pBits = new Uint32Array(P0.buffer, P0.byteOffset, total * 3);
  const uBits = U0 ? new Uint32Array(U0.buffer, U0.byteOffset, total * 2) : null;
  const nKey = new Int32Array(total), dKey = D0 ? new Int32Array(total) : null;
  let nv = 0;
  for (let i = 0; i < total; i++) {
    const o3 = i * 3, o2 = i * 2;
    const nk = ((Math.round(N0[o3] * 24) + 32) & 63) | (((Math.round(N0[o3 + 1] * 24) + 32) & 63) << 6) | (((Math.round(N0[o3 + 2] * 24) + 32) & 63) << 12);
    nKey[i] = nk;
    let dk = 0;
    if (D0) {
      dk = ((Math.round(D0[o2] * 16) & 0xffff) | ((Math.round(D0[o2 + 1] * 16) & 0xffff) << 16));
      dKey[i] = dk;
    }
    let h1 = Math.imul(pBits[o3], 73856093) ^ Math.imul(pBits[o3 + 1], 19349663) ^ Math.imul(pBits[o3 + 2], 83492791);
    let h2 = Math.imul(nk, 2654435761) ^ Math.imul(dk, 1597334677);
    if (uBits) h1 ^= Math.imul(uBits[o2], 668265263) ^ Math.imul(uBits[o2 + 1], 374761393);
    let s = (h1 ^ Math.imul(h2, 16777619)) & mask, v = -1;
    for (;;) {
      if (htMark[s] !== gen) {
        v = nv++; htMark[s] = gen; htLo[s] = h1; htHi[s] = h2; htVal[s] = v; origOf[v] = i; break;
      }
      if (htLo[s] === h1 && htHi[s] === h2) {
        const cand = origOf[htVal[s]], c3 = cand * 3, c2 = cand * 2;
        if (pBits[c3] === pBits[o3] && pBits[c3 + 1] === pBits[o3 + 1] && pBits[c3 + 2] === pBits[o3 + 2] &&
            nKey[cand] === nk &&
            (!uBits || (uBits[c2] === uBits[o2] && uBits[c2 + 1] === uBits[o2 + 1])) &&
            (!dKey || dKey[cand] === dk)) {
          v = htVal[s]; break;
        }
      }
      s = (s + 1) & mask;
    }
    idx[i] = v;
  }

  const Pw = new Float32Array(nv * 3), Nw = new Float32Array(nv * 3);
  const Uw = U0 ? new Float32Array(nv * 2) : null, Dw = D0 ? new Float32Array(nv * 2) : null, Cw = C0 ? new Float32Array(nv * 3) : null;
  for (let v = 0; v < nv; v++) {
    const src = origOf[v], s3 = src * 3, s2 = src * 2, d3 = v * 3, d2 = v * 2;
    Pw[d3] = P0[s3]; Pw[d3 + 1] = P0[s3 + 1]; Pw[d3 + 2] = P0[s3 + 2];
    Nw[d3] = N0[s3]; Nw[d3 + 1] = N0[s3 + 1]; Nw[d3 + 2] = N0[s3 + 2];
    if (Uw) { Uw[d2] = U0[s2]; Uw[d2 + 1] = U0[s2 + 1]; }
    if (Dw) { Dw[d2] = D0[s2]; Dw[d2 + 1] = D0[s2 + 1]; }
    if (Cw) { Cw[d3] = C0[s3]; Cw[d3 + 1] = C0[s3 + 1]; Cw[d3 + 2] = C0[s3 + 2]; }
  }
  geo.setAttribute('position', new THREE.BufferAttribute(Pw, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(Nw, 3));
  if (Uw) geo.setAttribute('uv', new THREE.BufferAttribute(Uw, 2));
  if (Dw) geo.setAttribute('doku', new THREE.BufferAttribute(Dw, 2));
  if (Cw) geo.setAttribute('color', new THREE.BufferAttribute(Cw, 3));

  // the marked triangles behind the whole building; tail: how many of them are among the last `wolf` / `cati` triangles
  const n = [0, 0], cut = [[0, 0], [0, 0]], W0 = tris - wolf, C0t = tris - cati;
  for (let k = 0; k < 2; k++) for (let t = 0; t < tris; t++) if (B[k][t >> 3] >> (t & 7) & 1) { n[k] += 3; if (t >= W0) cut[k][0] += 3; if (t >= C0t) cut[k][1] += 3; }
  const all = new (nv > 65535 ? Uint32Array : Uint16Array)(total + n[0] + n[1]); all.set(idx);
  for (let k = 0, at = total; k < 2; k++) for (let t = 0; t < tris; t++) if (B[k][t >> 3] >> (t & 7) & 1) { all[at++] = idx[t * 3]; all[at++] = idx[t * 3 + 1]; all[at++] = idx[t * 3 + 2]; }
  geo.setIndex(new THREE.BufferAttribute(all, 1));
  geo.userData.lod = { full: total, farStart: total, far: n[0], shStart: total + n[0], sh: n[1], cut };
  geo.setDrawRange(glbFar ? total : 0, glbFar ? n[0] : total);
  LOD_GEOS.push(geo);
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
// the brushed grain of stone, wood and cloth (assets/textures/doku.webp, tools/make-detail.py) over the small pictures of the buildings
// (owner 2026-12-28: "doku kalitesini uygun yap haritaya"): where on the tile a corner lies, laid along the longer side of its face so
// that wood runs with the plank, stone and cloth lie level round the building; what it is made of rides in u (64 to a kind). D: how many triangles of each kind come first in the file
const DOKU_N = 1.15;   // tiles of grain per file unit (2.25 map tiles)
function dokuUv(geo, D) {
  const p = geo.attributes.position.array, n = p.length / 9, out = new Float32Array(n * 6), E = [0, 0, 0], end = [D[0], D[0] + D[1], D[0] + D[1] + D[2], D[0] + D[1] + D[2] + D[3]];
  for (let t = 0; t < n; t++) {
    const a = t * 9, q = t < end[0] ? 0 : t < end[1] ? 1 : t < end[2] ? 2 : t < end[3] ? 3 : 1;
    for (let e = 0; e < 3; e++) { const i = a + e * 3, j = a + ((e + 1) % 3) * 3; E[e] = (p[j] - p[i]) ** 2 + (p[j + 1] - p[i + 1]) ** 2 + (p[j + 2] - p[i + 2]) ** 2; }
    // (the longest edge of half a rectangle is its diagonal, the next one its long side)
    const m = E[0] > E[1] ? (E[0] > E[2] ? (E[1] > E[2] ? 1 : 2) : 0) : (E[1] > E[2] ? (E[0] > E[2] ? 0 : 2) : 1), i = a + m * 3, j = a + ((m + 1) % 3) * 3;
    let dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], dz = p[j + 2] - p[i + 2]; const dl = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1, sg = (Math.abs(dx) > 1e-4 * dl ? dx : Math.abs(dy) > 1e-4 * dl ? dy : dz) < 0 ? -1 : 1; dx *= sg / dl; dy *= sg / dl; dz *= sg / dl;
    const ux = p[a + 3] - p[a], uy = p[a + 4] - p[a + 1], uz = p[a + 5] - p[a + 2], vx = p[a + 6] - p[a], vy = p[a + 7] - p[a + 1], vz = p[a + 8] - p[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    if (q !== 1) { if (Math.abs(ny) > .94) { dx = 1; dy = 0; dz = 0; } else { const h = Math.sqrt(nx * nx + nz * nz); dx = nz / h; dy = 0; dz = -nx / h; } }
    const bx = ny * dz - nz * dy, by = nz * dx - nx * dz, bz = nx * dy - ny * dx;
    for (let c = 0; c < 3; c++) { const k = a + c * 3, x = p[k], y = p[k + 1], z = p[k + 2]; out[(t * 3 + c) * 2] = (x * dx + y * dy + z * dz) * DOKU_N + q * 64; out[(t * 3 + c) * 2 + 1] = (x * bx + y * by + z * bz) * DOKU_N; }
  }
  geo.setAttribute('doku', new THREE.BufferAttribute(out, 2));
}
const DOKU = { value: null };
function dokuMat(m) {
  if (!DOKU.value) {
    const one = DOKU.value = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); one.needsUpdate = true;
    new THREE.TextureLoader().load(assetUrls('textures/doku.webp')[0], (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; DOKU.value = t; }, undefined, () => { /* smooth surfaces */ });
  }
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey && m.customProgramCacheKey.call(m);
  m.onBeforeCompile = (sh, rr) => {
    if (prev && prev !== THREE.Material.prototype.onBeforeCompile) prev.call(m, sh, rr);
    sh.uniforms.uDoku = DOKU;
    sh.vertexShader = 'attribute vec2 doku;\nvarying vec2 vDoku;\nvarying float vDokuY;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvDoku = doku;\nvDokuY = position.y;');
    sh.fragmentShader = 'uniform sampler2D uDoku;\nvarying vec2 vDoku;\nvarying float vDokuY;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
  { vec3 _d = texture2D(uDoku, vDoku).rgb; float _k = floor((vDoku.x + 32.0) / 64.0), _df = 1.0 - smoothstep(26.0, 48.0, length(vViewPosition)), _g = (_k < 0.5 ? (_d.r - 0.502) * 0.75 : _k < 1.5 ? (_d.g - 0.502) * 0.8 : _k < 2.5 ? (_d.b - 0.502) * 0.42 : 0.0) * _df; diffuseColor.rgb *= (1.0 + _g) * mix(0.85, 1.0, smoothstep(0.0, 0.16, vDokuY)); }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  { float _rk = floor((vDoku.x + 32.0) / 64.0); roughnessFactor = _rk < 0.5 ? 0.88 : _rk < 1.5 ? 0.80 : _rk < 2.5 ? 0.92 : 0.36; }`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
  { float _mk = floor((vDoku.x + 32.0) / 64.0); metalnessFactor = _mk >= 2.5 ? 0.45 : 0.0; }`);
  };
  m.customProgramCacheKey = () => (prevKey || '') + '|doku2';
  return m;
}
function prepShape(geo, key) {
  const [era, type] = key.split('|');
  if (hasOwnT(type, era)) geo.scale(TILES, TILES, TILES);   // (no centring or turning: the file's origin is its place)
  else if (own(era, type)) { const k = 1 / OWN[era][type]; geo.scale(k, k, k); }
  else {
    geo.computeBoundingBox();
    const b = geo.boundingBox, side = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) || 1;
    geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
    geo.scale(1 / side, 1 / side, 1 / side);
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
function prepMask(geo, map) {
  const r = { geo, hasImg: false, img: null, blue: null, map: null };
  if (map && map.image) {
    // Team-blue recolouring runs in the fragment shader (teamMat in look()), so all players share the
    // single decoded GPU texture without CPU getImageData readbacks or per-player CanvasTexture copies.
    r.hasImg = true;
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

// Files that arrive together are prepared one per frame during play (an era loading in the background made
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
// and shader are on the GPU before a building first uses it (an age-up's first frame was 75 ms, half of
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
    if (isYapi(type)) {
      const file = type, got = (r) => { if (r) { const key = era + '|' + type; GEO.set(key, r); version++; queueWarm('yapi|' + file, r, key); } settle(); };
      // (the file is read once; each age's own mesh in it is prepared when that age is first drawn, all with one picture)
      let S = SHARED.get(file);
      const give = (era0, f) => {
        const o = S.scene && ownMesh(S.scene, era0), id = o ? o.name : '*', was = S.made.get(id);
        if (!S.scene) return f(null);
        if (was) { if (was.wait) was.wait.push(f); else setTimeout(() => f(was.r), 0); return; }
        const M = { r: null, wait: [f] }; S.made.set(id, M);
        const fin = (r) => { if (r) { r.sk = 'yapi|' + file; if (!S.base) S.base = r; } M.r = r; const w = M.wait; M.wait = null; for (const q of w) q(r); };
        prepLater(() => { try { prepare(S.scene, '9|' + file, fin, o, S.base); } catch (err) { console.warn('[glb] prepare failed', file, err); fin(null); } });
      };
      if (S) { if (S.wait) S.wait.push(() => give(era, got)); else give(era, got); continue; }
      SHARED.set(file, S = { scene: null, base: null, made: new Map(), wait: [() => give(era, got)] });
      const ready = (scene) => { S.scene = scene; const w = S.wait; S.wait = null; for (const f of w) f(); };
      loadGlb('yapi/' + file + '.glb', (gltf) => ready(gltf.scene), (err) => { console.warn('[glb] load failed', file, err && err.message); ready(null); });
      continue;
    }
    const key = era + '|' + type;
    loadGlb((era === 2 && type === 'academy' ? 3 : era) + '/' + type + '.glb', (gltf) => prepLater(() => {
      try { prepare(gltf.scene, key, (r) => { if (r) { if (type === 'blacksmith') r.chim = CHIM[era] || detectChimneys(r.geo); GEO.set(key, r); version++; queueWarm(key, r); } if (type === 'towncenter') loadCrests().then(settle); else settle(); }); } catch (err) { console.warn('[glb] prepare failed', key, err); settle(); }
    }), (err) => { console.warn('[glb] load failed', key, err && err.message); settle(); });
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
export function hasGlb(type, era) { return GEO.has((era | 0) + '|' + type); }
// this type has (or will have) a model in this era
export function glbPlanned(type, era) {
  const f = FILES[era | 0];
  if (type === 'wall' || type === 'gate') type = 'wallseg';
  else if (type === 'farm') type = 'farmmill';
  return !!f && f.includes(type) && enabled();
}

// geometry + material for one model in one player's colour (cached per model and colour)
const VC_GEO = new Map();
const _paintCol = new THREE.Color();
const TEAM_FRAG = `#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D( map, vMapUv );
  vec3 _tbS = mix(sampledDiffuseColor.rgb * 12.92, pow(max(sampledDiffuseColor.rgb, vec3(0.0)), vec3(1.0 / 2.4)) * 1.055 - 0.055, step(vec3(0.0031308), sampledDiffuseColor.rgb));
  // Calm harsh neon team colours into dignified natural woven dye (owner 2026-12-28: "göz yorucu renkleri al")
  vec3 _tmSoft = mix(vec3(dot(uGlbTeam, vec3(0.299, 0.587, 0.114))), uGlbTeam, 0.64);
  float _tbMn = min(_tbS.r, _tbS.g), _tbMx = max(_tbS.r, _tbS.g), _tbD = _tbS.b - _tbMn;
  float _tbBlue = smoothstep(0.035, 0.11, _tbS.b - _tbMx);
  float _tbSat = smoothstep(0.26, 0.46, _tbD / max(_tbS.b, 0.001));
  float _tbVal = smoothstep(0.08, 0.20, _tbS.b);
  float _tbHue = 1.0 - smoothstep(0.08, 0.24, (_tbS.r - _tbS.g) / max(_tbD, 0.001));
  float _tbW = _tbBlue * _tbSat * _tbVal * _tbHue;
  if (uEra4 > 0.5 && _tbW < 0.99) {
    float _rtCool = max(_tbS.g, _tbS.b) - _tbS.r;
    float _rtW = smoothstep(0.008, 0.042, _rtCool) * smoothstep(0.14, 0.26, _tbS.b) * smoothstep(0.66, 0.84, _tbS.b / max(_tbS.g, 0.001)) * (1.0 - _tbW);
    if (_rtW > 0.001) {
      // Strongly smooth busy blotchy contrast & hex tile glare on 5th-age roofs into calm matte slate tinted by country colour
      float _rtLum = mix(0.43, dot(_tbS, vec3(0.299, 0.587, 0.114)), 0.36);
      vec3 _rtNeu = vec3(_rtLum * 0.96, _rtLum * 0.94, _rtLum * 0.90);
      vec3 _rtTint = clamp(_tmSoft * (_rtLum * 1.06), vec3(0.0), vec3(1.0));
      vec3 _rtS = mix(_rtNeu, _rtTint, 0.32);
      vec3 _rtLin = mix(_rtS / 12.92, pow((_rtS + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), _rtS));
      sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, _rtLin, _rtW);
    }
  }
  if (_tbW > 0.001) {
    float _tbRaw = clamp((_tbS.r * 0.22 + _tbS.g * 0.35 + _tbS.b * 0.78) * 1.24, 0.24, 0.96);
    // Smooth out low-res blurry dark smudges inside the 5th-age blue roof cloth/banners so they read as clean woven fabric
    float _tbL = uEra4 > 0.5 ? mix(0.76, _tbRaw, 0.22) : mix(0.74, _tbRaw, 0.48);
    vec3 _tbC = min(vec3(1.0), _tmSoft * _tbL);
    vec3 _tbLin = mix(_tbC / 12.92, pow((_tbC + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), _tbC));
    sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, _tbLin, _tbW);
  }
  diffuseColor *= sampledDiffuseColor;
#endif`;
function teamMat(m, color, era4 = false) {
  const tc = _paintCol.setHex(color).convertLinearToSRGB();
  const uTeam = { value: new THREE.Vector3(tc.r, tc.g, tc.b) };
  const uEra4 = { value: era4 ? 1 : 0 };
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey && m.customProgramCacheKey.call(m);
  m.onBeforeCompile = (sh, rr) => {
    if (prev && prev !== THREE.Material.prototype.onBeforeCompile) prev.call(m, sh, rr);
    sh.uniforms.uGlbTeam = uTeam;
    sh.uniforms.uEra4 = uEra4;
    sh.fragmentShader = 'uniform vec3 uGlbTeam;\nuniform float uEra4;\n' + sh.fragmentShader.replace('#include <map_fragment>', TEAM_FRAG);
  };
  m.customProgramCacheKey = () => (prevKey || '') + (era4 ? '|glbt3e4' : '|glbt3');
  return m;
}
function look(key, color) {
  const base = GEO.get(key), era4 = key.startsWith('4|'), k = (base.sk || key) + '|' + color;
  if (base.hasImg) {
    let m = MATS.get(k);
    if (!m) {
      const tex = base.map;
      if (tex && tex.anisotropy < 8) { tex.anisotropy = 8; tex.needsUpdate = true; }
      m = new THREE.MeshStandardMaterial({ map: tex, roughness: .9, metalness: 0, vertexColors: !!base.geo.attributes.color });   // (the ships carry their own soft shade in the corners)
      if (color !== 0xffffff) teamMat(m, color, era4);
      if (base.geo.attributes.doku) dokuMat(m);
      m.userData.many = true;   // (its shader places every copy of an instanced building right: static-batch.js draws them from one model)
      fowMat(m);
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

// the geometry without its wolf heads (the last triangles of the file, tools/import-models.mjs), for every people but the Turks
function forCiv(geo, plain = false) {   // (plain: a wall's corner without its roof)
  const w = plain ? geo.userData.cati : CIV === 'turk' ? 0 : geo.userData.wolf; if (!w) return geo;
  const bk = plain ? 'bareC' : 'bareW';
  if (!geo.userData[bk]) {
    const L = geo.userData.lod;
    if (L && geo.index) {
      // (the same corners and index, only the tail is not drawn)
      const g = geo.userData[bk] = new THREE.BufferGeometry();
      for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
      g.setIndex(geo.index);
      g.boundingBox = geo.boundingBox; g.boundingSphere = geo.boundingSphere;
      const c = plain ? 1 : 0, fFull = L.full - w, fFar = L.far - L.cut[0][c];
      g.userData.lod = { full: fFull, farStart: L.farStart, far: fFar, shStart: L.shStart, sh: L.sh - L.cut[1][c], cut: [[0, 0], [0, 0]] };
      g.setDrawRange(glbFar ? L.farStart : 0, glbFar ? fFar : fFull);
      LOD_GEOS.push(g);
    } else {
      const g = geo.userData[bk] = new THREE.BufferGeometry(), n = geo.attributes.position.count - w;
      for (const k in geo.attributes) { const a = geo.attributes[k]; g.setAttribute(k, new THREE.BufferAttribute(a.array.slice(0, n * a.itemSize), a.itemSize)); }
      g.computeBoundingBox();
    }
  }
  return geo.userData[bk];
}

// a building drawn on its own (being built, just aged up): its shadow from the light copy too
function bindGlbShadowLod(m) {
  const L = m.geometry && m.geometry.userData && m.geometry.userData.lod;
  if (!L) return;
  m.onBeforeShadow = () => m.geometry.setDrawRange(L.shStart, L.sh);
  m.onAfterShadow = () => m.geometry.setDrawRange(glbFar ? L.farStart : 0, glbFar ? L.far : L.full);
}

// add the model to a building's body group: fills `fit` (0..1) of the footprint `size`; returns its height (0: no model)
// (height > 0: stretched upward to that height, footprint unchanged)
export function addGlbBuilding(body, type, era, size, color, fit = .96, height = 0, even = false) {
  const key = (era | 0) + '|' + type;
  if (!GEO.has(key)) return 0;
  const L = look(key, color), m = new THREE.Mesh(forCiv(L.geo), L.mat);
  let k = size * fit, mh = GEO.get(key).geo.boundingBox.max.y * k, m0y = 0;
  if (even === 'exact' && height) { m0y = height / mh; mh = height; }   // (exact: stretched or squashed to the height, width kept)
  else if (even && height && mh > height) { k *= height / mh; mh = height; }   // (even: a taller model shrinks whole to the height)
  m.scale.set(k, m0y ? k * m0y : height > mh ? k * height / mh : k, k);
  m.position.y = isYapi(type) || own(era, type) ? 0 : -.14;   // (owner: the model's own grass base ringed it in green on the soil; it sinks under the ground)
  m.castShadow = true; m.receiveShadow = true; m.userData.glb = true;   // (shared geometry: bake() keeps it as is)
  bindGlbShadowLod(m);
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

// an OWNT model, as large as its file (in tiles), its own origin at (x, y, z) turned by rot; returns its mesh (null: not loaded)
export function addGlbOwn(body, type, era, color, x = 0, z = 0, rot = 0, y = 0, plain = false) {
  const key = (era | 0) + '|' + type;
  if (!hasOwnT(type, era) || !GEO.has(key)) return null;
  const L = look(key, color), m = new THREE.Mesh(forCiv(L.geo, plain), L.mat);
  m.position.set(x, y, z); m.rotation.y = rot; m.castShadow = true; m.receiveShadow = true; m.userData.glb = true;
  bindGlbShadowLod(m);
  body.add(m); return m;
}

// ---------- farm crops ----------
// A clump of ripe wheat for the farm's plots in every age, built here: seven stalks leaning outward, each with an ear and a leaf, about
// 110 triangles in a 1 x 1 x 1 box standing on y = 0. Its colours are a grey shading, so the crop stage colours (instance colours: seed,
// shoot, ripe, gold, stubble) tint it.
let CROP = null;
function makeCrop() {
  const P = [], C = [], tri = (a, b, c, l) => { for (const q of [a, b, c]) { P.push(q[0], q[1], q[2]); C.push(l * (.62 + .38 * q[1]), l * (.62 + .38 * q[1]), l * (.62 + .38 * q[1])); } };
  // a three-sided spindle from ring to ring along a leaning stalk
  const at = (s, t) => [s.x + s.dx * t * t, t * s.h, s.z + s.dz * t * t];
  const ring = (s, t, r) => [0, 1, 2].map((i) => { const p = at(s, t), a = s.a + i * Math.PI * 2 / 3; return [p[0] + Math.cos(a) * r, p[1], p[2] + Math.sin(a) * r]; });
  const tube = (A, B, l) => { for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; tri(A[i], B[i], B[j], l); tri(A[i], B[j], A[j], l); } };
  for (let n = 0; n < 7; n++) {
    const a = n * 2.39996, r = n ? .13 + .035 * (n % 3) : 0, s = { a, x: Math.cos(a) * r, z: Math.sin(a) * r, dx: Math.cos(a) * (n ? .24 : .05), dz: Math.sin(a) * (n ? .24 : .05), h: 1 - (n % 4) * .07 };
    const top = ring(s, .7, .014), mid = ring(s, .82, .058); tube(ring(s, 0, .022), top, .8); tube(top, mid, 1.12);
    const tip = at(s, 1); for (let i = 0; i < 3; i++) tri(mid[i], tip, mid[(i + 1) % 3], 1.25);
    const f = at(s, .3), e = [f[0] + Math.cos(a + 1.2) * .2, f[1] + .16, f[2] + Math.sin(a + 1.2) * .2], w = [f[0], f[1] + .07, f[2]]; tri(f, e, w, .9); tri(w, e, f, .9);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.computeBoundingBox(); const b = g.boundingBox;
  g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); g.scale(1 / (b.max.x - b.min.x), 1 / (b.max.y - b.min.y), 1 / (b.max.z - b.min.z));
  g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}
export function cropGeo() { return CROP || (CROP = makeCrop()); }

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
      prepLater(() => { try { prepare(gltf.scene, 'c|' + n, (r) => { if (r) { r.sk = 'yapi|simge'; if (!base) base = r; GEO.set('c|' + n, r); if (!n) queueWarm('c|' + n, r); } next(); }, ownMesh(gltf.scene, n), base); } catch (err) { console.warn('[glb] crest prepare failed', n, err); next(); } });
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
const SHIPS = ['fishboat', 'transport', 'galley', 'galleon', 'ironclad', 'galley+', 'ironclad+', 'er', 'net', 'fishboat~', 'transport~', 'galley~', 'galleon~', 'ironclad~', 'alevkusu', 'alevkusu~', 'kus'];
export const SHIP_SIDE = 7;   // (order and size of the meshes ev7_0 .. ev7_13; ~: its ropes, which throw no shadow; +: its oars and rowers, a mesh of their own; er: a soldier aboard, net: the cast net)
let seaStarted = false;
export function loadSea() {
  if (seaStarted || !enabled()) return;
  seaStarted = true;
  if (!loader) { loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder); }
  loadDock();
  loadGlb('yapi/gemi.glb', (gltf) => {
    let base = null, i = 0;
    const next = () => {
      if (i >= SHIPS.length) return; const n = (i++ + 5) % SHIPS.length, key = 's|' + SHIPS[n];   // (the oars first: a ship is built with them)
      prepLater(() => { try { prepare(gltf.scene, key, (r) => { if (r) { r.sk = 'yapi|gemi'; if (!base) base = r; r.geo.computeBoundingBox(); GEO.set(key, r); version++; queueWarm(key, r); } next(); }, ownMesh(gltf.scene, n), base); } catch (err) { console.warn('[glb] ship prepare failed', SHIPS[n], err); next(); } });
    };
    next();
  }, (err) => console.warn('[glb] ships load failed', err && err.message));
}
// a mesh of the ships' file by itself, for a batch: { geo, mat } (null: not loaded yet)
export function shipPart(name) { const r = GEO.get('s|' + name); return r ? look('s|' + name, 0xffffff) : null; }
export function addShipPart(parent, name, color, x, y, z, turn = 0) {   // a soldier aboard, the cast net
  const key = 's|' + name; if (!GEO.has(key)) return null;
  const L = look(key, color), m = new THREE.Mesh(L.geo, L.mat); m.scale.setScalar(SHIP_SIDE); m.position.set(x, y, z); m.rotation.y = turn;
  m.castShadow = m.receiveShadow = true; m.userData.glb = true; parent.add(m); return m;
}
// a ship at its own size; returns [mesh, height of its top over the water] (null: not loaded)
export function addShip(parent, type, color) {
  const key = 's|' + type; if (!GEO.has(key)) return null;
  const L = look(key, color), m = new THREE.Mesh(L.geo, L.mat); m.scale.setScalar(SHIP_SIDE);
  m.castShadow = true; m.receiveShadow = true; m.userData.glb = true; parent.add(m);
  let row = null;
  if (GEO.has(key + '+')) { const R = look(key + '+', color); row = new THREE.Mesh(R.geo, R.mat); row.scale.setScalar(SHIP_SIDE); row.receiveShadow = true; row.userData.glb = true; parent.add(row); }
  if (GEO.has(key + '~')) { const R = look(key + '~', color), g = new THREE.Mesh(R.geo, R.mat); g.scale.setScalar(SHIP_SIDE); g.userData.glb = true; parent.add(g); }
  return [m, L.geo.boundingBox.max.y * SHIP_SIDE, row];
}
// the harbour: one file (yapi/dock.glb) with a mesh for every age, its pier to +z
function loadDock() {
  loadGlb('yapi/dock.glb', (gltf) => {
    let base = null, a = 0;
    const next = () => {
      if (a > 4) return; const era = a++;
      prepLater(() => { try { prepare(gltf.scene, 's|dock' + era, (r) => { if (r) { r.sk = 'yapi|dock'; if (!base) base = r; r.geo.computeBoundingBox(); GEO.set('s|dock' + era, r); version++; queueWarm('s|dock' + era, r); } next(); }, ownMesh(gltf.scene, era), base); } catch (err) { console.warn('[glb] dock prepare failed', err); } });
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
