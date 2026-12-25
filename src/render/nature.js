// Ötüken - trees, plants, rocks and deposits of the maps. Rocks, crags, deposits and berry bushes are modelled in
// Blender (tools/make-nature.py) and come in one small file; trees and grass are made here from plain solids.
// Light and shade are kept in the vertex colours, so one cheap material without pictures draws them.
import * as THREE from 'three';
import { fetchAsset } from '../cdn.js';
import { groundTextures } from './ground.js';

const GEO = new Map(); let ver = 0, started = false;
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export function loadNature() {
  if (started) return; started = true;
  fetchAsset('models/trees/doga.json').then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((J) => {
    for (const k of Object.keys(J)) {
      const o = J[k], p = new Int16Array(bytes(o.p).buffer), P = new Float32Array(p.length); for (let i = 0; i < p.length; i++) P[i] = p[i] / 32767 * o.q;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bytes(o.m).buffer), 3, true));
      g.setAttribute('aCol', new THREE.BufferAttribute(bytes(o.c), 4, true));
      g.computeBoundingBox(); g.computeBoundingSphere(); g.userData.doga = k; GEO.set(k, g);
    }
    ver++;
  }).catch((e) => { started = false; console.warn('[doga] models did not load', e && e.message); });
}
export const natureVersion = () => ver;
export const natureGeo = (k) => GEO.get(k) || null;

// (owner 2026-12-23: "çimenleri ve ağaçları eski hallerine çevir, oyunun hafif tatlı dokusu korunsun") trees, bushes,
// reeds and grass: the game's own round and pointed shapes from a few plain solids, 50 to 160 triangles each.
// A leaf part is dark at the foot and light at the top and takes the climate's colour, a trunk keeps its own.
function plant(name, leaves, trunk, lo = .66, up = .48, flatUp = false, bark = [30, 14, 5]) {
  const p = [], q = [], c = [];
  const all = leaves.map((g) => (g.index ? g.toNonIndexed() : g)); let y0 = Infinity, y1 = -Infinity;
  for (const g of all) { g.computeBoundingBox(); y0 = Math.min(y0, g.boundingBox.min.y); y1 = Math.max(y1, g.boundingBox.max.y); }
  const add = (g, leaf) => {
    g.computeVertexNormals(); const P = g.attributes.position.array, Q = g.attributes.normal.array;
    for (let i = 0; i < P.length; i += 3) {
      p.push(P[i], P[i + 1], P[i + 2]); if (flatUp) q.push(0, 1, 0); else q.push(Q[i], Q[i + 1], Q[i + 2]);
      const k = Math.min(255, Math.round((lo + up * (P[i + 1] - y0) / (y1 - y0)) / 1.5 * 255)); if (leaf) c.push(k, k, k, 255); else c.push(...bark, 0);
    }
  };
  for (const g of all) add(g, true); if (trunk) add(trunk.index ? trunk.toNonIndexed() : trunk, false);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(q, 3)); g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(c), 4, true));
  g.computeBoundingBox(); g.computeBoundingSphere(); g.userData.doga = name; GEO.set(name, g);
}
{
  const ball = (r, d, x, y, z, sy = 1) => new THREE.IcosahedronGeometry(r, d).scale(1, sy, 1).translate(x, y, z), cone = (r, h, y, n = 7, a = 0) => new THREE.ConeGeometry(r, h, n).rotateY(a).translate(0, y, 0), stem = (a, b, h) => new THREE.CylinderGeometry(a, b, h, 6).translate(0, h / 2, 0);
  plant('top', [ball(.62, 1, 0, 1.3, 0, .85), ball(.44, 0, .14, 1.85, .06)], stem(.08, .14, 1));
  plant('top2', [ball(.56, 1, -.08, 1.26, 0, .88), ball(.40, 0, .34, 1.45, .12), ball(.38, 0, -.04, 1.84, -.08)], stem(.08, .14, 1));
  plant('koni', [cone(.58, 1.15, 1.15), cone(.4, 1, 1.95)], stem(.07, .12, .8));
  plant('koni2', [cone(.6, .95, 1.02), cone(.47, .85, 1.62, 7, .4), cone(.32, .75, 2.18, 7, .8)], stem(.07, .12, .8));
  plant('cali', [ball(.26, 0, 0, .2, 0), ball(.2, 0, .22, .14, .05), ball(.18, 0, -.15, .13, .17)], null);
  const blades = (L) => { const p = []; for (const [a, w, h, lean] of L) { const x = Math.cos(a), z = Math.sin(a); p.push(x * .03 + z * w, 0, z * .03 - x * w, x * .03 - z * w, 0, z * .03 + x * w, x * (.03 + lean), h, z * (.03 + lean)); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); return g; };
  plant('ot', [blades([[.4, .042, .28, .1], [2.5, .042, .32, .09], [4.6, .042, .26, .11]])], null, .82, .33, true);
  plant('ot2', [blades([[.9, .036, .24, .12], [3.0, .036, .3, .08], [5.1, .036, .22, .13]])], null, .82, .33, true);
  plant('saz', [[.04, .8, .03, 0], [.035, .65, -.04, .03], [.03, .9, 0, -.05], [.035, .7, .05, .05]].map(([w, h, x, z]) => new THREE.ConeGeometry(w, h, 3).translate(x, h / 2, z)), null, .86, .3);
  // berry bushes: the round bush with a handful of red berries on it
  const berry = (L) => { const p = []; for (const [x, y, z] of L) p.push(...new THREE.OctahedronGeometry(.05, 0).translate(x, y, z).attributes.position.array); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); return g; };
  const red = [190, 22, 26];
  plant('uzum0', [ball(.34, 1, 0, .27, 0, .86), ball(.26, 0, .34, .2, .1), ball(.25, 0, -.24, .19, .24), ball(.22, 0, -.02, .5, -.1)], berry([[.1, .5, .26], [.3, .36, .3], [-.12, .4, .34], [.52, .32, .22], [-.36, .34, .4], [.24, .56, 0], [-.22, .56, .06], [.42, .42, -.02], [-.02, .7, .06], [-.42, .3, .12], [.14, .3, .42]]), .7, .45, false, red);
  plant('uzum1', [ball(.31, 1, .06, .25, -.04, .88), ball(.27, 0, -.3, .21, .06), ball(.24, 0, .28, .18, .26), ball(.2, 0, .1, .47, .08)], berry([[.16, .48, .24], [-.16, .42, .24], [-.36, .4, .24], [.4, .34, .42], [.32, .42, .04], [-.02, .52, -.06], [.12, .66, .1], [-.46, .3, .16], [.22, .3, .48], [-.3, .46, 0]]), .7, .45, false, red);
}

