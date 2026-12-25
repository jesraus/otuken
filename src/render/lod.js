// Ötüken - dual-tier LOD (visual + shadow) over shared vertex buffers (owner 2026-12-22).
// Packs [full | visLod | shLod] into one index buffer so zero vertices are duplicated.
// Visual LOD uses centroid-nearest cell representatives and finer UV buckets to keep distant
// silhouettes clean; shadow LOD ignores UVs and reduces more aggressively for fast shadow passes.
import * as THREE from 'three';

const DONE = new WeakMap();   // source geometry -> { index, full, visStart, vis, shStart, sh, r }

// Module-level scratch buffers reused across cluster calls to avoid per-iteration allocations.
let _vCap = 0;
let _cidOf = null, _sumX = null, _sumY = null, _sumZ = null, _cnt = null, _bestV = null, _bestD = null;
let _htCap = 0, _htGen = 0;
let _htLo = null, _htHi = null, _htVal = null, _htMark = null;
let _iCap = 0, _outBuf = null, _bestVis = null, _bestSh = null;

function ensureVert(vCount) {
  if (vCount > _vCap) {
    _vCap = Math.max(2048, vCount + (vCount >> 1));
    _cidOf = new Uint32Array(_vCap);
    _sumX = new Float32Array(_vCap);
    _sumY = new Float32Array(_vCap);
    _sumZ = new Float32Array(_vCap);
    _cnt = new Uint32Array(_vCap);
    _bestV = new Uint32Array(_vCap);
    _bestD = new Float32Array(_vCap);
  }
  let cap = 2048;
  while (cap < vCount * 2) cap <<= 1;
  if (cap > _htCap) {
    _htCap = cap;
    _htLo = new Int32Array(cap);
    _htHi = new Int32Array(cap);
    _htVal = new Int32Array(cap);
    _htMark = new Uint32Array(cap);
    _htGen = 0;
  }
}

function ensureIdx(n) {
  if (n > _iCap) {
    _iCap = Math.max(4096, n + (n >> 1));
    _outBuf = new Uint32Array(_iCap);
    _bestVis = new Uint32Array(_iCap);
    _bestSh = new Uint32Array(_iCap);
  }
}

function cluster(P, uv, seg, skin, iArr, n, cell, cx, cy, cz, useUv) {
  const vCount = P.count, k = 1 / cell;
  ensureVert(vCount);
  ensureIdx(n);

  const pArr = !P.isInterleavedBufferAttribute ? P.array : null;
  const uArr = useUv && uv && !uv.isInterleavedBufferAttribute ? uv.array : null;
  const uStep = uv ? uv.itemSize : 0;
  const segArr = seg && !seg.isInterleavedBufferAttribute ? seg.array : null;
  const skArr = skin && !skin.isInterleavedBufferAttribute ? skin.array : null;

  let gen = ++_htGen;
  if (gen === 0) { _htMark.fill(0); gen = _htGen = 1; }
  const mask = _htCap - 1;
  const htLo = _htLo, htHi = _htHi, htVal = _htVal, htMark = _htMark;
  const cidOf = _cidOf, sumX = _sumX, sumY = _sumY, sumZ = _sumZ, cnt = _cnt;

  let cells = 0;
  for (let i = 0; i < vCount; i++) {
    let x, y, z;
    if (pArr) { const o = i * 3; x = pArr[o]; y = pArr[o + 1]; z = pArr[o + 2]; }
    else { x = P.getX(i); y = P.getY(i); z = P.getZ(i); }

    let qx = Math.round((x - cx) * k) + 128; if (qx < 0) qx = 0; else if (qx > 255) qx = 255;
    let qy = Math.round((y - cy) * k) + 128; if (qy < 0) qy = 0; else if (qy > 255) qy = 255;
    let qz = Math.round((z - cz) * k) + 128; if (qz < 0) qz = 0; else if (qz > 255) qz = 255;

    let grp = 0;
    if (segArr) { const o = i * 4; grp = ((segArr[o + 3] | 0) & 15) + (((Math.round(segArr[o] * 20) + 16) & 31) << 4); }
    else if (seg) grp = ((seg.getW(i) | 0) & 15) + (((Math.round(seg.getX(i) * 20) + 16) & 31) << 4);
    else if (skArr) grp = skArr[i * 4] & 63;
    else if (skin) grp = skin.getX(i) & 63;

    let hi = grp;
    if (useUv && uv) {
      let ux, uy;
      if (uArr) { const o = i * uStep; ux = (uArr[o] * 8) & 15; uy = (uArr[o + 1] * 8) & 15; }
      else { ux = (uv.getX(i) * 8) & 15; uy = (uv.getY(i) * 8) & 15; }
      hi |= (ux | (uy << 4)) << 10;
    }
    const lo = qx | (qy << 8) | (qz << 16);

    let slot = (Math.imul(lo, 73856093) ^ Math.imul(hi, 19349663)) & mask;
    let cid;
    for (;;) {
      if (htMark[slot] !== gen) {
        cid = cells++;
        htMark[slot] = gen;
        htLo[slot] = lo;
        htHi[slot] = hi;
        htVal[slot] = cid;
        sumX[cid] = x; sumY[cid] = y; sumZ[cid] = z; cnt[cid] = 1;
        break;
      }
      if (htLo[slot] === lo && htHi[slot] === hi) {
        cid = htVal[slot];
        sumX[cid] += x; sumY[cid] += y; sumZ[cid] += z; cnt[cid]++;
        break;
      }
      slot = (slot + 1) & mask;
    }
    cidOf[i] = cid;
  }

  // Pick the vertex closest to each cell's centroid to avoid shifting silhouettes toward corners.
  const bestV = _bestV, bestD = _bestD;
  for (let c = 0; c < cells; c++) {
    const inv = 1 / cnt[c];
    sumX[c] *= inv; sumY[c] *= inv; sumZ[c] *= inv;
    bestD[c] = 1e30;
  }
  for (let i = 0; i < vCount; i++) {
    const cid = cidOf[i];
    let x, y, z;
    if (pArr) { const o = i * 3; x = pArr[o]; y = pArr[o + 1]; z = pArr[o + 2]; }
    else { x = P.getX(i); y = P.getY(i); z = P.getZ(i); }
    const dx = x - sumX[cid], dy = y - sumY[cid], dz = z - sumZ[cid];
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < bestD[cid]) { bestD[cid] = d2; bestV[cid] = i; }
  }

  const out = _outBuf;
  let oLen = 0;
  if (iArr) {
    for (let t = 0; t < n; t += 3) {
      const a = bestV[cidOf[iArr[t]]], b = bestV[cidOf[iArr[t + 1]]], c = bestV[cidOf[iArr[t + 2]]];
      if (a !== b && b !== c && a !== c) { out[oLen++] = a; out[oLen++] = b; out[oLen++] = c; }
    }
  } else {
    for (let t = 0; t < n; t += 3) {
      const a = bestV[cidOf[t]], b = bestV[cidOf[t + 1]], c = bestV[cidOf[t + 2]];
      if (a !== b && b !== c && a !== c) { out[oLen++] = a; out[oLen++] = b; out[oLen++] = c; }
    }
  }
  return oLen;
}

