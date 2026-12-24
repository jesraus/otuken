// Ötüken - map scripts (owner 2026-12-11: "çık şu fanustan", every map a real landscape). Modelled on how random-map
// scripts work in the classic RTS games (0 A.D. rmgen, AoE random map scripts): start from one base ground, then place
// clumps - lumpy areas grown round a point - and paint each with layered ground types and a smooth height change,
// keeping each kind of clump a set distance from others (tile classes + avoid constraints).
// The script builds a world much larger than the playable map (B tiles on every side), so the land beyond the edge is
// the same landscape running on - the river leaves the map and keeps flowing, the dunes go on - instead of a frame.
// Part of the simulation: seeded integer RNG and dmath only (no Math.sin/cos/hypot/pow), same map on every client.
import { dsin, dcos, dhypot } from './dmath.js';

// tile types (as in game.js): 0 grass, 1 dry ground, 2 sand bank, 3 shallow (ford), 4 deep water, 5 rock, 6 forest
const rngOf = (seed) => {
  let st = (Math.imul(seed | 0, 2654435761) ^ 0x9e3779b9) | 0;
  return () => { st = (st + 0x6d2b79f5) | 0; let t = Math.imul(st ^ (st >>> 15), 1 | st); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};

// two-pass chamfer distance (tiles) from every cell where src[k] is set
function distField(M, src) {
  const D = new Float32Array(M * M), R2 = 1.4142;
  for (let k = 0; k < M * M; k++) D[k] = src[k] ? 0 : 1e9;
  for (let z = 0; z < M; z++) for (let x = 0; x < M; x++) {
    const k = z * M + x; let d = D[k];
    if (x > 0) d = Math.min(d, D[k - 1] + 1);
    if (z > 0) { d = Math.min(d, D[k - M] + 1); if (x > 0) d = Math.min(d, D[k - M - 1] + R2); if (x < M - 1) d = Math.min(d, D[k - M + 1] + R2); }
    D[k] = d;
  }
  for (let z = M - 1; z >= 0; z--) for (let x = M - 1; x >= 0; x--) {
    const k = z * M + x; let d = D[k];
    if (x < M - 1) d = Math.min(d, D[k + 1] + 1);
    if (z < M - 1) { d = Math.min(d, D[k + M] + 1); if (x < M - 1) d = Math.min(d, D[k + M + 1] + R2); if (x > 0) d = Math.min(d, D[k + M - 1] + R2); }
    D[k] = d;
  }
  return D;
}

// the little rmgen: a world of M x M tiles (the map sits at B..B+N), tile heights, ground types and tile classes
class World {
  constructor(N, B, seed, h0, t0) {
    this.N = N; this.B = B; const M = (this.M = N + 2 * B);
    this.h = new Float32Array(M * M).fill(h0); this.t = new Uint8Array(M * M).fill(t0);
    this.cls = {}; this.dist = {}; this.rnd = rngOf(seed);
    this.stamp = new Int32Array(M * M); this.gen = 0; this.ed = new Float32Array(M * M);
  }
  c(name) { return this.cls[name] || (this.cls[name] = new Uint8Array(this.M * this.M)); }
  mark(cells, name) { const c = this.c(name); for (const k of cells) c[k] = 1; this.dist[name] = null; }
  distTo(name) { return this.dist[name] || (this.dist[name] = distField(this.M, this.c(name))); }
  inMap(k) { const M = this.M, x = k % M, z = (k / M) | 0, B = this.B; return x >= B && z >= B && x < B + this.N && z < B + this.N; }
  // every cell at least d from each avoided class; `need` classes must hold every cell
  fits(cells, avoid, need) {
    if (!cells.length) return false;
    if (!cells.length) return false;
    for (const n in avoid || {}) { const D = this.distTo(n), d = avoid[n]; for (const k of cells) if (D[k] < d) return false; }
    for (const n of need || []) { const c = this.c(n); for (const k of cells) if (!c[k]) return false; }
    return true;
  }
  // 0 A.D.'s ClumpPlacer: rays from the centre out to a radius that wanders round the perimeter (random control
  // values, cubic-interpolated; more control points when less smooth), wobbling by (1 - coherence)
  clump(cx, cz, size, coherence, smoothness) {
    const M = this.M, rnd = this.rnd, out = [], st = this.stamp, g = ++this.gen;
    const radius = Math.sqrt(size / 3.14159265), perim = 4 * radius * 2 * 3.14159265, ip = Math.ceil(perim);
    let cp = 1 + Math.floor(1 / Math.max(smoothness, 1 / ip)); if (cp > radius * 2 * 3.14159265) cp = Math.floor(radius * 2 * 3.14159265) + 1;
    const cc = new Float32Array(cp + 1), cv = new Float32Array(cp + 1);
    for (let i = 0; i < cp; i++) { cc[i] = i * perim / cp; cv[i] = rnd() * 2; }
    const cub = (t, a, b, c2, d) => { const t2 = t * t, t3 = t2 * t; return b + 0.5 * t * (c2 - a + t * (2 * a - 5 * b + 4 * c2 - d + t * (3 * (b - c2) + d - a))); };
    let c = 0, looped = 0;
    const px = Math.round(cx), pz = Math.round(cz);
    for (let i = 0; i < ip; i++) {
      if (cc[(c + 1) % cp] < i && !looped) { c = (c + 1) % cp; if (c === cp - 1) looped = 1; }
      const nz = cub((i - cc[c]) / ((looped ? perim : cc[(c + 1) % cp]) - cc[c]), cv[(c + cp - 1) % cp], cv[c], cv[(c + 1) % cp], cv[(c + 2) % cp]);
      const an = -2 * 3.14159265 * i / perim, ux = -dsin(an), uz = dcos(an), steps = Math.ceil(radius * (1 + (1 - coherence) * nz));
      let x = px, z = pz;
      for (let r = 0; r < steps; r++) { const X = Math.floor(x), Z = Math.floor(z); if (X >= 1 && Z >= 1 && X < M - 1 && Z < M - 1) { const k = Z * M + X; if (st[k] !== g) { st[k] = g; out.push(k); } } x += ux; z += uz; }
    }
    return out;
  }
  // 0 A.D.'s ChainPlacer: a chain of discs, each centred on the edge of what is already there
  chain(cx, cz, minR, maxR, circles) {
    const M = this.M, rnd = this.rnd, st = this.stamp, g = ++this.gen, out = [];
    let edges = [Math.round(cz) * M + Math.round(cx)];
    const isEdge = (k) => st[k - 1] !== g || st[k + 1] !== g || st[k - M] !== g || st[k + M] !== g;
    for (let i = 0; i < circles && edges.length; i++) {
      const e = edges[(rnd() * edges.length) | 0], ex = e % M, ez = (e / M) | 0, r = minR + ((rnd() * (maxR - minR + 1)) | 0), r2 = r * r, add = [];
      for (let z = ez - r; z <= ez + r; z++) for (let x = ex - r; x <= ex + r; x++) {
        if (x < 1 || z < 1 || x >= M - 1 || z >= M - 1 || (x - ex) * (x - ex) + (z - ez) * (z - ez) >= r2) continue;
        const k = z * M + x; if (st[k] !== g) { st[k] = g; out.push(k); add.push(k); }
      }
      edges = edges.filter(isEdge); for (const k of add) if (isEdge(k)) edges.push(k);
    }
    return out;
  }
  // paint an area: ground types in layers from its edge inward, a height set (h) or raised (add) easing in over
  // `blend` tiles from the edge, and a tile class
  paint(cells, o) {
    const M = this.M, st = this.stamp, ed = this.ed, g = ++this.gen, q = [];
    for (const k of cells) st[k] = g;
    for (const k of cells) { const x = k % M, z = (k / M) | 0; const edge = x < 1 || z < 1 || x >= M - 1 || z >= M - 1 || st[k - 1] !== g || st[k + 1] !== g || st[k - M] !== g || st[k + M] !== g; ed[k] = edge ? 1 : 1e9; if (edge) q.push(k); }
    for (let i = 0; i < q.length; i++) { const k = q[i], d = ed[k] + 1; for (const j of [k - 1, k + 1, k - M, k + M]) if (st[j] === g && ed[j] > d) { ed[j] = d; q.push(j); } }
    for (const k of cells) {
      const d = ed[k];
      if (o.layers) { let cum = 0, t = o.t; for (const [lt, lw] of o.layers) { cum += lw; if (d <= cum) { t = lt; break; } } if (t != null) this.t[k] = t; }
      else if (o.t != null) this.t[k] = o.t;
    }
    if (o.h != null || o.add) {
      const nh = new Map(), H = this.h, rnd = this.rnd;
      for (const k of cells) { const d = ed[k]; const a = o.blend && d <= o.blend ? (d - 1) / o.blend : 1; nh.set(k, (o.add ? H[k] : (1 - a) * H[k]) + a * (o.add || o.h) + (o.rand ? (rnd() - 0.5) * o.rand : 0)); }
      const ring = new Set(); for (const k of cells) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) ring.add(k + dz * M + dx);
      const res = [];
      for (const k of ring) {
        // (2026-12-14) the world's own border rows AND columns are left alone: at x = 0 / M - 1 the 3x3 reached
        // round into the next row, and at the corners past the array (H[-1], H[M * M] -> NaN, then smeared by the
        // later smoothing into the hills beyond the map's edge). 96 tiles out of the map: its own heights never change
        const kx = k % M; if (k < M || k >= M * M - M || kx === 0 || kx === M - 1) continue;
        let sum = 0, n = 0; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const j = k + dz * M + dx; sum += nh.has(j) ? nh.get(j) : H[j]; n++; }
        res.push(k, ((nh.has(k) ? nh.get(k) : H[k]) + sum / n) / 2);
      }
      for (let i = 0; i < res.length; i += 2) { const k = res[i]; if (this.t[k] === 4 && !nh.has(k)) continue; H[k] = res[i + 1]; }
    }
    if (o.cls) this.mark(cells, o.cls);
  }
  // place up to n areas: where() picks a centre, size() a size; tries until each fits
  areas(n, tries, where, size, coh, smooth, o, avoid, need) {
    let put = 0;
    for (let k = 0; k < tries && put < n; k++) {
      const p = where(); if (!p) continue;
      const cells = o.chain ? this.chain(p[0], p[1], o.chain[0], o.chain[1], o.chain[2] + ((this.rnd() * (o.chain[3] || 0)) | 0)) : this.clump(p[0], p[1], size(), coh, smooth);
      if (!this.fits(cells, avoid, need)) continue;
      this.paint(cells, o); put++;
    }
    return put;
  }
}