// a plain stone while the file is on its way (and if it never comes)
const PLAIN = new Map();
export function plainNature(k) {
  let g = PLAIN.get(k); if (g) return g;
  g = new THREE.DodecahedronGeometry(/^s/.test(k) ? 1 : .28, 0); const n = g.attributes.position.count, c = new Uint8Array(n * 4); for (let i = 0; i < n; i++) c[i * 4] = c[i * 4 + 1] = c[i * 4 + 2] = 110;
  g.deleteAttribute('uv'); g.setAttribute('aCol', new THREE.BufferAttribute(c, 4, true)); g.computeBoundingSphere(); g.userData.doga = 'plain'; PLAIN.set(k, g); return g;
}

const COL = `#ifdef USE_INSTANCING_COLOR
  vColor = aCol.rgb * mix(vec3(2.1), 1.5 * instanceColor.xyz, aCol.a);
#endif`;
// leaves and trunks: the leaf parts take the instance colour, bark keeps its own. snow: lies on what faces the sky.
// grass: smoothly tucks distant subpixel grass needles into the ground so far zoom never shimmers while keeping close view identical.
export function leafMaterial(snow, grass = false) {
  const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    let vs = 'attribute vec4 aCol;\n' + (snow ? 'varying float vUp;\n' : '') + sh.vertexShader.replace('#include <color_vertex>', COL + (snow ? '\n  vUp = normal.y * (0.55 + 0.45 * aCol.a) + aCol.g * 0.3;' : ''));
    if (grass) {
      vs = vs.replace('#include <begin_vertex>', `#include <begin_vertex>
  { vec4 _gw = vec4(0.0, 0.0, 0.0, 1.0);
    #ifdef USE_INSTANCING
    _gw = instanceMatrix * _gw;
    #endif
    _gw = modelMatrix * _gw;
    float _gd = distance(cameraPosition, _gw.xyz);
    transformed.y *= smoothstep(62.0, 36.0, _gd); }`);
    }
    sh.vertexShader = vs;
    // (the leaves' own normals point out of the crown: never turned round for a face seen from behind)
    sh.fragmentShader = (snow ? 'varying float vUp;\n' : '') + sh.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal );\nvec3 nonPerturbedNormal = normal;');
    if (snow) sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.85, 0.90), smoothstep(0.62, 0.92, vUp));');
  };
  mat.customProgramCacheKey = () => 'yaprak' + (snow ? 'k' : '') + (grass ? 'g' : '');
  return mat;
}
// rock: the ground's own split-rock picture laid on from the sides, in the climate's rock colour
export function rockMaterial(K) {
  const [a] = groundTextures(), col = new THREE.Color(K.rock || 0x8c8478);
  const mat = new THREE.MeshLambertMaterial({});
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uGA = { value: a }; sh.uniforms.uKaya = { value: col }; sh.uniforms.uKar = { value: K.snowy ? 1 : 0 };
    sh.vertexShader = 'attribute vec4 aCol; varying vec3 vKP; varying vec3 vKN;\n' + sh.vertexShader.replace('#include <color_vertex>', COL)
      .replace('#include <project_vertex>', `#include <project_vertex>
  { vec4 q = vec4(transformed, 1.0); vec3 m = normal;
    #ifdef USE_INSTANCING
    q = instanceMatrix * q; m = mat3(instanceMatrix) * m;
    #endif
    vKP = (modelMatrix * q).xyz; vKN = normalize(m); }`);
    sh.fragmentShader = 'uniform sampler2D uGA; uniform vec3 uKaya; uniform float uKar; varying vec3 vKP; varying vec3 vKN;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  { vec3 b = abs(vKN); b = b * b * b; b /= b.x + b.y + b.z; vec3 q = vKP * 0.17;
    float r = (texture2D(uGA, q.zy).b * b.x + texture2D(uGA, q.xz).b * b.y + texture2D(uGA, q.xy + 0.37).b * b.z) * 4.0;
    diffuseColor.rgb *= uKaya * mix(1.0, r, 0.5) * mix(vec3(1.05, 0.97, 0.88), vec3(0.94, 0.98, 1.04), sin(vKP.y * 4.6 + vKP.x * 0.22) * 0.5 + 0.5);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.85, 0.90), uKar * smoothstep(0.55, 0.85, vKN.y)); }`);
  };
  mat.customProgramCacheKey = () => 'kaya';
  return mat;
}

export const TREES_OF = [['top', 'top2'], ['koni', 'koni2']];   // by kind (sim: 0 round, 1 pine)

// deposits and berry bushes (entities.js): plain vertex-coloured shapes, so they merge into the static chunks
const MINES = new Map();
// a berry bush, modelled by hand (owner 2026-12-23): five round heads of leaves in the greens of the trees, lighter towards
// the top, leaves standing out along their edge, and the fruit in small bunches of round red berries on the side one sees
const BUSH = [];
export function berryBush(i) {
  const k = i % 3; if (BUSH[k]) return BUSH[k];
  let s = 7919 * (k + 1); const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  const p = [], q = [], c = [], v = () => new THREE.Vector3(), A = v(), B = v(), C = v(), N = v(), M = v(), D = v(), U = v(), W = v();
  const put = (P, n, r, g, b) => { p.push(P.x, P.y, P.z); q.push(n.x, n.y, n.z); c.push(r, g, b); };
  const heads = [[0, .33, 0, .27]]; for (let j = 0; j < 5; j++) { const a = j * 1.2566 + k + rnd() * .4, d = .24 + rnd() * .07; heads.push([Math.cos(a) * d, .16 + rnd() * .05, Math.sin(a) * d, .17 + rnd() * .05]); }
  const lo = new THREE.Color(0x3c5a26), hi = new THREE.Color(0x7f9f42), col = new THREE.Color(), out = [];
  const shade = (y, j) => col.copy(lo).lerp(hi, Math.min(1, Math.max(0, y / .52)) * .85 + j * .15);
  for (const [x, y, z, r] of heads) {
    const g = new THREE.IcosahedronGeometry(1, 1), P = g.attributes.position, at = (o, t) => { o.fromBufferAttribute(P, t); const w = 1 + .16 * Math.sin(o.x * 7.1 + k * 2 + x * 9) * Math.cos(o.y * 6.3 + z * 8) + .06 * Math.sin(o.z * 11); return o.set(x + o.x * r * w, Math.max(.01, y + o.y * r * .9 * w), z + o.z * r * w); };
    for (let t = 0; t < P.count; t += 3) {
      at(A, t); at(B, t + 1); at(C, t + 2); N.copy(D.copy(B).sub(A).cross(U.copy(C).sub(A))).normalize(); M.copy(A).add(B).add(C).divideScalar(3);
      if (heads.some(h => h[3] !== r && Math.hypot(M.x - h[0], M.y - h[1], M.z - h[2]) < h[3] * .72)) continue;   // (hidden in another head)
      W.set(M.x - x, M.y - y, M.z - z).normalize(); N.lerp(W, .45).normalize(); shade(M.y, rnd()); for (const o of [A, B, C]) put(o, N, col.r, col.g, col.b); out.push([M.clone(), W.clone()]);
    }
    g.dispose();
  }
  for (let j = 0; j < 46; j++) {   // leaves: a pointed four-cornered one, half lifted from the bush
    const [m, n] = out[(rnd() * out.length) | 0]; if (m.y < .1) continue;
    D.set(rnd() - .5, rnd() * .6 + .1, rnd() - .5).normalize().lerp(n, .55).normalize(); U.crossVectors(D, n).normalize(); if (U.lengthSq() < .5) continue;
    const L = .085 + rnd() * .05, w = L * .34; N.copy(n).lerp(W.set(0, 1, 0), .35).normalize(); shade(m.y + .12, rnd());
    A.copy(m); B.copy(m).addScaledVector(D, L * .5).addScaledVector(U, w); C.copy(m).addScaledVector(D, L); W.copy(m).addScaledVector(D, L * .5).addScaledVector(U, -w);
    const up = (B.x - A.x) * ((C.y - A.y) * N.z - (C.z - A.z) * N.y) + (B.y - A.y) * ((C.z - A.z) * N.x - (C.x - A.x) * N.z) + (B.z - A.z) * ((C.x - A.x) * N.y - (C.y - A.y) * N.x) > 0;   // (its lit side out)
    for (const o of up ? [A, B, C, A, C, W] : [A, C, B, A, W, C]) put(o, N, col.r, col.g, col.b);
  }
  const F = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]], T = [[0, 1, 2], [1, 3, 2], [3, 4, 2], [4, 0, 2], [1, 0, 5], [3, 1, 5], [4, 3, 5], [0, 4, 5]], used = [];
  for (let j = 0, got = 0; j < 200 && got < 13; j++) {   // the bunches
    const [m, n] = out[(rnd() * out.length) | 0]; if (m.y < .13 || n.y < -.05 || used.some(o => o.distanceTo(m) < .11)) continue; used.push(m); got++;
    for (let b = 0; b < 3; b++) {
      const a = b * 2.094 + j, R = .034 + rnd() * .008; U.set(-n.z, 0, n.x).normalize(); W.crossVectors(n, U); M.copy(m).addScaledVector(n, .02).addScaledVector(U, Math.cos(a) * .034).addScaledVector(W, Math.sin(a) * .034);
      const l = .85 + rnd() * .3; for (const t of T) for (const f of t) { N.set(...F[f]); A.copy(M).addScaledVector(N, R); const h = l * (.8 + .3 * N.y); put(A, N, .56 * h, .055 * h, .06 * h); }
    }
  }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(q, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return BUSH[k] = o;
}
export function natureMine(type, i) {
  const name = { gold: 'altin', stone: 'tas', bor: 'bor', berries: 'uzum' }[type] + (i % (type === 'berries' ? 2 : 3));
  let r = MINES.get(name); if (r) return r;
  const g = GEO.get(name); if (!g) return null;
  const P = g.attributes.position.array, Q = g.attributes.normal.array, A = g.attributes.aCol.array, n = P.length / 3;
  const base = new THREE.Color({ gold: 0x8d7c63, stone: 0xa3a19b, bor: 0x9a9082, berries: 0xffffff }[type]), leaf = new THREE.Color(0x4f8f38);
  const make = (want) => {   // want 0: rock (or bark and fruit), 1: the find; a bush keeps both in one
    const p = [], q = [], c = [];
    for (let v = 0; v < n; v++) {
      const l = A[v * 4 + 3] > 127; if (type !== 'berries' && l !== !!want) continue;
      const k = l && type === 'berries' ? leaf : base, f = 1.5 / 255;
      p.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); q.push(Q[v * 3] / 127, Q[v * 3 + 1] / 127, Q[v * 3 + 2] / 127);
      if (want) c.push(1, 1, 1); else c.push(A[v * 4] * f * k.r, A[v * 4 + 1] * f * k.g, A[v * 4 + 2] * f * k.b);
    }
    if (!p.length) return null;
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(q, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return o;
  };
  r = { rock: make(0), ore: type === 'berries' ? null : make(1) }; MINES.set(name, r); return r;
}
