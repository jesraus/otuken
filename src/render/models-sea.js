// Ötüken - models for the sea / pasture content: dock, pasture, fish shoal and the ships
// (fishboat, transport, galley, galleon, ironclad).
// Builders follow entities.js conventions: buildings add meshes to c.body / c.roof (baked later),
// animated parts go to c.live (left unbaked, attached to the root as userData.live).
import * as THREE from 'three';
import { addShipPart, loadSea, hasSea, addShip } from './glb-models.js';
import { unitModel } from './unit-models.js';

const PI = Math.PI;
const G = {
  box: new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0),
  cyl: new THREE.CylinderGeometry(.5, .5, 1, 10).translate(0, .5, 0),
  cone: new THREE.ConeGeometry(.5, 1, 10).translate(0, .5, 0),
  sph: new THREE.SphereGeometry(.5, 10, 8),
  wheel: new THREE.CylinderGeometry(.5, .5, 1, 12).rotateZ(PI / 2),
  ring: new THREE.RingGeometry(.36, .5, 20).rotateX(-PI / 2),
  tri: (() => { // thin triangular sail, base along z at y=0, apex up at z=0 (local +x thickness)
    const g = new THREE.BufferGeometry();
    const p = [0, 0, -.5, 0, 0, .5, 0, 1, -.5, 0, 1, -.5, 0, 0, .5, 0, 0, -.5, 0, 1, -.5, 0, 0, .5, 0, 0, -.5];
    g.setAttribute('position', new THREE.Float32BufferAttribute(p.slice(0, 18), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(12), 2));
    g.computeVertexNormals(); return g;
  })(),
};
const MC = new Map();
function mat(hex, rough = .85, metal = 0, emissive = 0) {
  const k = 's' + hex + '|' + rough + '|' + metal + '|' + emissive;
  let m = MC.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal });
    if (emissive) { m.emissive.setHex(emissive); m.emissiveIntensity = 1; }
    MC.set(k, m);
  }
  return m;
}
const M = {
  wood: mat(0x8a6238, .85), dwood: mat(0x4f3620, .9), lwood: mat(0xb08a55, .8), log: mat(0x6e4c2c, .95),
  stone: mat(0x9a968c, .95), dstone: mat(0x6e6b66, .95), brick: mat(0x9a4c3a, .88), plaster: mat(0xe6dcc3, .9),
  steel: mat(0xb4bac2, .35, .85), iron: mat(0x3a3d42, .45, .8), black: mat(0x1c1c1e, .6, .3), gravel: mat(0x7c776e, 1),
  canvas: mat(0xe8e0c8, .95), net: mat(0x5a5040, 1), skin: mat(0xe0b08a, .8), fish: mat(0xc8d2dc, .3, .6),
  wool: mat(0xf0ece0, 1), shead: mat(0x2a2522, .9), hay: mat(0xd9bf62, 1), water: mat(0x3f6f9f, .3),
  thatch: mat(0xc9a84e, 1), white: mat(0xf2efe6, .8), red: mat(0xc0392b, .8), roofm: mat(0x4a5560, .4, .75),
  gold: mat(0xffc62e, .25, 1), glass: mat(0x2a3440, .3, .2, 0x332200), rust: mat(0x6a4a3a, .8, .4),
};
const FOAM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .45, depthWrite: false });
const RIPPLE = new THREE.MeshBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: .85, depthWrite: false });
// (owner: fish easier to see) dark fish shapes of the shoal just under the surface, always shown
const SHOAL = new THREE.MeshBasicMaterial({ color: 0x0b2f42, transparent: true, opacity: .55, depthWrite: false });

function mk(geo, p, m, sx, sy, sz, x, y, z) {
  const o = new THREE.Mesh(geo, m);
  o.scale.set(sx, sy, sz); o.position.set(x, y, z);
  o.castShadow = true; o.receiveShadow = true;
  p.add(o); return o;
}
const bx = (p, m, w, h, d, x, y, z) => mk(G.box, p, m, w, h, d, x, y, z);
const cy = (p, m, r, h, x, y, z) => mk(G.cyl, p, m, r * 2, h, r * 2, x, y, z);
const cn = (p, m, r, h, x, y, z) => mk(G.cone, p, m, r * 2, h, r * 2, x, y, z);
const sp = (p, m, r, x, y, z) => mk(G.sph, p, m, r * 2, r * 2, r * 2, x, y, z);
const hash = (n) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };
function piv(p, x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; }
// cylinder lying along z
function cyz(p, m, r, len, x, y, z) { const o = mk(G.cyl, p, m, r * 2, len, r * 2, x, y, z - len / 2); o.rotation.x = PI / 2; o.position.set(x, y, z - len / 2); return o; }
function cyzC(p, m, r, len, x, y, z) { // centred on z
  const g = piv(p, x, y, z - len / 2); const o = mk(G.cyl, g, m, r * 2, len, r * 2, 0, 0, 0); g.rotation.x = PI / 2; return o;
}

// ---------- direction helpers ----------
// bit i of a link mask: 1=-z 2=+x 4=+z 8=-x (same as walls)
export const SEA_DIR = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const DIR_ROT = [PI, PI / 2, 0, -PI / 2]; // rotation.y that turns local +z into SEA_DIR[i]
const isWaterT = (t) => t === 3 || t === 4;
// which side (0..3, see SEA_DIR) of a footprint faces the water most
export function dockWaterDir(map, tx, tz, size) {
  try {
    const N = map.size, T = map.tiles, s = size || 3, c = (s - 1) / 2;
    const sc = [0, 0, 0, 0];
    for (let j = -2; j <= s + 1; j++) for (let i = -2; i <= s + 1; i++) {
      const x = tx + i, z = tz + j; if (x < 0 || z < 0 || x >= N || z >= N) continue;
      if (!isWaterT(T[z * N + x])) continue;
      const ox = i - c, oz = j - c;
      for (let d = 0; d < 4; d++) sc[d] += ox * SEA_DIR[d][0] + oz * SEA_DIR[d][1];
    }
    let best = 2, bv = -1e9;
    for (let d = 0; d < 4; d++) if (sc[d] > bv) { bv = sc[d]; best = d; }
    return bv > 0 ? best : 2;
  } catch (err) { return 2; }
}
function maskDir(mask) { const m = mask & 15; for (let d = 0; d < 4; d++) if (m === 1 << d) return d; return 2; }
// ---------- how the dock lies on its shore ----------
// (owner 2026-12-25: "iskele konumlandırması hatalı, yapı ya terste ya çok anlamsız bir şekilde eksik çıkıyor") The model is longer than
// its plot, so every way it can lie is tried on the real ground: turned by 15 degrees, pushed along itself, smaller on a pond. Its hut has
// to stand on the shore, its pier over the water with open water before its tip, and no ground may come up through its deck.
// Answers { ry, off, k, y }: the turn, the push along it (tiles), the size (times the plot) and the height of the root.
const DECK = .05, HUT = [], PIER = [], TIP = [], EDGE = [];   // (DECK: its deck above its waterline, all in lengths of the model)
for (const z of [-.47, -.38, -.29]) for (const x of [-.27, 0, .27]) HUT.push([x, z]);
for (const z of [-.2, -.1, -.03]) for (const x of [-.29, 0, .29]) EDGE.push([x, z]);
for (const z of [.06, .17, .28, .39, .49]) for (const x of [-.24, -.05, .13]) PIER.push([x, z]);
for (const z of [.6, .72]) for (const x of [-.2, 0, .2]) TIP.push([x, z]);
export function dockPose(map, x, z, tx, tz, size) {
  const s = size || 3, C = map._dockP || (map._dockP = new Map()), key = tx + ',' + tz + ',' + s; let best = C.get(key); if (best) return best;
  best = { ry: DIR_ROT[dockWaterDir(map, tx, tz, s)], off: 0, k: SEA_K, y: .06 };
  try {
    const N = map.size, h = (a, b) => (a < 0 || b < 0 || a >= N || b >= N ? 9 : map.heightAt(a, b)); let bs = 1e9;
    const busy = (a, b) => { const i = a | 0, j = b | 0; return i >= 0 && j >= 0 && i < N && j < N && !(i >= tx && i < tx + s && j >= tz && j < tz + s) && map.blocked[j * N + i] && !isWaterT(map.tiles[j * N + i]); };
    for (const k of [SEA_K, SEA_K * .8, SEA_K * .62]) {
      const L = 3 * 1.15 * k;
      for (let t = 0; t < 24; t++) {
        const ry = t * PI / 12, dx = Math.sin(ry), dz = Math.cos(ry);
        for (let off = -L * .36; off <= L * .36; off += .5) {
          const at = (p) => { const f = p[1] * L + off, r = p[0] * L; return [x + dx * f + dz * r, z + dz * f - dx * r]; };
          let sc = Math.abs(off) * .22 + (SEA_K - k) * 2.2 + (t % 6 ? .25 : 0), up = 0;   // (a square turn when it is as good)
          for (const p of PIER) { const [a, b] = at(p), q = h(a, b); if (q > -.3) sc += 1.1 + Math.min(1.5, Math.max(0, q + .3)); if (q > up) up = q; if (busy(a, b)) sc += 1; }
          if (sc > bs) continue;
          for (const p of TIP) { const [a, b] = at(p); if (h(a, b) > -.4) sc += .6; }
          for (const p of EDGE) { const [a, b] = at(p), q = h(a, b); if (q > up) up = q; if (busy(a, b)) sc += .8; }
          HUT.forEach((p, i) => { const [a, b] = at(p), q = h(a, b); if (q < .02) sc += i < 3 ? 1.3 : .6; if (q > up) up = q; if (busy(a, b)) sc += .8; });
          sc += Math.max(0, up - .35) * 2.5;
          if (sc < bs) { bs = sc; best = { ry, off, k, y: Math.max(.06, Math.min(1.5, up + .07) - (DECK * L - .35)) }; }
        }
      }
      if (bs < 5) break;
    }
  } catch (err) { /* (no ground to look at: as it was) */ }
  C.set(key, best); return best;
}
// height the root of the dock stands at
export function dockY(map, x, z, tx, tz, size) { return dockPose(map, x, z, tx, tz, size).y; }