function searchLod(P, uv, seg, skin, iArr, n, R, cx, cy, cz, want, useUv, hiMul, bestDst) {
  let lo = R / 90, hi = R * hiMul, bestLen = 0, bestDiff = 1e9;
  for (let k = 0; k < 6; k++) {
    const cell = Math.sqrt(lo * hi);
    const len = cluster(P, uv, seg, skin, iArr, n, cell, cx, cy, cz, useUv);
    if (len > 0 && len < n * 0.92) {
      const diff = Math.abs(len / n - want);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestLen = len;
        bestDst.set(_outBuf.subarray(0, len));
      }
    }
    if (len > n * want) lo = cell;
    else { hi = cell; if (len >= n * want * 0.85) break; }
  }
  return bestLen;
}

// The finely cast units (about 3300 triangles instead of 1700, 2026-12-25): a crowd and its shadows must not cost more than before,
// so the light versions keep their old size and a middle one (the old full size) serves the usual height of the camera.
const FINE_TRIS = 2400, OLD_TRIS = 1700;
// Builds [full, visLod, shLod(, midLod)] in one index buffer; null for small meshes (<200 tris).
export function withLod(geo, visWant = 0.42, shWant = 0.25, units = false) {
  let r = DONE.get(geo); if (r !== undefined) return r;
  const P = geo.attributes.position, idx = geo.index, n = idx ? idx.count : P ? P.count : 0;
  r = null; const fine = units && n > FINE_TRIS * 3, less = fine ? OLD_TRIS * 3 / n : 1;
  if (n > 600) {
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    const bs = geo.boundingSphere, R = Math.max(bs.radius, 0.05);
    const cx = bs.center.x, cy = bs.center.y, cz = bs.center.z;
    const iArr = idx ? idx.array : null;
    const uv = geo.attributes.guv || geo.attributes.uv;
    const seg = geo.attributes.iSeg || null;
    const skin = geo.attributes.skinIndex || null;
    ensureIdx(n);
    const vLen = searchLod(P, uv, seg, skin, iArr, n, R, cx, cy, cz, visWant * less, true, 0.35, _bestVis);
    const sLen = searchLod(P, uv, seg, skin, iArr, n, R, cx, cy, cz, shWant * less, false, 0.55, _bestSh);
    let mid = null; if (fine) { const b = new Uint32Array(n), l = searchLod(P, uv, seg, skin, iArr, n, R, cx, cy, cz, less, true, 0.35, b); if (l) mid = b.subarray(0, l); }
    const mLen = mid ? mid.length : 0;
    if (vLen || sLen) {
      const A = new (P.count > 65535 ? Uint32Array : Uint16Array)(n + vLen + sLen + mLen);
      if (iArr) A.set(iArr.subarray(0, n)); else for (let i = 0; i < n; i++) A[i] = i;
      if (vLen) A.set(_bestVis.subarray(0, vLen), n);
      if (sLen) A.set(_bestSh.subarray(0, sLen), n + vLen);
      if (mLen) A.set(mid, n + vLen + sLen);
      r = {
        index: new THREE.BufferAttribute(A, 1),
        full: n,
        visStart: vLen ? n : 0,
        vis: vLen ? vLen : n,
        shStart: sLen ? n + vLen : (vLen ? n : 0),
        sh: sLen ? sLen : (vLen ? vLen : n),
        lod: sLen ? sLen : vLen,
        midStart: n + vLen + sLen, mid: mLen,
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
    g.setDrawRange(far === 1 ? L.midStart : far ? L.visStart : 0, far === 1 ? L.mid : far ? L.vis : L.full);
  };
}

export function pickLod(mesh, L, scale) {
  const px = L.r * scale * LOD.px, far = px < LOD.near ? 2 : L.mid && px < LOD.near * 2.2 ? 1 : 0;
  mesh.userData.far = far;
  mesh.geometry.setDrawRange(far === 1 ? L.midStart : far ? L.visStart : 0, far === 1 ? L.mid : far ? L.vis : L.full);
}
