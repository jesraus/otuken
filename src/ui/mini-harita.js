// Ötüken - the ground of the minimap in the corner, painted once per match in the manner of the big map pictures (owner 2026-12-25:
// "mini map ... daha güzel gözüksün"): soft shores, water that grows deep, lit hills, brown mountains with a white crest, tree crowns.
// Plain numbers on the processor (no shader: building one stops some computers for seconds), about 30 ms, then only a picture is drawn.
const cl = (v, a, b) => (v < a ? a : v > b ? b : v), st = (a, b, v) => { v = cl((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const rgb = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
let noise = null;   // 256 x 256, repeats: four layers of soft noise, 0..1
function fbm() {
  if (noise) return noise;
  const n = new Float32Array(65536); let s = 7;
  for (const [g, a] of [[8, .5], [16, .27], [32, .15], [64, .08]]) {
    const q = new Float32Array(g * g); for (let i = 0; i < q.length; i++) { s = (Math.imul(s, 1103515245) + 12345) >>> 0; q[i] = ((s >>> 12) & 1023) / 1023; }
    const c = 256 / g;
    for (let y = 0; y < 256; y++) { const v = y / c, j = v | 0, w = st(0, 1, v - j), A = j * g, B = ((j + 1) % g) * g; for (let x = 0; x < 256; x++) { const u = x / c, i = u | 0, k = (i + 1) % g, f = st(0, 1, u - i); n[y * 256 + x] += a * ((q[A + i] * (1 - f) + q[A + k] * f) * (1 - w) + (q[B + i] * (1 - f) + q[B + k] * f) * w); } }
  }
  return (noise = n);
}
// box blur, there and back
function soft(m, N, r) {
  const o = new Float32Array(N * N), q = new Float32Array(N * N), k = 1 / (2 * r + 1);
  for (let z = 0; z < N; z++) { let s = 0; for (let i = -r; i <= r; i++) s += m[z * N + cl(i, 0, N - 1)]; for (let x = 0; x < N; x++) { q[z * N + x] = s * k; s += m[z * N + Math.min(N - 1, x + r + 1)] - m[z * N + Math.max(0, x - r)]; } }
  for (let x = 0; x < N; x++) { let s = 0; for (let i = -r; i <= r; i++) s += q[cl(i, 0, N - 1) * N + x]; for (let z = 0; z < N; z++) { o[z * N + x] = s * k; s += q[Math.min(N - 1, z + r + 1) * N + x] - q[Math.max(0, z - r) * N + x]; } }
  return o;
}
// map: the match's map, C: its climate (CLIMATES in renderer.js), S: the side in pixels -> a canvas
export function paintGround(map, C, S) {
  const N = map.size, n = N * N, f = () => new Float32Array(n), wa = f(), de = f(), ro = f(), ea = f(), dk = f(), T = map.tiles, F = fbm();
  for (let i = 0; i < n; i++) { const t = T[i]; if (t === 3 || t === 4) { wa[i] = 1; if (t === 4) de[i] = 1; } else if (t === 5) ro[i] = 1; else if (t === 1) ea[i] = 1; else if (t === 2) ea[i] = .4; else if (t === 6) dk[i] = 1; }
  const W = soft(wa, N, 1), D = soft(de, N, 2), K = soft(ro, N, 1), KK = soft(soft(ro, N, 2), N, 1), E = soft(ea, N, 1), G = soft(dk, N, 1); for (let i = 0; i < n; i++) if (wa[i] && W[i] < .72) W[i] = .72;
  const g1 = rgb(C.grass), g2 = rgb(C.grass2 ?? C.grass), g3 = rgb(C.grass3 ?? C.grass), fo = rgb(C.forest ?? C.grass), sa = rgb(C.sand || 0xc9b283), er = rgb(C.earth || 0x7a6850), sh = rgb(C.shallow), dp = rgb(C.deep), r0 = rgb(C.rock || 0x8b8680), rm = Math.min(1, 118 / Math.max(...r0)), rk = r0.map((v) => v * rm), sn = C.snowy ? .45 : 0;
  const c = document.createElement('canvas'); c.width = c.height = S; const x2 = c.getContext('2d'), im = x2.createImageData(S, S), o = im.data, H = new Float32Array(S * S), R = N / S;
  const X = new Int32Array(S), XF = new Float32Array(S), at = (u) => cl(u, 0, N - 1.001);
  const nz = (u, v) => F[((v & 255) << 8) | (u & 255)], L = [0, 0, 0, 0, 0, 0];   // water, depth, rock, deep in the rock, earth, forest floor
  const M = [W, D, K, KK, E, G], P = M.map(() => new Float32Array(S * S));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const a = x * 440 / S, b = y * 440 / S, u = at((x + .5) * R - .5 + (nz(a * 1.3, b * 1.3) - .5) * 2.2), v = at((y + .5) * R - .5 + (nz(a * 1.3 + 91, b * 1.3 + 47) - .5) * 2.2), i = u | 0, j = v | 0, fx = u - i, fy = v - j, q = j * N + i, p = y * S + x;
    const w0 = (1 - fx) * (1 - fy), w1 = fx * (1 - fy), w2 = (1 - fx) * fy, w3 = fx * fy;
    for (let k = 0; k < 6; k++) { const m = M[k]; P[k][p] = L[k] = m[q] * w0 + m[q + 1] * w1 + m[q + N] * w2 + m[q + N + 1] * w3; }
    const r = Math.abs(2 * nz(a * .9 + 20, b * .9) - 1);
    H[p] = (1 - L[0]) * 1.3 * nz(a * .55, b * .55) + st(.1, .6, L[2] * .55 + L[3] * .6) * (.4 + 4.2 * L[3] * L[3] * (1.15 - r) + .8 * L[3] * nz(a * 4, b * 4)) - L[0] * .3;
  }
  const sc = S / N * .62, sD = new Float32Array(S + 1);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const p = y * S + x, a = x * 440 / S, b = y * 440 / S, h = H[p], hx = H[x ? p - 1 : p] - H[x < S - 1 ? p + 1 : p], hy = H[y ? p - S : p] - H[y < S - 1 ? p + S : p];
    let sd = 0; for (let i = 1; i < 7; i++) { const m = i * 2; if (x < m || y < m) break; const d = H[p - m * S - m] - h - m * .11; if (d > sd) sd = d; }   // the shadow of what stands to the north-west
    const li = cl(1 - (hx + hy) * sc * .5, .5, 1.42) * (1 - .5 * Math.min(1, sd * .8)), fi = nz(a * 5.3, b * 5.3), pt = nz(a * 1.1 + 60, b * 1.1 + 13), bg = nz(a * .5 + 140, b * .5 + 70);
    const we = P[0][p] + (fi - .5) * .10, ro_ = st(.26, .55, P[2][p] * .6 + P[3][p] * .55 + (fi - .5) * .3), top = (h - .9) / 5.6, sno = st(.86, 1, top + (fi - .5) * .35 + sn) * .9;
    const k1 = st(.38, .60, bg), k2 = st(.48, .66, pt) * .6, k3 = Math.min(.85, P[4][p] * .85), k4 = P[5][p] * .55, be = st(.12, .38, we) * (1 - ro_ * .6), dd = st(.05, .95, P[1][p] * .75 + (we - .5) * .5 + (bg - .5) * .5), wt = st(.46, .55, we), foam = st(.48, .53, we) * (1 - st(.56, .66, we)) * st(.4, .55, fi);
    for (let k = 0; k < 3; k++) {
      let v = g1[k] + (g2[k] - g1[k]) * k1; v += (g3[k] - v) * k2; v += (fo[k] - v) * k4; v += (er[k] - v) * k3; v *= .84 + .32 * fi;
      if (ro_ > 0) { let q = er[k] * .62 + (rk[k] - er[k] * .62) * st(.05, .6, top); q *= .72 + .56 * fi; q += ((k === 2 ? 250 : 240) - q) * sno; v += (q - v) * ro_; }
      v *= li; if (be > 0) v += (sa[k] * (.88 + .24 * fi) - v) * be;
      if (wt > 0) { const w = (sh[k] + (dp[k] * 1.12 - sh[k]) * dd) * (.90 + .20 * nz(a * 2, b * 3.4)); v += (w - v) * wt; v += (244 - v) * foam * .6; }
      o[p * 4 + k] = v;
    }
    o[p * 4 + 3] = 255;
  }
  x2.putImageData(im, 0, 0); return c;
}
// the woods lie on a picture of their own, so that a felled one disappears: small round crowns with a shadow. trees: [{x, z}]
export function paintWoods(cv, trees, C, N) {
  const S = cv.width, x = cv.getContext('2d'), k = S / N, r = Math.max(2.2, k * .62), lf = (C.leaf || [0x6aa83c]).concat(C.pine || [0x2f6b3a]), hex = (h, m) => 'rgb(' + rgb(h).map((v) => Math.min(255, v * m | 0)).join() + ')';
  if (!cv._sp || cv._k !== k) {
    cv._k = k; const w = Math.ceil(r * 2.9); cv._w = w;
    cv._sp = lf.map((h) => { const s = document.createElement('canvas'); s.width = s.height = w; const q = s.getContext('2d'), g = q.createRadialGradient(r * .72, r * .68, r * .1, r, r, r); g.addColorStop(0, hex(h, 1.12)); g.addColorStop(.55, hex(h, .74)); g.addColorStop(1, hex(h, .42)); q.fillStyle = 'rgba(8,16,10,.42)'; q.beginPath(); q.arc(r * 1.45, r * 1.5, r * .95, 0, 7); q.fill(); q.fillStyle = g; q.beginPath(); q.arc(r, r, r * .92, 0, 7); q.fill(); return s; });
  }
  x.clearRect(0, 0, S, S); for (const t of trees) x.drawImage(cv._sp[(t.id * 7 + (t.id >> 3)) % cv._sp.length], t.x * k - r, t.z * k - r);
}