// link mask of the dock: its water side
export function seaMask(view, e) {
  try { const map = view.game.map; return e.type === 'dock' ? 1 << dockWaterDir(map, e.tx, e.tz, e.size || 3) : 0; } catch (err) { return 0; }
}

// ---------- buildings ----------
function hut(p, wm, rm, w, h, d, x, z) {
  bx(p, wm, w, h, d, x, 0, z);
  const r = mk(G.cone, p, rm, w * 1.25, h * .7, d * 1.25, x, h, z); r.rotation.y = PI / 4; r.geometry = r.geometry; // pyramid-ish cone
  return r;
}
function fishRack(p, x, z) {
  for (const s of [-.3, .3]) cy(p, M.dwood, .03, .6, x + s, 0, z);
  bx(p, M.dwood, .7, .03, .03, x, .58, z);
  for (let i = 0; i < 4; i++) bx(p, M.fish, .05, .16, .03, x - .22 + i * .15, .4, z);
}
function crane(p, m, x, z, h, boomL, rot) {
  const g = piv(p, x, 0, z); g.rotation.y = rot || 0;
  bx(g, m, .14, h, .14, 0, 0, 0);
  const b = bx(g, m, .08, .08, boomL, 0, h - .1, boomL / 2 - .1); b.rotation.x = -.15;
  bx(g, M.black, .015, h * .5, .015, 0, h * .45, boomL - .2);
  bx(g, M.wood, .14, .1, .14, 0, h * .42, boomL - .2);
}
const SEA_BUILD = {
  dock(c) {
    c.noSlab = true;
    const e = c.era, dir = maskDir(c.mask), P = c.P;
    const g = piv(c.body, 0, 0, 0), gr = piv(c.roof, 0, 0, 0);
    g.rotation.y = gr.rotation.y = DIR_ROT[dir];
    const plank = e === 0 ? M.log : e === 4 ? M.dwood : M.wood;
    // land platform (back half), pier toward +z into the water
    if (e >= 2) { bx(g, e === 4 ? M.dstone : M.stone, 2.9, .5, 1.5, 0, -.38, -.75); bx(g, M.dstone, 2.95, .06, .1, 0, .1, 0); }
    else bx(g, plank, 2.8, .1, 1.3, 0, .02, -.8);
    bx(g, plank, 1.0, .08, 2.4, .5, .1, .9);
    if (e === 0) for (let i = 0; i < 6; i++) bx(g, M.dwood, 1.02, .02, .03, .5, .18, -.2 + i * .42);
    for (let i = 0; i < 5; i++) for (const s of [-.45, .45]) cy(g, M.dwood, e === 0 ? .07 : .06, 1.6, .5 + s, -1.45, -.1 + i * .5);
    for (const s of [-.48, .48]) cy(g, M.dwood, .05, .35, .5 + s, .1, 2.0); // end bollards
    // banner in owner colour
    cy(g, M.dwood, .03, 1.3, -1.25, 0, -1.3); bx(g, c.cm, .03, .25, .4, -1.25, 1.0, -1.1);
    if (e <= 1) {
      hut(gr, e === 0 ? P.wall : P.wall2, M.thatch, .9, .55, .8, -.7, -.9);
      fishRack(g, .6, -1.0);
      bx(g, M.net, .5, .04, .4, -.9, .12, .25);
      if (e === 0) { const cn0 = bx(g, M.log, .22, .14, .9, 1.25, .05, .4); cn0.rotation.y = .2; }
      else { for (let i = 0; i < 2; i++) { cy(g, M.wood, .09, .22, 1.2, .1, -.4 - i * .3); } }
    } else if (e <= 3) {
      bx(g, e === 2 ? P.wall2 : M.plaster, 1.2, .8, .9, -.75, .1, -.95);
      const r = mk(G.box, gr, P.roof, 1.35, .12, 1.05, -.75, .95, -.95); r.rotation.x = .1;
      crane(g, M.wood, .95, -.5, 1.5, 1.1, 0);
      for (let i = 0; i < 2; i++) bx(g, M.lwood, .25, .25, .25, .2 + i * .3, .14, -.9);
      fishRack(g, -.1, -.35);
    } else {
      bx(g, M.brick, 1.5, .95, 1.0, -.6, .1, -.9);
      bx(g, M.glass, .02, .25, .5, .16, .55, -.9);
      const r = mk(G.box, gr, M.roofm, 1.65, .1, 1.15, -.6, 1.08, -.9); r.rotation.x = .08;
      crane(g, M.iron, 1.0, -.45, 1.9, 1.3, 0);
      bx(g, M.iron, .3, .02, .3, 1.0, .14, -.45);
      for (let i = 0; i < 3; i++) cy(g, M.rust, .1, .26, .2 + i * .25, .14, -1.05);
    }
  },
  pasture(c) {
    const e = c.era, s = 1.4, P = c.P;
    const posts = e === 4 ? M.iron : e === 3 ? M.white : M.dwood;
    const ph = e === 0 ? .32 : .38, pr = e === 4 ? .02 : .035;
    for (let side = 0; side < 4; side++) {
      const along = side & 1 ? 'z' : 'x', fix = side < 2 ? -s : s;
      for (let i = 0; i <= 7; i++) {
        const a = -s + i * (2 * s / 7);
        if (side === 2 && (i === 3 || i === 4)) continue; // gate gap at +z... keep posts sparse there
        const x = along === 'x' ? a : fix, z = along === 'x' ? fix : a;
        cy(c.body, posts, pr, ph, x, 0, z);
      }
      const len = 2 * s, X = along === 'x' ? 0 : fix, Z = along === 'x' ? fix : 0;
      const W = along === 'x' ? len : .03, D = along === 'x' ? .03 : len;
      const gate = side === 2;
      const seg = (y, h, m, th) => {
        if (!gate) bx(c.body, m, along === 'x' ? W : th, h, along === 'x' ? th : D, X, y, Z);
        else for (const sg of [-1, 1]) bx(c.body, m, len * .38, h, th, sg * len * .31, y, Z);
      };
      if (e === 0) { // branches, slanted
        for (let i = 0; i < 6; i++) { const a = -s + .2 + i * .48; const b = bx(c.body, M.dwood, along === 'x' ? .5 : .025, .025, along === 'x' ? .025 : .5, along === 'x' ? a : fix, .18 + (i & 1) * .08, along === 'x' ? fix : a); b.rotation[along === 'x' ? 'z' : 'x'] = (i & 1 ? .25 : -.25); if (gate && Math.abs(a) < .5) b.visible = false; }
      } else if (e === 1) seg(.06, .24, M.lwood, .05); // wattle panels
      else if (e === 2) { seg(.14, .04, M.wood, .04); seg(.28, .04, M.wood, .04); }
      else if (e === 3) { seg(.06, .26, M.white, .03); seg(.33, .04, M.red, .04); }
      else { for (const y of [.12, .22, .32]) seg(y, .008, M.steel, .008); }
    }
    // shelter + trough + hay
    const sm = e <= 1 ? P.wall : e === 4 ? M.brick : P.wall2;
    bx(c.body, sm, .9, .5, .6, -.85, 0, -.95);
    const r = bx(c.roof, e <= 1 ? M.thatch : P.roof, 1.05, .08, .78, -.85, .55, -.95); r.rotation.x = -.2;
    bx(c.body, e === 4 ? M.iron : M.wood, .7, .14, .22, .8, 0, -1.05);
    bx(c.body, M.water, .62, .02, .15, .8, .13, -1.05);
    cy(c.body, M.hay, .2, .26, -.2, 0, -1.1);
    bx(c.body, c.cm, .02, .12, .2, -s, .3, s - .2);
    // the flock (pooled 8): seaAnimBuilding shows as many as the pen holds
    const live = new THREE.Group(); c.live = live; live.userData.sheep = []; live.userData.wait = !flockReady();
    for (let i = 0; i < FLOCK.length; i++) {
      const sh = new THREE.Group(), [id, h] = FLOCK[i], P = beast(sh, id, h / 2), at = spot(i, 0); live.add(sh);   // (/ 2: the pen's animals are drawn twice as big, see pastureSheepK)
      sh.position.set(at[0], 0, at[1]); sh.rotation.y = hash(i * 9.1) * 6.28;
      sh.userData = { P, tx: at[0], tz: at[1], w: 1 + i * .9, ph: hash(i), n: 0, on: 0 };
      sh.visible = i < 3;
      live.userData.sheep.push(sh);
    }
  },
};
export { SEA_BUILD };