// tile heights -> vertex heights over the whole world (a vertex touching water takes the lowest, shores stay under)
function vertices(W) {
  const M = W.M, MV = M + 1, hv = new Float32Array(MV * MV), TH = W.h, TT = W.t;
  for (let vz = 0; vz < MV; vz++) for (let vx = 0; vx < MV; vx++) {
    let s = 0, n = 0, lo = 99, wet = false;
    for (let dz = -1; dz <= 0; dz++) for (let dx = -1; dx <= 0; dx++) {
      const x = vx + dx, z = vz + dz; if (x < 0 || z < 0 || x >= M || z >= M) continue;
      const k = z * M + x, h = TH[k]; s += h; n++; if (h < lo) lo = h; if (TT[k] === 3 || TT[k] === 4) wet = true;
    }
    hv[vz * MV + vx] = wet ? lo : s / n;
  }
  return hv;
}

// (owner 2026-12-24: "sular bazı yerlerde kurak kalmış") a water tile lies under water with all four corners: thin rivers and
// lake shores were painted as water while the ground between them stood dry above the waterline
function wet(W, hv) {
  const M = W.M, MV = M + 1;
  for (let k = 0; k < M * M; k++) {
    const t = W.t[k]; if (t !== 3 && t !== 4) continue;
    const top = t === 4 ? -0.5 : -0.3, v = ((k / M) | 0) * MV + k % M;
    for (const c of [v, v + 1, v + MV, v + MV + 1]) if (hv[c] > top) hv[c] = top;
  }
  return hv;
}

