// The banner of a people (owner 2026-12-22: "uygarlıkların eski bayraklarını kullan"): every town centre, barracks,
// castle ... flies the historical standard of the civilization its owner chose, with a band in his colour at the pole. The
// flags are one sheet with transparent cut edges (assets/ui/bayrak.webp, 3 x 2 cells, order BAYRAK); the 3D cloth paints
// its texture once per colour and people, so a hundred banners are one instanced draw. The menus use the same sheet
// (civFlag in ui/kut-ui.js).
import * as THREE from 'three';
import { FX_ON, fxFlag, fxSal, FLAG_GEO } from './fx-shaders.js';
import { assetUrls } from '../cdn.js';
import { addCrest } from './glb-models.js';

export const BAYRAK = ['turk', 'bizans', 'cin', 'sasani', 'viking', 'random'];
const SHEET = 'ui/bayrak.webp', COLS = 3, ROWS = 2, W = 480, H = 320;
// type: [x, z in shares of the building's size (the front corner, clear of the door), height of the pole]. Few and of one size (owner
// 2026-12-28: "bayrakları dengele"): where a people is led and trains its men; the other buildings show the owner by their blue cloth.
const SPOTS = { towncenter: [.47, .47, 2.1], castle: [.5, .5, 2.5], barracks: [.46, .46, 1.7] };   // (owner 2026-12-29: "tapınağın üstünde bayrak olmasın")

// (owner 2026-12-23: "seçilen ülkeye göre kurt yerine ... direkt bayrağı gelsin hoş bir şekilde") the same standard also hangs flat on a
// building: type: [[x, y, z, width, lean back], ...] in shares of the building's size
const HANG = { otuken: [[0, .79, -.255, .19, -.04]] };

// the carved sign of the people over the town centre's door, per age: [height of its middle, how far to the front, its size] in tiles of its 9 x 9 plan
const SIGN = [[2.88, 2.8, 1.3], [2.6, 3.92, 1.2], [2.6, 3.92, 1.2], [2.65, 3.98, 1.2], [3.2, 2.15, 1.3]];

let sheet = null, sheetP = null;
const load = () => sheetP || (sheetP = new Promise((res) => {
  const im = new Image(); im.crossOrigin = 'anonymous';
  im.onload = () => { sheet = im; res(im); }; im.onerror = () => res(null); im.src = assetUrls(SHEET)[0];
}));

function paint(cv, hex, civ) {
  const g = cv.getContext('2d'), i = BAYRAK.indexOf(civ), base = '#' + (hex & 0xffffff).toString(16).padStart(6, '0');
  g.clearRect(0, 0, W, H);
  if (!sheet) { g.fillStyle = base; g.fillRect(10, 10, W - 20, H - 20); return; }
  const w = sheet.width / COLS, h = sheet.height / ROWS;
  g.drawImage(sheet, (i % COLS) * w, ((i / COLS) | 0) * h, w, h, 0, 0, W, H);
  // whose it is: his colour along the pole, the folds of the cloth still showing through it
  g.globalCompositeOperation = 'source-atop'; g.globalAlpha = .86; g.fillStyle = base; g.fillRect(0, 0, 62, H); g.globalAlpha = 1; g.fillStyle = '#e9c56b'; g.fillRect(62, 0, 6, H); g.fillStyle = 'rgba(60, 30, 8, .55)'; g.fillRect(68, 0, 3, H); g.globalCompositeOperation = 'source-over';
}
const MATS = new Map();
export function sancakMat(hex, civ, still) {   // (still: hung on a wall)
  const key = hex + '|' + civ + (still ? '|s' : ''); let m = MATS.get(key); if (m) return m;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; paint(cv, hex, civ);
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
  m = new THREE.MeshStandardMaterial({ map: tx, roughness: .85, metalness: 0, side: THREE.DoubleSide, alphaTest: .5 });
  if (still) fxSal(m); else if (FX_ON) fxFlag(m);
  if (!sheet) load().then((im) => { if (im) { paint(cv, hex, civ); tx.needsUpdate = true; } });
  MATS.set(key, m); return m;
}