// ---------- the flock ----------
// (owner 2026-12-23: "ağıldaki hayvanları modelle") steppe ewes, a ram and goats: drawn, turned into 3D and cut into the rigid parts
// of the four-legged rig by tools/make-units.py (unit-models.js). [model, height in tiles, horns and ears included] beside a man of 1.3.
const FLOCK = [['koyun', .8], ['koc', .9], ['koyun', .77], ['keci', .9], ['koyun', .82], ['koyun', .76], ['keci', .84], ['koyun', .79]];
export const flockReady = () => FLOCK.every(([id]) => unitModel(id));
const BEAST_M = new Map();
function beastMat(M) {   // (their own picture, no owner's colour on them; EntityView gives it the fog of war)
  let m = BEAST_M.get(M.id);
  if (!m) BEAST_M.set(M.id, m = new THREE.MeshStandardMaterial({ map: M.tex, roughness: .92, metalness: 0 }));
  return m;
}
// a beast standing under g, h high: P.hbody, P.hhead, P.hl [front right, front left, back right, back left]. Until its model is there: a few boxes
function beast(g, id, h) {
  const Q = unitModel(id), P = { hbody: piv(g, 0, 0, 0), hl: [] };
  if (Q) {
    const tex = beastMat(Q), put = (n, o) => { const m = new THREE.Mesh(Q.parts[n].geo, tex); m.castShadow = m.receiveShadow = true; o.add(m); return o; }, at = (n) => piv(P.hbody, ...Q.parts[n].p);
    put('hbody', P.hbody); P.hhead = put('hhead', at('hhead')); for (let i = 0; i < 4; i++) P.hl.push(put('hl' + i, at('hl' + i)));
    P.hbody.scale.setScalar(h / Q.h);
  } else {
    mk(G.sph, P.hbody, M.wool, .5, .42, .8, 0, .6, 0); P.hhead = piv(P.hbody, 0, .75, .36); bx(P.hhead, M.shead, .18, .2, .3, 0, -.1, .08);
    for (let i = 0; i < 4; i++) { const l = piv(P.hbody, i & 1 ? .14 : -.14, .42, i & 2 ? -.24 : .24); bx(l, M.shead, .08, .42, .08, 0, -.42, 0); P.hl.push(l); }
    P.hbody.scale.setScalar(h);
  }
  P.leg = P.hl[0].position.y * P.hbody.scale.y; P.y0 = P.hl[0].position.y;
  return P;
}
// where the n-th walk of animal i leads: inside the fence, clear of the shelter, the trough and the hay along the back
const spot = (i, n) => [(hash(n * 7.7 + i * 3.1 + 1) - .5) * 2.2, -.5 + hash(n * 5.3 + i * 2.9 + 2) * 1.6];
// one step of a four-legged walk without sliding feet: st the way gone (in the space g stands in), k the size it is drawn at there.
// Left hind, left front, right hind, right front, one after another; a foot stays on the ground for most of the round.
const STEP = [.75, .25, .5, 0], STAND = .64;
function walkBeast(P, u, st, k, dt, A = .36) {
  u.on += ((st > 0 ? 1 : 0) - u.on) * Math.min(1, dt * 7); if (st > 0) u.ph = (u.ph + st / (2 * P.leg * k * Math.sin(A) / STAND)) % 1;
  for (let i = 0; i < 4; i++) {
    const q = (u.ph + STEP[i]) % 1, r = (q - STAND) / (1 - STAND), l = P.hl[i];
    l.rotation.x = A * u.on * (r < 0 ? 2 * q / STAND - 1 : Math.cos(PI * r)); l.position.y = P.y0 * (1 + (r < 0 ? 0 : Math.sin(PI * r) * .14 * u.on));
  }
  const b = Math.sin(u.ph * PI * 4); P.hbody.position.y = P.leg * .03 * b * u.on; return b * u.on;
}

// the pasture's sheep keep the size (and walking speed) they had in the 6x6 pen, which drew its 3x3 design 2x: a
// bigger pen (the 9x9 of draws it 3x, k = 3) scales them back by 2 / k. Placed pastures and the
// placement ghost both use it (entities.js)
export const pastureSheepK = k => Math.min(1, 2 / (k || 1));
// per-frame building hook: sheep in the pasture
const _sv = new THREE.Vector3();
export function seaAnimBuilding(view, v, e, dt, t, U) {
  const live = U.live; if (!live) return;
  live.visible = !!e.done;
  if (!e.done) return;
  if (live.userData.herd) { herdAnim(live.userData.herd, dt, t); return; }
  const sh = live.userData.sheep; if (!sh) return;
  const n = Math.max(0, Math.min(8, ((e.pasture && e.pasture.sheep) != null ? e.pasture.sheep : 3) | 0));
  const k = pastureSheepK(v.k), sp = .2 * k;   // (model units a second under the k-scaled root: the same world speed in any pen)
  for (let i = 0; i < sh.length; i++) {
    const s = sh[i], u = s.userData, P = u.P;
    s.visible = i < n; if (!s.visible) continue;
    // the last one born is a lamb that grows until the next one comes
    const big = k * (i === n - 1 && n > 3 ? .6 + .4 * Math.min(1, (e.pasture && e.pasture.g) || 0) : 1); if (s.scale.x !== big) s.scale.setScalar(big);
    const dx = u.tx - s.position.x, dz = u.tz - s.position.z, d = Math.sqrt(dx * dx + dz * dz); let st = 0;
    if (d > .04) {
      let dr = Math.atan2(dx, dz) - s.rotation.y; while (dr > PI) dr -= PI * 2; while (dr < -PI) dr += PI * 2;
      s.rotation.y += Math.max(-dt * 1.6, Math.min(dt * 1.6, dr));
      st = Math.min(d, dt * sp) * Math.max(0, 1 - Math.abs(dr) * .8);   // (it walks round a bend, not sideways)
      s.position.x += Math.sin(s.rotation.y) * st; s.position.z += Math.cos(s.rotation.y) * st;
      for (let j = 0; j < n; j++) if (j !== i) {   // (round the others, not through them)
        const o = sh[j].position, ex = s.position.x - o.x, ez = s.position.z - o.z, l = Math.sqrt(ex * ex + ez * ez), near = .5 * k;
        if (l < near && l > 1e-4) { const q = Math.min(near - l, st * .9) / l; s.position.x += ex * q; s.position.z += ez * q; }
      }
      if ((u.far = (u.far || 0) + dt) > 14) { u.tx = s.position.x; u.tz = s.position.z; }
    } else {
      u.w -= dt;
      if (u.w <= 0) {
        u.far = 0; u.w = 5 + hash(u.n * 3.1 + i) * 9;
        for (let q = 0; q < 5; q++) { [u.tx, u.tz] = spot(i, ++u.n); if (sh.every((o, j) => j === i || j >= n || Math.hypot(o.userData.tx - u.tx, o.userData.tz - u.tz) > .62 * k)) break; }
      }
    }
    const nod = walkBeast(P, u, st, big, dt);
    // its head is down at the grass most of the time, nibbling; now and then it looks up
    const graze = st > 0 ? .1 + nod * .05 : Math.sin(t * .31 + i * 2.1) > -.5 ? GRAZE + Math.sin(t * 5 + i) * .05 : Math.sin(t * .6 + i) * .06;
    P.hhead.rotation.x += (graze - P.hhead.rotation.x) * Math.min(1, dt * 2.2);
  }
}
const GRAZE = 1.0;

