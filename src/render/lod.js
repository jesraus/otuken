// Ötüken - dual-tier LOD (visual + shadow) over shared vertex buffers (owner 2026-12-22).
// Packs [full | visLod | shLod] into one index buffer so zero vertices are duplicated.
// Visual LOD uses centroid-nearest cell representatives and finer UV buckets to keep distant
// silhouettes clean; shadow LOD ignores UVs and reduces more aggressively for fast shadow passes.
import * as THREE from 'three';

const DONE = new WeakMap();   // source geometry -> { index, full, visStart, vis, shStart, sh, r }

function cluster(P, uv, seg, skin, src, n, cell, cx, cy, cz, useUv) {
  const vCount = P.count, k = 1 / cell;
  const map = new Map();
  const cidOf = new Uint32Array(vCount);
  const sumX = new Float32Array(vCount), sumY = new Float32Array(vCount), sumZ = new Float32Array(vCount);
  const cnt = new Uint32Array(vCount);
  let cells = 0;
  for (let i = 0; i < vCount; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    let qx = Math.round((x - cx) * k) + 128; if (qx < 0) qx = 0; else if (qx > 255) qx = 255;
    let qy = Math.round((y - cy) * k) + 128; if (qy < 0) qy = 0; else if (qy > 255) qy = 255;
    let qz = Math.round((z - cz) * k) + 128; if (qz < 0) qz = 0; else if (qz > 255) qz = 255;
    let grp = 0;
    if (seg) grp = ((seg.getW(i) | 0) & 15) + (((Math.round(seg.getX(i) * 20) + 16) & 31) << 4);
    else if (skin) grp = skin.getX(i) & 63;
    let key = (qx | (qy << 8) | (qz << 16)) + grp * 16777216;
    if (useUv && uv) {
      const ux = (uv.getX(i) * 8) & 15, uy = (uv.getY(i) * 8) & 15;
      key += (ux | (uy << 4)) * 8589934592;   // 2^33, safe within 53-bit integer
    }
    let cid = map.get(key);
    if (cid === undefined) { cid = cells++; map.set(key, cid); }
    cidOf[i] = cid;
    sumX[cid] += x; sumY[cid] += y; sumZ[cid] += z; cnt[cid]++;
  }
  // Pick the vertex closest to each cell's centroid to avoid shifting silhouettes toward corners.
  const bestV = new Uint32Array(cells), bestD = new Float32Array(cells).fill(1e30);
  for (let i = 0; i < vCount; i++) {
    const cid = cidOf[i], inv = 1 / cnt[cid];
    const dx = P.getX(i) - sumX[cid] * inv, dy = P.getY(i) - sumY[cid] * inv, dz = P.getZ(i) - sumZ[cid] * inv;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < bestD[cid]) { bestD[cid] = d2; bestV[cid] = i; }
  }
  const out = [];
  for (let t = 0; t < n; t += 3) {
    const a = bestV[cidOf[src(t)]], b = bestV[cidOf[src(t + 1)]], c = bestV[cidOf[src(t + 2)]];
    if (a !== b && b !== c && a !== c) out.push(a, b, c);
  }
  return out;
}

function searchLod(P, uv, seg, skin, src, n, R, want, useUv, hiMul) {
  let lo = R / 90, hi = R * hiMul, best = null, bestDiff = 1e9;
  for (let k = 0; k < 6; k++) {
    const cell = Math.sqrt(lo * hi);
    const out = cluster(P, uv, seg, skin, src, n, cell, P.boundingCenterX, P.boundingCenterY, P.boundingCenterZ, useUv);
    if (out.length > 0 && out.length < n * 0.92) {
      const diff = Math.abs(out.length / n - want);
      if (diff < bestDiff) { bestDiff = diff; best = out; }
    }
    if (out.length > n * want) lo = cell;
    else { hi = cell; if (out.length >= n * want * 0.85) break; }
  }
  return best;
}

// Builds [full, visLod, shLod] in one index buffer; null for small meshes (<200 tris).
export function withLod(geo, visWant = 0.42, shWant = 0.25) {
  let r = DONE.get(geo); if (r !== undefined) return r;
  const P = geo.attributes.position, idx = geo.index, n = idx ? idx.count : P ? P.count : 0;
  r = null;
  if (n > 600) {
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    const bs = geo.boundingSphere, R = Math.max(bs.radius, 0.05);
    const src = idx ? (i) => idx.array[i] : (i) => i;
    const uv = geo.attributes.guv || geo.attributes.uv;
    const seg = geo.attributes.iSeg || null;
    const skin = geo.attributes.skinIndex || null;
    // Pass sphere center cheaply on temporary fields (not stored on geometry)
    P.boundingCenterX = bs.center.x; P.boundingCenterY = bs.center.y; P.boundingCenterZ = bs.center.z;
    const vis = searchLod(P, uv, seg, skin, src, n, R, visWant, true, 0.35);
    const sh = searchLod(P, uv, seg, skin, src, n, R, shWant, false, 0.55);
    delete P.boundingCenterX; delete P.boundingCenterY; delete P.boundingCenterZ;
    if (vis || sh) {
      const vLen = vis ? vis.length : 0, sLen = sh ? sh.length : 0;
      const A = new (P.count > 65535 ? Uint32Array : Uint16Array)(n + vLen + sLen);
      if (idx) A.set(idx.array.subarray(0, n)); else for (let i = 0; i < n; i++) A[i] = i;
      if (vis) A.set(vis, n);
      if (sh) A.set(sh, n + vLen);
      r = {
        index: new THREE.BufferAttribute(A, 1),
        full: n,
        visStart: vis ? n : 0,
        vis: vis ? vLen : n,
        shStart: sh ? n + vLen : (vis ? n : 0),
        sh: sh ? sLen : (vis ? vLen : n),
        lod: sh ? sLen : vLen,
        r: R,
      };
    }
  }
  DONE.set(geo, r); return r;
}

// px: screen pixels per world unit at view center (set each frame by EntityView);
// near: screen-radius threshold below which visLod is used for the main camera.
export const LOD = { px: 40, near: 20 };

export function useLod(mesh, L) {
  const g = mesh.geometry;
  mesh.onBeforeShadow = () => g.setDrawRange(L.shStart, L.sh);
  mesh.onAfterShadow = () => {
    const far = mesh.userData.far;
    g.setDrawRange(far ? L.visStart : 0, far ? L.vis : L.full);
  };
}

export function pickLod(mesh, L, scale) {
  const far = L.r * scale * LOD.px < LOD.near;
  mesh.userData.far = far;
  mesh.geometry.setDrawRange(far ? L.visStart : 0, far ? L.vis : L.full);
}
