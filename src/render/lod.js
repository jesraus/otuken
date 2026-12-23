// Ötüken - a lighter twin of every unit body (owner 2026-12-22: the game has to run on the weakest machine). A soldier is
// 1500 triangles and some 30 pixels tall at the usual height of the camera. The twin is an index list only, over the same
// vertices: those that fall in one small cell (of one limb, one patch of the picture) become one, and the triangles that
// vanish are dropped. Worked out once per body when it is first drawn; the shadow is always cast by the twin.
import * as THREE from 'three';

const DONE = new WeakMap();   // source geometry -> { index, full, lod, r }
function cluster(P, uv, seg, src, n, cell) {
  const map = new Map(), rep = new Uint32Array(P.count), out = [], k = 1 / cell;
  for (let i = 0; i < P.count; i++) {
    const key = Math.round(P.getX(i) * k) + ',' + Math.round(P.getY(i) * k) + ',' + Math.round(P.getZ(i) * k) + (seg ? '|' + seg.getW(i) + ',' + Math.round(seg.getX(i) * 50) : '') + (uv ? '|' + ((uv.getX(i) * 6) | 0) + ',' + ((uv.getY(i) * 6) | 0) : '');
    const j = map.get(key); if (j === undefined) { map.set(key, i); rep[i] = i; } else rep[i] = j;
  }
  for (let t = 0; t < n; t += 3) {
    const a = rep[src(t)], b = rep[src(t + 1)], c = rep[src(t + 2)];
    if (a !== b && b !== c && a !== c) out.push(a, b, c);
  }
  return out;
}
// the full list and the twin's behind it in one index; null: too small a body to be worth it
export function withLod(geo, want = .3) {
  let r = DONE.get(geo); if (r !== undefined) return r;
  const P = geo.attributes.position, idx = geo.index, n = idx ? idx.count : P ? P.count : 0;
  r = null;
  if (n > 900) {
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    const R = geo.boundingSphere.radius, src = idx ? (i) => idx.array[i] : (i) => i;
    let lo = R / 80, hi = R / 4, best = null;
    for (let k = 0; k < 6; k++) {
      const cell = Math.sqrt(lo * hi), out = cluster(P, geo.attributes.guv || geo.attributes.uv, geo.attributes.iSeg, src, n, cell);
      if (out.length > n * want) lo = cell; else { hi = cell; best = out; if (out.length > n * want * .8) break; }
    }
    if (best) {
      const A = new (P.count > 65535 ? Uint32Array : Uint16Array)(n + best.length);
      if (idx) A.set(idx.array.subarray(0, n)); else for (let i = 0; i < n; i++) A[i] = i;
      A.set(best, n);
      r = { index: new THREE.BufferAttribute(A, 1), full: n, lod: best.length, r: R };
    }
  }
  DONE.set(geo, r); return r;
}
// px: how many pixels one world unit is at the middle of the view (set each frame by the entity view); near: below this
// many pixels of body radius the twin is drawn
export const LOD = { px: 40, near: 26 };
export function useLod(mesh, L) {
  const g = mesh.geometry;
  mesh.onBeforeShadow = () => g.setDrawRange(L.full, L.lod);
  mesh.onAfterShadow = () => g.setDrawRange(mesh.userData.far ? L.full : 0, mesh.userData.far ? L.lod : L.full);
}
export function pickLod(mesh, L, scale) {
  const far = L.r * scale * LOD.px < LOD.near; mesh.userData.far = far;
  mesh.geometry.setDrawRange(far ? L.full : 0, far ? L.lod : L.full);
}