// the stable's two horses (entities.js stable): each walks to a spot in its own half of the corral, turning first and
// stepping with the cavalry horse's gait, then stands and grazes a while. Model units under the building's root.
function herdAnim(herd, dt, t) {
  for (let i = 0; i < herd.length; i++) {
    const h = herd[i], u = h.userData, P = u.P, hl = P.hl;
    const dx = u.tx - h.position.x, dz = u.tz - h.position.z, d = Math.sqrt(dx * dx + dz * dz);
    let dr = Math.atan2(dx, dz) - h.rotation.y; while (dr > PI) dr -= PI * 2; while (dr < -PI) dr += PI * 2;
    if (d > .03) {
      h.rotation.y += dr * Math.min(1, dt * 2.5);
      const st = Math.abs(dr) < .5 ? Math.min(d, dt * .26) : 0;   // (turns on the spot first, then walks)
      h.position.x += Math.sin(h.rotation.y) * st; h.position.z += Math.cos(h.rotation.y) * st;
      u.ph += st * 26 + (st ? 0 : dt * 3);
      const s = Math.sin(u.ph), c = Math.cos(u.ph), A = .5;
      hl[0].rotation.x = hl[3].rotation.x = s * A; hl[1].rotation.x = hl[2].rotation.x = -s * A;
      P.hbody.position.y = Math.abs(c) * .025; P.hhead.rotation.x += (s * .06 - P.hhead.rotation.x) * Math.min(1, dt * 6);
    } else {
      hl[0].rotation.x = hl[1].rotation.x = hl[2].rotation.x = hl[3].rotation.x = 0; P.hbody.position.y = 0;
      const graze = Math.sin(t * .35 + i * 2) > -.3 ? (P.graze || .85) : Math.sin(t * .7) * .1;   // (P.graze: the sculpted horse bends its neck)   // (head down to the grass, now and then up)
      P.hhead.rotation.x += (graze - P.hhead.rotation.x) * Math.min(1, dt * 1.5);
      u.w -= dt;
      if (u.w <= 0) {
        u.n++; u.w = 3 + hash(u.n * 3.1 + i) * 5;
        u.tx = u.x0 + hash(u.n * 7.7 + i * 1.3) * (u.x1 - u.x0);
        u.tz = .4 + hash(u.n * 5.3 + i * 2.9) * .6;
        if (u.tx > .3 && u.tz > .7) u.tz = .7;   // (clear of the trough)
      }
    }
  }
}

