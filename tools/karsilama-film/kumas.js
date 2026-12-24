// Ötüken - the rider's banner as real cloth (owner 2026-12-24: "bayrak gerçekçi değil"): threads that hold their length, a wind that
// pushes on every little patch of it, three long tongues that whip on their own. Worked out once before the film is drawn: all
// moments of one round lie in a table, and its last second and a half melts into the first, so the round has no seam.
const NX = 72, NY = 31, CUT = .56, HZ = 60, SUB = 5;
export const BOY = 1.34, EN = .56;   // metres (of the model): along the wind, along the lance
const h1 = (x, y, z) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647 ^ 1274126177) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967295 * 2 - 1; };
const sm = (f) => f * f * (3 - 2 * f), mix = (a, b, k) => a + (b - a) * k;
const noise = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = sm(x - i), v = sm(y - j), w = sm(z - k), l = (c) => mix(mix(h1(i, j, c), h1(i + 1, j, c), u), mix(h1(i, j + 1, c), h1(i + 1, j + 1, c), u), v); return mix(l(k), l(k + 1), w); };
// where a thread crossing lies on the flat cloth, 0..1: beyond CUT three tongues that grow narrow (the picture uses the same places)
const tongue = (j) => Math.min(2, Math.floor(j * 3 / NY)), rows = [0, 1, 2].map((t) => { const L = []; for (let j = 0; j < NY; j++) if (tongue(j) === t) L.push(j); return L; });
export function yer(i, j) { const x = i / (NX - 1), t = tongue(j), L = rows[t], s = Math.max(0, (x - CUT) / (1 - CUT)); let y = j / (NY - 1); if (s > 0) { const c = (t + .5) / 3, hw = (1 / 6 - .012 * Math.min(1, s * 12)) * (1 - .80 * s ** 1.25), q = (j - L[0]) / (L.length - 1) * 2 - 1, k = sm(Math.min(1, s * 9)); y = mix(y, c + q * hw, k); } return [x, y]; }
export function kumas(LEN, dashAt) {
  const N = NX * NY, P = new Float32Array(N * 3), O = new Float32Array(N * 3), at = (i, j) => j * NX + i, rest = [];
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const [x, y] = yer(i, j), k = at(i, j) * 3; rest.push([x * BOY, (y - .5) * EN]); P[k] = x * BOY; P[k + 1] = (y - .5) * EN; P[k + 2] = .03 * Math.sin(x * 9 + y * 2) * x; }
  O.set(P);
  const near = (a, b, j0, j1, i) => tongue(j0) === tongue(j1) || i / (NX - 1) < CUT, A = [], B = [], D = [], K = [], tie = (a, b, k) => { A.push(a * 3); B.push(b * 3); K.push(k); D.push(Math.hypot(rest[a][0] - rest[b][0], rest[a][1] - rest[b][1])); };
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    if (i + 1 < NX) tie(at(i, j), at(i + 1, j), 1); if (j + 1 < NY && near(0, 0, j, j + 1, i)) tie(at(i, j), at(i, j + 1), 1);
    if (i + 1 < NX && j + 1 < NY && near(0, 0, j, j + 1, i + 1)) { tie(at(i, j), at(i + 1, j + 1), .35); tie(at(i + 1, j), at(i, j + 1), .35); }
    if (i + 3 < NX) tie(at(i, j), at(i + 3, j), .045); if (j + 3 < NY && near(0, 0, j, j + 3, i)) tie(at(i, j), at(i, j + 3), .06);   // (wool: it will not crease like paper)
  }
  const faces = []; for (let j = 0; j + 1 < NY; j++) for (let i = 0; i + 1 < NX; i++) if (near(0, 0, j, j + 1, i + 1)) { const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1); faces.push(a, b, d, a, d, c); }
  const held = new Set([0, 5, 10, 15, 20, 25, 30].map((j) => at(0, j))), pin = new Uint8Array(N * 3); for (const k of held) pin[k * 3] = 1;
  const M = A.length, F = new Float32Array(N * 3), dt = 1 / HZ / SUB, frames = Math.round(LEN * HZ), PRE = 90, WARM = 360, all = new Float32Array((frames + PRE) * N * 3), cell = BOY * EN / N, mass = .30 * cell;
  for (let f = -WARM - PRE; f < frames; f++) {
    for (let s = 0; s < SUB; s++) {
      const t = (f + s / SUB) / HZ, q = t - dashAt, go = 9.6 + 2.8 * sm(Math.min(1, Math.max(0, q))) * sm(Math.min(1, Math.max(0, (4.8 - q) / 2))) + 1.5 * noise(t * .5, 3, 9), hop = 5 * Math.sin(t * 11.6);
      F.fill(0);
      for (let k = 0; k < faces.length; k += 3) {   // the wind on each patch: only what blows across it counts
        const a = faces[k] * 3, b = faces[k + 1] * 3, c = faces[k + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1e-9, x = P[a], y = P[a + 1], g = x * 2.1 - t * go * .62;
        const wx = go * (1 + .16 * noise(g, y * 2.4, t * .8)), wy = 1.3 * noise(g * 1.2 + 40, y * 2, t) + .9, wz = 3.1 * noise(g * .75, y * 1.5 + 9, t * .9) + 1.6 * noise(g * 2 + 7, y * 3.6, t * 1.6);
        const w = ((wx - (P[a] - O[a]) / dt) * nx + (wy - (P[a + 1] - O[a + 1]) / dt) * ny + (wz - (P[a + 2] - O[a + 2]) / dt) * nz) / l, m = .62 * w * (1 + .10 * Math.abs(w)) / 6;
        for (const p of [a, b, c]) { F[p] += m * nx * 1.15; F[p + 1] += m * ny * 1.15; F[p + 2] += m * nz * 1.15; }
      }
      for (let k = 0; k < N * 3; k += 3) { if (pin[k]) continue; for (let e = 0; e < 3; e++) { const now = P[k + e], acc = F[k + e] / mass + (e === 1 ? -5.0 - hop * .5 : 0) + (e === 0 ? .8 : 0); P[k + e] += Math.max(-.02, Math.min(.02, (now - O[k + e]) * .9965)) + acc * dt * dt; O[k + e] = now; } }
      for (let r = 0; r < 7; r++) for (let c = 0; c < M; c++) { const a = A[c], b = B[c], x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], l = Math.sqrt(x * x + y * y + z * z) || 1e-9, pa = pin[a], pb = pin[b]; if (pa && pb) continue; const g = (l - D[c]) / l * K[c] * (pa || pb ? 1 : .5); if (!pa) { P[a] += x * g; P[a + 1] += y * g; P[a + 2] += z * g; } if (!pb) { P[b] -= x * g; P[b + 1] -= y * g; P[b + 2] -= z * g; } }
    }
    if (f >= -PRE) all.set(P, (f + PRE) * N * 3);
  }
  const put = (t, out) => {   // the cloth at the second t of the round
    t = ((t % LEN) + LEN) % LEN; const x = t * HZ, f = Math.min(frames - 1, Math.floor(x)), k = Math.min(1, x - f), g = Math.min(frames - 1, f + 1), a = (f + PRE) * N * 3, b = (g + PRE) * N * 3;
    for (let i = 0; i < N * 3; i++) out[i] = all[a + i] + (all[b + i] - all[a + i]) * k;
    const e = (x - (frames - PRE)) / PRE; if (e > 0) { const q = sm(Math.min(1, e)), c = Math.max(0, f - frames + PRE) * N * 3, d = Math.min(PRE, f - frames + PRE + 1) * N * 3; for (let i = 0; i < N * 3; i++) out[i] += (all[c + i] + (all[d + i] - all[c + i]) * k - out[i]) * q; }
  };
  const uv = new Float32Array(N * 2); for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const [x, y] = yer(i, j); uv[at(i, j) * 2] = x; uv[at(i, j) * 2 + 1] = y; }
  return { put, uv, faces, N };
}