const POLE = new THREE.CylinderGeometry(.5, .62, 1, 7).translate(0, .5, 0); POLE.clearGroups();   // (the static batches leave out a geometry with groups: the pole was never drawn)
const KNOB = new THREE.SphereGeometry(.5, 8, 6);
// (hung from its upper edge: the lower it is, the more the wind moves it, in tiles)
const CLOTH = (() => { const g = new THREE.PlaneGeometry(1, 1, 5, 4), p = g.attributes.position, s = new Float32Array(p.count); for (let i = 0; i < p.count; i++) { const d = .5 - p.getY(i); s[i] = d * .05; p.setZ(i, d * .06); } g.setAttribute('sal', new THREE.BufferAttribute(s, 1)); return g; })();
const WOOD = new THREE.MeshStandardMaterial({ color: 0x5b3d22, roughness: .9 }), GOLD = new THREE.MeshStandardMaterial({ color: 0xc99c4a, roughness: .42, metalness: .45 });

// What a building is (owner 2026-12-29: "yapı birimlerinin ne olduğu hiçbir çağda çok belli değil", then: flags and cloths on top look out of place,
// "çatılarını sadece"): the roof alone tells it. It is dyed in the colour of its kind (in the model's picture, tools/import-models.mjs ROOF) and
// carries the figure of its kind, cut out like the felt figures sewn into a yurt's roof: the roof's own faces, drawn once more where the
// figure lies, on the side that looks at the camera. One sheet and one material for all: assets/ui/isaret.webp, tools/make-signs.py.
const SIGNS = ['barracks', 'archery', 'stable', 'siege', 'academy', 'blacksmith', 'market', 'bank', 'storage', 'university', 'temple', 'dock', 'pasture', 'lumbercamp', 'minecamp'];
let signMat = null;
function signs() {
  if (signMat) return signMat;
  const tx = new THREE.TextureLoader().setCrossOrigin('anonymous').load(assetUrls('ui/isaret.webp')[0]); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
  return signMat = new THREE.MeshStandardMaterial({ map: tx, roughness: .95, metalness: 0, alphaTest: .42, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}
// where on the roof, for the models whose best place is not found by itself: [the middle across, the middle to the front, the width] in shares of the
// model's square, seen from above (0, 0: behind on the left). Two figures: left and right of the owner's cloth, a turret or an engine's arm. []: none
const PLACE = {
  'pasture|0': [[.397, .27, .28]], 'barracks|1': [[.5, .5, .3]], 'pasture|1': [[.65, .19, .2]], 'stable|1': [[.31, .32, .24]], 'minecamp|1': [],
  'barracks|2': [[.49, .48, .3]], 'university|2': [[.468, .58, .3]], 'siege|2': [[.2, .28, .22], [.78, .28, .22]], 'pasture|2': [[.38, .16, .24]],
  'blacksmith|3': [[.757, .6, .28]], 'blacksmith|4': [[.255, .53, .25]],
  'bank|3': [[.49, .56, .25]], 'barracks|3': [[.5, .45, .27]], 'storage|3': [[.2, .57, .28], [.8, .57, .28]], 'lumbercamp|3': [[.125, .46, .16], [.455, .46, .16]], 'market|3': [[.175, .42, .2], [.817, .42, .2]],
  'minecamp|3': [[.31, .79, .24]], 'pasture|3': [[.15, .21, .19], [.58, .21, .19]], 'siege|3': [[.17, .345, .22], [.83, .345, .22]], 'stable|3': [[.17, .34, .2], [.83, .34, .2]], 'university|3': [[.516, .54, .34]],
  'archery|4': [[.258, .47, .22]], 'barracks|4': [[.165, .4, .2], [.85, .4, .2]], 'lumbercamp|4': [[.15, .5, .19], [.53, .5, .19]], 'market|4': [[.167, .32, .18], [.833, .32, .18]], 'minecamp|4': [[.206, .64, .19]],
  'pasture|4': [[.47, .2, .18], [.86, .2, .18]], 'siege|4': [[.25, .32, .2], [.75, .32, .2]], 'stable|4': [[.17, .335, .21], [.85, .335, .21]], 'storage|4': [[.694, .755, .24]], 'university|4': [[.218, .49, .22]],
};
const ROOF_GEO = new Map();
function roofGeo(geo, n, tile, place) {   // (tile: the length of a tile in the model's own measure)
  let g = ROOF_GEO.get(geo); if (g !== undefined) return g;
  ROOF_GEO.set(geo, null);
  const P = geo.attributes.position, I = geo.index, L = geo.userData.lod, end = L ? L.full * 3 : I ? I.count : P.count;
  geo.computeBoundingBox(); const b = geo.boundingBox, N = 84, S = Math.max(b.max.x - b.min.x, b.max.z - b.min.z), c = S / N, x0 = (b.min.x + b.max.x - S) / 2, z0 = (b.min.z + b.max.z - S) / 2, H = new Float32Array(N * N).fill(-1);
  // the highest thing over each spot
  for (let i = 0; i < end; i += 3) {
    const [q, r, t] = I ? [I.getX(i), I.getX(i + 1), I.getX(i + 2)] : [i, i + 1, i + 2], ax = P.getX(q), ay = P.getY(q), az = P.getZ(q), bx = P.getX(r), by = P.getY(r), bz = P.getZ(r), cx = P.getX(t), cy = P.getY(t), cz = P.getZ(t);
    const D = (bx - ax) * (cz - az) - (cx - ax) * (bz - az); if (Math.abs(D) < 1e-9) continue;
    const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - x0) / c - .5)), i1 = Math.min(N - 1, Math.floor((Math.max(ax, bx, cx) - x0) / c - .5)), j0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) - z0) / c - .5)), j1 = Math.min(N - 1, Math.floor((Math.max(az, bz, cz) - z0) / c - .5));
    for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) {
      const x = x0 + (k + .5) * c, z = z0 + (j + .5) * c, u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / D, w = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / D;
      if (u > -.001 && w > -.001 && u + w < 1.001) { const y = ay + u * (by - ay) + w * (cy - ay), o = j * N + k; if (y > H[o]) H[o] = y; }
    }
  }
  const top = (x, z, r) => { let m = -1; const k = Math.floor((x - x0) / c), j = Math.floor((z - z0) / c); for (let b0 = Math.max(0, j - r); b0 <= Math.min(N - 1, j + r); b0++) for (let a = Math.max(0, k - r); a <= Math.min(N - 1, k + r); a++) if (H[b0 * N + a] > m) m = H[b0 * N + a]; return m; };
  // the best place: 9 x 9 points of the roof tell its slope and how even it is. A dome may bend, an eave, a hole or the tip of a cone is a sharp
  // step between three neighbours: not over that
  let best = null; const Y = b.max.y, h = new Float32Array(81), tall = (w, d) => w * Math.min(1.15, 1 / (.77 + .64 * d));
  if (!place) for (let w = Math.min(.5 * S, 1.9 * tile); w >= .12 * S; w -= .03 * S) for (let j = 5; j < N - 4; j += 2) for (let k = 5; k < N - 4; k += 2) {
    const x = x0 + (k + .5) * c, z = z0 + (j + .5) * c; let mean = 0, sx = 0, sz = 0, ok = true;
    for (let q = 0; q < 81 && ok; q++) { const u = q % 9 / 8 - .5, v = (q / 9 | 0) / 8 - .5; h[q] = top(x + u * w * .94, z + v * w * .9, 0); if (h[q] < Math.max(.2 * Y, .3 * tile)) ok = false; mean += h[q]; sx += h[q] * u; sz += h[q] * v; }
    if (!ok) continue; mean /= 81; const a = -sx / 8.4375 / (w * .94), d = -sz / 8.4375 / (w * .9), nl = Math.hypot(a, 1, d), face = (.77 + .64 * d) / nl; if (face < .5 || Math.abs(a) > .7) continue;
    let r = 0, m = 0, many = 0; const bend = (v) => { v = Math.abs(v) / w; r += v / 126; if (v > m) m = v; if (v > .09) many++; };
    for (let q = 0; q < 81; q++) { const u = q % 9, v = q / 9 | 0; if (u && u < 8) bend(h[q - 1] + h[q + 1] - 2 * h[q]); if (v && v < 8) bend(h[q - 9] + h[q + 9] - 2 * h[q]); }
    if (m > .3 || many > 14) continue;
    const score = w * face * face * Math.max(.05, 1 - 11 * r - m) * (.5 + .5 * mean / Y) * (1 - .35 * Math.abs(x - (b.min.x + b.max.x) / 2) / S);
    if (!best || score > best.score) best = { score, x, z, w, dz: tall(w, d) };
  }
  const all = place ? place.map(([u, v, k]) => { const x = x0 + u * S, z = z0 + v * S, w = k * S; let d = 0; for (const q of [-.3, 0, .3]) d += (top(x + q * w, z - w * .35, 0) - top(x + q * w, z + w * .35, 0)) / (2.1 * w); return { x, z, w, dz: tall(w, Math.max(0, d)) }; }) : best ? [best] : [];
  // the faces of the roof under the figure, cut to its square; what lies beneath the roof stays out
  const Nm = geo.attributes.normal, pos = [], nor = [], uv = [], lift = .012 * tile;
  const cut = (Q, a, at, sg) => { const R = []; for (let i = 0; i < Q.length; i++) { const p = Q[i], q = Q[(i + 1) % Q.length], dp = (p[a] - at) * sg, dq = (q[a] - at) * sg; if (dp >= 0) R.push(p); if (dp * dq < 0) { const t = dp / (dp - dq); R.push(p.map((v, k) => v + (q[k] - v) * t)); } } return R; };
  for (const { x, z, w, dz } of all) for (let i = 0, X0 = x - w / 2, Z0 = z - dz / 2, low = top(x, z, 1) * .5; i < end; i += 3) {
    let Q = [0, 1, 2].map((k) => { const v = I ? I.getX(i + k) : i + k; return [P.getX(v), P.getY(v), P.getZ(v), Nm.getX(v), Nm.getY(v), Nm.getZ(v)]; });
    if (Math.max(Q[0][0], Q[1][0], Q[2][0]) < X0 || Math.min(Q[0][0], Q[1][0], Q[2][0]) > X0 + w || Math.max(Q[0][2], Q[1][2], Q[2][2]) < Z0 || Math.min(Q[0][2], Q[1][2], Q[2][2]) > Z0 + dz) continue;
    const [A, B, C] = Q, ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2], up = uz * vx - ux * vz;
    if (up <= .3 * Math.hypot(uy * vz - uz * vy, up, ux * vy - uy * vx) || up < 1e-9) continue;   // (looks down, or stands upright: a wall, a tassel)
    Q = cut(cut(cut(cut(Q, 0, X0, 1), 0, X0 + w, -1), 2, Z0, 1), 2, Z0 + dz, -1); if (Q.length < 3) continue;
    const m = [0, 1, 2].map((a) => Q.reduce((v, q) => v + q[a], 0) / Q.length); if (top(m[0], m[2], 1) - m[1] > .16 * tile || m[1] < low) continue;   // (nor the ground before the eaves)
    for (let k = 1; k < Q.length - 1; k++) for (const p of [Q[0], Q[k], Q[k + 1]]) { pos.push(p[0] + p[3] * lift, p[1] + p[4] * lift, p[2] + p[5] * lift); nor.push(p[3], p[4], p[5]); uv.push((n % 4 + (p[0] - X0) / w) / 4, 1 - ((n >> 2) + (p[2] - Z0) / dz) / 4); }
  }
  if (!pos.length) return null;
  g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeBoundingBox();
  ROOF_GEO.set(geo, g); return g;
}