// ---------- fish shoal resource ----------
// (owner 2026-12-24: the leaping fish sweeter) a round little carp: blue-green back, pale gold belly, orange fins and a big eye,
// its tail a part of its own that beats. It leaps in one long bow, a crown of drops where it leaves the water and where it dives in
const FISH_M = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: .08, side: THREE.DoubleSide });
const DROP_M = new THREE.MeshBasicMaterial({ color: 0xeefaff, transparent: true, opacity: .8, depthWrite: false });
const FISH_G = (() => {
  const P = [], C = [], I = [], back = [.012, .10, .17], side = [.10, .36, .40], belly = [.95, .66, .26], fin = [.92, .17, .02];
  const put = (x, y, z, c) => { P.push(x, y, z); C.push(...c); return P.length / 3 - 1; }, lerp = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  const RZ = [[.30, .015], [.275, .055], [.21, .092], [.10, .118], [-.02, .108], [-.13, .072], [-.21, .038], [-.24, .030]], K = 10, r0 = [];
  RZ.forEach(([z, r]) => { r0.push(P.length / 3); for (let i = 0; i < K; i++) { const a = i / K * 2 * PI, y = Math.sin(a); put(Math.cos(a) * r * .66, y * r, z, y > .25 ? lerp(side, back, Math.min(1, (y - .25) * 2)) : lerp(belly, side, Math.max(0, (y + .6) / .85))); } });
  for (let j = 0; j + 1 < RZ.length; j++) for (let i = 0; i < K; i++) { const u = r0[j] + i, v = r0[j] + (i + 1) % K, w = r0[j + 1] + i, x = r0[j + 1] + (i + 1) % K; I.push(u, v, w, v, x, w); }
  const flap = (pts) => { const n = pts.map((q) => put(q[0], q[1], q[2], q[3] || fin)); for (let i = 1; i + 1 < n.length; i++) I.push(n[0], n[i], n[i + 1]); };
  flap([[0, .10, .12, back], [0, .19, .04], [0, .17, -.05], [0, .085, -.09, back]]); flap([[0, -.095, -.01, belly], [0, -.15, -.06], [0, -.07, -.12, belly]]);
  for (const s of [-1, 1]) {
    flap([[s * .065, -.02, .13, side], [s * .14, -.07, .04], [s * .10, -.075, .0], [s * .066, -.045, .07, side]]);
    const e = put(s * .066, .032, .222, [.03, .03, .04]), m = []; for (let i = 0; i < 8; i++) { const a = i / 8 * 2 * PI; m.push(put(s * .058, .032 + Math.sin(a) * .024, .222 + Math.cos(a) * .024, [1, .97, .86])); } for (let i = 0; i < 8; i++) I.push(e, m[i], m[(i + 1) % 8]);
  }
  const body = new THREE.BufferGeometry(); body.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); body.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); body.setIndex(I); body.computeVertexNormals();
  const tail = new THREE.BufferGeometry(); tail.setAttribute('position', new THREE.Float32BufferAttribute([0, .028, .02, 0, -.028, .02, 0, .125, -.15, 0, .0, -.085, 0, -.125, -.15], 3));
  tail.setAttribute('color', new THREE.Float32BufferAttribute([...side, ...side, ...fin, ...fin, ...fin], 3)); tail.setIndex([0, 2, 3, 0, 3, 1, 1, 3, 4]); tail.computeVertexNormals();
  const dp = [], di = []; for (let i = 0; i < 9; i++) { const a = i * 2.4, r = .12 + (i % 3) * .06, x = Math.cos(a) * r, z = Math.sin(a) * r, y = .10 + (i * 37 % 11) / 11 * .22, q = .016 + (i % 3) * .007, n = dp.length / 3; dp.push(x, y + q * 1.5, z, x + q, y, z, x, y, z + q, x - q, y, z, x, y, z - q, x, y - q, z); di.push(n, n + 2, n + 1, n, n + 3, n + 2, n, n + 4, n + 3, n, n + 1, n + 4, n + 5, n + 1, n + 2, n + 5, n + 2, n + 3, n + 5, n + 3, n + 4, n + 5, n + 4, n + 1); }
  const drops = new THREE.BufferGeometry(); drops.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3)); drops.setIndex(di); drops.computeVertexNormals();
  return { body, tail, drops };
})();
const RING2 = new THREE.RingGeometry(.484, .5, 44).rotateX(-PI / 2), RIPPLE2 = new THREE.MeshBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: .34, depthWrite: false });
const LEAP = 1.15;   // seconds in the air
export function makeFish(e) {
  const root = new THREE.Group(), g = new THREE.Group(); root.add(g);
  const flat = (o) => { o.castShadow = false; o.receiveShadow = false; return o; }, rings = [], backs = [], fish = [];
  for (let i = 0; i < 2; i++) rings.push(flat(mk(RING2, g, RIPPLE2, 2, 1, 2, (i - .5) * .5, .02, (i & 1) * .3 - .15)));
  for (let i = 0; i < 6; i++) { const b = flat(mk(FISH_G.body, g, SHOAL, 1.15, .05, 1.2, 0, .035, 0)); b.userData.ph = i * 1.05 + e.id * .37; b.userData.r = .34 + (i % 3) * .24; backs.push(b); }
  for (let i = 0, n = 3 + (e.id % 2); i < n; i++) {
    const f = new THREE.Group(); g.add(f); mk(FISH_G.body, f, FISH_M, 1, 1, 1, 0, 0, 0); f.scale.setScalar(1.15 + (i * 7 + e.id) % 4 * .14);
    const U = f.userData; U.tail = flat(mk(FISH_G.tail, f, FISH_M, 1, 1, 1, 0, 0, -.225)); U.ph = i * 1.63 + e.id * .71; U.a = i * 2.1 + e.id; U.per = 3.1 + i * .8; f.visible = false;
    U.sp = [0, 1].map(() => { const q = new THREE.Group(); g.add(q); q.visible = false; q.userData.d = flat(mk(FISH_G.drops, q, DROP_M, 1, 1, 1, 0, 0, 0)); q.userData.r = flat(mk(RING2, q, RIPPLE2, 1, 1, 1, 0, .03, 0)); return q; });
    fish.push(f);
  }
  Object.assign(root.userData, { g, rings, fish, backs, fishShoal: true });
  return root;
}
// ships near a shoal (view only): a fish does not leap where a hull is
const HULLS = new Map(); let hullT = 0;
function hullAt(x, z) { for (const [v, h] of HULLS) { if (hullT - h.t > .6 || v.vis === false) { if (hullT - h.t > 5) HULLS.delete(v); continue; } if (Math.hypot(v.x - x, v.z - z) < h.r) return true; } return false; }
export function seaAnimFish(v, t) {
  const U = v.root.userData; if (!U.fishShoal) return;
  v.root.position.y = .02;
  const rings = U.rings, backs = U.backs, fish = U.fish;
  for (let i = 0; i < rings.length; i++) { const k = ((t * .28 + i / rings.length) % 1), s = .8 + k * 2; rings[i].scale.set(s, 1, s); }
  for (let i = 0; i < backs.length; i++) { const b = backs[i], a = t * (.42 + (i % 3) * .1) * (i & 1 ? 1 : -1) + b.userData.ph, r = b.userData.r * (1 + .12 * Math.sin(t * .7 + i)); b.position.set(Math.cos(a) * r, .035, Math.sin(a) * r); b.rotation.y = -a + (i & 1 ? 0 : PI) + .18 * Math.sin(t * 7 + i * 2); }
  for (let i = 0; i < fish.length; i++) {
    const f = fish[i], F = f.userData, n = Math.floor((t + F.ph) / F.per), s = t + F.ph - n * F.per, q = s / LEAP, a = F.a + n * 1.9, sx = Math.sin(a), cx = Math.cos(a), L = .95, H = .62;
    // where it leaves the water and where it comes down, about the middle of the shoal
    const ox = -sx * L / 2 + cx * .22, oz = -cx * L / 2 - sx * .22;
    F.shy = HULLS.size > 0 && s < LEAP + .8 && hullAt(v.root.position.x, v.root.position.z);
    f.visible = q < 1 && !F.shy;
    if (f.visible) {   // along the bow, the nose always where it is going; a quarter roll at the top
      f.position.set(ox + sx * L * q, 4 * H * q * (1 - q) - .10, oz + cx * L * q); f.rotation.order = 'YXZ';
      f.rotation.set(-Math.atan2(4 * H * (1 - 2 * q), L), a, .45 * Math.sin(q * PI) * (i & 1 ? 1 : -1)); F.tail.rotation.y = .55 * Math.sin(s * 26) * (1 - .4 * q);
    }
    for (let j = 0; j < 2; j++) {   // drops thrown up and falling back, the ring running out
      const o = F.sp[j], k = (s - (j ? LEAP * .93 : LEAP * .05)) / .75; o.visible = k > 0 && k < 1 && !F.shy; if (!o.visible) continue;
      o.position.set(ox + sx * L * (j ? .95 : .05), 0, oz + cx * L * (j ? .95 : .05)); const w = .5 + k * 1.1, u = Math.max(.02, 4 * k * (1 - k)) * (j ? 1.35 : 1); o.userData.d.scale.set(w, u, w); o.userData.d.position.y = -.10 * k; const r = .3 + k * 1.5; o.userData.r.scale.set(r, 1, r);
    }
  }
}

