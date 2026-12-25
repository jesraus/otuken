// Ötüken - the Bozkurt finial: a sculpted wolf's head (owner 2026-12-14: "oğuz ve gök çağlarında tepede bozkurt kafası
// var ama kare ve yuvarlaktan ibaret ... oraya gerçek bir kurt kafası istiyorum, göze hitap etmeli").
// Not built from boxes: the head is a signed distance field (a skull, a long snout over an open jaw with fangs, a
// frowning brow, cupped ears laid back a little, cheek ruffs and a maned neck on a mount ring), blended with smooth
// unions and turned into one smooth mesh once (surface nets). Looks toward +z, stands on y = 0 at x = z = 0 and is
// 1.3 units tall; the eye spots (for gems) are in WOLF_EYES. A look only: nothing in the game reads it.
import * as THREE from 'three';

const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
const ssub = (d, s, k) => -smin(-d, s, k);   // d minus s, smooth
// an ellipsoid (centre c, radii r): the usual bound
export function ell(x, y, z, cx, cy, cz, rx, ry, rz) {
  const px = (x - cx) / rx, py = (y - cy) / ry, pz = (z - cz) / rz, k0 = len3(px, py, pz);
  const k1 = len3(px / rx, py / ry, pz / rz);
  return k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -Math.min(rx, ry, rz);
}
// a round cone from a (radius ra) to b (radius rb)
export function rcone(x, y, z, ax, ay, az, bx, by, bz, ra, rb) {
  const px = x - ax, py = y - ay, pz = z - az, dx = bx - ax, dy = by - ay, dz = bz - az;
  const h = Math.max(0, Math.min(1, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)));
  return len3(px - dx * h, py - dy * h, pz - dz * h) - (ra + (rb - ra) * h);
}
// a flat disc (centre y cy, half height hh, radius r)
function disc(x, y, z, cx, cy, cz, r, hh) {
  const dx = Math.hypot(x - cx, z - cz) - r, dy = Math.abs(y - cy) - hh;
  return Math.min(Math.max(dx, dy), 0) + Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
}

export const WOLF_EYES = [[-.118, .842, .395], [.118, .842, .395]];   // (after the head is moved onto its mount, +.12 z)
export const WOLF_H = 1.38;

function wolfSdf(x, y, z) {
  const ax = Math.abs(x);   // (left and right are mirrored)
  // skull and forehead
  let d = ell(x, y, z, 0, .8, 0, .27, .24, .3);
  d = smin(d, ell(x, y, z, 0, .87, .1, .2, .14, .2), .08);
  // the long snout: a stop below the brow, then it narrows to the nose; the nose pad on its tip
  d = smin(d, rcone(x, y, z, 0, .73, .17, 0, .7, .7, .145, .066), .07);
  d = smin(d, ell(x, y, z, 0, .735, .72, .055, .045, .045), .02);
  // the lower jaw, open
  d = smin(d, rcone(x, y, z, 0, .6, .1, 0, .525, .6, .115, .05), .06);
  // the mouth: a gap between the jaws from the cheek to the tip
  d = ssub(d, rcone(ax, y, z, .0, .655, .26, 0, .605, .78, .04, .03), .012);
  // fangs: upper ones down, lower ones up
  d = smin(d, rcone(ax, y, z, .042, .66, .6, .042, .585, .615, .018, .004), .008);
  d = smin(d, rcone(ax, y, z, .036, .565, .54, .036, .628, .55, .015, .004), .008);
  // a frowning brow over the eyes, and the eye sockets
  d = smin(d, rcone(ax, y, z, .045, .905, .3, .19, .935, .2, .038, .03), .04);
  d = ssub(d, len3(ax - .122, y - .842, z - .295) - .048, .015);
  // cheek ruffs swept back into pointed tufts (the wolf's wide face), and the fur under the jaw
  d = smin(d, ell(ax, y, z, .21, .7, -.04, .14, .21, .18), .09);
  d = smin(d, rcone(ax, y, z, .2, .72, -.04, .37, .65, -.23, .11, .03), .06);
  d = smin(d, rcone(ax, y, z, .19, .58, -.02, .33, .47, -.19, .1, .028), .06);
  d = smin(d, ell(x, y, z, 0, .5, -.03, .18, .16, .2), .09);
  // ears: tall, pointed, flattened front to back and laid back a little, each cupped from the front
  {
    const ez = (z + .07) * 1.9 - .07;   // (thin along z)
    let e = rcone(ax, y, ez, .14, .96, -.07, .25, 1.38, -.17, .125, .012) / 1.9;
    const hz = (z + .03) * 1.9 - .07;
    e = ssub(e, rcone(ax, y, hz, .145, 1.0, -.07, .246, 1.34, -.17, .08, .004) / 1.9, .012);
    d = smin(d, e, .05);
  }
  // the neck down to the mount, a mane of fur along its back
  d = smin(d, rcone(x, y, z, 0, .7, -.1, 0, .12, -.12, .19, .16), .1);
  // a serrated mane down the back of the neck: tufts pointing back
  for (let i = 0; i < 4; i++) d = smin(d, rcone(x, y, z, 0, .96 - i * .2, -.2 + i * .015, 0, .87 - i * .2, -.36 + i * .025, .1, .025), .06);
  // the mount: a disc and a raised ring
  d = smin(d, disc(x, y, z, 0, .045, -.12, .2, .045), .03);
  d = smin(d, disc(x, y, z, 0, .115, -.12, .215, .02), .02);
  return d;
}