// Nile Valley: one great river across the desert from horizon to horizon, its green floodplain with palm groves and
// fords, dune seas, flat-topped mesas and escarpments, palm oases; far out, the mesas grow into a broken plateau
export function scriptNile({ N, V, seed, starts, heights, tiles }) {
  const B = 96, W = new World(N, B, seed + 9001, 1.1, 1), M = W.M, rnd = W.rnd;
  const S = starts.map(s => [s[0] + B, s[1] + B]);
  const anyIn = () => [B + 3 + rnd() * (N - 6), B + 3 + rnd() * (N - 6)];
  const anyOut = () => { for (let k = 0; k < 20; k++) { const x = 2 + rnd() * (M - 4), z = 2 + rnd() * (M - 4); if (x < B - 6 || z < B - 6 || x > B + N + 6 || z > B + N + 6) return [x, z]; } return null; };
  const anyW = () => [2 + rnd() * (M - 4), 2 + rnd() * (M - 4)];

  // town grounds are claimed first: nothing large may come near them
  for (const s of S) W.mark(W.clump(s[0], s[1], 3.1416 * 19 * 19, 1, 1), 'player');

  // 1. the river: a drifting walk right across the world on either axis, the try that keeps farthest from the towns
  let best = null, bestD = -1, bestAx = true;
  for (let tr = 0; tr < 40 && bestD < 26; tr++) {
    const ax = rnd() < 0.5, pts = []; let c = B + N * (0.32 + rnd() * 0.36), drift = (rnd() - 0.5) * 0.5, md = 1e9;
    for (let m = 0; m < M; m++) {
      drift += (rnd() - 0.5) * 0.2; drift *= 0.97; c += drift;
      const lo = m > B - 10 && m < B + N + 10 ? B + N * 0.16 : 8, hi = m > B - 10 && m < B + N + 10 ? B + N * 0.84 : M - 8;
      if (c < lo) { c = lo; drift = Math.abs(drift) * 0.5; } if (c > hi) { c = hi; drift = -Math.abs(drift) * 0.5; }
      const x = ax ? m : c, z = ax ? c : m; pts.push([x, z]);
      for (const s of S) md = Math.min(md, dhypot(x - s[0], z - s[1]));
    }
    if (md > bestD) { bestD = md; best = pts; bestAx = ax; }
  }
  const line = new Uint8Array(M * M);
  for (const [x, z] of best) line[(z | 0) * M + (x | 0)] = 1;
  const D = distField(M, line);
  const wA = 2.2 + rnd() * 1.2;
  for (let k = 0; k < M * M; k++) {
    const x = k % M, z = (k / M) | 0, d = D[k];
    // its width breathes along the way; the floodplain is broad here, a thin ribbon there
    const w = wA + dsin(((bestAx ? x : z) * 0.045) + 1.3) * 0.8, band = 6 + (dsin((bestAx ? x : z) * 0.021 + 0.7) * 0.5 + 0.5) * 12;
    if (d <= w) { W.t[k] = 4; W.h[k] = -0.95; }
    else if (d <= w + 1.4) { W.t[k] = 2; W.h[k] = 0.25; }
    else if (d <= w + band) { W.t[k] = 0; W.h[k] = 0.45 + (d - w) / band * 0.35; }
  }
  { const wc = [], gc = []; for (let k = 0; k < M * M; k++) { if (W.t[k] === 4) wc.push(k); else if (W.t[k] === 0) gc.push(k); } W.mark(wc, 'water'); W.mark(gc, 'green'); }
  // ragged floodplain edge: green tongues reaching into the sand
  { const GD = W.distTo('green'); W.areas(Math.round(M * M / 900), Math.round(M * M / 60), () => { const p = anyW(), d = GD[(p[1] | 0) * M + (p[0] | 0)]; return d > 0.5 && d < 3 ? p : null; }, () => 20 + rnd() * 70, 0.35, 0.5, { t: 0, h: 0.8, blend: 2, cls: 'green' }, { water: 3 }, []); }
  // fords inside the map, about every 30 tiles of river, so every bank can be reached
  { let last = -99; best.forEach(([x, z], i) => { if (i - last < 30 || x < B + 4 || z < B + 4 || x > B + N - 4 || z > B + N - 4) return; last = i; const cells = W.clump(x, z, 3.1416 * (wA + 2) * (wA + 2), 0.8, 1); W.paint(cells.filter(k => W.t[k] === 4 || W.t[k] === 2), { t: 3, h: -0.15, cls: 'ford' }); }); }

  // 2. the lie of the land, as 0 A.D. shapes it: bumps everywhere (createBumps: chains of 1..5-tile discs, +0.5),
  // long dune swells in the sand (bigger chains), all easing in over 2-4 tiles
  W.areas(Math.round(M * M / 450), Math.round(M * M / 60), anyW, null, 0, 0, { chain: [1, 5, 2, 4], add: 0.5, blend: 2 }, { water: 3, player: 15 }, []);
  W.areas(Math.round(M * M / 1300), Math.round(M * M / 60), anyW, null, 0, 0, { chain: [3, 7, 8, 10], add: 0.9, blend: 4, rand: 0.2, cls: 'dune' }, { water: 9, green: 4, player: 19 }, []);

  // 3. mesas (createHills: chains of discs set to one height, a rock top on a walkable skirt); out past the edge, a
  // broken plateau and taller ranges frame the horizon
  W.areas(4 + ((rnd() * 4) | 0), 900, anyIn, null, 0, 0, { chain: [1, 5, 14, 14], h: 4.4, blend: 2, t: 5, layers: [[1, 2]], cls: 'mesa' }, { player: 26, water: 15, green: 6, mesa: 14 }, []);
  W.areas(Math.round(M * M / 2600), Math.round(M * M / 80), anyOut, null, 0, 0, { chain: [2, 8, 20, 30], h: 5.5 + rnd() * 3, blend: 3, t: 5, layers: [[1, 3]], cls: 'mesa' }, { water: 12, green: 5, mesa: 4 }, []);
  W.areas(Math.round(M * M / 9000), Math.round(M * M / 200), anyOut, null, 0, 0, { chain: [4, 12, 25, 25], h: 9 + rnd() * 4, blend: 6, rand: 0.6, t: 5, layers: [[1, 4]], cls: 'mesa' }, { water: 16, green: 8, mesa: 2 }, []);

  // 4. oases: a green ring with palms round a pond, deep in the sand
  const oases = [];
  W.areas(1 + ((rnd() * 3) | 0) + Math.round(M * M / 30000), 900, anyW, () => 160 + rnd() * 160, 0.6, 0.7, { t: 0, h: 0.9, blend: 3, cls: 'oasis' }, { water: 24, green: 18, player: 22, mesa: 8, oasis: 30 }, []);
  { const oc = W.c('oasis'), seen = new Uint8Array(M * M); for (let k = 0; k < M * M; k++) if (oc[k] && !seen[k]) { let sx = 0, sz = 0, n = 0; const q = [k]; seen[k] = 1; for (let i = 0; i < q.length; i++) { const j = q[i]; sx += j % M; sz += (j / M) | 0; n++; for (const nb of [j - 1, j + 1, j - M, j + M]) if (oc[nb] && !seen[nb]) { seen[nb] = 1; q.push(nb); } } oases.push([sx / n + 0.5, sz / n + 0.5]); } }
  for (const [x, z] of oases) {
    W.paint(W.clump(x, z, 18 + rnd() * 20, 0.7, 0.8), { t: 4, h: -0.6, blend: 1.5, layers: [[2, 1], [3, 1]], cls: 'water' });
    W.areas(3, 40, () => [x + (rnd() - 0.5) * 14, z + (rnd() - 0.5) * 14], () => 8 + rnd() * 16, 0.5, 0.5, { t: 6, cls: 'forest' }, { water: 1.5, player: 18, forest: 1 }, ['oasis']);
  }

  // 5. palm groves along the floodplain
  W.areas(Math.round(M * M / 1500), Math.round(M * M / 40), anyW, () => 10 + rnd() * 40, 0.45, 0.5, { t: 6, cls: 'forest' }, { water: 2.5, player: 19, mesa: 3, forest: 3 }, ['green']);

  // 6. rock outcrops and scrub in the sand (small, stones to steer round)
  W.areas(Math.round(M * M / 2500), Math.round(M * M / 100), anyW, () => 3 + rnd() * 9, 0.6, 0.5, { t: 5, add: 0.9, blend: 1.5 }, { water: 8, green: 4, player: 20, mesa: 4 }, []);

  // 7. town grounds: flat and open (no rock, wood or water) within 14, easing into the land up to 22
  for (const s of S) for (let z = Math.floor(s[1] - 23); z < s[1] + 23; z++) for (let x = Math.floor(s[0] - 23); x < s[0] + 23; x++) {
    const k = z * M + x, d = dhypot(x + 0.5 - s[0], z + 0.5 - s[1]); if (d > 22) continue;
    if (d < 14 && W.t[k] !== 0) W.t[k] = 1;
    let t = Math.max(0, Math.min(1, (d - 13) / 9)); t = t * t * (3 - 2 * t); W.h[k] = 1.1 + (W.h[k] - 1.1) * t;
  }

  // out: the playable window into the world, and the whole world for the view beyond the edge
  const hv = wet(W, vertices(W)), MV = M + 1;
  for (let vz = 0; vz < V; vz++) for (let vx = 0; vx < V; vx++) heights[vz * V + vx] = hv[(vz + B) * MV + vx + B];
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) tiles[z * N + x] = W.t[(z + B) * M + x + B];
  return { B, M, hv, t: W.t };
}