// adds the standard and the figure of its kind to a building's model
export function addSancak(parent, type, size, hex, civ, age = 0) {
  const people = BAYRAK.indexOf(civ) >= 0, s = people && SPOTS[type], sign = type === 'temple' ? -1 : SIGNS.indexOf(type);   // (the temple carries none: its pale roof and the sun on its top tell it)
  // (what it is shows with or without a people)
  if (!(s || (people && HANG[type]) || sign >= 0)) return null;
  const add = (geo, mat, sx, sy, sz, px, py, pz) => { const m = new THREE.Mesh(geo, mat); m.scale.set(sx, sy, sz); m.position.set(px, py, pz); m.castShadow = true; m.userData.glb = true; parent.add(m); return m; };
  if (people && type === 'towncenter') { const q = SIGN[Math.max(0, Math.min(4, age | 0))], u = size / 9; addCrest(parent, civ, age | 0, 0, q[0] * u, q[1] * u, q[2] * u, .2); }
  if (people) for (const p of HANG[type] || []) add(CLOTH, sancakMat(hex, civ, true), size * p[3], size * p[3] / 1.5, 1, size * p[0], size * p[1], size * p[2]).rotation.x = p[4];
  let out = null;
  if (sign >= 0) {
    let body = null, root = parent; while (root.parent && root.userData.roof !== parent) root = root.parent;
    root.traverse((o) => { if (!body && o.userData.model === type) body = o; });
    const g = body && roofGeo(body.userData.whole || body.geometry, sign, 1 / body.scale.x, PLACE[type + '|' + (age | 0)]);
    if (g) { out = new THREE.Mesh(g, signs()); out.position.copy(body.position); out.quaternion.copy(body.quaternion); out.scale.copy(body.scale); out.receiveShadow = true; out.userData.glb = true; body.parent.add(out); }
  }
  if (!s) return out;
  const h = s[2], fh = .38 + h * .06, x = size * s[0], z = size * s[1], r = .026;
  add(POLE, WOOD, r * 2, h, r * 2, x, 0, z);
  add(KNOB, GOLD, r * 4.2, r * 5, r * 4.2, x, h, z);
  return add(FLAG_GEO, sancakMat(hex, civ), fh * 1.5, fh, 1, x + r, h - fh * .62, z);
}