// ---------- ships ----------
function sailor(p, color, x, y, z, s) {
  const g = piv(p, x, y, z); g.scale.setScalar(s || 1);
  bx(g, mat(color, .85), .12, .18, .09, 0, 0, 0); bx(g, M.skin, .08, .08, .08, 0, .18, 0);
  return g;
}
// (owner: ships and docks 3x bigger) view-only size factor of the dock model
export const SEA_K = 3;
// each ship: [length in tiles, selection ring]
const SHIP_GLB = { fishboat: [3.7, [2.4, 4.5]], transport: [6.2, [4.2, 7.2]], galley: [7.2, [3.9, 7.8]], galleon: [8.6, [4.8, 9.3]], ironclad: [9.3, [5.1, 10.2]], alevkusu: [9.3, [5.3, 10.2]] };
export const SEA_UNITS = { fishboat: 1, transport: 1, galley: 1, galleon: 1, ironclad: 1, alevkusu: 1 };
// the Ejder Gemisi's dragon head at the prow: a red neck rising forward, a gold-horned head, open jaws
// (2026-12-20: three bright red boxes beside the dock's carved timber) a carved head now: a six-sided neck curving up out of
// the bow, a brow, a snout narrowing to the nose over an open jaw, swept horns and a crest, in painted wood. Same place and size
const DRAGON = mat(0x86462f, .85), DRAGON_D = mat(0x4b2d21, .9), HORN = mat(0xb08a4a, .75, .1);
// a six-sided body along a path in the y-z plane; each ring is [y, z, half width, half height]; flat faces
function loftGeo(rings) {
  const P = [], N = 6, ring = rings.map(([y, z, w, h], i) => {
    const a = rings[Math.max(0, i - 1)], b = rings[Math.min(rings.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ny = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l;
    return Array.from({ length: N }, (_, j) => { const t = (j + .5) / N * PI * 2, c = Math.cos(t) * w, s = Math.sin(t) * h; return [c, y + ny * s, z + nz * s]; });
  });
  const tri = (a, b, c) => P.push(...a, ...b, ...c);
  for (let i = 0; i + 1 < ring.length; i++) for (let j = 0; j < N; j++) { const a = ring[i][j], b = ring[i][(j + 1) % N], c = ring[i + 1][(j + 1) % N], e = ring[i + 1][j]; tri(a, b, c); tri(a, c, e); }
  const cap = (r, f) => { for (let j = 1; j + 1 < N; j++) f ? tri(r[0], r[j], r[j + 1]) : tri(r[0], r[j + 1], r[j]); };
  cap(ring[0], false); cap(ring[ring.length - 1], true);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.computeVertexNormals(); return g;
}
const DR_NECK = loftGeo([[-.12, -.1, .085, .11], [.1, -.02, .075, .1], [.28, .03, .065, .085], [.41, .05, .075, .085]]);
const DR_HEAD = loftGeo([[.43, -.03, .06, .06], [.46, .06, .098, .085], [.445, .16, .085, .066], [.425, .27, .058, .046], [.43, .34, .05, .042], [.42, .37, .026, .022]]);
const DR_JAW = loftGeo([[.39, .05, .07, .035], [.35, .16, .055, .025], [.315, .29, .036, .018]]);
function dragonProw(hull, z, y, k) {
  const d = piv(hull, 0, y, z); d.scale.setScalar(k);
  mk(DR_NECK, d, DRAGON, 1, 1, 1, 0, 0, 0); mk(DR_HEAD, d, DRAGON, 1, 1, 1, 0, 0, 0); mk(DR_JAW, d, DRAGON_D, 1, 1, 1, 0, 0, 0);
  for (const s of [-1, 1]) {
    sp(d, HORN, .018, s * .078, .495, .13);
    cn(d, HORN, .024, .2, s * .055, .52, .02).rotation.x = -1.1;
  }
  for (const [yy, zz, h] of [[.5, -.04, .12], [.38, -.06, .12], [.24, -.08, .11], [.1, -.13, .1]]) cn(d, DRAGON_D, .028, h, 0, yy, zz).rotation.x = -1.0;   // the crest down its neck
  return d;
}
// foam: a thin broken line where the hull meets the water, and the wake: two arms spreading from the bow with churned water between
// them behind the stern. One flat mesh each, white with its transparency in the corners; the wake grows with the speed.
const FOAM_V = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, depthWrite: false });
const FOAM_G = new Map();
// where the soldiers it carries stand: along the rails, round the mast, on the stern and the bow
const CREW = [[.5, .28, -.1, .2], [-.5, .28, .05, -.3], [1.0, .28, 1.1, .5], [-1.0, .28, 1.2, -.5], [0, .62, -2.2, 0], [.86, .28, 1.72, .3], [-.86, .28, 1.8, -.3], [-.62, .62, -2.35, -.2], [.55, .28, .62, .1], [-.55, .28, .55, .1]];
const LINE = {   // where the water meets each hull: [half width, z], stern to bow (printed by tools/make-ships.py)
  fishboat: [[0, -1.6], [.03, -1.58], [.09, -1.52], [.17, -1.43], [.25, -1.3], [.33, -1.13], [.41, -.94], [.48, -.73], [.53, -.49], [.55, -.25], [.56, 0], [.55, .26], [.51, .51], [.46, .74], [.38, .96], [.3, 1.16], [.21, 1.33], [.14, 1.46], [.07, 1.56], [.02, 1.62], [0, 1.64]],
  transport: [[0, -2.76], [.11, -2.73], [.27, -2.63], [.45, -2.46], [.64, -2.23], [.81, -1.95], [.96, -1.62], [1.06, -1.25], [1.11, -.85], [1.13, -.43], [1.14, 0], [1.13, .43], [1.1, .84], [1.03, 1.24], [.92, 1.6], [.76, 1.93], [.58, 2.21], [.4, 2.43], [.23, 2.59], [.09, 2.69], [0, 2.73]],
  galley: [[0, -2.99], [.03, -2.95], [.1, -2.84], [.19, -2.66], [.3, -2.42], [.41, -2.11], [.53, -1.76], [.62, -1.36], [.68, -.92], [.71, -.47], [.72, 0], [.7, .49], [.66, .96], [.59, 1.41], [.49, 1.83], [.38, 2.2], [.27, 2.52], [.17, 2.77], [.08, 2.96], [.03, 3.08], [0, 3.11]],
  galleon: [[0, -3.7], [.11, -3.66], [.23, -3.52], [.37, -3.3], [.49, -3], [.59, -2.62], [.66, -2.18], [.74, -1.68], [.91, -1.14], [.91, -.58], [.91, 0], [.9, .56], [.86, 1.1], [.78, 1.61], [.67, 2.09], [.52, 2.51], [.36, 2.87], [.23, 3.17], [.12, 3.38], [.04, 3.51], [0, 3.55]],
  ironclad: [[0, -3.66], [.04, -3.62], [.13, -3.48], [.24, -3.26], [.38, -2.96], [.52, -2.59], [.65, -2.15], [.74, -1.66], [.81, -1.13], [.84, -.57], [.84, 0], [.83, .59], [.8, 1.16], [.72, 1.71], [.62, 2.21], [.49, 2.66], [.35, 3.04], [.22, 3.35], [.11, 3.57], [.04, 3.71], [0, 3.76]],
  alevkusu: [[0, -4], [.1, -3.95], [.24, -3.8], [.39, -3.56], [.54, -3.23], [.67, -2.83], [.76, -2.35], [1, -1.81], [1.08, -1.24], [1.09, -.62], [1.09, 0], [1.08, .6], [1.03, 1.19], [.94, 1.75], [.81, 2.26], [.65, 2.72], [.48, 3.11], [.31, 3.42], [.16, 3.65], [.06, 3.8], [0, 3.84]] };