// 0 A.D.'s createMountain: a chain of discs, each raising a dome (2/3 h (sin(2pi/3 (3/4 - d/r)) + 0.5)), the larger
// the disc the higher; overlapping domes keep the highest - a ridge of rounded summits with long slopes
function mountain(W, x, z, maxH, minR, maxR, circles, avoid) {
  const M = W.M, rnd = W.rnd, cells = W.chain(x, z, minR, maxR, 1), circ = [];
  if (!W.fits(cells, avoid)) return false;
  let edges = [[Math.round(x), Math.round(z)]];
  for (let i = 0; i < circles; i++) {
    const [cx, cz] = edges[(rnd() * edges.length) | 0], r = minR + ((rnd() * (maxR - minR + 1)) | 0);
    const disc = []; for (let zz = cz - r; zz <= cz + r; zz++) for (let xx = cx - r; xx <= cx + r; xx++) if (xx > 0 && zz > 0 && xx < M - 1 && zz < M - 1 && (xx - cx) * (xx - cx) + (zz - cz) * (zz - cz) <= r * r) disc.push(zz * M + xx);
    if (!W.fits(disc, avoid)) continue;
    circ.push([cx, cz, r]);
    const a = (rnd() * 6.283), d = r * (0.6 + rnd() * 0.5); edges.push([Math.round(cx + dcos(a) * d), Math.round(cz + dsin(a) * d)]);
  }
  if (!circ.length) return false;
  const all = [];
  for (const [cx, cz, r] of circ) {
    const ch = r / maxR * maxH * (0.8 + rnd() * 0.4);
    for (let zz = cz - r; zz <= cz + r; zz++) for (let xx = cx - r; xx <= cx + r; xx++) {
      if (xx < 1 || zz < 1 || xx >= M - 1 || zz >= M - 1) continue;
      const d = dhypot(xx - cx, zz - cz); if (d > r) continue;
      const k = zz * M + xx, bell = 0.5 + 0.5 * dcos(3.14159265 * d / r), nh = W.base + rnd() * 0.15 + ch * bell * bell * (3 - 2 * bell);   // (owner 2026-12-11: no spikes - a smooth bell, long gentle foot)
      if (W.h[k] < nh) W.h[k] = nh; else if (W.h[k] < nh + 1) W.h[k] = nh + 1;
      all.push(k);
    }
  }
  W.mark(all, 'mountain');
  return true;
}

// a winding river right across the world: a meandering walk, the try that keeps farthest from the towns
function riverPath(W, S, wiggle) {
  const M = W.M, B = W.B, N = W.N, rnd = W.rnd; let best = null, bestD = -1;
  for (let tr = 0; tr < 40 && bestD < 26; tr++) {
    const ax = rnd() < 0.5, pts = []; let c = B + N * (0.3 + rnd() * 0.4), dir = (rnd() - 0.5) * 0.8, md = 1e9;
    for (let m = 0; m < M; m++) {
      dir += (rnd() - 0.5) * wiggle; dir = Math.max(-1.1, Math.min(1.1, dir)); c += dir;
      if (c < B + N * 0.12 && m > B - 20 && m < B + N + 20) dir += 0.15; if (c > B + N * 0.88 && m > B - 20 && m < B + N + 20) dir -= 0.15;
      c = Math.max(6, Math.min(M - 6, c));
      const x = ax ? m : c, z = ax ? c : m; pts.push([x, z]);
      for (const s of S) md = Math.min(md, dhypot(x - s[0], z - s[1]));
    }
    if (md > bestD) { bestD = md; best = pts; }
  }
  return best;
}

// What each map type is built from; every other choice is rolled per game (the mood below)
const LAYOUT = {
  river: { river: 1, mt: [1, 3] },
  valley: { river: 1, mt: [3, 5], hill: 1.4 },
  continent: { sea: 'out', mt: [1, 3] },
  inlandsea: { sea: 'in', mt: [1, 3] },
  islands: { sea: 'all', mt: [0, 2] },
  // (owner 2026-12-23) far more water than land: the home islands and many islets round a wide open sea, the Kraken in its middle
  kraken: { sea: 'all', open: 1, mt: [0, 1], hill: 0.8 },
  highlands: { mt: [10, 14], hill: 1.8, lakes: 2, riverP: 0.3 },   // (2026-12-14: "Dağ: çok" - was [4, 7], 2-6 % mountain, as much as the other maps; the count grows with the map, below)
  plains: { mt: [0, 1], hill: 0.5, lakes: 1, riverP: 0.4 },
  // (owner 2026-12-22: "dağlık bir harita olsun") long ranges with passes; a green valley shut in by a ring of mountains
  mountains: { ranges: 1, hill: 0.7, lakes: 0 },
  ergenekon: { ring: 1, hill: 0.6, lakes: 0 },
};