// surface nets over the box b0..b1: one vertex per cell the surface crosses (the mean of its edge crossings), one quad
// per grid edge the surface crosses; normals from the field's gradient, so the mesh is smooth
const SN_EDGES = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7]);
const _snCv = new Float32Array(8);
export function mesh(f, b0, b1, cell) {
  const nx = Math.ceil((b1[0] - b0[0]) / cell) + 1, ny = Math.ceil((b1[1] - b0[1]) / cell) + 1, nz = Math.ceil((b1[2] - b0[2]) / cell) + 1;
  const nxy = nx * ny, V = new Float32Array(nxy * nz);
  const b0x = b0[0], b0y = b0[1], b0z = b0[2];
  for (let k = 0; k < nz; k++) {
    const z = b0z + k * cell, zk = k * nxy;
    for (let j = 0; j < ny; j++) {
      const y = b0y + j * cell, row = zk + j * nx;
      for (let i = 0; i < nx; i++) V[row + i] = f(b0x + i * cell, y, z);
    }
  }
  const cx = nx - 1, cy = ny - 1, cz = nz - 1, cxy = cx * cy, vid = new Int32Array(cxy * cz).fill(-1), pos = [];
  const cv = _snCv;
  for (let k = 0; k < cz; k++) {
    const zk0 = k * nxy, zk1 = zk0 + nxy, czk = k * cxy;
    for (let j = 0; j < cy; j++) {
      const r00 = zk0 + j * nx, r10 = r00 + nx, r01 = zk1 + j * nx, r11 = r01 + nx, crow = czk + j * cx;
      for (let i = 0; i < cx; i++) {
        cv[0] = V[r00 + i]; cv[1] = V[r00 + i + 1]; cv[2] = V[r10 + i]; cv[3] = V[r10 + i + 1];
        cv[4] = V[r01 + i]; cv[5] = V[r01 + i + 1]; cv[6] = V[r11 + i]; cv[7] = V[r11 + i + 1];
        let neg = 0;
        for (let c = 0; c < 8; c++) if (cv[c] < 0) neg++;
        if (neg === 0 || neg === 8) continue;
        let sx = 0, sy = 0, sz = 0, n = 0;
        for (let e = 0; e < 24; e += 2) {
          const a = SN_EDGES[e], b = SN_EDGES[e + 1], va = cv[a], vb = cv[b];
          if ((va < 0) === (vb < 0)) continue;
          const t = va / (va - vb);
          sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t; n++;
        }
        vid[crow + i] = pos.length / 3;
        pos.push(b0x + (i + sx / n) * cell, b0y + (j + sy / n) * cell, b0z + (k + sz / n) * cell);
      }
    }
  }
  const nor = new Float32Array(pos.length), e = cell * .5;
  for (let v = 0; v < pos.length; v += 3) {
    const x = pos[v], y = pos[v + 1], z = pos[v + 2];
    const gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e), l = len3(gx, gy, gz) || 1;
    nor[v] = gx / l; nor[v + 1] = gy / l; nor[v + 2] = gz / l;
  }
  const idx = [];
  const quad = (a, b, c, d) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    // wind it so its face looks the way the field's gradient does (no per-quad array allocations)
    const a3 = a * 3, b3 = b * 3, c3 = c * 3;
    const ax = pos[a3], ay = pos[a3 + 1], az = pos[a3 + 2];
    const ux = pos[b3] - ax, uy = pos[b3 + 1] - ay, uz = pos[b3 + 2] - az;
    const vx = pos[c3] - ax, vy = pos[c3 + 1] - ay, vz = pos[c3 + 2] - az;
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    const g = fx * (nor[a3] + nor[c3]) + fy * (nor[a3 + 1] + nor[c3 + 1]) + fz * (nor[a3 + 2] + nor[c3 + 2]);
    if (g >= 0) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c);
  };
  for (let k = 0; k < nz; k++) {
    const zk = k * nxy, czk = k * cxy, czk0 = czk - cxy;
    for (let j = 0; j < ny; j++) {
      const row = zk + j * nx, cj = j * cx, cj0 = cj - cx;
      for (let i = 0; i < nx; i++) {
        const v0 = V[row + i] < 0;
        // (the four cells round the edge must all be inside the grid)
        if (i < cx && j > 0 && j < cy && k > 0 && k < cz && (V[row + i + 1] < 0) !== v0) quad(vid[i + cj0 + czk0], vid[i + cj + czk0], vid[i + cj + czk], vid[i + cj0 + czk]);
        if (j < cy && i > 0 && i < cx && k > 0 && k < cz && (V[row + nx + i] < 0) !== v0) quad(vid[i - 1 + cj + czk0], vid[i - 1 + cj + czk], vid[i + cj + czk], vid[i + cj + czk0]);
        if (k < cz && i > 0 && i < cx && j > 0 && j < cy && (V[row + nxy + i] < 0) !== v0) quad(vid[i - 1 + cj0 + czk], vid[i + cj0 + czk], vid[i + cj + czk], vid[i - 1 + cj + czk]);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  g.setIndex(idx);
  return g;
}

const GEO = [null, null];
// the shared head, built on first use: the full one (~5k triangles) for the crowns, a coarser one (lo, ~0.9k) for the
// small heads on the tuğ standards that every Bozkurt Age building carries
export function wolfHeadGeo(lo) {
  const i = lo ? 1 : 0;
  if (!GEO[i]) {
    const g = GEO[i] = mesh(wolfSdf, [-.42, -.03, -.5], [.42, 1.42, .86], lo ? .09 : .038);
    g.translate(0, 0, .12);   // (the mount's centre onto x = z = 0)
    g.computeBoundingBox(); g.computeBoundingSphere();
  }
  return GEO[i];
}