const HULL_W = Object.fromEntries(Object.entries(LINE).map(([k, l]) => [k, [(l[l.length - 1][1] - l[0][1]) / 2, Math.max(...l.map((q) => q[0]))]]));   // half length and half width on the water
function flatGeo(key, make) {
  let g = FOAM_G.get(key); if (g) return g;
  const P = [], C = [], I = [], v = (x, z, a) => { P.push(x, 0, z); C.push(1, 1, 1, a); return P.length / 3 - 1; }, quad = (a, b, c, d) => I.push(a, b, c, a, c, d);
  make(v, quad); g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I); g.computeBoundingSphere(); FOAM_G.set(key, g); return g;
}
const foamGeo = (type) => flatGeo(type, (v, quad) => {   // it follows the planks; broken into curls of uneven width, fuller at the bow
  const l = LINE[type], R = [...l.map(([x, z]) => [x, z]), ...l.slice(1, -1).reverse().map(([x, z]) => [-x, z])], N = R.length, rnd = (i) => { const q = Math.sin(i * 127.1) * 43758.5; return q - Math.floor(q); }; let p = null;
  for (let i = 0; i <= N * 2; i++) {
    const k = i % (N * 2), a = R[k >> 1], b = R[((k >> 1) + 1) % N], f = (k & 1) / 2, x = a[0] + (b[0] - a[0]) * f, z = a[1] + (b[1] - a[1]) * f, z0 = R[((k >> 1) + N - 1) % N], tx = b[0] - z0[0], tz = b[1] - z0[1], n = Math.hypot(tx, tz) || 1, nx = -tz / n, nz = tx / n, s = nx * x + nz * z < 0 ? -1 : 1;
    const bow = Math.max(0, z / l[l.length - 1][1]) ** 3, w = (.05 + .17 * rnd(k) + .10 * bow) * (.7 + .3 * rnd(k + 90)), al = .30 + .34 * rnd(k + 40) + .2 * bow, at = (d, q) => v(x + nx * s * d, z + nz * s * d, q), r = [at(-.14, .7), at(.02, .62), at(.05 + w * .4, al), at(.09 + w, 0)];
    if (p) for (let q = 0; q < 3; q++) quad(r[q], r[q + 1], p[q + 1], p[q]); p = r;
  }
});
const wakeGeo = (type) => flatGeo(type + '~', (v, quad) => {
  const [L, W] = HULL_W[type], N = 14, E = L * 2.1;
  for (const s of [-1, 1]) { let p = null; for (let i = 0; i <= N; i++) { const t = i / N, z = L * .86 - t * (L + E) * .92, x = s * (W * .25 + (W * .9 + L * .34) * t ** .8), w = .1 + .3 * t, a = .62 * Math.min(1, t * 7) * (1 - t) ** 1.2 * (i & 1 ? 1 : .7), r = [v(x - s * w, z, 0), v(x, z, a), v(x + s * w * .5, z, 0)]; if (p) { quad(p[0], p[1], r[1], r[0]); quad(p[1], p[2], r[2], r[1]); } p = r; } }
  let p = null; for (let i = 0; i <= N; i++) { const t = i / N, z = -L * .8 - t * E, w = W * (.62 + .5 * t), a = .5 * (1 - t) ** 1.4 * (i & 1 ? 1 : .72), r = [v(-w, z, 0), v(-w * .35, z, a), v(w * .35, z, a * .8), v(w, z, 0)]; if (p) for (let k = 0; k < 3; k++) quad(p[k], p[k + 1], r[k + 1], r[k]); p = r; }
});
function foamMesh(root, geo, y) { const m = new THREE.Mesh(geo, FOAM_V); m.position.y = y; m.renderOrder = 1; root.add(m); return m; }
export const shipModelReady = (type) => hasSea(type);   // (entities.js: a ship built before its file came is rebuilt then)
// builds into `inner` (already in root); returns dims pre-USCALE (entities.js multiplies by USCALE)
export function makeSeaUnit(type, color, A, root, inner, P) {
  const US = 1.25, cloth = mat(color, .85);
  inner.scale.setScalar(1 / US);
  const hull = P.hull = piv(inner, 0, 0, 0);
  P.ship = type;
  let h = 1, pw = .5, pd = 1.2;
  const hw = A === 0 ? M.log : M.wood;   // (no iron hulls, no gunpowder age)
  try { loadSea(); } catch (err) { /* procedural ships */ }
  const GL = SHIP_GLB[type], S = GL && addShip(hull, type, color);
  if (S) {
    // laid by hand (tools/make-ships.py), at its own size: the hull with its sails and gear; wake, splashes and dying as the procedural ship
    P.glb = true; P.row = S[2];
    if (type === 'fishboat') {   // the net it casts while fishing: a ring of cork floats on the water beside it, held by two lines
      P.net = addShipPart(root, 'net', color, -1.75, .03, -.35) || piv(root, 0, 0, 0); P.netGlb = true; P.net.visible = false; P.netK = P.net.scale.x;
    }
    if (type === 'transport') { P.figs = []; P.nfig = 0; for (const [x, y, z, a] of CREW) { const f = addShipPart(hull, 'er', color, x, y, z, a); if (f) { f.visible = false; P.figs.push(f); } } }
    h = Math.max(.8, S[1] * .8); pw = GL[0] * .4; pd = GL[0]; P.ringE = GL[1];
  } else if (type === 'fishboat') {
    if (A === 0) { const b = cyzC(hull, M.log, .16, 1.1, 0, .05, 0); b.scale.x = 1.3; bx(hull, M.dwood, .22, .04, .9, 0, .14, 0); }
    else { bx(hull, hw, .38, .18, 1.0, 0, -.06, 0); bx(hull, M.dwood, .42, .04, 1.02, 0, .12, 0); const bw = bx(hull, hw, .26, .16, .26, 0, -.05, .56); bw.rotation.y = PI / 4; }
    P.fisher = sailor(hull, color, 0, .2, -.15, 1);
    P.net = piv(hull, .22, .18, .15); bx(P.net, M.net, .02, .02, .5, 0, 0, .25); bx(P.net, M.net, .25, .02, .2, .12, -.02, .45);
    if (A >= 1) { cy(hull, M.dwood, .025, 1.0, 0, .1, .15); const s = mk(G.tri, hull, A >= 3 ? M.canvas : cloth, 1, .8, .6, 0, .25, .15 + .3); s.material = cloth; }
    h = .9; pw = .45; pd = 1.1; P.ringE = [.8, 1.5];
  } else if (type === 'transport') {
    bx(hull, hw, .9, .32, 1.8, 0, -.12, 0); bx(hull, M.dwood, .94, .05, 1.82, 0, .2, 0);
    const bw = bx(hull, hw, .64, .3, .64, 0, -.12, .9); bw.rotation.y = PI / 4;
    bx(hull, cloth, .92, .06, 1.6, 0, .1, 0);
    P.figs = [];
    for (let i = 0; i < 10; i++) { const f = sailor(hull, color, (i & 1 ? .2 : -.2), .24, -.6 + (i >> 1) * .3, .9); f.visible = false; P.figs.push(f); }
    P.nfig = 0;
    if (false) { P.funnel = piv(hull, 0, .2, -.75); cy(P.funnel, M.black, .1, .6, 0, 0, 0); bx(P.funnel, cloth, .21, .06, .21, 0, .45, 0); P.funTop = .65; }
    else { cy(hull, M.dwood, .035, 1.6, 0, .2, .2); bx(hull, A >= 2 ? M.canvas : cloth, .9, .7, .03, 0, .8, .22); bx(hull, cloth, .92, .12, .035, 0, 1.38, .22); }
    h = 1.6; pw = .9; pd = 2.0; P.ringE = [1.4, 2.4];
  } else if (type === 'galley' || type === 'galleon' || type === 'ironclad' || type === 'alevkusu') {
    const big = type === 'galley' ? 1 : type === 'galleon' ? 1.2 : 1.35; hull.scale.setScalar(big);
    if (type === 'ironclad') dragonProw(hull, 1.05, .35, 1);
    bx(hull, hw, .55, .28, 2.0, 0, -.1, 0); bx(hull, M.dwood, .6, .05, 2.02, 0, .18, 0);
    const ram = cn(hull, M.iron.color ? mat(0xb8873a, .4, .8) : M.iron, .08, .5, 0, -.02, 1.05); ram.rotation.x = PI / 2; ram.position.set(0, -.02, 1.0);
    bx(hull, cloth, .57, .06, 1.9, 0, .08, 0);
    P.oars = [];
    for (let i = 0; i < 6; i++) for (const sd of [-1, 1]) {
      const o = piv(hull, sd * .3, .1, -.65 + i * .26); const b = bx(o, M.lwood, .7, .025, .04, sd * .35, 0, 0); b.position.y = -.01;
      o.userData.sd = sd; P.oars.push(o);
    }
    cy(hull, M.dwood, .035, 1.5, 0, .2, .1); bx(hull, M.canvas, .9, .65, .03, 0, .85, .12); bx(hull, cloth, .92, .18, .035, 0, 1.15, .12);
    sailor(hull, color, 0, .25, -.8, 1);
    h = 1.8 * big; pw = .7 * big; pd = 2.2 * big; P.ringE = [1.3 * big, 2.6 * big];
  }
  if (S) { P.foam = foamMesh(root, foamGeo(type), .03); P.wake = foamMesh(root, wakeGeo(type), .025); P.wake.visible = false; }
  // wake (root-level, unscaled): two foam rings behind the stern
  const wake = P.wake || (P.wake = piv(root, 0, .02, 0)); wake.visible = false;
  P.wakeR = [];
  if (!S) for (let i = 0; i < 3; i++) { const r = mk(G.ring, wake, FOAM, 1, 1, 1, 0, 0, -pd * .45); r.castShadow = false; r.receiveShadow = false; P.wakeR.push(r); }
  if (type === 'fishboat') {
    const fr = P.fishRing = piv(root, 0, .03, 0); fr.visible = false;
    P.fishR = [];
    for (let i = 0; i < 2; i++) { const r = mk(G.ring, fr, FOAM, 1, 1, 1, pw * .55, 0, pd * .18); r.castShadow = false; r.receiveShadow = false; P.fishR.push(r); }
  }
  P.pd = pd;
  return { rig: 'ship', h: h / US, pw: pw / US, pd: pd / US };
}