// The two mountainous maps. R holds how far the mountains stand above the land (rock where it is over ROCK), so a pass
// is simply a place where R is scaled down. Every range leaves the towns free (its foot ends 20 tiles from a start) and
// afterwards every start must reach every other through ways at least 7 tiles wide; where one is missing it is cut.
const ROCK = 3;
function highRanges(W, S, L) {
  const M = W.M, B = W.B, N = W.N, rnd = W.rnd, R = new Float32Array(M * M), foot = new Uint8Array(M * M), cuts = [];
  const rr = (a, b) => a + rnd() * (b - a), noise = (cell) => {
    const n = Math.ceil(M / cell) + 2, v = new Float32Array(n * n); for (let i = 0; i < n * n; i++) v[i] = rnd();
    return (x, z) => { const gx = Math.max(0, Math.min(M - 1, x)) / cell, gz = Math.max(0, Math.min(M - 1, z)) / cell, ix = gx | 0, iz = gz | 0, k = iz * n + ix; let u = gx - ix, w = gz - iz; u = u * u * (3 - 2 * u); w = w * w * (3 - 2 * w); return (v[k] + (v[k + 1] - v[k]) * u) * (1 - w) + (v[k + n] + (v[k + n + 1] - v[k + n]) * u) * w; };
  };
  const crag = noise(7), bulk = noise(23), town = (x, z) => { let d = 1e9; for (const s of S) d = Math.min(d, dhypot(x - s[0], z - s[1])); return d; };
  // one range along pts [[x, z], ...] (about a tile apart): w its half width with the foot, h the height of its crest
  const range = (pts, w, h) => {
    for (let i = 0; i < pts.length; i++) {
      const x = pts[i][0], z = pts[i][1], end = Math.min(1, (Math.min(i, pts.length - 1 - i) + 3) / 14), b = bulk(x, z);
      const r = Math.min(w * (0.72 + 0.5 * b) * (0.55 + 0.45 * end), town(x, z) - 20); if (r < 5) continue;
      const top = h * (0.7 + 0.55 * b) * (0.35 + 0.65 * end) * Math.min(1, r / 9), a = Math.ceil(r);
      for (let zz = Math.max(1, Math.floor(z) - a); zz <= z + a && zz < M - 1; zz++) for (let xx = Math.max(1, Math.floor(x) - a); xx <= x + a && xx < M - 1; xx++) {
        const u = dhypot(xx - x, zz - z) / r; if (u >= 1) continue;
        const k = zz * M + xx, q = 1 - u, v = top * q * (0.45 + 0.55 * q) * (0.82 + 0.36 * crag(xx, zz));
        if (v > R[k]) R[k] = v; foot[k] = 1;
      }
    }
  };
  // a pass over the crest at p, the range running along (ux, uz): half its width, reach across; its sides are uneven
  const cut = (x, z, ux, uz, half, reach) => cuts.push([x, z, ux, uz, half, reach]);
  const applyCuts = () => {
    for (const [x, z, ux, uz, half, reach] of cuts) { const a = Math.ceil(reach + half + 7);
      for (let zz = Math.max(1, Math.floor(z) - a); zz <= z + a && zz < M - 1; zz++) for (let xx = Math.max(1, Math.floor(x) - a); xx <= x + a && xx < M - 1; xx++) {
        const al = Math.abs((xx - x) * ux + (zz - z) * uz), ac = Math.abs((zz - z) * ux - (xx - x) * uz); if (ac > reach || al > half + 6) continue;
        let t = Math.max(0, Math.min(1, (al - half + (crag(xx + 5, zz + 3) - 0.5) * 3) / 4.5)); t = t * t * (3 - 2 * t); R[zz * M + xx] = Math.min(R[zz * M + xx], 0.9 + (R[zz * M + xx] - 0.9) * t); } }
  };
  const share = () => { let n = 0; for (let z = B; z < B + N; z++) for (let x = B; x < B + N; x++) if (R[z * M + x] > ROCK) n++; return n / (N * N); };
  const inside = (x, z, m) => x >= B + m && z >= B + m && x < B + N - m && z < B + N - m;
  const crest = [];   // points of the ranges inside the map with their direction: spurs branch off here
  const c0 = M / 2;
  if (L.ring) {
    // the ring: round the middle, inside the towns, one gate towards every town and one more in the widest gap
    const cx = c0 + rr(-3, 3), cz = c0 + rr(-3, 3), n = 360, p1 = rnd() * 6.2832, p2 = rnd() * 6.2832, near = S.length ? Math.min(...S.map(s => dhypot(s[0] - cx, s[1] - cz))) : N * 0.4;
    const w = Math.max(9, Math.min(15, N * 0.055)), rad = Math.max(w + 7, Math.min(N * 0.25, near - 20 - w * 0.8)), pts = [];
    const at = (a) => { const r = rad * (1 + 0.07 * dsin(a * 3 + p1) + 0.05 * dsin(a * 5 + p2)); return [cx + dcos(a) * r, cz + dsin(a) * r]; };
    for (let i = 0; i <= n; i++) pts.push(at(i / n * 6.2832));
    for (let i = 0; i < pts.length; i += 1) { const p = pts[i]; crest.push([p[0], p[1], -(p[1] - cz) / rad, (p[0] - cx) / rad]); }
    range(pts.concat(pts.slice(0, 20)), w, 10.5);
    // (the angle of a town without atan2: the ring point nearest to it)
    const gate = S.map(s => { let b = 0, bd = 1e9; for (let i = 0; i < n; i++) { const d = dhypot(pts[i][0] - s[0], pts[i][1] - s[1]); if (d < bd) { bd = d; b = i; } } return b; }).sort((a, b) => a - b);
    let gi = 0, gw = -1; for (let i = 0; i < gate.length; i++) { const g = i + 1 < gate.length ? gate[i + 1] - gate[i] : gate[0] + n - gate[i]; if (g > gw) { gw = g; gi = gate[i] + (g >> 1); } }
    gate.push(gi % n);
    for (const g of gate) { const p = pts[g], q = pts[(g + 2) % n], o = pts[(g + n - 2) % n], d = dhypot(q[0] - o[0], q[1] - o[1]) || 1; cut(p[0], p[1], (q[0] - o[0]) / d, (q[1] - o[1]) / d, 3.4, w + 4); }
    W.valley = [cx, cz, rad - w * 0.7];
  } else {
    // the ranges: side by side across the whole world, winding, bending round the towns
    const a0 = rnd() * 3.1416, ux = dcos(a0), uz = dsin(a0), count = Math.max(2, Math.round(N / 78)), gap = N / count;
    for (let i = 0; i < count; i++) {
      const off = (i - (count - 1) / 2) * gap + rr(-0.16, 0.16) * gap, f1 = rr(0.018, 0.032), f2 = rr(0.05, 0.075), p1 = rnd() * 6.2832, p2 = rnd() * 6.2832, a1 = rr(0.14, 0.26) * gap, a2 = rr(3, 6), pts = [];
      for (let t = -M * 0.72; t <= M * 0.72; t += 1) {
        let v = off + a1 * dsin(t * f1 + p1) + a2 * dsin(t * f2 + p2);
        for (const s of S) { const st = (s[0] - c0) * ux + (s[1] - c0) * uz, sv = -(s[0] - c0) * uz + (s[1] - c0) * ux, dt = Math.abs(t - st); if (dt > 52) continue; let k = 1 - dt / 52; k = k * k * (3 - 2 * k); const dv = v - sv, want = 37; if (Math.abs(dv) < want) v += ((dv < 0 ? -want : want) - dv) * k; }
        const x = c0 + ux * t - uz * v, z = c0 + uz * t + ux * v; if (x > 2 && z > 2 && x < M - 3 && z < M - 3) pts.push([x, z]);
      }
      const w = rr(13, 16); range(pts, w, rr(10, 13));
      const ins = []; for (let j = 3; j < pts.length - 3; j++) if (inside(pts[j][0], pts[j][1], 4)) { const p = pts[j + 3], q = pts[j - 3], d = dhypot(p[0] - q[0], p[1] - q[1]) || 1; ins.push([pts[j][0], pts[j][1], (p[0] - q[0]) / d, (p[1] - q[1]) / d]); }
      for (const p of ins) crest.push(p);
      // passes: about every 75 tiles, never closer than 12 to the map's edge
      const np = Math.max(1, Math.round(ins.length / 75)); for (let j = 0; j < np; j++) { const p = ins[Math.max(12, Math.min(ins.length - 13, Math.round((j + 0.5 + rr(-0.25, 0.25)) / np * ins.length)))]; if (p) cut(p[0], p[1], p[2], p[3], rr(3.2, 4.4), w + 6); }
    }
  }
  // spurs off the ranges and short ranges of their own, until enough of the map is mountain
  const goal = L.ring ? rr(0.15, 0.19) : rr(0.2, 0.25);
  for (let t = 0; t < 160 && crest.length && share() < goal; t++) {
    let x, z, ux, uz, len = rr(22, 30 + N * 0.12);
    if (rnd() < (L.ring ? 0.25 : 0.6)) { const c = crest[(rnd() * crest.length) | 0], s = rnd() < 0.5 ? -1 : 1, k = rr(-0.5, 0.5), out = L.ring ? 1 : s; x = c[0]; z = c[1]; ux = c[3] * out + c[2] * k; uz = -c[2] * out + c[3] * k; }
    else { x = B + rnd() * N; z = B + rnd() * N; const a = rnd() * 6.2832; ux = dcos(a); uz = dsin(a); if (W.valley && dhypot(x - W.valley[0], z - W.valley[1]) < W.valley[2] + 26) continue; }
    const bend = rr(-0.03, 0.03), pts = []; const d0 = dhypot(ux, uz) || 1; ux /= d0; uz /= d0;
    for (let i = 0; i < len; i++) { pts.push([x, z]); const nx = ux - uz * bend, nz = uz + ux * bend, d = dhypot(nx, nz); ux = nx / d; uz = nz / d; x += ux; z += uz; if (x < 3 || z < 3 || x > M - 4 || z > M - 4 || town(x, z) < 27 || (W.valley && dhypot(x - W.valley[0], z - W.valley[1]) < W.valley[2] + 6)) break; }
    if (pts.length < 14) continue;
    range(pts, rr(9, 13), rr(7, 10));
  }
  applyCuts();
  // ways: tiles at least 3.6 from rock and water make a way 7 wide; a start cut off from the first gets the cheapest one cut
  const shut = new Uint8Array(M * M), wide = () => { for (let k = 0; k < M * M; k++) { const x = k % M, z = (k / M) | 0; shut[k] = !inside(x, z, 2) || R[k] > ROCK || W.t[k] === 4 ? 1 : 0; } return distField(M, shut); };
  const at = s => Math.round(s[1]) * M + Math.round(s[0]);
  for (let it = 0; it < S.length + 2; it++) {
    const D = wide(), seen = new Uint8Array(M * M), q = [at(S[0])]; seen[q[0]] = 1;
    for (let h = 0; h < q.length; h++) for (const d of [-1, 1, -M, M]) { const j = q[h] + d; if (!seen[j] && D[j] >= 3.6) { seen[j] = 1; q.push(j); } }
    let from = -1; const goals = S.map(at); if (W.valley) goals.push(Math.round(W.valley[1]) * M + Math.round(W.valley[0]));
    for (const g of goals) if (!seen[g]) { from = g; break; }
    if (from < 0) break;
    // breadth-first in whole-number costs (buckets): open 1, narrow 3, rock 7
    const cost = new Int32Array(M * M).fill(1e9), prev = new Int32Array(M * M).fill(-1), bk = [[from]]; cost[from] = 0; let end = -1;
    for (let c = 0; c < bk.length && end < 0; c++) for (const k of bk[c] || []) {
      if (cost[k] !== c) continue; if (seen[k]) { end = k; break; }
      for (const d of [-1, 1, -M, M]) { const j = k + d, x = j % M, z = (j / M) | 0; if (!inside(x, z, 3) || W.t[j] === 4) continue; const nc = c + (R[j] > ROCK ? 7 : D[j] < 3.6 ? 3 : 1); if (nc < cost[j]) { cost[j] = nc; prev[j] = k; (bk[nc] || (bk[nc] = [])).push(j); } }
    }
    if (end < 0) break;
    for (let k = end; k >= 0; k = prev[k]) { const x = k % M, z = (k / M) | 0; for (let dz = -9; dz <= 9; dz++) for (let dx = -9; dx <= 9; dx++) { const d = dhypot(dx, dz), X = x + dx, Z = z + dz; if (d > 9 || X < 1 || Z < 1 || X >= M - 1 || Z >= M - 1) continue; const j = Z * M + X, m = d <= 4.6 ? 1.2 : 1.2 + (d - 4.6) * 2; if (R[j] > m) R[j] = m; } }
  }
  const cells = []; for (let k = 0; k < M * M; k++) if (foot[k]) { W.h[k] += R[k]; if (R[k] > 0.3 || foot[k]) cells.push(k); }
  W.mark(cells, 'mountain'); return R;
}