// per-frame unit hook for rig 'ship'; returns the y used for the root
const _wv = new THREE.Vector3(), _iv = new THREE.Vector3();
export function seaAnimUnit(view, v, e, dt, t, gt, y) {
  const P = v.P, root = v.root, inner = v.inner, fx = view.fx;
  const mx = P.lx == null ? 0 : v.x - P.lx, mz = P.lz == null ? 0 : v.z - P.lz;
  const moved = Math.sqrt(mx * mx + mz * mz); P.lx = v.x; P.lz = v.z;
  const speed = dt > 0 ? moved / dt : 0;
  { let q = HULLS.get(v); if (!q) HULLS.set(v, q = { t: 0, r: (P.pd || 3) / 2 + 1.1 }); q.t = hullT = t; }
  // float at y=0; on shallow tiles where the shore terrain rises above the water, ride up so the hull is not buried
  const gy = Math.max(0, (+y || 0) - .2); P.sy = P.sy == null ? gy : P.sy + (gy - P.sy) * Math.min(1, dt * 4);
  y = P.sy; root.position.y = y;
  if (e.dead || e.anim === 'die') {
    const d = Math.max(0, gt - (e.deathTime == null ? gt : e.deathTime)), p = Math.min(1, d / 4);
    P.hull.rotation.z = p * .7; P.hull.rotation.x = -p * .35; inner.position.y = -p * p * (v.h + .6);
    if (P.wake) P.wake.visible = false;
    if (P.foam) P.foam.visible = false;
    if (P.fishRing) P.fishRing.visible = false;
    if (P.net && P.netGlb) P.net.visible = false;
    return y;
  }
  const fishing = P.ship === 'fishboat' && (e.anim === 'fish' || e.state === 'gather');
  // (owner: "gemi gibi hissettirmiyor") view-only water feel, nothing in the sim: each hull rides its own
  // swell (phase from the id), heels out of a turn, lifts its bow when speeding up and settles when slowing down
  const ph = P.ph == null ? (P.ph = ((e.id || 0) * 2.39996) % 6.283) : P.ph, kk = Math.min(1, dt * 3);
  const rot = v.rot || 0; let dr = P.lr == null ? 0 : rot - P.lr; P.lr = rot;
  if (dr > Math.PI) dr -= 2 * Math.PI; else if (dr < -Math.PI) dr += 2 * Math.PI;
  const turn = dt > 0 ? dr / dt : 0, sp0 = P.sp == null ? speed : P.sp;
  P.sp = sp0 + (speed - sp0) * kk; const acc = dt > 0 ? (P.sp - sp0) / dt : 0;
  // heavy hull: heel and trim are springs with little damping, so the ship leans in slowly, swings back past level
  // and rocks a few times before it settles (weight, not a twitch)
  const h = Math.min(dt, .05), tH = Math.max(-.2, Math.min(.2, -turn * P.sp * .045)), tT = Math.max(-.08, Math.min(.08, -acc * .03));
  P.hv = (P.hv || 0) + ((tH - (P.heel || 0)) * 5 - (P.hv || 0) * 1.3) * h; P.heel = (P.heel || 0) + P.hv * h;
  P.tv = (P.tv || 0) + ((tT - (P.trim || 0)) * 6 - (P.tv || 0) * 1.6) * h; P.trim = (P.trim || 0) + P.tv * h;
  const sw = 1 + Math.min(.8, P.sp * .12);
  inner.position.y = fishing ? Math.sin(t * 3.4) * .07 : Math.sin(t * .8 + ph) * .07 * sw + Math.sin(t * 1.7 + ph * 2) * .02 - Math.abs(P.trim) * .6;
  P.hull.rotation.z = fishing ? .14 + Math.sin(t * 2.8) * .09 : (Math.sin(t * .55 + ph) * .045 + Math.sin(t * 1.3 + ph) * .012) * sw + P.heel;
  P.hull.rotation.x = fishing ? Math.sin(t * 2.2 + 1) * .04 : Math.sin(t * .7 + ph + 1) * .028 * sw + P.trim;
  const moving = speed > .25 || e.anim === 'walk';
  if (P.foam) {   // (the foam line breathes with the swell; the wake spreads and fades in with the speed)
    const q = 1 + Math.sin(t * 1.3 + ph) * .012; P.foam.visible = v.vis !== false; P.foam.scale.set(q + .02, 1, q);
    const k = Math.min(1, (P.sp || 0) / 2.2); P.wake.visible = k > .08 && v.vis !== false; P.wake.scale.set(.8 + .2 * k + Math.sin(t * 2.1 + ph) * .02, 1, .35 + .65 * k);
    // the rowers: reach forward with the blades out of the water, then pull through it
    if (P.row) { const go = moving ? 1 : 0; P.rk = (P.rk || 0) + (go - (P.rk || 0)) * Math.min(1, dt * 2); const a = t * 3.1 + ph; P.row.position.z = Math.sin(a) * .2 * P.rk; P.row.position.y = (Math.max(-.35, Math.cos(a)) * .13 + .02) * P.rk; }
  } else if (P.wake) {
    P.wake.visible = moving && v.vis !== false;
    if (P.wake.visible) for (let i = 0; i < P.wakeR.length; i++) {
      const k = (t * .9 + i / P.wakeR.length) % 1, s = (.4 + k * 1.3) * (.7 + Math.min(.8, (P.sp || 0) * .12));
      const r = P.wakeR[i]; r.scale.set(s, 1, s * 1.4); r.position.z = -P.pd * .45 - k * .8;
    }
  }
  if (P.oars) { const a = moving || e.anim === 'attack' ? Math.sin(t * 4) : 0; for (const o of P.oars) { o.rotation.y = a * .45 * o.userData.sd; o.rotation.z = (Math.cos(t * 4) * .15 - .1) * o.userData.sd * (moving ? 1 : 0); } }
  if (P.flags) for (let i = 0; i < P.flags.length; i++) P.flags[i].rotation.y = Math.sin(t * 3 + i) * .25;
  if (P.net) {
    if (P.netGlb) P.net.visible = fishing && v.vis !== false;
    if (P.netGlb) { const q = 1 + Math.sin(t * 1.1) * .08; P.net.scale.set(q * P.netK, P.netK, q * P.netK); P.net.position.y = .03 + Math.sin(t * 2.2) * .015; }
    else { P.net.rotation.z = fishing ? -.45 + Math.sin(t * 3.0) * .35 : 0; P.net.rotation.x = fishing ? .2 + Math.cos(t * 3.0) * .18 : 0; }
  }
  if (P.fishRing) {
    P.fishRing.visible = fishing && v.vis !== false;
    if (P.fishRing.visible) for (let i = 0; i < P.fishR.length; i++) {
      const k = (t * 1.1 + i * .5) % 1, s = .35 + k * 1.4;
      P.fishR[i].scale.set(s, 1, s);
    }
  }
  if (P.figs) {
    const n = Math.min(10, e.cargo ? e.cargo.length : 0);
    if (n !== P.nfig) { P.nfig = n; for (let i = 0; i < P.figs.length; i++) P.figs[i].visible = i < n; }
  }
  const k = gt - (e.attackT == null ? -9 : e.attackT);
  if (!fishing && k >= 0 && k < .7) { const q = k / .7; P.hull.rotation.z += Math.sin(q * PI) * (1 - q) * .07; P.hull.rotation.x -= Math.sin(q * PI) * (1 - q) * .02; }   // (gun recoil rocks the hull)
  if (P.barrel) P.barrel.position.z = k >= 0 && k < .5 ? .1 - .18 * (1 - k / .5) : .1;
  if (P.turret) {
    const tg = targetOf(view, e);
    if (tg) { let a = Math.atan2(tg.x - v.x, tg.z - v.z) - v.rot; while (a > PI) a -= PI * 2; while (a < -PI) a += PI * 2; P.turret.rotation.y += (a - P.turret.rotation.y) * Math.min(1, dt * 4); }
  }
  if (fx && e.attackT != null && e.attackT !== v.lastAtk) {
    const first = v.lastAtk === undefined; v.lastAtk = e.attackT;
    if (!first && fx.muzzle && P.guns && k < .35) {
      try {
        const tg = targetOf(view, e);
        let dx = Math.sin(v.rot + PI / 2), dz = Math.cos(v.rot + PI / 2);
        if (tg) { const l = Math.hypot(tg.x - v.x, tg.z - v.z) || 1; dx = (tg.x - v.x) / l; dz = (tg.z - v.z) / l; }
        const r = P.guns === 'side' ? .55 : .8;
        fx.muzzle(v.x + dx * r, .55, v.z + dz * r, dx, dz, true);
        if (P.guns === 'side') fx.muzzle(v.x + dx * r + Math.sin(v.rot) * .5, .5, v.z + dz * r + Math.cos(v.rot) * .5, dx, dz, true);
      } catch (err) { /* fx optional */ }
    }
  }
  if (P.funnel && fx && fx.smoke && v.vis !== false) {
    P.smT = (P.smT || 0) - dt;
    if (P.smT <= 0) { P.smT = moving ? .3 : .9; funnelPos(root, P); fx.smoke(_wv.x, _wv.y, _wv.z); }
  }
  return y;
}
function funnelPos(root, P) { root.updateMatrixWorld(true); P.funnel.getWorldPosition(_wv); _wv.y += P.funTop * .8; }
function targetOf(view, e) {
  try {
    const id = e.target != null ? e.target : e.order && e.order.target != null ? e.order.target : null;
    if (id == null) return null;
    const ents = view.game.entities, tg = typeof id === 'object' ? id : ents.get ? ents.get(id) : null;
    return tg && tg.x != null ? tg : null;
  } catch (err) { return null; }
}