// Every map type on 0 A.D.'s recipes: a layout of water (river, inner sea, ocean round a continent, islands), then
// mountains, hills, bumps, lakes and woods - how many, how big, how high all rolled per game, so no two games
// look alike. The world runs on 96 tiles past the edge with the same recipes.
export function scriptLand(type, { N, V, seed, starts, heights, tiles }) {
  const L = LAYOUT[type] || LAYOUT.river, B = 96, ocean = L.sea === 'all' || L.sea === 'out';
  const W = new World(N, B, seed + 7001 + type.length * 131, ocean ? -1.3 : 1.0, ocean ? 4 : 0), M = W.M, rnd = W.rnd; W.base = 1.0;
  const R = (a, b) => a + rnd() * (b - a), RI = (a, b) => a + ((rnd() * (b - a + 1)) | 0), PI = 3.14159265;
  // the mood of this game
  const hillK = (L.hill || 1) * R(0.4, 1.9), woodK = R(0.3, 0.85), bigWoods = rnd() < 0.15, ringK = R(0.4, 1.6), ringH = R(8, 19);   // (woods: owner 2026-12-12 "tüm dünyanın oksijenini biz sağlıyoruz", far fewer; was R(0.35, 1.7) and 0.35)
  const S = starts.map(s => [s[0] + B, s[1] + B]);
  const anyW = () => [2 + rnd() * (M - 4), 2 + rnd() * (M - 4)];
  const anyOut = () => { for (let k = 0; k < 20; k++) { const p = anyW(); if (p[0] < B - 4 || p[1] < B - 4 || p[0] > B + N + 4 || p[1] > B + N + 4) return p; } return null; };
  const anyIn = () => [B + 4 + rnd() * (N - 8), B + 4 + rnd() * (N - 8)];
  for (const s of S) W.mark(W.clump(s[0], s[1], PI * 19 * 19, 1, 1), 'player');
  const LAND = { h: 1.0, blend: 5, t: 0, layers: [[2, 2]], cls: 'land' };
  // (owner 2026-12-11: islands too round and smooth) a landmass is a rough main clump plus 3-6 lobes round its rim -
  // capes, bays and peninsulas, like real coasts
  const isle = (x, z, area) => {
    const st = new Set(W.clump(x, z, area * R(0.5, 0.7), 0.3, 0.2)), rr = Math.sqrt(area / PI);
    for (let i = 0, n = RI(3, 6); i < n; i++) { const a = rnd() * 6.2832, d = rr * R(0.45, 0.95); for (const k of W.clump(x + dcos(a) * d, z + dsin(a) * d, area * R(0.06, 0.22), 0.3, 0.2)) st.add(k); }
    return [...st];
  };
  const isles = (n, tries, where, size, avoid, o) => { for (let i = 0, t = 0; i < n && t < tries; t++) { const p = where(); if (!p) continue; const c = isle(p[0], p[1], size()); if (!W.fits(c, avoid)) continue; W.paint(c, o || LAND); i++; } };

  // water layout
  if (L.open) {
    // (owner 2026-12-24: "ana adayı bir tık daha büyüt, çevre adacıkları da çoğalt") the home islands take about three tenths of the
    // map, and a scatter of islets lies between them, inside the map; the Kraken's own water in the middle stays clear
    const C = M / 2, off = (c, free) => c.filter(k => dhypot((k % M) - C, ((k / M) | 0) - C) > free), home = Math.max(24, N * 0.2), islet = Math.max(22, N * 0.16);
    const own = (c, s) => c.filter(k => { const x = k % M, z = (k / M) | 0, d = dhypot(x - s[0], z - s[1]); return S.every(o => o === s || dhypot(x - o[0], z - o[1]) > d + 9); });   // (a strait between two homes)
    const big = Math.max(21, Math.min(41, Math.sqrt(0.31 * N * N / (PI * S.length))));
    for (const s of S) { const r = big * R(0.9, 1); W.paint(own(off(W.clump(s[0], s[1], PI * Math.min(r, 24) * Math.min(r, 24), 0.8, 0.5).concat(isle(s[0], s[1], PI * r * r)), home), s), LAND); }
    for (let i = 0, n = RI(5, 7) + Math.round(N / 26), t = 0; i < n && t < 1500; t++) { const p = anyIn(), c = off(isle(p[0], p[1], R(80, t < 500 ? 420 : 200)), islet); if (c.length < 50 || !W.fits(c, { player: 10, land: 6 })) continue; W.paint(c, LAND); i++; }
  } else if (L.sea === 'all') {
    for (const s of S) { const r = R(30, 40); W.paint(W.clump(s[0], s[1], PI * 24 * 24, 0.8, 0.5).concat(isle(s[0], s[1], PI * r * r)), LAND); }
    isles(RI(4, 8) + Math.round(M * M / 16000), 900, anyW, () => R(120, 1400), { player: 34, land: 7 });
  } else if (L.sea === 'out') {
    // (2026-12-14) the sea runs round the map inside its edge too, as the new-game screen promises ("Su: çevrede deniz"):
    // the starts sit near the corners, so the land still fills the middle; a sea band 3-8 % of the map wide, its width
    // waving along each edge (bays and capes), is kept clear of land. Before it the continent ran past the edge: 83-98 %
    // land, the sea mostly out of the map (test/map-test.mjs 'continent').
    const wav = [0, 1, 2, 3].map(() => [rnd() * 6.2832, rnd() * 6.2832, rnd() * 6.2832]);
    const band = (e, u) => { const p = wav[e]; return N * (0.03 + 0.05 * (0.5 + 0.25 * dsin(u * 0.045 + p[0]) + 0.15 * dsin(u * 0.11 + p[1]) + 0.1 * dsin(u * 0.27 + p[2]))); };
    const inMap = k => { const x = k % M - B, z = ((k / M) | 0) - B; return x > band(0, z) && N - 1 - x > band(1, z) && z > band(2, x) && N - 1 - z > band(3, x); };
    const r = N * R(0.55, 0.66); W.paint(isle(M / 2, M / 2, PI * r * r).filter(inMap), LAND);
    for (const s of S) W.paint(W.clump(s[0], s[1], PI * 30 * 30, 0.7, 0.5).filter(inMap), LAND);
    // the islands out at sea stay out of the map: an island (r up to ~36, its lobes ~1.4x) starts 52+ tiles past the edge
    const farOut = () => { for (let k = 0; k < 20; k++) { const p = anyW(); if (p[0] < B - 52 || p[1] < B - 52 || p[0] > B + N + 52 || p[1] > B + N + 52) return p; } return null; };
    isles(RI(2, 6), 600, farOut, () => R(800, 4000), { land: 12 });
  } else if (L.sea === 'in') {
    const r = N * R(0.2, 0.3), D = W.distTo('player');
    W.paint(isle(M / 2 + R(-8, 8), M / 2 + R(-8, 8), PI * r * r).filter(k => D[k] > 16), { h: -1.3, blend: 4, t: 4, layers: [[2, 1], [3, 2]], cls: 'water' });
    if (rnd() < 0.5) isles(RI(1, 3), 200, () => [M / 2 + R(-r / 2, r / 2), M / 2 + R(-r / 2, r / 2)], () => R(30, 150), { player: 20 });
  }
  const water = () => { const c = []; for (let k = 0; k < M * M; k++) if (W.t[k] === 3 || W.t[k] === 4) c.push(k); W.mark(c, 'water'); };
  water();
  const rivers = L.river || rnd() < (L.riverP || 0) ? 1 + (rnd() < 0.35 ? 1 : 0) : 0;
  for (let i = 0; i < rivers; i++) {
    const path = riverPath(W, S, R(0.15, 0.5)), line = new Uint8Array(M * M);
    for (const [x, z] of path) line[(z | 0) * M + (x | 0)] = 1;
    const D = distField(M, line), wv = i ? R(2.4, 2.9) : R(2.8, 4), rc = [], vc = [];
    for (let k = 0; k < M * M; k++) { if (D[k] <= wv) rc.push(k); if (D[k] <= wv + 7) vc.push(k); }
    W.paint(vc.filter(k => W.t[k] !== 4), { h: 0.7, blend: 6 });
    W.paint(rc, { h: -1.0, blend: 2, t: 4, layers: [[2, 1]], cls: 'water' });
    let last = -99; path.forEach(([x, z], j) => { if (j - last < 30 || x < B + 4 || z < B + 4 || x > B + N - 4 || z > B + N - 4) return; last = j; W.paint(W.clump(x, z, PI * (wv + 2) * (wv + 2), 0.8, 1).filter(k => W.t[k] === 4 || W.t[k] === 2), { t: 3, h: -0.15, blend: 1 }); });
  }

  // the lie of the land (owner 2026-12-11: no endless flat): broad rises and falls tens of tiles across - whole
  // stretches sit higher, slopes run long - from two octaves of smooth value noise and a gentle tilt; it fades out
  // towards water so shores stay at the waterline, and rivers run in their own valley
  {
    const amp = R(1.2, 2.5) * (type === 'highlands' ? 1.6 : type === 'plains' ? 0.7 : 1), WD = W.distTo('water');
    const grid = (cell) => { const n = Math.ceil(M / cell) + 2, v = new Float32Array(n * n); for (let i = 0; i < n * n; i++) v[i] = rnd() * 2 - 1; return { n, v, cell }; };
    const at = (G, x, z) => {
      const gx = x / G.cell, gz = z / G.cell, ix = gx | 0, iz = gz | 0, v = G.v, n = G.n, k = iz * n + ix;
      let u = gx - ix, w = gz - iz; u = u * u * (3 - 2 * u); w = w * w * (3 - 2 * w);
      return (v[k] + (v[k + 1] - v[k]) * u) * (1 - w) + (v[k + n] + (v[k + n + 1] - v[k + n]) * u) * w;
    };
    const G1 = grid(R(34, 52)), G2 = grid(R(14, 22)), tx = R(-1, 1) * 0.012, tz = R(-1, 1) * 0.012;
    for (let z = 0; z < M; z++) for (let x = 0; x < M; x++) {
      const k = z * M + x; if (W.t[k] === 3 || W.t[k] === 4) continue;
      const e = at(G1, x, z) + 0.35 * at(G2, x, z) + (x - M / 2) * tx + (z - M / 2) * tz;
      let f = Math.min(1, WD[k] / 14); f = f * f * (3 - 2 * f);
      W.h[k] = Math.max(Math.min(W.h[k], 0.4), W.h[k] + (e + 0.45) * amp * f);
    }
  }
  const high = L.ranges || L.ring ? highRanges(W, S, L) : null;
  // mountains inside (rolled count and height) and a ring of them beyond the edge
  const [m0, m1] = L.mt || [1, 3], mh = R(5, 9) * (type === 'highlands' ? 1.3 : 1);
  if (!high) for (let i = 0, n = Math.round(RI(m0, m1) * (type === 'highlands' ? N * N / 65536 : 1)), t = 0; i < n && t < (type === 'highlands' ? 400 : 250); t++) { const p = anyIn(); if (mountain(W, p[0], p[1], mh * R(0.7, 1.0), 4, RI(8, 12), RI(10, 22), { player: 30, water: 10, mountain: 18 })) i++; }
  for (let i = 0, n = Math.round(M * M / 5000 * ringK), t = 0; i < n && t < 700; t++) { const p = anyOut(); if (p && mountain(W, p[0], p[1], ringH * R(0.6, 1.0), 5, RI(11, 17), RI(12, 30), { water: 8, mountain: 5 })) i++; }
  // smooth the mountains twice (3x3 average) so ridges round off instead of standing as stakes
  { const mc = W.c('mountain'), tmp = new Float32Array(M * M);
    for (let pass = 0; pass < 2; pass++) { tmp.set(W.h); for (let z = 1; z < M - 1; z++) for (let x = 1; x < M - 1; x++) { const k = z * M + x; if (!mc[k]) continue; let a = 0; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) a += tmp[k + dz * M + dx]; W.h[k] = a / 9; } } }
  for (let k = 0; k < M * M; k++) if (high && high[k] > 0 ? high[k] > ROCK : W.h[k] > 4.2 && W.c('mountain')[k]) W.t[k] = 5;
  if (W.valley) {   // (the valley in the ring: green ground, a small lake, groves)
    const [vx, vz, vr] = W.valley, a = rnd() * 6.2832, d = vr * 0.3;
    if (vr > 16) W.paint(W.clump(vx + dcos(a) * d, vz + dsin(a) * d, PI * Math.min(5, vr * 0.17) * Math.min(5, vr * 0.17), 0.6, 0.6), { t: 4, h: -0.9, blend: 4, layers: [[3, 1]], cls: 'water' });
    W.areas(3 + ((vr / 9) | 0), 300, () => { const b = rnd() * 6.2832, r = vr * R(0.35, 0.85); return [vx + dcos(b) * r, vz + dsin(b) * r]; }, () => 12 + rnd() * 26, 0.5, 0.5, { t: 6, cls: 'forest' }, { water: 2.5, player: 19, mountain: 1, forest: 5 }, []);
  }
  // woods along the foot of the ranges
  if (high) { const D = W.distTo('mountain'); W.areas(Math.round(M * M / 520), Math.round(M * M / 18), () => { const p = anyW(), g = D[(p[1] | 0) * M + (p[0] | 0)]; return g > 3 && g < 9 ? p : null; }, () => 14 + rnd() * 46, 0.45, 0.5, { t: 6, cls: 'forest' }, { water: 2.5, player: 19, mountain: 1, forest: 4 }, []); }

  // the land rolls: hills and bumps, as much as this game's mood says
  W.areas(Math.round(M * M / 3500 * Math.min(2, hillK)), Math.round(M * M / 100), anyW, null, 0, 0, { chain: [2, 6, 10, 12], add: 0.8 + hillK * 0.5, blend: 6, rand: 0.3, cls: 'hill' }, { water: 8, player: 20, mountain: 2 }, []);
  W.areas(Math.round(M * M / 450), Math.round(M * M / 60), anyW, null, 0, 0, { chain: [1, 5, 2, 4], add: 0.25 + hillK * 0.2, blend: 2 }, { water: 3, player: 15 }, []);
  if (L.sea !== 'all') W.areas((L.lakes || 0) + RI(0, 2) + Math.round(M * M / 30000), 800, anyW, () => R(50, 300), 0.55, 0.6, { t: 4, h: -0.9, blend: 7, layers: [[3, 1]], cls: 'water' }, { water: 14, player: 24, mountain: 4 }, ['land'].filter(() => ocean));

  // woods: great forests some games, scattered groves others
  if (bigWoods) W.areas(RI(2, 5), 800, anyW, () => R(300, 900), 0.4, 0.5, { t: 6, cls: 'forest' }, { water: 3, player: 22, forest: 6, mountain: 1 }, []);
  W.areas(Math.round(M * M / 700 * woodK), Math.round(M * M / 20), anyW, () => 15 + rnd() * 120 * woodK, 0.45, 0.5, { t: 6, cls: 'forest' }, { water: 2.5, player: 19, forest: 4, mountain: 1 }, []);
  W.areas(Math.round(M * M / 900 * woodK), Math.round(M * M / 20), anyW, () => 6 + rnd() * 20, 0.5, 0.5, { t: 6, cls: 'forest' }, { water: 2, player: 19, forest: 2, mountain: 1 }, []);

  // what sits too low is shore water, what sits deep is deep water
  for (let k = 0; k < M * M; k++) { if (W.t[k] === 5) continue; if (W.h[k] < -0.75) W.t[k] = 4; else if (W.h[k] < -0.3) W.t[k] = 3; else if (W.t[k] === 4) W.t[k] = 3; }

  // town grounds: flat and open within 14 at the land's own height there, easing into it up to 22
  for (const s of S) s[2] = Math.max(1.0, W.h[Math.round(s[1]) * M + Math.round(s[0])]);
  for (const s of S) for (let z = Math.floor(s[1] - 23); z < s[1] + 23; z++) for (let x = Math.floor(s[0] - 23); x < s[0] + 23; x++) {
    const k = z * M + x, d = dhypot(x + 0.5 - s[0], z + 0.5 - s[1]); if (d > 22) continue;
    if (d < 14 && W.t[k] !== 0) W.t[k] = 0;
    let t = Math.max(0, Math.min(1, (d - 13) / 9)); t = t * t * (3 - 2 * t); W.h[k] = s[2] + (W.h[k] - s[2]) * t;
    if (d >= 14 && W.h[k] > -0.3 && (W.t[k] === 3 || W.t[k] === 4)) W.t[k] = 2;
  }
  const hv = wet(W, vertices(W)), MV = M + 1;
  for (let vz = 0; vz < V; vz++) for (let vx = 0; vx < V; vx++) heights[vz * V + vx] = hv[(vz + B) * MV + vx + B];
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) tiles[z * N + x] = W.t[(z + B) * M + x + B];
  return { B, M, hv, t: W.t };
}
